import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef } from "react";
import { FormattedMessage, useIntl } from "react-intl";
import { useSearchParams } from "react-router";

import { resolveRepositorySelection } from "./repository-selection";
import { getDiscoveryConnectorIds } from "./repository-catalog";
import {
  PUBLIC_GITHUB_CONNECTOR_ID,
  loadRepositoryEnvironments,
} from "./repository-connector";
import { useCloud } from "./app-context";
import { DefenseFactoryRequestError, securityClient } from "./client";
import type { DefenseFactoryRequest, DefenseFactoryResponse } from "./contract";
import {
  clearPendingAssessment,
  pendingAssessment,
  pendingPublication,
  savePendingPublication,
  clearPendingPublication,
  savePendingAssessment,
} from "./pending-assessment-request";
import {
  isCanonicalFindingId,
  isFindingMembershipId,
} from "./published-finding";
import type { PrivateImportIdentity } from "./private-import-scope";
import {
  matchesAssessmentSelection,
  isAssessmentActive,
} from "./private-assessment-selection";
import { PrivateAssessmentActions } from "./private-assessment-actions";
import { WorkbenchButton, WorkbenchLink } from "./workbench/controls";
import type { FindingCriticality } from "./workbench/types";

type Report = DefenseFactoryResponse<"imported_findings_get">;
type Target = Extract<
  Report["association"]["targets"][number],
  { type: "repository" }
>;
type Start = DefenseFactoryRequest<"imported_findings_assessments_create">;
type Publish = DefenseFactoryRequest<"imported_findings_assessments_publish">;
type SavedAssessment =
  DefenseFactoryResponse<"imported_findings_assessments_get">;

class SelectionChanged extends Error {}

function needsFreshSelection(error: unknown) {
  return (
    error instanceof SelectionChanged ||
    (error instanceof DefenseFactoryRequestError &&
      ([400, 401, 403, 404, 409, 412, 422].includes(error.status ?? 0) ||
        ["unauthenticated", "permission_denied", "not_found"].includes(
          error.category ?? "",
        )))
  );
}

export function PrivateFindingAssessment({
  scope,
  report,
  observation,
  confirmed,
  reload,
}: {
  scope: PrivateImportIdentity;
  report: Report;
  observation: Report["observation"];
  confirmed?: {
    target: Target;
    repositoryName: string;
    defaultBranch: string;
    contextVersion: string;
  };
  reload: () => void;
}) {
  const cloud = useCloud();
  const canReadAssessment =
    cloud.privateImportedFindingsEnabled === true &&
    !!cloud.identity?.workspaceId;
  const intl = useIntl();
  const cache = useQueryClient();
  const [params, setParams] = useSearchParams();
  const writing = useRef(false);

  const selectionKey = [
    "private-assessment",
    cloud.accountId,
    cloud.identity?.workspaceId,
    cloud.identity?.userId,
    report.id,
    observation.id,
    observation.version,
    report.association.version,
  ];
  const startRequest = pendingAssessment(scope, report.id);
  const matchesPendingSelection =
    !startRequest ||
    (confirmed?.target.repo_id === startRequest.requestBody.target.repo_id &&
      confirmed?.target.repo_connector_id ===
        startRequest.requestBody.target.repo_connector_id);
  const assessmentId = params.get("assessment");
  const publishKey = [...selectionKey, "publish", assessmentId];
  const receiptKey = [...publishKey, "receipt"];
  const lastReceipt =
    cache.getQueryData<
      DefenseFactoryResponse<"imported_findings_assessments_publish">
    >(receiptKey);
  const publishRequest =
    cache.getQueryData<Publish>(publishKey) ??
    (assessmentId
      ? pendingPublication(scope, report.id, assessmentId)
      : undefined);

  const read = useQuery({
    queryKey: [
      ...selectionKey,
      "read",
      assessmentId,
      confirmed?.target.repo_id,
      confirmed?.target.repo_connector_id,
      confirmed?.contextVersion,
    ],
    enabled: canReadAssessment && !!assessmentId,
    queryFn: async () => {
      if (confirmed) {
        const context = await securityClient.request({
          operation: "finding_import_context_get",
        });
        if (context.context_version !== confirmed.contextVersion)
          throw new SelectionChanged();
      }
      const saved = await securityClient.request({
        operation: "imported_findings_assessments_get",
        parameters: {
          path: {
            imported_finding_id: report.id,
            assessment_id: assessmentId!,
          },
        },
      });
      if (
        !matchesAssessmentSelection(
          saved,
          assessmentId!,
          report,
          observation,
          confirmed,
          cache.getQueryData<string>([...selectionKey, "commit", assessmentId]),
        )
      ) {
        throw new SelectionChanged();
      }
      return saved;
    },
    retry: false,
    gcTime: 0,
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
    refetchInterval: ({ state }) =>
      state.status !== "error" &&
      state.data &&
      (isAssessmentActive(state.data.status) ||
        (state.data.publication?.status ?? lastReceipt?.status) === "pending")
        ? 2500
        : false,
  });

  const openRun = (assessment: string) => {
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.set("assessment", assessment);
        next.set("observation", observation.id);
        return next;
      },
      { replace: true },
    );
  };
  const write = useMutation({
    retry: false,
    mutationFn: async (request: Start | Publish) => {
      if (request.operation === "imported_findings_assessments_create") {
        // Do not dispatch if the original request cannot be recovered after reload.
        savePendingAssessment(scope, request);
        const response = await securityClient.request(request);
        if (!response.id) throw new Error("Missing assessment receipt");
        cache.setQueryData(
          [...selectionKey, "commit", response.id],
          request.requestBody.target.commit_sha,
        );
        return response.id;
      }
      savePendingPublication(scope, request);
      cache.setQueryData(publishKey, request);
      const receipt = await securityClient.request(request);
      if (
        receipt.assessment_id !== assessmentId ||
        receipt.request_id !== request.requestBody.request_id ||
        receipt.destination_environment_id !== request.requestBody.destination_environment_id ||
        receipt.severity !== (request.requestBody.severity ?? null) ||
        (receipt.status !== "pending" &&
          receipt.status !== "failed" &&
          (receipt.status !== "published" ||
            !receipt.canonical_finding_id ||
            !isCanonicalFindingId(receipt.canonical_finding_id) ||
            !receipt.membership_id ||
            !isFindingMembershipId(receipt.membership_id)))
      )
        throw new Error("Unconfirmed publication receipt");
      cache.setQueryData(receiptKey, receipt);
      return null;
    },
  });
  const pollingPublication =
    read.isRefetching &&
    (read.data?.publication ?? lastReceipt)?.status === "pending";
  const saved: SavedAssessment | undefined =
    read.isFetchedAfterMount &&
    !read.error &&
    (read.fetchStatus === "idle" || pollingPublication)
      ? read.data
      : undefined;
  const savedTarget = confirmed ? undefined : saved?.target;
  const repositoryLabel = useQuery({
    queryKey: [
      ...selectionKey,
      "repository-name",
      savedTarget?.repo_id,
      savedTarget?.repo_connector_id,
    ],
    enabled: canReadAssessment && !!savedTarget,
    queryFn: () =>
      resolveRepositorySelection(
        securityClient,
        {
          id: savedTarget!.repo_id,
          connectorId: savedTarget!.repo_connector_id,
          name: null,
          url: null,
        },
        [],
      ),
    retry: false,
    gcTime: 0,
    refetchOnMount: "always",
  });
  const result =
    saved?.status === "completed" ? saved.assessment ?? undefined : undefined;
  const receipt = saved?.publication ?? lastReceipt;
  const publication =
    saved &&
    receipt?.assessment_id === saved.id &&
    receipt.status === "published" &&
    receipt.canonical_finding_id &&
    isCanonicalFindingId(receipt.canonical_finding_id) &&
    receipt.membership_id &&
    isFindingMembershipId(receipt.membership_id)
      ? {
          canonicalId: receipt.canonical_finding_id,
          membershipId: receipt.membership_id,
        }
      : undefined;
  const canonicalId = publication?.canonicalId;
  const publicationEnabled =
    canReadAssessment && cloud.privateFindingPublicationEnabled === true;
  const failedPublication = receipt?.status === "failed" ? receipt : undefined;
  const canAssess =
    canReadAssessment &&
    cloud.privateFindingAssessmentsEnabled === true &&
    !!confirmed;
  const canPublish =
    publicationEnabled &&
    result?.disposition === "reportable" &&
    (!receipt || (receipt.assessment_id === assessmentId && failedPublication?.retryable === true));

  const destinationTarget =
    canPublish && !receipt && !publishRequest ? saved?.target : undefined;
  const destinationQuery = useQuery({
    queryKey: [
      ...publishKey, "destinations", destinationTarget?.repo_id, destinationTarget?.repo_connector_id,
    ],
    enabled: !!destinationTarget,
    queryFn: () => loadRepositoryEnvironments(
      securityClient, destinationTarget!.repo_id, destinationTarget!.repo_connector_id,
    ),
    retry: false,
    staleTime: 0,
    gcTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
  });
  const destinations =
    destinationTarget && destinationQuery.isFetchedAfterMount &&
    destinationQuery.isSuccess && !destinationQuery.isFetching
      ? destinationQuery.data
      : undefined;

  // Only the persisted publication identity can be replayed, including after reload.
  const replayable =
    receipt?.assessment_id === assessmentId &&
    receipt?.request_id &&
    assessmentId &&
    receipt.destination_environment_id &&
    receipt.severity !== undefined
      ? {
          operation: "imported_findings_assessments_publish" as const,
          parameters: {
            path: {
              imported_finding_id: report.id,
              assessment_id: assessmentId,
            },
          },
          requestBody: {
            request_id: receipt.request_id,
            destination_environment_id: receipt.destination_environment_id,
            ...(receipt.severity == null ? {} : { severity: receipt.severity }),
          },
        }
      : undefined;
  const canRepeat =
    publicationEnabled &&
    result?.disposition === "reportable" &&
    !!canonicalId &&
    !!replayable;
  const send = (request: Start | Publish) => {
    if (
      writing.current ||
      (request.operation === "imported_findings_assessments_create" &&
        (!canAssess || !matchesPendingSelection)) ||
      (request.operation === "imported_findings_assessments_publish" &&
        !canPublish &&
        !(canRepeat && request === replayable))
    )
      return;
    writing.current = true;
    write.mutate(request, {
      // Observer callbacks only affect the detail that initiated the action.
      onSuccess: (id) => {
        if (
          id &&
          request.operation === "imported_findings_assessments_create"
        ) {
          openRun(id);
          clearPendingAssessment(scope, request);
        } else void read.refetch();
      },
      onError: async (error) => {
        if (request.operation !== "imported_findings_assessments_publish") return;
        const owner = await read.refetch();
        if (
          error instanceof DefenseFactoryRequestError &&
          error.status === 404 &&
          owner.isSuccess &&
          owner.data.publication === null &&
          !cache.getQueryData(receiptKey) &&
          cache.getQueryData<Publish>(publishKey)?.requestBody.request_id ===
            request.requestBody.request_id
        ) {
          clearPendingPublication(scope, request);
          cache.removeQueries({ queryKey: publishKey, exact: true });
          write.reset();
        }
      },
      onSettled: () => {
        writing.current = false;
      },
    });
  };
  const assess = (commit: string) => {
    if (
      !canAssess ||
      !confirmed ||
      assessmentId ||
      startRequest ||
      !/^[0-9a-f]{40}$/.test(commit)
    )
      return;
    send({
      operation: "imported_findings_assessments_create",
      parameters: { path: { imported_finding_id: report.id } },
      requestBody: {
        request_id: crypto.randomUUID(),
        context_version: confirmed.contextVersion,
        observation_id: observation.id,
        observation_version: observation.version,
        association_version: report.association.version,
        target: {
          repo_id: confirmed.target.repo_id,
          repo_connector_id: confirmed.target.repo_connector_id,
          commit_sha: commit,
        },
      },
    });
  };
  const share = (severity: FindingCriticality, destinationId: string) => {
    if (!assessmentId || !canPublish || publishRequest || receipt ||
        !destinations?.some((item) => item.id === destinationId))
      return;
    send({
      operation: "imported_findings_assessments_publish",
      parameters: {
        path: { imported_finding_id: report.id, assessment_id: assessmentId },
      },
      requestBody: {
        request_id: crypto.randomUUID(),
        destination_environment_id: destinationId,
        ...(observation.evidence.severity == null ? { severity } : {}),
      },
    });
  };
  const leaveRun = () => {
    if (startRequest) clearPendingAssessment(scope, startRequest);
    if (publishRequest) clearPendingPublication(scope, publishRequest);
    cache.removeQueries({ queryKey: publishKey });
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.delete("assessment");
        return next;
      },
      { replace: true },
    );
    reload();
  };
  const original = startRequest?.requestBody;
  if (!canReadAssessment || (!assessmentId && !canAssess)) {
    return (
      <p role="status">
        <FormattedMessage
          id="defenseFactory.privateAssessment.unavailable"
          defaultMessage="Assessment is unavailable until repository access is confirmed."
          description="Assessment cannot start or replay before its signed capability and authorized target are available."
        />
      </p>
    );
  }
  if (!assessmentId && original && original.observation_id !== observation.id) {
    const originalSearch = new URLSearchParams(params);
    originalSearch.set("observation", original.observation_id);
    return (
      <p role="status">
        <WorkbenchLink to={{ search: originalSearch.toString() }}>
          <FormattedMessage
            id="defenseFactory.privateAssessment.reopenOriginal"
            defaultMessage="Open the original evidence to recover your assessment"
            description="Navigate to the observation named in the recoverable request."
          />
        </WorkbenchLink>
      </p>
    );
  }
  if (!assessmentId && original && !matchesPendingSelection) {
    return (
      <p role="alert">
        <FormattedMessage
          id="defenseFactory.privateAssessment.recoverOriginalTarget"
          defaultMessage="An assessment request is pending for repository {repository}. Select that repository to retry the original request."
          description="A saved request must not be replayed for a different repository or connector."
          values={{
            repository: original.target.repo_id,
          }}
        />
      </p>
    );
  }
  // Replay always sends the saved body. The API rechecks current access and versions,
  // and an accepted run still has to match the selection returned by the owner read.
  if (needsFreshSelection(read.error ?? (assessmentId ? null : write.error))) {
    return (
      <p role="alert">
        <FormattedMessage
          id="defenseFactory.privateAssessment.stale"
          defaultMessage="Access or the selected evidence changed. Reload the finding before continuing."
          description="Discard stale action controls and require a fresh authorized selection."
        />{" "}
        <WorkbenchButton onClick={leaveRun}>
          <FormattedMessage
            id="defenseFactory.privateAssessment.reload"
            defaultMessage="Reload finding"
            description="Reload the private finding and its authorized target."
          />
        </WorkbenchButton>
      </p>
    );
  }
  if (assessmentId && !saved) {
    return read.error ? (
      <div role="alert">
        <FormattedMessage
          id="defenseFactory.privateAssessment.readError"
          defaultMessage="Couldn’t read the assessment."
          description="Owner-only assessment read failed."
        />{" "}
        <WorkbenchButton onClick={() => void read.refetch()}>
          <FormattedMessage
            id="defenseFactory.privateAssessment.retryRead"
            defaultMessage="Retry assessment read"
            description="Retry the authorized read without starting another assessment."
          />
        </WorkbenchButton>
      </div>
    ) : (
      <p role="status">
        <FormattedMessage
          id="defenseFactory.privateAssessment.loading"
          defaultMessage="Checking your assessment…"
          description="Checking current access and reading the saved execution."
        />
      </p>
    );
  }
  if (
    saved &&
    (saved.status === "failed" ||
      saved.status === "canceled" ||
      (saved.status === "completed" && !result))
  ) {
    return (
      <p role="status">
        <FormattedMessage
          id="defenseFactory.privateAssessment.incomplete"
          defaultMessage="This assessment ended without a validated result."
          description="Failed, cancelled or incomplete assessment."
        />{" "}
        <WorkbenchButton onClick={leaveRun}>
          <FormattedMessage
            id="defenseFactory.privateAssessment.review"
            defaultMessage="Review repository selection"
            description="Review the evidence and target before a new assessment."
          />
        </WorkbenchButton>
      </p>
    );
  }
  const pending = write.isPending
    ? assessmentId
      ? "publishing"
      : "starting"
    : receipt?.status === "pending"
    ? "publishing"
    : saved && isAssessmentActive(saved.status)
    ? saved.status
    : undefined;
  // The owner read is authoritative after a reload or another device's publication attempt.
  const conflict = write.error instanceof DefenseFactoryRequestError && write.error.status === 409;
  const retryPublication = receipt ? replayable : conflict ? undefined : publishRequest;
  const retryRequest = pending
    ? undefined
    : assessmentId
    ? canPublish
      ? retryPublication
      : undefined
    : startRequest;
  const repositoryName =
    confirmed?.repositoryName ??
    (savedTarget &&
    repositoryLabel.isFetchedAfterMount &&
    !repositoryLabel.isFetching &&
    !repositoryLabel.error
      ? (repositoryLabel.data?.name ?? undefined)
      : undefined);
  let setupSearch: URLSearchParams | undefined;
  if (
    result?.disposition === "deferred" &&
    saved &&
    repositoryName &&
    cloud.privateFindingTargetEditsEnabled === true &&
    getDiscoveryConnectorIds(cloud).some(
      (id) =>
        (id ?? PUBLIC_GITHUB_CONNECTOR_ID) === saved.target.repo_connector_id,
    )
  ) {
    setupSearch = new URLSearchParams(params);
    setupSearch.delete("assessment");
    setupSearch.set("observation", observation.id);
  }
  return (
    <PrivateAssessmentActions
      key={JSON.stringify(publishKey)}
      destinations={destinations}
      repositoryName={repositoryName}
      deferredSetupSearch={setupSearch?.toString()}
      repositoryId={saved?.target.repo_id ?? original?.target.repo_id}
      repository={confirmed && !assessmentId && !startRequest ? {
        scopeKey: JSON.stringify([
          ...selectionKey, confirmed.target.repo_id, confirmed.target.repo_connector_id,
          confirmed.contextVersion,
        ]),
        repo_id: confirmed.target.repo_id,
        connector_id: confirmed.target.repo_connector_id,
        defaultBranch: confirmed.defaultBranch,
        reportedRevision: observation.evidence.code_revision ?? null,
      } : undefined}
      reportedSeverity={observation.evidence.severity ?? null}
      initialCommit={
        saved?.target.commit_sha ??
        startRequest?.requestBody.target.commit_sha ??
        ""
      }
      result={
        result && {
          disposition: result.disposition,
          rationale: result.rationale,
          commitSha: saved!.target.commit_sha,
        }
      }
      publication={publication}
      repeatPublication={
        canRepeat && replayable ? () => send(replayable) : undefined
      }
      pending={pending}
      assess={assess}
      publish={share}
      publicationEnabled={
        publicationEnabled && (!failedPublication || !!retryRequest)
      }
      error={
        retryRequest
          ? {
              message: intl.formatMessage({
                id: "defenseFactory.privateAssessment.uncertain",
                defaultMessage:
                  "The request couldn’t be confirmed. Retry to check it using the same request.",
                description:
                  "A lost mutation response can be replayed safely without changing the intended action.",
              }),
              retryLabel: intl.formatMessage(
                {
                  id: "defenseFactory.privateAssessment.retryAction",
                  defaultMessage:
                    "Retry {action, select, publish {publication} other {assessment}}",
                  description: "Replay the original action verbatim.",
                },
                { action: assessmentId ? "publish" : "start" },
              ),
              retry: () => send(retryRequest),
            }
          : assessmentId && !publication && !pending && (receipt || conflict)
          ? {
              message: intl.formatMessage({
                id: "defenseFactory.privateAssessment.publicationFailed",
                defaultMessage:
                  "Publication didn’t complete. Check the current assessment and workspace access.",
                description:
                  "Definitive publication failure with no replayable request.",
              }),
              retryLabel: intl.formatMessage({
                id: "defenseFactory.privateAssessment.refreshPublication",
                defaultMessage: "Refresh publication status",
                description:
                  "Read the latest publication status without starting a new publication.",
              }),
              retry: () => void read.refetch(),
            }
          : destinationTarget && destinationQuery.isError
          ? {
              message: intl.formatMessage({
                id: "defenseFactory.privateAssessment.destinationError",
                defaultMessage: "Couldn’t load publication destinations for this repository.",
                description: "The signed environment lookup failed.",
              }),
              retryLabel: intl.formatMessage({
                id: "defenseFactory.privateAssessment.retryDestinations",
                defaultMessage: "Reload destinations",
                description: "Read the available destinations again.",
              }),
              retry: () => void destinationQuery.refetch(),
            }
          : write.isError && !publication && (!assessmentId || !publishRequest)
          ? {
              message: intl.formatMessage({
                id: "defenseFactory.privateAssessment.storageFailed",
                defaultMessage:
                  "The request couldn't be saved for recovery. Enable session storage and try again.",
                description:
                  "The action was not dispatched because storage failed.",
              }),
              retryLabel: intl.formatMessage({
                id: "defenseFactory.privateAssessment.reviewSelection",
                defaultMessage: "Review selection",
                description:
                  "Return to repository confirmation after a local storage failure.",
              }),
              retry: leaveRun,
            }
          : undefined
      }
    />
  );
}
