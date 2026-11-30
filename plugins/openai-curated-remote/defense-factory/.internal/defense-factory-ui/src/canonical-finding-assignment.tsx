import { canonicalAccessLost } from "./canonical-access";
import {
  replaceEqualDeep,
  skipToken,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useRef, useState } from "react";
import { FormattedMessage } from "react-intl";

import { useCloud, useFindingDetailDesign } from "./app-context";
import { canonicalFindingKeys } from "./canonical-findings";
import { DefenseFactoryRequestError, securityClient } from "./client";
import type { DefenseFactoryResponse } from "./contract";
import { RequestRetry } from "./ui";
import { FindingOwner } from "./workbench/finding-owner";
import { FindingMetadataRow } from "./workbench/finding-detail-layout";

type Assignment = DefenseFactoryResponse<"canonical_findings_assignment_get">;

export function useCanonicalFindingAssignment(id: string) {
  const cloud = useCloud();
  const cache = useQueryClient();
  const [accessState, setAccessState] = useState<
    "pending" | "confirmed" | "unavailable"
  >("pending");
  // Keep known denials across route changes until an authorized read succeeds.
  const deniedKey = [
    "canonical-assignment-denials",
    cloud.accountId,
    cloud.identity?.userId,
  ];
  const { data: denied } = useQuery<string[]>({
    queryKey: deniedKey,
    queryFn: skipToken,
    gcTime: Infinity,
  });
  function markDenied() {
    setAccessState("pending");
    cache.setQueryData<string[]>(deniedKey, (ids = []) =>
      ids.includes(id) ? ids : [...ids, id],
    );
  }
  const queryKey = canonicalFindingKeys.assignment(
    cloud.accountId,
    cloud.identity?.userId,
    id,
  );
  const query = useQuery({
    queryKey,
    queryFn: async ({ signal }) => {
      try {
        const result = await securityClient.request({
          operation: "canonical_findings_assignment_get",
          parameters: { path: { finding_id: id } },
        });
        if (!signal.aborted) {
          setAccessState("confirmed");
          cache.setQueryData<string[]>(deniedKey, (ids) =>
            ids?.includes(id) ? ids.filter((deniedId) => deniedId !== id) : ids,
          );
        }
        return result;
      } catch (error) {
        if (!signal.aborted) {
          if (canonicalAccessLost(error)) markDenied();
          else setAccessState("unavailable");
        }
        throw error;
      }
    },
    // A read that started before a save can still finish after it.
    structuralSharing: (previous, incoming) => {
      const current = previous as Assignment | undefined;
      const result = incoming as Assignment;
      return current && current.version > result.version
        ? current
        : replaceEqualDeep(current, result);
    },
    refetchOnMount: "always",
    enabled: cloud.canonicalAssignmentAvailable === true,
  });
  return {
    query,
    accessConfirmed: accessState === "confirmed",
    // Only this mount's completed read can allow fallback; cache writes cannot.
    accessUnavailable: accessState === "unavailable",
    accessDenied: denied?.includes(id) ?? false,
    async denyAccess() {
      await cache.cancelQueries({ queryKey, exact: true });
      markDenied();
    },
  };
}

export function CanonicalFindingAssignment({
  id,
  disabled,
  assignment,
  accessUnavailable,
  onAccessLost,
}: {
  id: string;
  disabled: boolean;
  assignment: ReturnType<typeof useCanonicalFindingAssignment>["query"];
  accessUnavailable: boolean;
  onAccessLost: () => Promise<void>;
}) {
  const cloud = useCloud();
  const design = useFindingDetailDesign();
  const cache = useQueryClient();
  const queryKey = canonicalFindingKeys.assignment(
    cloud.accountId,
    cloud.identity?.userId,
    id,
  );
  const version = useRef<number | undefined>(undefined);
  const [recovery, setRecovery] = useState<
    "ready" | "refresh" | "reviewed" | "invalid"
  >("ready");
  const loaded = assignment.data;

  async function refreshForReview() {
    const result = await assignment.refetch();
    if (result.error || !result.data) return;
    version.current = result.data.version;
    setRecovery("reviewed");
  }

  const unavailable = !loaded || canonicalAccessLost(assignment.error);
  return (
    <>
      {unavailable ? (
        <FindingMetadataRow
          label={
            <FormattedMessage
              id="defenseFactory.finding.metadata.owner"
              defaultMessage="Owner"
              description="Person assigned to this finding."
            />
          }
        >
          {assignment.isPending ? (
            <FormattedMessage
              id="defenseFactory.canonical.assignmentLoading"
              defaultMessage="Loading owner…"
              description="Assignment is loading."
            />
          ) : (
            <FormattedMessage
              id="defenseFactory.canonical.assignmentUnavailable"
              defaultMessage="Owner unavailable"
              description="Assignment cannot be read."
            />
          )}
        </FindingMetadataRow>
      ) : (
        <FindingOwner
          searchAvailable={cloud.canonicalAssigneeSearchAvailable === true}
          presentation={design ? "menu" : "text"}
          assignee={loaded.assignment?.assignee}
          disabled={
            disabled ||
            !loaded.can_update ||
            Boolean(assignment.error) ||
            assignment.isFetching ||
            recovery === "refresh"
          }
          onOpenChange={(open) => {
            if (open) {
              version.current = loaded.version;
              setRecovery("ready");
            } else if (recovery === "refresh") {
              void assignment.refetch();
              setRecovery("ready");
            }
          }}
          onSave={async (email) => {
            if (version.current === undefined) return;
            try {
              const result = await securityClient.request({
                operation: "canonical_findings_assignment_update",
                parameters: { path: { finding_id: id } },
                requestBody: {
                  version: version.current,
                  assignee_user_email: email || null,
                },
              });
              cache.setQueryData<typeof result>(queryKey, (current) =>
                current && current.version >= result.version ? current : result,
              );
              void cache.invalidateQueries({
                queryKey: canonicalFindingKeys.detail(
                  cloud.accountId,
                  cloud.identity?.userId,
                  id,
                ),
                exact: true,
              });
            } catch (error) {
              if (canonicalAccessLost(error)) {
                await onAccessLost();
                throw error;
              }
              const status =
                error instanceof DefenseFactoryRequestError
                  ? error.status
                  : undefined;
              setRecovery(
                status === 400 ||
                  status === 422 ||
                  (error instanceof DefenseFactoryRequestError &&
                    error.category === "invalid_argument")
                  ? "invalid"
                  : "refresh",
              );
              throw error;
            }
          }}
          errorContent={
            <div role="alert" className="space-y-2 text-sm">
              {recovery === "invalid" ? (
                <FormattedMessage
                  id="defenseFactory.canonical.assignmentInvalid"
                  defaultMessage="This email can't be assigned to the finding."
                  description="The owner is not eligible for assignment."
                />
              ) : recovery === "reviewed" ? (
                <FormattedMessage
                  id="defenseFactory.canonical.assignmentReviewed"
                  defaultMessage="Current owner: {owner}. Review your change before saving."
                  description="Review the refreshed owner while preserving the unsaved draft."
                  values={{ owner: loaded.assignment?.assignee?.email ?? "—" }}
                />
              ) : (
                <>
                  <FormattedMessage
                    id="defenseFactory.canonical.assignmentUnconfirmed"
                    defaultMessage="The change couldn't be confirmed. Refresh the owner before trying again."
                    description="A stale version or lost response requires a fresh read before another assignment attempt."
                  />
                  <RequestRetry
                    retrying={assignment.isFetching}
                    retry={refreshForReview}
                  />
                </>
              )}
            </div>
          }
        />
      )}
      {(assignment.error || accessUnavailable) && (
        <div role="alert" className="space-y-2 text-sm">
          <FormattedMessage
            id="defenseFactory.canonical.assignmentLoadError"
            defaultMessage="The owner couldn't be loaded."
            description="Assignment read or refresh failed."
          />
          <RequestRetry
            retrying={assignment.isFetching}
            retry={() => assignment.refetch()}
          />
        </div>
      )}
    </>
  );
}
