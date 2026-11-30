import { useFindingDetailUrls } from "./use-finding-detail-urls";
import { Search } from "@oai/ds/icons/search";
import { X } from "@oai/ds/icons/x";
import { Button } from "@oai/ds/ui/button";
import { Input } from "@oai/ds/ui/input";
import { Modal } from "@oai/ds/ui/modal";
import { RadioGroup } from "@oai/ds/ui/radio-group";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";

import { useCloud, useFindingDetailDesign } from "./app-context";
import { canonicalFindingKeys } from "./canonical-findings";
import { DefenseFactoryRequestError, securityClient } from "./client";
import type { DefenseFactoryResponse } from "./contract";
import { AppLink } from "./link";
import { useDebouncedValue } from "./use-debounced-value";
import {
  FindingSeverityBadge,
  FindingStatusBadge,
} from "./workbench/finding-badges";

type Phase = "ready" | "pending" | "refresh-required" | "refreshing";
type Failure =
  "conflict" | "permission" | "validation" | "unavailable" | "uncertain";
const failures = defineMessages({
  conflict: {
    id: "defenseFactory.canonical.duplicateConflict",
    defaultMessage:
      "The source or target changed, or these findings cannot be linked. Refresh and review both findings before trying again.",
    description: "Manual duplicate concurrency or scope conflict.",
  },
  permission: {
    id: "defenseFactory.canonical.duplicatePermission",
    defaultMessage:
      "The source or target is unavailable or you do not have permission to link them. Refresh to review the current finding.",
    description: "Manual duplicate authorization refusal.",
  },
  validation: {
    id: "defenseFactory.canonical.duplicateValidation",
    defaultMessage:
      "This duplicate association was rejected. Refresh and choose a different canonical finding in the same repository and environment.",
    description: "Manual duplicate validation refusal.",
  },
  unavailable: {
    id: "defenseFactory.canonical.duplicateUnavailable",
    defaultMessage:
      "Manual duplicate changes are currently unavailable. Refresh the finding before trying again.",
    description: "Manual duplicate write gate or service unavailable.",
  },
  uncertain: {
    id: "defenseFactory.canonical.duplicateUncertain",
    defaultMessage:
      "The association could not be confirmed. It may have been saved. Refresh and review the current finding before trying again.",
    description: "Manual duplicate response lost or refresh failed.",
  },
});

// Retain uncertain-write recovery even when a failed detail refresh hides the controls.
export function useCanonicalDuplicateRecovery() {
  const inFlight = useRef(false);
  const [phase, setPhase] = useState<Phase>("ready");
  const [failure, setFailure] = useState<Failure>("uncertain");
  const [open, setOpen] = useState(false);
  const [targetId, setTargetId] = useState("");
  return {
    inFlight,
    phase,
    setPhase,
    failure,
    setFailure,
    open,
    setOpen,
    targetId,
    setTargetId,
  };
}

export function CanonicalFindingDuplicate({
  finding,
  refresh,
  recovery,
  returnFocus,
}: {
  finding: DefenseFactoryResponse<"canonical_findings_get">;
  refresh: () => Promise<{
    isError: boolean;
    data?: DefenseFactoryResponse<"canonical_findings_get">;
  }>;
  recovery: ReturnType<typeof useCanonicalDuplicateRecovery>;
  returnFocus: () => void;
}) {
  const intl = useIntl();
  const { canonicalFindingUrl } = useFindingDetailUrls();
  const cloud = useCloud();
  const design = useFindingDetailDesign();
  const cache = useQueryClient();
  const [search, setSearch] = useState("");
  const query = useDebouncedValue(search.trim(), 250);
  const changingSearch = search.trim() !== query;
  const {
    inFlight,
    phase,
    setPhase,
    failure,
    setFailure,
    open,
    setOpen,
    targetId,
    setTargetId,
  } = recovery;
  const targets = useInfiniteQuery({
    queryKey: [
      ...canonicalFindingKeys.all,
      cloud.accountId,
      cloud.identity?.userId,
      "duplicate-targets",
      finding.id,
      finding.repo_id,
      finding.repo_connector_id,
      finding.environment_id,
      query,
    ],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      securityClient.request({
        operation: "canonical_findings_list",
        parameters: {
          query: {
            repo_id: finding.repo_id,
            environment_id: finding.environment_id ?? undefined,
            q: query || undefined,
            limit: 50,
            cursor: pageParam,
          },
        },
      }),
    getNextPageParam: (page) => page.next_cursor ?? undefined,
    enabled: Boolean(
      cloud.canonicalFindingsEnabled && open && !finding.duplicate,
    ),
    retry: false,
  });
  const candidates = [
    ...new Map(
      targets.data?.pages
        .flatMap((page) => page.items)
        .filter(
          (item) =>
            item.id !== finding.id &&
            !item.duplicate &&
            item.status !== "duplicate" &&
            item.repo_id === finding.repo_id &&
            (item.repo_connector_id ?? null) ===
              (finding.repo_connector_id ?? null) &&
            (item.environment_id ?? null) === (finding.environment_id ?? null),
        )
        .map((item) => [item.id, item]),
    ).values(),
  ];
  const selected = candidates.find((item) => item.id === targetId);
  const disabled =
    phase !== "ready" || !finding.version || Boolean(finding.duplicate);

  async function invalidate() {
    await Promise.all([
      cache.invalidateQueries({ queryKey: canonicalFindingKeys.all }),
      cache.invalidateQueries({ queryKey: ["findings"] }),
      cache.invalidateQueries({ queryKey: ["overview"] }),
    ]);
  }

  async function saveDuplicate() {
    if (
      inFlight.current ||
      disabled ||
      !selected ||
      targets.isError ||
      targets.isFetching ||
      changingSearch
    )
      return;
    inFlight.current = true;
    setPhase("pending");
    try {
      await securityClient.request({
        operation: "canonical_findings_duplicate",
        parameters: { path: { finding_id: finding.id } },
        requestBody: { target_id: selected.id, version: finding.version },
      });
      await invalidate();
      const result = await refresh();
      setTargetId("");
      setFailure("uncertain");
      setPhase(result.isError ? "refresh-required" : "ready");
      if (!result.isError) setOpen(false);
    } catch (error) {
      const status =
        error instanceof DefenseFactoryRequestError ? error.status : undefined;
      setFailure(
        status === 409 || status === 412
          ? "conflict"
          : status === 401 || status === 403 || status === 404
            ? "permission"
            : status === 400 || status === 422 || status === 428
              ? "validation"
              : status === 503
                ? "unavailable"
                : "uncertain",
      );
      setPhase("refresh-required");
      // A failed response may follow a committed write. Never replay automatically.
      void invalidate();
    } finally {
      inFlight.current = false;
    }
  }

  async function refreshForReview() {
    if (inFlight.current) return;
    inFlight.current = true;
    setPhase("refreshing");
    try {
      const result = await refresh();
      if (result.isError) {
        setPhase("refresh-required");
      } else {
        setTargetId("");
        if (result.data?.duplicate) setOpen(false);
        else if (open) await targets.refetch();
        setPhase("ready");
      }
    } catch {
      setPhase("refresh-required");
    } finally {
      inFlight.current = false;
    }
  }

  if (!cloud.canonicalFindingsEnabled) return null;
  const busy = phase === "pending" || phase === "refreshing";
  const dialogOpen = open && !finding.duplicate;
  const recoveryAlert = (phase === "refresh-required" ||
    phase === "refreshing") && (
    <div role="alert" className="space-y-2 text-sm">
      <p>{intl.formatMessage(failures[failure])}</p>
      <Button
        color="secondary"
        variant="outline"
        disabled={phase === "refreshing"}
        onClick={() => void refreshForReview()}
      >
        <FormattedMessage
          id="defenseFactory.canonical.duplicateRefresh"
          defaultMessage="Refresh association state"
          description="Read source and target state before a deliberate retry."
        />
      </Button>
    </div>
  );
  function close() {
    if (busy) return;
    setOpen(false);
    setTargetId("");
  }
  return (
    <section className="space-y-3">
      {((finding.duplicate && !design) || phase === "refresh-required") && (
        <h2 id="canonical-duplicate-title">
          <FormattedMessage
            id="defenseFactory.canonical.duplicateHeading"
            defaultMessage="Duplicate association"
            description="Manual duplicate section heading."
          />
        </h2>
      )}
      {finding.duplicate && !design ? (
        <p role="status">
          <FormattedMessage
            id="defenseFactory.canonical.duplicateLinked"
            defaultMessage="Marked as a duplicate. {target}"
            description="Saved manual duplicate association."
            values={{
              target: (
                <AppLink to={canonicalFindingUrl(finding.duplicate.target_id)}>
                  <FormattedMessage
                    id="defenseFactory.canonical.duplicateTargetLink"
                    defaultMessage="View canonical target"
                    description="Open the target canonical finding."
                  />
                </AppLink>
              ),
            }}
          />
        </p>
      ) : null}
      {!dialogOpen && recoveryAlert}
      <Modal
        open={dialogOpen}
        onOpenChange={(next) => {
          if (!next) close();
        }}
      >
        <Modal.Content
          maxWidth={600}
          className={
            design
              ? "df-finding-design-dialog df-finding-duplicate-dialog"
              : undefined
          }
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            returnFocus();
          }}
        >
          <div className="flex items-center justify-between gap-4 px-6 py-5">
            <Modal.Title className="mb-0!">
              <FormattedMessage
                id="defenseFactory.canonical.duplicatePickerTitle"
                defaultMessage="Which finding is this a duplicate of?"
                description="Title of duplicate target selection dialog."
              />
            </Modal.Title>
            <Button
              variant="ghost"
              color="secondary"
              size={design ? "xl" : "sm"}
              uniform
              pill
              disabled={busy}
              aria-label={intl.formatMessage({
                id: "defenseFactory.canonical.closeDuplicate",
                defaultMessage: "Close",
                description: "Close duplicate selection.",
              })}
              onClick={close}
            >
              <X />
            </Button>
          </div>
          <Modal.Body className="space-y-3 px-6! py-0!">
            <Modal.Description visuallyHidden>
              <FormattedMessage
                id="defenseFactory.canonical.duplicateScope"
                defaultMessage="Choose a finding in the same repository and environment."
                description="Scope of eligible duplicate targets."
              />
            </Modal.Description>
            <Input
              aria-label={intl.formatMessage({
                id: "defenseFactory.canonical.duplicateSearch",
                defaultMessage: "Search canonical findings",
                description: "Search for an authorized duplicate target.",
              })}
              placeholder={intl.formatMessage({
                id: "defenseFactory.canonical.duplicateSearchPlaceholder",
                defaultMessage: "Search findings",
                description: "Search duplicate targets by text.",
              })}
              startAdornment={<Search aria-hidden />}
              className="rounded-full!"
              value={search}
              maxLength={1000}
              disabled={disabled}
              onChange={(event) => {
                setSearch(event.target.value);
                setTargetId("");
              }}
            />
            {targets.isPending || changingSearch ? (
              <p role="status" className="py-6 text-center text-secondary">
                <FormattedMessage
                  id="defenseFactory.canonical.duplicateLoading"
                  defaultMessage="Loading canonical findings…"
                  description="Duplicate targets loading."
                />
              </p>
            ) : targets.isError ? (
              <div role="alert" className="space-y-2 py-4">
                <p>
                  <FormattedMessage
                    id="defenseFactory.canonical.duplicateLoadError"
                    defaultMessage="Canonical targets could not be loaded."
                    description="Duplicate target listing failure."
                  />
                </p>
                <Button
                  color="secondary"
                  variant="outline"
                  disabled={disabled || targets.isFetching}
                  onClick={() => void targets.refetch()}
                >
                  <FormattedMessage
                    id="defenseFactory.canonical.duplicateLoadRetry"
                    defaultMessage="Retry loading targets"
                    description="Retry duplicate target listing."
                  />
                </Button>
              </div>
            ) : (
              <div className="max-h-64 overflow-y-auto rounded-xl border border-default">
                {candidates.length ? (
                  <RadioGroup
                    variant="list"
                    aria-label={intl.formatMessage({
                      id: "defenseFactory.canonical.duplicateTarget",
                      defaultMessage: "Canonical target",
                      description: "Duplicate target selector label.",
                    })}
                    value={targetId}
                    onChange={setTargetId}
                    disabled={disabled || targets.isFetching}
                  >
                    {candidates.map((item) => (
                      <RadioGroup.Item
                        key={item.id}
                        value={item.id}
                        className="gap-3! p-3!"
                      >
                        <FindingSeverityBadge
                          severity={item.severity.level}
                          density="compact"
                        />
                        <span className="min-w-0 flex-1 space-y-1">
                          <span className="block text-sm break-words">
                            {item.title ?? item.id}
                          </span>
                          <span
                            className="block truncate text-xs text-secondary"
                            title={item.id}
                          >
                            {item.id}
                          </span>
                        </span>
                        {item.status && (
                          <FindingStatusBadge
                            status={item.status}
                            density="compact"
                          />
                        )}
                      </RadioGroup.Item>
                    ))}
                  </RadioGroup>
                ) : (
                  <p className="p-6 text-center text-secondary">
                    <FormattedMessage
                      id="defenseFactory.canonical.duplicateEmpty"
                      defaultMessage="No eligible targets on this page. Try another search or load more findings."
                      description="No eligible duplicate targets among loaded results."
                    />
                  </p>
                )}
                {targets.hasNextPage && (
                  <div className="p-3">
                    <Button
                      color="secondary"
                      variant="ghost"
                      block
                      disabled={disabled || targets.isFetching}
                      loading={targets.isFetchingNextPage}
                      onClick={() => void targets.fetchNextPage()}
                    >
                      <FormattedMessage
                        id="defenseFactory.canonical.duplicateMore"
                        defaultMessage="Load more findings"
                        description="Load another page of duplicate targets."
                      />
                    </Button>
                  </div>
                )}
              </div>
            )}
            {!design && selected && !changingSearch && !targets.isError && (
              <div className="space-y-2 text-xs text-secondary">
                <AppLink
                  to={canonicalFindingUrl(selected.id)}
                  target={cloud.hostAppUrl ? "_blank" : undefined}
                >
                  {cloud.hostAppUrl ? (
                    <FormattedMessage
                      id="defenseFactory.canonical.duplicateReviewTarget"
                      defaultMessage="Review target in a new tab"
                      description="Review canonical target before linking."
                    />
                  ) : (
                    <FormattedMessage
                      id="defenseFactory.canonical.duplicateReviewTargetInApp"
                      defaultMessage="Review canonical target"
                      description="Review the canonical target within the app when the host cannot open a separate view."
                    />
                  )}
                </AppLink>
                <p>
                  <FormattedMessage
                    id="defenseFactory.canonical.duplicateConfirmationHelp"
                    defaultMessage="Original evidence stays with this finding. The target stays unchanged. This action cannot be undone here."
                    description="Confirm the existing duplicate API semantics."
                  />
                </p>
              </div>
            )}
            {recoveryAlert}
          </Modal.Body>
          <Modal.Footer className="flex-wrap px-6! py-6! gap-3!">
            {targets.isSuccess && !changingSearch && (
              <span className="mr-auto text-xs text-secondary">
                <FormattedMessage
                  id="defenseFactory.canonical.duplicateCount"
                  defaultMessage="{count, plural, one {# finding} other {# findings}} loaded"
                  description="Number of eligible duplicate targets loaded, not the full server count."
                  values={{ count: candidates.length }}
                />
              </span>
            )}
            <Button
              color={design ? "primary" : "secondary"}
              variant="outline"
              size={design ? "2xl" : "lg"}
              pill
              disabled={busy}
              onClick={close}
            >
              <FormattedMessage
                id="defenseFactory.canonical.duplicateCancel"
                defaultMessage="Cancel"
                description="Close duplicate target selection."
              />
            </Button>
            <Button
              color="primary"
              size={design ? "2xl" : "lg"}
              pill
              loading={phase === "pending"}
              disabled={
                disabled ||
                !selected ||
                targets.isFetching ||
                targets.isError ||
                changingSearch
              }
              onClick={() => void saveDuplicate()}
            >
              <FormattedMessage
                id="defenseFactory.canonical.markDuplicate"
                defaultMessage="Mark as duplicate"
                description="Open manual duplicate target selection."
              />
            </Button>
          </Modal.Footer>
        </Modal.Content>
      </Modal>
    </section>
  );
}
