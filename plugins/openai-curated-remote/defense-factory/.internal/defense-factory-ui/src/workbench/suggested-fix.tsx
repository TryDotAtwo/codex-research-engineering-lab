import { CheckCircle } from "@oai/ds/icons/check-circle";
import { QuestionMarkCircle } from "@oai/ds/icons/question-mark-circle";
import { XCircle } from "@oai/ds/icons/x-circle";
import { Badge } from "@oai/ds/ui/badge";
import { LoadingIndicator } from "@oai/ds/ui/indicator";
import {
  focusManager,
  queryOptions,
  skipToken,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react";
import {
  FormattedMessage,
  defineMessages,
  useIntl,
  type MessageDescriptor,
} from "react-intl";

import { useCloud } from "../app-context";
import { canonicalFindingKeys } from "../canonical-findings";
import {
  canStartConversation,
  DefenseFactoryRequestError,
  securityClient,
} from "../client";
import type {
  DefenseFactoryRequest,
  DefenseFactoryResponse,
} from "../contract";
import { AppLink } from "../link";
import { RepositoryAccessLink } from "../repository-access";
import { scanQueryIdentityKey } from "../scan-list-queries";
import { DateTime, Report, repositoryLabel } from "../ui";
import { useRepresentativeFinding } from "../use-canonical-finding-sources";
import { WorkbenchBreadcrumbs } from "./breadcrumbs";
import { WorkbenchBadge, WorkbenchButton } from "./controls";
import {
  findingBadgeClassName,
  type FindingBadgeDensity,
} from "./finding-badges";
import { FindingMetadataRow, FindingSkeleton } from "./finding-detail-layout";
import {
  FIX_POLL_MS,
  fixDetailProgress,
  fixMessages,
  fixReviewStatus,
  fixReviewTitle,
  fixStatuses,
  fixSummaryHeadline,
  hasConfirmedVerification,
  pending,
  type FixProgress,
  type FixStatus,
} from "./fix-progress";
import { canPublishFix, createFixPr } from "./fix-publication";
import { reviewStatusLabels, FixToolbar } from "./fix-toolbar";
import { WorkbenchIcon } from "./icons";
import { WorkbenchState } from "./layout";
import { fixActionLabels, fixErrorMessages, STATUS_MESSAGES } from "./messages";
import { PatchDiff } from "./patch-diff";
import { initialFindingFixKey, prepareFindingFix } from "./bulk-finding-fixes";

import "./suggested-fix.css";

export { fixDetailProgress, fixReviewStatus, fixStatuses, fixSummaryHeadline };

type Remediation = DefenseFactoryResponse<"finding_patches_get">;
type Patch = NonNullable<Remediation["latest_patch"]>;
type Action = "prepare" | "pr";
type Attempt = {
  action: Action;
  patchId: string | null;
  chatWorkspaceId?: string;
  key: string;
  regenerateAfterUnconfirmedRequest: boolean;
};
type ReviewRequest = {
  patchId: string;
  requestBody: DefenseFactoryRequest<"finding_patches_set_status">["requestBody"];
};

const messages = defineMessages({
  fixStatus: {
    id: "codex.security.fix.status",
    defaultMessage: "Fix status",
    description: "Status of a proposed fix.",
  },
  savingReviewStatus: {
    id: "codex.security.fix.saving_review_status",
    defaultMessage: "Saving as {status}…",
    description: "Status badge while saving the selected fix review status.",
  },
  reopening: {
    id: "codex.security.fix.reopening",
    defaultMessage: "Reopening…",
    description: "Status badge while removing a fix's review decision.",
  },
  repository: {
    id: "codex.security.fix.repository",
    defaultMessage: "Repository",
    description: "Repository containing the fix.",
  },
  summary: {
    id: "codex.security.fix.summary",
    defaultMessage: "Summary",
    description: "Explanation of the saved fix.",
  },
  staticChecks: {
    id: "codex.security.fix.static_checks",
    defaultMessage: "Static Verification Checks",
    description: "Source checks reported by the hosted patch generator.",
  },
  previousVerification: {
    id: "codex.security.fix.previous_verification",
    defaultMessage: "Previous verification",
    description: "Heading for verification evidence saved on this fix.",
  },
  stillVulnerable: {
    id: "codex.security.fix.still_vulnerable",
    defaultMessage: "Still vulnerable",
    description: "A previous verifier found that the vulnerability remained.",
  },
  checkNotRun: {
    id: "codex.security.fix.check_not_run",
    defaultMessage: "Not run",
    description: "A historical verification check was not run.",
  },
  staticCheckCount: {
    id: "codex.security.fix.static_check_count",
    defaultMessage: "{count, plural, one {# check} other {# checks}}",
    description: "Number of static checks reported for this patch.",
  },
  checkPassed: {
    id: "codex.security.fix.static_check_passed",
    defaultMessage: "Passed",
    description:
      "The patch generator found evidence that the static check passed.",
  },
  checkFailed: {
    id: "codex.security.fix.static_check_failed",
    defaultMessage: "Failed",
    description: "The patch generator found that the static check failed.",
  },
  checkInconclusive: {
    id: "codex.security.fix.static_check_inconclusive",
    defaultMessage: "Inconclusive",
    description:
      "The available source did not establish a result for this check.",
  },
  empty: {
    id: "codex.security.fix.empty",
    defaultMessage:
      "Codex can propose changes for this finding. Review the patch and create a draft pull request when you’re ready.",
    description: "Explain the on-demand fix workflow before a fix exists.",
  },
  disabled: {
    id: "codex.security.fix.disabled",
    defaultMessage: "Fix preparation is unavailable for this finding.",
    description: "Fallback when the backend has disabled remediation.",
  },
  changes: {
    id: "codex.security.fix.changes",
    defaultMessage: "Proposed changes",
    description: "Heading for the immutable suggested fix diff.",
  },
});

// Filter choices use the same labels and classification as the list badges.
export const fixStatusMessages = {
  proposed: fixMessages.proposed,
  queued: fixMessages.queued,
  running: fixMessages.running,
  pr_created: fixMessages.prCreated,
  already_fixed: fixMessages.alreadyFixed,
  failed: fixMessages.failed,
  closed: reviewStatusLabels.closed,
  wontfix: reviewStatusLabels.wontfix,
};

export type FixStatusFilter = keyof typeof fixStatusMessages | "pr_merged";
export const proposedFixStatuses = ["proposed", "pr_created"] as const;

const staticCheckStatus = {
  passed: {
    Icon: CheckCircle,
    label: messages.checkPassed,
    variant: "success",
  },
  failed: { Icon: XCircle, label: messages.checkFailed, variant: "danger" },
  inconclusive: {
    Icon: QuestionMarkCircle,
    label: messages.checkInconclusive,
    variant: "warning",
  },
} as const;

const verificationOutcomes = {
  fixed: { label: STATUS_MESSAGES.fixed, variant: "success" },
  still_vulnerable: { label: messages.stillVulnerable, variant: "danger" },
  inconclusive: { label: messages.checkInconclusive, variant: "warning" },
} as const;

function FixVerificationOutcomeBadge({
  outcome,
}: {
  outcome: keyof typeof verificationOutcomes;
}) {
  const intl = useIntl();
  const { label, variant } = verificationOutcomes[outcome];
  return (
    <WorkbenchBadge variant={variant}>
      {intl.formatMessage(label)}
    </WorkbenchBadge>
  );
}

export function FindingFixVerification({
  remediation: { available, query },
}: {
  remediation: ReturnType<typeof useFindingRemediation>;
}) {
  const verification = query.data?.latest_patch?.latest_verification;
  if (
    !available ||
    !query.isFetchedAfterMount ||
    query.error ||
    verification?.status !== "completed" ||
    !verification.outcome ||
    !Object.hasOwn(verificationOutcomes, verification.outcome)
  )
    return null;
  return (
    <FindingMetadataRow
      label={
        <FormattedMessage
          id="defenseFactory.canonical.fixVerification"
          defaultMessage="Fix verification"
          description="Saved verification result for the latest fix proposed for this finding."
        />
      }
    >
      <FixVerificationOutcomeBadge outcome={verification.outcome} />
    </FindingMetadataRow>
  );
}

function PreviousVerification({
  verification,
}: {
  verification: NonNullable<Patch["latest_verification"]>;
}) {
  const intl = useIntl();
  const headingId = useId();
  const { outcome } = verification;
  if (outcome !== "still_vulnerable" && outcome !== "inconclusive") return null;
  return (
    <section
      className="df-fix-summary df-fix-previous-verification"
      aria-labelledby={headingId}
    >
      <div className="df-fix-section-heading">
        <h2 id={headingId}>
          {intl.formatMessage(messages.previousVerification)}
        </h2>
        <FixVerificationOutcomeBadge outcome={outcome} />
      </div>
      {verification.evidence ? <Report>{verification.evidence}</Report> : null}
      {verification.checks?.map((check, index) => (
        <div key={index}>
          <strong>{check.name}</strong>
          {" · "}
          {intl.formatMessage(
            check.status === "not_run"
              ? messages.checkNotRun
              : staticCheckStatus[check.status].label,
          )}
          <Report>{check.evidence}</Report>
        </div>
      ))}
    </section>
  );
}

function StaticChecks({
  checks,
}: {
  checks: NonNullable<Patch["static_checks"]>;
}) {
  const intl = useIntl();
  const headingId = useId();
  return (
    <section className="df-fix-static-checks" aria-labelledby={headingId}>
      <div className="df-fix-section-heading">
        <h2 id={headingId}>{intl.formatMessage(messages.staticChecks)}</h2>
        <span>
          {intl.formatMessage(messages.staticCheckCount, {
            count: checks.length,
          })}
        </span>
      </div>
      {checks.length > 0 && (
        <ul role="list">
          {checks.map((check, index) => {
            const { Icon, label, variant } = staticCheckStatus[check.status];
            return (
              <li key={index}>
                <WorkbenchBadge
                  className="df-finding-badge df-finding-badge-compact"
                  variant={variant}
                >
                  <Icon aria-hidden="true" width={14} height={14} />
                  {intl.formatMessage(label)}
                </WorkbenchBadge>
                <div>
                  <h3>{check.title}</h3>
                  <p>{check.description}</p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export function fixRefreshInterval(fixes: readonly FixProgress[]) {
  return fixes.some(
    (fix) =>
      pending(fix.generation_status ?? fix.status) ||
      pending(fix.pull_request_status),
  )
    ? FIX_POLL_MS
    : false;
}

export function matchesFixStatuses(
  fix: FixProgress,
  statuses: readonly FixStatusFilter[],
) {
  const { message } = fixReviewStatus(fix);
  return statuses.some(
    (status) => status !== "pr_merged" && fixStatusMessages[status] === message,
  );
}

export function isReviewableFix(fix: FixProgress) {
  const { message } = fixReviewStatus(fix);
  return (
    message === fixMessages.prCreated ||
    (message === fixMessages.proposed &&
      (fix.pull_request_status == null || fix.pull_request_status === "failed"))
  );
}

export function FixStatusBadge({
  status,
  density = "default",
  hideSpinner,
  savingStatus,
  activityMessage,
}: {
  status: FixStatus;
  density?: FindingBadgeDensity;
  hideSpinner?: boolean;
  savingStatus?: ReviewRequest["requestBody"]["status"];
  activityMessage?: MessageDescriptor;
}) {
  const intl = useIntl();
  const savingLabel =
    savingStatus === "reopen"
      ? intl.formatMessage(messages.reopening)
      : savingStatus &&
        intl.formatMessage(messages.savingReviewStatus, {
          status: intl.formatMessage(reviewStatusLabels[savingStatus]),
        });
  return (
    <span role="status">
      <Badge
        color={savingStatus ? "info" : status.color}
        className={`${findingBadgeClassName(density)} df-fix-status-badge`}
      >
        {savingStatus || (status.activity && !hideSpinner) ? (
          <LoadingIndicator aria-hidden="true" />
        ) : null}
        {savingLabel ?? intl.formatMessage(status.message)}
        {activityMessage && <> · {intl.formatMessage(activityMessage)}</>}
      </Badge>
    </span>
  );
}

type FixReviewProps = {
  canonicalFindingId: string;
  finding?: DefenseFactoryResponse<"canonical_findings_get">;
  children?: ReactNode;
  startPreparation?: boolean;
};

export function FixReviewToolbar({
  title,
  titleLoading = false,
  ...actions
}: {
  title?: string | null;
  titleLoading?: boolean;
} & Omit<ComponentProps<typeof FixToolbar>, "compact">) {
  const intl = useIntl();
  const headerRef = useRef<HTMLElement>(null);
  const [compact, setCompact] = useState(false);
  useLayoutEffect(() => {
    const header = headerRef.current!;
    const measure = () => setCompact(header.clientWidth <= 480);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(header);
    return () => observer.disconnect();
  }, []);
  const pageTitle = fixReviewTitle(intl, title);
  const fixesLabel = intl.formatMessage({
    id: "codex.security.fixes.title",
    defaultMessage: "Fixes",
    description: "Title of the Security fixes page.",
  });
  return (
    <header
      ref={headerRef}
      className="df-fix-page-header"
      data-compact={compact || undefined}
    >
      <WorkbenchBreadcrumbs
        items={[
          {
            label: compact ? (
              <>
                <WorkbenchIcon name="back" />
                {fixesLabel}
              </>
            ) : (
              fixesLabel
            ),
            to: "/fixes",
          },
          {
            title: titleLoading ? undefined : pageTitle,
            label: titleLoading ? (
              <>
                <FindingSkeleton className="h-3 w-48 rounded-xs" />
                <span className="sr-only">
                  <FormattedMessage
                    id="defenseFactory.plugin.loading"
                    defaultMessage="Loading…"
                    description="Security data is loading"
                  />
                </span>
              </>
            ) : (
              pageTitle
            ),
          },
        ]}
      />
      <FixToolbar {...actions} compact={compact} />
    </header>
  );
}

function findingRemediationKey(
  cloud: ReturnType<typeof useCloud>,
  findingId: string | null | undefined,
) {
  return [
    "finding-remediation",
    cloud.accountId,
    cloud.identity?.userId,
    findingId,
    ...(cloud.findingChatEnabled ? [cloud.identity?.workspaceId] : []),
  ];
}

export function FixReview({ canonicalFindingId, ...props }: FixReviewProps) {
  const cloud = useCloud();
  if (!cloud.remediationEnabled) return null;
  return (
    <FixReviewContent
      key={JSON.stringify(findingRemediationKey(cloud, canonicalFindingId))}
      canonicalFindingId={canonicalFindingId}
      {...props}
    />
  );
}

function findingFixState(data: Remediation) {
  const patch = data.latest_patch;
  if (!patch) return { stage: "unrequested" } as const;
  if (
    data.pull_request_merged ||
    patch.status === "closed" ||
    patch.status === "wontfix"
  )
    return { stage: "result" } as const;
  const generation = patch.generation_status ?? patch.status;
  if (pending(generation)) return { stage: "preparing" } as const;
  if (
    generation === "ready" &&
    patch.status === "ready" &&
    (patch.outcome == null || patch.outcome === "verified") &&
    patch.diff?.trim()
  ) {
    return {
      stage: "ready",
      diff: patch.diff,
      summary: fixSummaryHeadline(patch.summary),
    } as const;
  }
  return { stage: "result" } as const;
}

export function findingRemediationQuery(
  cloud: ReturnType<typeof useCloud>,
  canonicalFindingId: string | null | undefined,
  view: "status" | "detail" = "status",
) {
  return queryOptions({
    queryKey: [...findingRemediationKey(cloud, canonicalFindingId), view],
    queryFn:
      cloud.remediationEnabled && canonicalFindingId
        ? () =>
            securityClient.request({
              operation: "finding_patches_get",
              parameters: {
                path: { finding_id: canonicalFindingId },
                ...(view === "status" ? { query: { status_only: true } } : {}),
              },
            })
        : skipToken,
    refetchOnMount: "always",
    retry: false,
  });
}

function remediationPollingInterval(
  data: Remediation | undefined,
  watchForFirstFix = false,
) {
  const patch = data?.latest_patch;
  if (
    hasConfirmedVerification(data) ||
    (watchForFirstFix && data?.enabled && !patch)
  ) {
    return FIX_POLL_MS;
  }
  return patch ? fixRefreshInterval([patch]) : false;
}

export function useFindingRemediation(
  canonicalFindingId: string | null | undefined,
  {
    view = "status",
    watchForFirstFix = false,
    enabled = true,
  }: {
    view?: "status" | "detail";
    watchForFirstFix?: boolean;
    enabled?: boolean;
  } = {},
) {
  const cloud = useCloud();
  const options = findingRemediationQuery(cloud, canonicalFindingId, view);
  const queryKey = options.queryKey;
  const query = useQuery({
    ...options,
    enabled,
    refetchInterval: ({ state }) =>
      state.error
        ? false
        : remediationPollingInterval(state.data, watchForFirstFix),
  });
  const available = Boolean(
    cloud.remediationEnabled &&
    (query.data?.enabled || query.data?.latest_patch),
  );
  // Only present a generation state confirmed for this finding and viewer.
  const state =
    available &&
    query.isSuccess &&
    query.isFetchedAfterMount &&
    query.data.canonical_finding_id === canonicalFindingId
      ? findingFixState(query.data)
      : undefined;
  return { queryKey, query, available, state };
}

function generationChanged(before: Remediation, after: Remediation) {
  const previous = before.latest_patch;
  const latest = after.latest_patch;
  if (!latest) return false;
  if (
    latest.revision_number != null &&
    previous?.revision_number != null &&
    latest.revision_number !== previous.revision_number
  ) {
    return latest.revision_number > previous.revision_number;
  }
  return (
    latest.id !== previous?.id ||
    (latest.generation_status ?? latest.status) !==
      (previous?.generation_status ?? previous?.status)
  );
}

function Unavailable() {
  return (
    <FormattedMessage
      id="codex.security.fix.unavailable_value"
      defaultMessage="Not available"
      description="This snapshot has no recorded value for this property."
    />
  );
}

function FixReviewContent({
  canonicalFindingId,
  finding,
  children,
  startPreparation = false,
}: FixReviewProps) {
  const intl = useIntl();
  const cloud = useCloud();
  const title = finding?.title;
  const headingId = useId();
  const cache = useQueryClient();
  const attempt = useRef<Attempt | null>(null);
  const preparationStarted = useRef(false);
  const { queryKey, query, state } = useFindingRemediation(canonicalFindingId, {
    view: "detail",
  });
  useQuery({
    queryKey: [...queryKey, "idle-status"],
    enabled: state !== undefined && !remediationPollingInterval(query.data),
    initialData: null,
    notifyOnChangeProps: [],
    staleTime: Infinity,
    refetchInterval: 10_000,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: false,
    queryFn: async ({ signal }) => {
      const before = cache.getQueryData<Remediation>(queryKey);
      if (!before || !focusManager.isFocused()) return null;
      const status = await securityClient.request({
        operation: "finding_patches_get",
        parameters: {
          path: { finding_id: canonicalFindingId },
          query: { status_only: true },
        },
      });
      // A change of finding, viewer or revision can make an in-flight report obsolete.
      if (
        !signal.aborted &&
        focusManager.isFocused() &&
        before === cache.getQueryData(queryKey) &&
        status.canonical_finding_id === canonicalFindingId &&
        generationChanged(before, status)
      ) {
        await cache.refetchQueries(
          { queryKey, exact: true, type: "active" },
          { cancelRefetch: false },
        );
      }
      return null;
    },
  });
  const chatWorkspaceId = cloud.findingChatEnabled
    ? cloud.identity?.workspaceId
    : undefined;
  // Apply writes in click order while keeping generation/publication retries independent of review.
  const scope = { id: JSON.stringify(queryKey) };
  const refreshFixes = () => {
    void cache.invalidateQueries({
      queryKey: ["fixes", ...scanQueryIdentityKey(cloud)],
    });
  };
  // Mutation responses can omit the display name returned by the detail read.
  function saveResponse(data: Remediation) {
    cache.setQueryData<Remediation>(queryKey, (previous) =>
      data.repo_full_name === undefined && previous?.repo_full_name
        ? { ...data, repo_full_name: previous.repo_full_name }
        : data,
    );
  }
  const saveReview = useMutation({
    scope,
    mutationFn: ({ patchId, requestBody }: ReviewRequest) =>
      securityClient.request({
        operation: "finding_patches_set_status",
        parameters: {
          path: { finding_id: canonicalFindingId, patch_id: patchId },
        },
        requestBody,
      }),
    onMutate: () => cache.cancelQueries({ queryKey }),
    onSuccess: (data) => {
      saveResponse(data);
      // Review writes omit the detail-only recovery decision for an earlier failed request.
      if (mutation.isError) return query.refetch();
    },
    onError: () => query.refetch(),
    onSettled: refreshFixes,
  });
  const mutation = useMutation({
    scope,
    onMutate: async () => {
      const previous = query.data?.latest_patch;
      await cache.cancelQueries({ queryKey });
      return previous?.pull_request_status === "failed"
        ? { publicationError: previous.pull_request_error }
        : undefined;
    },
    mutationFn: async (request: Attempt) => {
      if (request.action === "prepare")
        return prepareFindingFix(
          canonicalFindingId,
          request.key,
          request.patchId,
          request.regenerateAfterUnconfirmedRequest,
        );
      if (!request.patchId) throw new Error("A patch is required");
      return createFixPr(
        canonicalFindingId,
        request.patchId,
        request.chatWorkspaceId,
      );
    },
    onSuccess: (data) => {
      saveResponse(data);
      attempt.current = null;
    },
    // Reconcile a concurrent patch revision or a request that was accepted but
    // whose response was lost. A retry still uses the original request key.
    onError: (_error, request) => {
      // Retry request keeps its body. Another explicit recovery gets a new key.
      if (
        request.action === "prepare" &&
        request.regenerateAfterUnconfirmedRequest
      )
        attempt.current = null;
      return query.refetch();
    },
    onSettled: (_data, _error, request) => {
      refreshFixes();
      if (request.action === "prepare") {
        void cache.invalidateQueries({ queryKey: canonicalFindingKeys.all });
      }
    },
  });
  const data = query.data;
  const patch = data?.latest_patch;
  const requestingFix =
    (mutation.isPending && mutation.variables.action === "prepare") ||
    Boolean(startPreparation && mutation.isIdle && data?.enabled && !patch);
  const { status, markedStatus, generationStatus, hasChanges } = fixDetailProgress(data, {
    requestingFix,
    requestingPr:
      mutation.isPending &&
      mutation.variables.action === "pr" &&
      mutation.variables.patchId === patch?.id,
    preparationFailed: mutation.isError && mutation.variables.action === "prepare",
  });
  const generating = status.activity === "generating";
  const creatingPr = status.activity === "publishing";
  const busy =
    mutation.isPending || saveReview.isPending || Boolean(status.activity);
  const hasReadyDiff = hasChanges && generationStatus === "ready";
  const hasCurrentData = query.isSuccess && query.isFetchedAfterMount;
  const savingStatus =
    saveReview.isPending && saveReview.variables.patchId === patch?.id
      ? saveReview.variables.requestBody.status
      : undefined;
  const displayedReviewStatus =
    hasCurrentData && !requestingFix && !savingStatus ? markedStatus : null;
  const { observation } = useRepresentativeFinding(finding, {
    enabled: hasCurrentData && !data?.repo_full_name,
  });
  const repositoryName =
    data?.repo_full_name ??
    (observation ? repositoryLabel(observation.repo_url) : finding?.repo_id);
  const writable = hasCurrentData && query.data.enabled;
  const canCreatePr =
    writable &&
    (!cloud.findingChatEnabled || Boolean(chatWorkspaceId)) &&
    !busy &&
    hasReadyDiff &&
    canPublishFix(patch);
  const incompleteChecks = patch?.error === "incomplete_static_checks";
  const interruptedPreparation =
    !generating &&
    (hasChanges || data?.generation_completed === true) &&
    (Boolean(patch?.error && !incompleteChecks) ||
      (data?.generation_completed !== true &&
        (generationStatus === "failed" || generationStatus === "cancelled")));
  const successfulProposal =
    patch &&
    status.message === fixMessages.proposed &&
    (patch.outcome == null || patch.outcome === "verified") &&
    (data?.generation_completed === true || !interruptedPreparation);
  const request = mutation.variables;
  const conflict =
    mutation.isError &&
    mutation.error instanceof DefenseFactoryRequestError &&
    mutation.error.status === 409;
  const confirmedReview =
    saveReview.isError &&
    !query.error &&
    patch?.id === saveReview.variables.patchId &&
    (saveReview.variables.requestBody.status === "reopen"
      ? markedStatus === null
      : markedStatus === saveReview.variables.requestBody.status);
  const { reset: resetReview } = saveReview;
  useEffect(() => {
    // A later revision cannot invalidate a review write that the detail read already confirmed.
    if (confirmedReview) resetReview();
  }, [confirmedReview, resetReview]);
  const unconfirmedReview = saveReview.isError && !confirmedReview;
  const staleReview =
    unconfirmedReview &&
    saveReview.error instanceof DefenseFactoryRequestError &&
    saveReview.error.status === 409;
  const staleRequest =
    conflict &&
    patch &&
    request?.patchId != null &&
    (patch.id !== request.patchId ||
      (request.action === "pr" &&
        markedStatus !== null &&
        !patch.pull_request_url &&
        !pending(patch.pull_request_status)));
  const staleConflict = staleReview || staleRequest;
  const observedPrFailure =
    patch?.pull_request_status === "failed" &&
    (mutation.context == null ||
      patch.pull_request_error !== mutation.context.publicationError ||
      (conflict && patch.pull_request_error === "draft_creation_unconfirmed"));
  const recoveryDecision = data?.can_regenerate_after_unconfirmed_request;
  const observedAfterError =
    mutation.variables?.action === "prepare"
      ? patch &&
        patch.id !== mutation.variables.patchId &&
        generationStatus !== "queued" &&
        (generationStatus !== "running" || recoveryDecision !== true)
      : mutation.variables?.action === "pr" &&
        patch?.id === mutation.variables.patchId &&
        (patch?.pull_request_status === "running" ||
          observedPrFailure ||
          Boolean(patch?.pull_request_url));
  const confirmedActivity =
    !query.error && recoveryDecision === false ? status.activity : undefined;
  const reviewedActivity =
    markedStatus &&
    !requestingFix &&
    (mutation.isError || unconfirmedReview) &&
    confirmedActivity
      ? status
      : undefined;
  const unconfirmedRequest =
    mutation.isError &&
    !query.error &&
    !observedAfterError &&
    !unconfirmedReview &&
    !staleConflict;
  const unconfirmedDraft =
    unconfirmedRequest &&
    request?.action === "pr" &&
    (confirmedActivity !== "publishing" || request.patchId !== patch?.id);
  // A deliberate regeneration uses a new revision, even if the previous one is active.
  const regenerateRevision = Boolean(patch);
  const prepareBusy =
    mutation.isPending ||
    saveReview.isPending ||
    (Boolean(status.activity) && !regenerateRevision);
  // Admission can fail before saving a row, or dispatch can lose its reply.
  // Retry the original body so an accepted request never creates a second revision.
  const retryablePreparationError =
    !(mutation.error instanceof DefenseFactoryRequestError) ||
    mutation.error.status == null ||
    mutation.error.status === 409 ||
    mutation.error.status >= 500;
  const queuedRequest =
    request?.action === "prepare"
      ? generationStatus === "queued"
      : request?.action === "pr" &&
        patch?.id === request.patchId &&
        patch.pull_request_status === "queued";
  const retryMissingPreparation =
    request?.action === "prepare" && !patch && retryablePreparationError;
  // An older host can reject explicit recovery before changing the revision.
  // Keep its original body and key available for a deliberate retry.
  const retryRequest =
    unconfirmedRequest &&
    !confirmedActivity &&
    (request?.action !== "prepare" || markedStatus === null) &&
    (retryMissingPreparation ||
      queuedRequest ||
      (request?.regenerateAfterUnconfirmedRequest &&
        patch?.id === request.patchId))
      ? request
      : null;

  const { mutate } = mutation;
  const run = useCallback(
    (action: Action, regenerateAfterUnconfirmedRequest = false) => {
      const patchId = patch?.id ?? null;
      if (
        attempt.current?.action !== action ||
        attempt.current.patchId !== patchId ||
        attempt.current.regenerateAfterUnconfirmedRequest !==
          regenerateAfterUnconfirmedRequest
      ) {
        attempt.current = {
          action,
          patchId,
          ...(action === "pr" && chatWorkspaceId ? { chatWorkspaceId } : {}),
          regenerateAfterUnconfirmedRequest,
          // Concurrent first visits share one revision. Regeneration starts a new one.
          key:
            action === "prepare" && !patchId
              ? initialFindingFixKey(canonicalFindingId)
              : crypto.randomUUID(),
        };
      }
      mutate(attempt.current);
    },
    [canonicalFindingId, chatWorkspaceId, mutate, patch?.id],
  );

  useEffect(() => {
    if (
      !startPreparation ||
      preparationStarted.current ||
      !query.isFetchedAfterMount ||
      query.isFetching ||
      query.error ||
      !data?.enabled ||
      data.latest_patch
    )
      return;
    preparationStarted.current = true;
    run("prepare");
  }, [
    startPreparation,
    query.isFetchedAfterMount,
    query.isFetching,
    query.error,
    data,
    run,
  ]);

  const prepare =
    writable && !prepareBusy && markedStatus === null
      ? () => run("prepare", regenerateRevision)
      : undefined;
  const createPr = canCreatePr ? () => run("pr") : undefined;

  // A stale or currently unsafe write can only be reconciled by reading the fix.
  async function refreshStatus() {
    const refreshed = await query.refetch();
    if (refreshed.error) return;
    if (staleReview) saveReview.reset();
    if (staleRequest) mutation.reset();
  }

  function getRequestRetry() {
    if (!writable) return;
    if (retryRequest) return () => mutation.mutate(retryRequest);
    if (unconfirmedReview) {
      const review = saveReview.variables;
      if (
        !busy &&
        patch?.id === review.patchId &&
        patch.status === review.requestBody.expected_status
      )
        return () => saveReview.mutate(review);
    } else if (request?.action === "pr" && request.patchId === patch?.id) {
      return createPr;
    }
  }

  function getErrorBanner() {
    const refresh = {
      label: fixActionLabels.refreshStatus,
      onClick: refreshStatus,
    };
    let message: MessageDescriptor = fixErrorMessages.general;
    if (query.error || (query.isFetchedAfterMount && !data) || staleConflict)
      return { message, ...refresh };

    let retry: (() => void) | undefined;
    if (
      unconfirmedReview ||
      unconfirmedDraft ||
      (unconfirmedRequest && !confirmedActivity)
    ) {
      if (unconfirmedDraft) message = fixErrorMessages.draftUnknown;
      retry = getRequestRetry();
    } else if (!hasCurrentData || !patch || status.activity) {
      return null;
    } else if (patch.pull_request_status === "failed") {
      if (patch.pull_request_error === "github_write_denied")
        message = fixErrorMessages.permission;
      else if (patch.pull_request_error === "draft_creation_unconfirmed")
        message = fixErrorMessages.draftUnknown;
      retry = createPr;
    } else if (
      interruptedPreparation ||
      status.message === fixMessages.failed ||
      (successfulProposal && incompleteChecks)
    ) {
      if (prepare)
        return { message, label: fixActionLabels.regenerate, onClick: prepare };
    } else return null;

    if (retry) return { message, label: fixActionLabels.retry, onClick: retry };
    return { message, ...refresh };
  }

  const error = getErrorBanner();
  return (
    <>
      <FixReviewToolbar
        title={title}
        markedStatus={displayedReviewStatus}
        onMarkAs={
          writable && patch && !busy
            ? (status) =>
                saveReview.mutate({
                  patchId: patch.id,
                  requestBody: { status, expected_status: patch.status },
                })
            : undefined
        }
        onPrepare={prepare}
        onCreatePr={createPr}
        reviewTarget={
          cloud.findingChatEnabled &&
          canStartConversation() &&
          hasCurrentData &&
          hasReadyDiff &&
          patch?.id
            ? { findingId: canonicalFindingId, patchId: patch.id }
            : undefined
        }
        publishing={hasCurrentData && creatingPr}
        pullRequestUrl={
          hasCurrentData && !generating ? patch?.pull_request_url : null
        }
      />
      <section className="df-suggested-fix" aria-labelledby={headingId}>
        <div className="df-suggested-fix-heading">
          <h1 id={headingId}>{fixReviewTitle(intl, title)}</h1>
          {query.isFetchedAfterMount &&
          !query.error &&
          !requestingFix &&
          patch?.created_at ? (
            <time dateTime={patch.created_at}>
              <DateTime value={patch.created_at} timeZoneName="short" />
            </time>
          ) : null}
        </div>
        {error && (
          <WorkbenchState
            variant="inline"
            tone="danger"
            action={
              <WorkbenchButton
                loading={
                  query.isFetching || saveReview.isPending || mutation.isPending
                }
                onClick={error.onClick}
              >
                {intl.formatMessage(error.label)}
              </WorkbenchButton>
            }
          >
            {intl.formatMessage(error.message)}
            {error.message === fixErrorMessages.permission && (
              <>
                {" "}
                <RepositoryAccessLink
                  repositoryId={finding?.repo_id}
                  connectorId={finding?.repo_connector_id}
                />
              </>
            )}
          </WorkbenchState>
        )}
        {query.isFetchedAfterMount && !query.error && data ? (
          <dl className="df-fix-properties">
            <FindingMetadataRow label={intl.formatMessage(messages.fixStatus)}>
              <FixStatusBadge
                status={
                  displayedReviewStatus
                    ? {
                        ...fixStatuses[displayedReviewStatus],
                        activity: reviewedActivity?.activity,
                      }
                    : status
                }
                density="compact"
                savingStatus={savingStatus}
                activityMessage={reviewedActivity?.message}
                hideSpinner={Boolean(retryRequest && queuedRequest)}
              />
            </FindingMetadataRow>
            <FindingMetadataRow label={intl.formatMessage(messages.repository)}>
              {finding ? (
                <AppLink to={`/repositories/${encodeURIComponent(finding.repo_id)}`}>
                  {repositoryName} <span aria-hidden="true">↗</span>
                </AppLink>
              ) : (
                repositoryName ?? <Unavailable />
              )}
            </FindingMetadataRow>
          </dl>
        ) : null}
        {query.isPending || (!query.isFetchedAfterMount && !query.error) ? (
          <div aria-busy="true">
            <FindingSkeleton className="h-4 w-3/4 rounded-xs" />
            <FindingSkeleton className="mt-3 h-16 w-full rounded-xs" />
          </div>
        ) : query.error ||
          !data ||
          (generating && (!hasReadyDiff || requestingFix)) ? null : (
          <>
            {(!data.enabled || !patch) && (
              <p className="text-secondary">
                {intl.formatMessage(
                  data.enabled ? messages.empty : messages.disabled,
                )}
              </p>
            )}
            {patch?.summary && (
              <section className="df-fix-summary">
                <h2>{intl.formatMessage(messages.summary)}</h2>
                <Report>{patch.summary}</Report>
              </section>
            )}
            {patch?.latest_verification && (
              <PreviousVerification verification={patch.latest_verification} />
            )}
            {hasChanges && patch?.diff ? (
              <PatchDiff
                key={patch.id}
                diff={patch.diff}
                heading={intl.formatMessage(messages.changes)}
                loadBaseFile={
                  patch.base_commit_sha
                    ? async (path) => {
                        const { content } = await securityClient.request({
                          operation: "finding_patch_base_file",
                          parameters: {
                            path: {
                              finding_id: canonicalFindingId,
                              patch_id: patch.id,
                            },
                            query: { path },
                          },
                        });
                        return content;
                      }
                    : undefined
                }
              />
            ) : null}
            {successfulProposal &&
            (patch.static_checks?.length || incompleteChecks) ? (
              <StaticChecks checks={patch.static_checks ?? []} />
            ) : null}
          </>
        )}
        {hasCurrentData && patch ? children : null}
      </section>
    </>
  );
}
