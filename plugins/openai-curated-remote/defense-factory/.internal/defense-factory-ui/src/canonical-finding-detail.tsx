import { PublishedFindingSources } from "./published-finding-sources";
import { useFindingDetailUrls } from "./use-finding-detail-urls";
import { canonicalAccessLost } from "./canonical-access";
import type { ComponentProps, ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { FormattedMessage, useIntl } from "react-intl";
import { Navigate, useLocation, useNavigate, useParams } from "react-router";

import { useCanonicalFindingResolution } from "./use-canonical-finding-resolution";
import { useRepresentativeFinding } from "./use-canonical-finding-sources";
import { useCloud, useFindingDetailDesign } from "./app-context";
import { ArrowRight } from "@oai/ds/icons/arrow-right";
import { QuestionMarkCircle } from "@oai/ds/icons/question-mark-circle";
import { Tooltip } from "@oai/ds/ui/tooltip";
import { LoadingIndicator } from "@oai/ds/ui/indicator";
import {
  CanonicalAffectedAreas,
  CanonicalFindingHeading,
  CanonicalFindingMetadata,
} from "./workbench/finding-detail-design";
import type { DefenseFactoryResponse } from "./contract";
import {
  findingPreviewSummary,
  matchesRepositoryScope,
} from "./finding-preview";
import { usePageView } from "./use-page-view";
import {
  canStartConversation,
  DefenseFactoryRequestError,
  securityClient,
} from "./client";
import { AppLink } from "./link";
import { replaceWorkbenchState } from "./workbench/scroll-restoration";
import { Report, RequestRetry } from "./ui";
import {
  EmbeddedFindingReportContext,
  FindingDetailHeading,
  FindingDetailLayout,
  FindingDetailToolbar,
  FindingMetadataRow,
  FindingSupportingSection,
  type ConfidenceExplanationTarget,
} from "./workbench/finding-detail-layout";
import { isFindingPatchPending } from "./workbench/commit-finding-content";
import {
  FindingEvidenceReport,
  FindingEvidenceMetadata,
  OriginalFindingEvidence,
} from "./workbench/finding-evidence";
import { RepositoryFindingDetail } from "./workbench/repository-finding-detail";
import {
  CanonicalAssessment,
  repositoryEvidenceModel,
} from "./workbench/repository-evidence";
import {
  evidenceFiles,
  sourceEvidenceTargetId,
  type EvidenceFile,
  type Citation,
} from "./workbench/repository-file-evidence";
import { CompactPatchDiff } from "./workbench/patch-diff";
import { RepositorySupportingEvidence } from "./workbench/repository-supporting-evidence";
import {
  FindingFixVerification,
  useFindingRemediation,
} from "./workbench/suggested-fix";
import { FindingFixLink, fixDetailUrl } from "./fix-detail";
import { WorkbenchState } from "./workbench/layout";

import { canonicalFindingKeys } from "./canonical-findings";
import { canonicalFindingRatings } from "./canonical-finding-ratings";
import { statusLabel } from "./labels";
import { CanonicalFindingActions } from "./canonical-finding-actions";
import { CanonicalFindingSources } from "./canonical-finding-sources";
import { CanonicalFindingCopyActions } from "./canonical-finding-copy-actions";
import {
  CanonicalFindingAssignment,
  useCanonicalFindingAssignment,
} from "./canonical-finding-assignment";
import {
  CanonicalFindingFeedback,
  useCanonicalFindingFeedback,
  type ReviewedObservation,
} from "./canonical-finding-feedback";
import {
  CanonicalFindingDuplicate,
  useCanonicalDuplicateRecovery,
} from "./canonical-finding-duplicate";
import { CanonicalFindingHistory } from "./canonical-finding-history";
import { CanonicalFindingActivity } from "./canonical-finding-activity";
import { CanonicalFindingChat } from "./canonical-finding-chat";
import {
  CanonicalFalsePositiveDialog,
  CanonicalFindingLifecycle,
  CanonicalFindingSeverity,
} from "./canonical-finding-lifecycle";
import { useProposedUI } from "./validation-preview/preview-context";
import { FindingTriageNotes } from "./validation-preview/proposal";
import {
  useCanonicalTriageNotes,
  useContextQueryKey,
} from "./validation-preview/use-repository-context";

function useFindingPageView(
  id: string,
  finding:
    | DefenseFactoryResponse<"canonical_findings_get">
    | DefenseFactoryResponse<"findings_get">
    | undefined,
  loaded: boolean,
) {
  const location = useLocation();
  const sourcePage =
    (["overview", "findings", "repository", "scan_findings"] as const).find(
      (value) => value === location.state?.findingSourcePage,
    ) ?? "direct";
  usePageView(
    loaded && finding
      ? {
          page: "finding",
          findingId: finding.id,
          repoId: finding.repo_id,
          repoConnectorId: finding.repo_connector_id ?? undefined,
          sourceKind:
            finding.source?.kind === "imported"
              ? undefined
              : finding.source?.kind,
          sourcePage,
        }
      : null,
    id,
  );
}

export function CanonicalFindingEntry({
  id,
  repositoryId = null,
  repositoryUrl = null,
}: {
  id: string;
  repositoryId?: string | null;
  repositoryUrl?: string | null;
}) {
  const cloud = useCloud();
  const { canonicalFindingUrl, rawFindingUrl } = useFindingDetailUrls();
  const location = useLocation();
  const scoped = Boolean(repositoryId || repositoryUrl);
  // Preserve legacy URL scope validation before navigating to canonical state.
  const original = useQuery({
    queryKey: ["finding", cloud.accountId, cloud.identity?.userId, id],
    queryFn: () =>
      securityClient.request({
        operation: "findings_get",
        parameters: {
          path: { finding_id: id },
          query: { api_version: "v2", view: "report" },
        },
      }),
    enabled: scoped,
    refetchOnMount: "always",
  });
  const resolution = useCanonicalFindingResolution(id);
  if (
    (scoped &&
      (original.isPending ||
        (original.isFetching && !original.isFetchedAfterMount))) ||
    resolution.isPending ||
    (resolution.isFetching && !resolution.isFetchedAfterMount)
  ) {
    return (
      <FindingPageState variant="panel">
        <FormattedMessage
          id="defenseFactory.canonical.resolving"
          defaultMessage="Loading finding…"
          description="Loading canonical identity for a raw finding."
        />
      </FindingPageState>
    );
  }
  if (
    resolution.error ||
    (scoped &&
      (original.error ||
        !original.data ||
        !matchesRepositoryScope(original.data, repositoryId, repositoryUrl)))
  ) {
    return (
      <FindingPageState
        variant="panel"
        action={
          <RequestRetry
            retrying={resolution.isFetching || (scoped && original.isFetching)}
            retry={() =>
              Promise.all([
                resolution.refetch(),
                ...(scoped ? [original.refetch()] : []),
              ])
            }
          />
        }
      >
        <FormattedMessage
          id="defenseFactory.canonical.resolveError"
          defaultMessage="This finding could not be loaded."
          description="Privacy-preserving error resolving canonical identity."
        />
      </FindingPageState>
    );
  }
  const canonicalId = resolution.data?.canonical_finding_id;
  if (canonicalId)
    return (
      <Navigate
        replace
        to={{
          pathname: canonicalFindingUrl(canonicalId),
          search: location.search,
          hash: location.hash,
        }}
        state={location.state}
      />
    );
  return (
    <FindingPageState
      variant="panel"
      action={
        <AppLink
          to={{
            pathname: rawFindingUrl(id),
            search: location.search,
            hash: location.hash,
          }}
          state={location.state}
        >
          <FormattedMessage
            id="defenseFactory.canonical.original"
            defaultMessage="View original evidence"
            description="Open the read-only original finding."
          />
        </AppLink>
      }
    >
      <FormattedMessage
        id="defenseFactory.canonical.unmapped"
        defaultMessage="No canonical finding is available for this observation."
        description="No current authorized canonical assignment for a raw finding."
      />
    </FindingPageState>
  );
}

export function CanonicalFindingPage({
  importedFallback,
}: {
  importedFallback?: ReactNode;
}) {
  const cloud = useCloud();
  const { canonicalFindingUrl } = useFindingDetailUrls();
  const { id } = useParams();
  const location = useLocation();
  if (
    id &&
    cloud.remediationEnabled &&
    new URLSearchParams(location.search).get("view") === "fix"
  ) {
    return <Navigate replace state={location.state} to={fixDetailUrl(id)} />;
  }
  if (!cloud.canonicalFindingsEnabled || !id)
    return <Navigate replace to="/findings" />;
  if (
    location.pathname.startsWith("/findings/") !==
    canonicalFindingUrl(id).startsWith("/findings/")
  ) {
    return (
      <Navigate
        replace
        to={{
          pathname: canonicalFindingUrl(id),
          search: location.search,
          hash: location.hash,
        }}
        state={location.state}
      />
    );
  }
  return (
    <CanonicalFindingDetail
      key={id}
      id={id}
      importedFallback={importedFallback}
    />
  );
}

type CanonicalDetailProps = { id: string; importedFallback?: ReactNode };

export function CanonicalFindingDetail(props: CanonicalDetailProps) {
  const cloud = useCloud();
  return (
    <CanonicalFindingDetailContent
      key={JSON.stringify([cloud.accountId, cloud.identity?.userId, props.id])}
      {...props}
    />
  );
}

function CanonicalFindingDetailContent({
  id,
  importedFallback,
}: CanonicalDetailProps) {
  const ratingId = useId();
  const technicalAnalysisRef = useRef<HTMLDetailsElement>(null);
  const sourcePanelRef = useRef<HTMLDetailsElement>(null);
  const sourcePanelId = useId();
  const { canonicalFindingUrl } = useFindingDetailUrls();
  const location = useLocation();
  const navigate = useNavigate();
  const [openReports, setOpenReports] = useState(() => ({
    analysis: location.state?.expandedFindingEvidence === id,
    source: location.state?.expandedFindingSourceEvidence === id,
    file: location.state?.selectedFindingFile as
      { canonicalId: string; observationId: string; path: string } | undefined,
  }));
  // Native toggle events can arrive before a router replacement completes.
  // Persist the disclosures and selected file together when a citation opens both.
  useEffect(() => {
    const savedFile = location.state?.selectedFindingFile;
    if (
      openReports.file?.path === savedFile?.path &&
      openReports.file?.observationId === savedFile?.observationId &&
      openReports.file?.canonicalId === savedFile?.canonicalId &&
      openReports.analysis ===
        (location.state?.expandedFindingEvidence === id) &&
      openReports.source ===
        (location.state?.expandedFindingSourceEvidence === id)
    )
      return;
    replaceWorkbenchState(location, navigate, {
      expandedFindingEvidence: openReports.analysis ? id : undefined,
      expandedFindingSourceEvidence: openReports.source ? id : undefined,
      selectedFindingFile: openReports.file,
      returnToReportLink: undefined,
    });
  }, [openReports, location, navigate, id]);
  function setDisclosureOpen(key: "analysis" | "source", open: boolean) {
    setOpenReports((current) =>
      current[key] === open ? current : { ...current, [key]: open },
    );
  }

  const {
    query: assignment,
    accessConfirmed: assignmentAccessConfirmed,
    accessUnavailable: assignmentAccessUnavailable,
    accessDenied: assignmentAccessLost,
    denyAccess: denyAssignmentAccess,
  } = useCanonicalFindingAssignment(id);
  const feedback = useCanonicalFindingFeedback(id);
  const [reviewedObservation, setReviewedObservation] =
    useState<ReviewedObservation | null>(null);
  const intl = useIntl();
  const cloud = useCloud();
  const fixComposer =
    cloud.findingChatEnabled === true && canStartConversation();
  const proposed = useProposedUI();
  const design = useFindingDetailDesign();
  const fix = useFindingRemediation(id, {
    view: design ? "detail" : "status",
    watchForFirstFix: fixComposer,
  });
  const cache = useQueryClient();
  const duplicateRecovery = useCanonicalDuplicateRecovery();
  const markAsTrigger = useRef<HTMLButtonElement>(null);
  const [falsePositive, setFalsePositive] = useState<{
    version: number;
    reason: string | null;
    trigger: HTMLButtonElement | null;
  } | null>(null);
  const [detailAccessConfirmed, setDetailAccessConfirmed] = useState(false);
  const detailKey = canonicalFindingKeys.detail(
    cloud.accountId,
    cloud.identity?.userId,
    id,
  );
  async function denyAccess() {
    await cache.cancelQueries({ queryKey: detailKey, exact: true });
    setDetailAccessConfirmed(false);
  }
  const detail = useQuery({
    queryKey: detailKey,
    queryFn: async ({ signal }) => {
      try {
        const result = await securityClient.request({
          operation: "canonical_findings_get",
          parameters: { path: { finding_id: id } },
        });
        if (!signal.aborted) setDetailAccessConfirmed(true);
        return result;
      } catch (error) {
        if (!signal.aborted && canonicalAccessLost(error))
          setDetailAccessConfirmed(false);
        throw error;
      }
    },
    refetchOnMount: "always",
  });
  const hasFix = fix.state && fix.state.stage !== "unrequested";
  const previouslyHadFix = useRef(hasFix);
  const { refetch: refetchFinding } = detail;
  useEffect(() => {
    if (fixComposer && previouslyHadFix.current === false && hasFix)
      void refetchFinding();
    previouslyHadFix.current = hasFix;
  }, [fixComposer, hasFix, refetchFinding]);
  const notesEnabled =
    proposed &&
    cloud.canonicalTriageAvailable === true &&
    Boolean(detail.data?.repo_id);
  const notes = useCanonicalTriageNotes(
    detail.data?.repo_id ?? "",
    id,
    notesEnabled,
  );
  const notesKey = useContextQueryKey(detail.data?.repo_id ?? "");
  const accessLost =
    canonicalAccessLost(detail.error) ||
    assignmentAccessLost ||
    (notesEnabled && notes.accessDenied);
  const showReport =
    !accessLost &&
    detailAccessConfirmed &&
    (!cloud.canonicalAssignmentAvailable ||
      assignmentAccessConfirmed ||
      assignmentAccessUnavailable);
  const { query: representative, observation } = useRepresentativeFinding(
    detail.data,
    {
      enabled: showReport && detail.isFetchedAfterMount && !detail.error,
      pollPendingPatch: true,
    },
  );
  useFindingPageView(
    id,
    detail.data,
    detail.isFetchedAfterMount && !detail.error && showReport,
  );
  if (
    !accessLost &&
    !showReport &&
    (detail.isFetching || assignment.isFetching)
  ) {
    return (
      <FindingPageState variant="panel">
        <FormattedMessage
          id="defenseFactory.canonical.loading"
          defaultMessage="Loading"
          description="Canonical detail loading state."
        />
      </FindingPageState>
    );
  }
  // The native detail endpoint returns 404 for imported findings.
  if (
    importedFallback &&
    detail.error instanceof DefenseFactoryRequestError &&
    detail.error.status === 404
  )
    return importedFallback;
  if (!showReport || !detail.data) {
    return (
      <FindingPageState
        variant="panel"
        action={
          <RequestRetry
            retrying={
              detail.isFetching || assignment.isFetching || notes.isFetching
            }
            retry={() =>
              Promise.all([
                detail.refetch(),
                ...(cloud.canonicalAssignmentAvailable
                  ? [assignment.refetch()]
                  : []),
                ...(notesEnabled ? [notes.refetch()] : []),
              ])
            }
          />
        }
      >
        <FormattedMessage
          id="defenseFactory.canonical.unavailable"
          defaultMessage="This canonical finding could not be loaded."
          description="Privacy-preserving canonical detail access or loading failure."
        />
      </FindingPageState>
    );
  }
  const finding = detail.data;
  const { ratings, canonicalInReport, confidenceHelp } = design
    ? canonicalFindingRatings(finding, observation)
    : { ratings: [], canonicalInReport: false, confidenceHelp: undefined };
  const confidenceTarget = confidenceHelp
    ? { id: `${ratingId}-explanation`, field: confidenceHelp.field }
    : undefined;
  function openConfidenceExplanation() {
    const panel = technicalAnalysisRef.current;
    const target =
      confidenceTarget && document.getElementById(confidenceTarget.id);
    if (!panel || !target) return;
    // Jump directly to the saved rationale even after a manual toggle.
    panel.removeAttribute("data-animate");
    panel.open = true;
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: "center" });
  }
  const title =
    finding.title ??
    intl.formatMessage({
      id: "defenseFactory.canonical.untitled",
      defaultMessage: "Untitled finding",
      description: "Fallback title for a canonical finding.",
    });
  const statusDisabled =
    Boolean(detail.error) ||
    detail.isFetching ||
    !finding.version ||
    duplicateRecovery.phase !== "ready" ||
    falsePositive !== null;
  const duplicateStatusLocked =
    Boolean(finding.duplicate) &&
    !(
      design &&
      cloud.canonicalDuplicateUndoAvailable &&
      finding.can_undo_duplicate &&
      duplicateRecovery.phase === "ready"
    );
  function markFalsePositive(trigger: HTMLButtonElement | null) {
    if (statusDisabled || duplicateStatusLocked || !finding.version) return;
    setFalsePositive({
      version: finding.version,
      reason: finding.resolution_reason ?? null,
      trigger,
    });
  }
  const representativeId = finding.representative_finding_id;
  const overview = findingOverviewText(finding, observation);
  const repositoryEvidence =
    observation?.repository_evidence ??
    observation?.pull_request_review_evidence;
  const preparedEvidence =
    design && observation && !observation.commit_detail
      ? repositoryEvidenceModel(repositoryEvidence, observation, true)
      : undefined;
  const sourceFiles = preparedEvidence
    ? evidenceFiles(
        preparedEvidence.codeEvidence,
        observation?.locations ?? [],
        repositoryEvidence?.locations,
      )
    : [];
  const selectedFile = openReports.file;
  function selectSourceFile(path: string) {
    if (!observation) return;
    setOpenReports((current) => ({
      ...current,
      source: true,
      file: { canonicalId: id, observationId: observation.id, path },
    }));
  }
  function openSourceEvidence(file: EvidenceFile, range?: Citation) {
    const panel = sourcePanelRef.current;
    if (!panel) return;
    // Both disclosures affect the cited line's position during a jump.
    technicalAnalysisRef.current?.removeAttribute("data-animate");
    panel.removeAttribute("data-animate");
    // Opening the disclosure and switching files must finish before we move focus.
    flushSync(() => selectSourceFile(file.path ?? ""));
    const target = panel.ownerDocument.getElementById(
      sourceEvidenceTargetId(sourcePanelId, sourceFiles, file, range),
    );
    target?.focus({ preventScroll: true });
    const line =
      range?.startLine == null
        ? undefined
        : target?.querySelector(`[data-line-number="${range.startLine}"]`);
    (line ?? target)?.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
      block: line ? "center" : "start",
    });
  }
  function affectedAreaAction(
    area: DefenseFactoryResponse<"canonical_findings_get">["locations"][number],
  ) {
    const file = sourceFiles.find((item) => item.path === area.path);
    if (!file) return;
    const range = file.citations.find(
      (item) =>
        (item.startLine ?? null) === (area.start_line ?? null) &&
        (item.endLine ?? item.startLine ?? null) ===
          (area.end_line ?? area.start_line ?? null),
    );
    // A canonical finding may cite a different range from its representative observation.
    if (area.start_line != null && !range) return;
    return () => openSourceEvidence(file, range);
  }
  const representativeReport = observation ? (
    <>
      {design ? (
        <CommitReportVersionNotice finding={observation} />
      ) : (
        <RepresentativeReportNotice finding={observation} />
      )}
      <FindingEvidenceReport
        key={observation.id}
        finding={observation}
        preparedEvidence={preparedEvidence}
        refreshFinding={representative.refetch}
      />
    </>
  ) : representativeId ? (
    <WorkbenchState
      variant="inline"
      loading={representative.isFetching}
      action={
        !representative.isFetching ? (
          <RequestRetry
            retrying={representative.isFetching}
            retry={() => representative.refetch()}
          />
        ) : undefined
      }
    >
      {representative.isFetching ? (
        <FormattedMessage
          id="defenseFactory.canonical.reportLoading"
          defaultMessage="Loading report…"
          description="Loading the original report selected by this canonical finding."
        />
      ) : (
        <FormattedMessage
          id="defenseFactory.canonical.reportUnavailable"
          defaultMessage="The linked Daybreak report is unavailable."
          description="The linked native Daybreak report could not be displayed."
        />
      )}
    </WorkbenchState>
  ) : null;
  const fallbackReport = !design && !observation && (
    <>
      <section className="space-y-3">
        <h2>
          <FormattedMessage
            id="defenseFactory.canonical.summary"
            defaultMessage="Summary"
            description="Canonical finding summary heading."
          />
        </h2>
        {finding.summary ? (
          <Report>{finding.summary}</Report>
        ) : (
          <p>
            <FormattedMessage
              id="defenseFactory.canonical.noSummary"
              defaultMessage="No canonical summary is available."
              description="Missing canonical summary."
            />
          </p>
        )}
      </section>
      {finding.remediation && (
        <section className="space-y-3">
          <h2>
            <FormattedMessage
              id="defenseFactory.canonical.remediation"
              defaultMessage="Remediation"
              description="Canonical remediation heading."
            />
          </h2>
          <Report>{finding.remediation}</Report>
        </section>
      )}
    </>
  );
  const triageNotes = notesEnabled && (
    <FindingTriageNotes
      card={design}
      repoId={finding.repo_id}
      query={notes}
      disabled={Boolean(detail.error) || Boolean(notes.error)}
      falsePositive={finding.status === "false_positive"}
      findingVersion={finding.version}
      onSaveError={async (error) => {
        if (!canonicalAccessLost(error)) return;
        // A missing note also returns 404; check repository access before hiding the draft.
        const refreshed = await notes.refetch();
        if (refreshed.error) await denyAccess();
      }}
      onAddReason={async (text, version) => {
        let denied = false;
        try {
          await securityClient.request({
            operation: "canonical_findings_update",
            parameters: { path: { finding_id: id } },
            requestBody: {
              version,
              status: "false_positive",
              resolution_reason: text,
            },
          });
        } catch (error) {
          denied = canonicalAccessLost(error);
          if (denied) await denyAccess();
          throw error;
        } finally {
          if (!denied)
            await Promise.all([
              detail.refetch(),
              cache.invalidateQueries({
                queryKey: [...notesKey, "notes"],
              }),
            ]);
        }
      }}
    />
  );
  const observations = (
    <CanonicalFindingSources
      id={id}
      onSelectFeedback={setReviewedObservation}
    />
  );
  const markAs = cloud.canonicalFindingsEnabled &&
    !(design && finding.duplicate) && (
      <CanonicalFindingActions
        triggerRef={markAsTrigger}
        disabled={statusDisabled || Boolean(finding.duplicate)}
        onDuplicate={() => duplicateRecovery.setOpen(true)}
        onFalsePositive={
          proposed ? () => markFalsePositive(markAsTrigger.current) : undefined
        }
      />
    );
  const activity = cloud.showFindingActivityTimeline === true && (
    <CanonicalFindingActivity
      id={id}
      version={finding.version}
      previewRecent={design}
    />
  );
  const publishedEvidence = importedFallback && cloud.identity?.workspaceId && (
    <PublishedFindingSources id={id} importedOnly />
  );
  const fixLinkProps = { canonicalFindingId: id, remediation: fix, design };
  return (
    <section
      className={`df-finding-detail df-finding-detail-modern${design ? " df-finding-detail-design df-canonical-detail" : ""}`}
    >
      <FindingDetailToolbar
        sticky={design}
        title={title}
        actions={
          <>
            {!design && <CanonicalFindingCopyActions finding={finding} />}
            {markAs}
            {design && finding.duplicate ? (
              <AppLink
                className="df-finding-design-original"
                to={{
                  pathname: canonicalFindingUrl(finding.duplicate.target_id),
                  search: location.search,
                  hash: location.hash,
                }}
                state={location.state}
              >
                <FormattedMessage
                  id="defenseFactory.canonical.design.viewOriginal"
                  defaultMessage="View original"
                  description="Open the canonical finding this duplicate points to."
                />
                <ArrowRight />
              </AppLink>
            ) : (
              <FindingFixLink
                {...fixLinkProps}
                withComposer={fixComposer}
              />
            )}
          </>
        }
      />
      {falsePositive && (
        <CanonicalFalsePositiveDialog
          finding={finding}
          initialVersion={falsePositive.version}
          initialReason={falsePositive.reason}
          refresh={detail.refetch}
          disabled={
            Boolean(detail.error) || detail.isFetching || duplicateStatusLocked
          }
          onAccessLost={denyAccess}
          onClose={() => setFalsePositive(null)}
          returnFocus={() => falsePositive.trigger?.focus()}
        />
      )}
      {detail.error && (
        <WorkbenchState
          variant="inline"
          action={
            <RequestRetry
              retrying={detail.isFetching}
              retry={() => detail.refetch()}
            />
          }
        >
          <FormattedMessage
            id="defenseFactory.canonical.refreshError"
            defaultMessage="This finding couldn't be refreshed. Your changes are still here."
            description="A temporary refresh failure keeps the finding and active drafts mounted."
          />
        </WorkbenchState>
      )}
      <CanonicalFindingDuplicate
        finding={finding}
        refresh={detail.refetch}
        recovery={duplicateRecovery}
        returnFocus={() => markAsTrigger.current?.focus()}
      />
      <FindingDetailLayout
        heading={
          design ? (
            <CanonicalFindingHeading
              finding={finding}
              observation={observation}
            />
          ) : (
            <>
              <FindingDetailHeading
                title={title}
                status={finding.status}
                updatedAt={finding.updated_at}
              />
              <p className="text-sm text-secondary">
                <FormattedMessage
                  id="defenseFactory.canonical.currentState"
                  defaultMessage="Canonical finding · current state"
                  description="Distinguishes canonical current state from original evidence."
                />
              </p>
            </>
          )
        }
        primaryProperties={
          <dl className="df-finding-metadata">
            <FindingMetadataRow
              label={
                <FormattedMessage
                  id="defenseFactory.canonical.severity"
                  defaultMessage="Severity"
                  description="Canonical severity label."
                />
              }
            >
              <CanonicalFindingSeverity
                finding={finding}
                refresh={detail.refetch}
                disabled={
                  Boolean(detail.error) ||
                  detail.isFetching ||
                  Boolean(finding.duplicate)
                }
                onAccessLost={denyAccess}
              />
            </FindingMetadataRow>
            {ratings.map(({ kind, value }) => {
              const level = ["high", "medium", "low"].includes(
                value.toLowerCase(),
              )
                ? statusLabel(intl, value.toLowerCase())
                : value;
              return (
                <FindingMetadataRow
                  key={kind}
                  label={
                    kind === "confidence" ? (
                      <FormattedMessage
                        id="defenseFactory.canonical.confidenceLabel"
                        defaultMessage="Confidence"
                        description="Recorded confidence level for this finding."
                      />
                    ) : (
                      <FormattedMessage
                        id="defenseFactory.canonical.likelihoodLabel"
                        defaultMessage="Likelihood"
                        description="Reported likelihood of exploitation."
                      />
                    )
                  }
                >
                  {kind === "confidence" && confidenceHelp ? (
                    <Tooltip
                      content={
                        <span className="block text-start">
                          {confidenceHelp.text}
                        </span>
                      }
                      side="bottom"
                    >
                      <button
                        type="button"
                        className="interactive-button inline-flex min-h-6 items-center gap-1 rounded-sm"
                        aria-controls={confidenceTarget?.id}
                        aria-label={intl.formatMessage(
                          {
                            id: "defenseFactory.canonical.confidenceExplanation",
                            defaultMessage: "Why is confidence rated {level}?",
                            description:
                              "Opens and focuses the saved explanation for the displayed confidence rating.",
                          },
                          { level },
                        )}
                        onClick={openConfidenceExplanation}
                      >
                        {level}
                        <QuestionMarkCircle
                          aria-hidden
                          className="size-3.5 text-secondary"
                        />
                      </button>
                    </Tooltip>
                  ) : (
                    level
                  )}
                </FindingMetadataRow>
              );
            })}
            <FindingMetadataRow
              label={
                <FormattedMessage
                  id="defenseFactory.canonical.status"
                  defaultMessage="Status"
                  description="Canonical finding status."
                />
              }
            >
              <CanonicalFindingLifecycle
                onFalsePositive={markFalsePositive}
                finding={finding}
                refresh={detail.refetch}
                disabled={
                  duplicateStatusLocked ||
                  (proposed
                    ? statusDisabled
                    : Boolean(detail.error) || detail.isFetching)
                }
                onAccessLost={denyAccess}
              />
            </FindingMetadataRow>
            {design && <FindingFixVerification remediation={fix} />}
            {cloud.canonicalAssignmentAvailable && (
              <CanonicalFindingAssignment
                id={id}
                assignment={assignment}
                accessUnavailable={assignmentAccessUnavailable}
                onAccessLost={denyAssignmentAccess}
                disabled={
                  !assignmentAccessConfirmed ||
                  Boolean(detail.error) ||
                  Boolean(finding.duplicate) ||
                  !finding.version
                }
              />
            )}
            {design && (
              <CanonicalFindingMetadata
                finding={finding}
                observation={observation}
                showResolution={
                  !notesEnabled ||
                  !notes.notes.some(
                    (note) =>
                      note.kind === "false_positive" &&
                      note.text === finding.resolution_reason,
                  )
                }
              />
            )}
          </dl>
        }
        properties={
          !design && (
            <>
              <dl className="df-finding-metadata">
                <FindingMetadataRow
                  label={
                    <FormattedMessage
                      id="defenseFactory.canonical.reason"
                      defaultMessage="Resolution reason"
                      description="Canonical closure reason label."
                    />
                  }
                >
                  {finding.resolution_reason ?? "—"}
                </FindingMetadataRow>
                <FindingMetadataRow
                  label={
                    <FormattedMessage
                      id="defenseFactory.canonical.resolvedBy"
                      defaultMessage="Resolved by"
                      description="Canonical resolution attribution."
                    />
                  }
                >
                  {finding.resolution_set_by_email ?? "—"}
                </FindingMetadataRow>
                <FindingMetadataRow
                  label={
                    <FormattedMessage
                      id="defenseFactory.canonical.locations"
                      defaultMessage="Affected locations"
                      description="Canonical affected paths."
                    />
                  }
                >
                  {finding.locations.length
                    ? finding.locations.map((item, index) => (
                        <div className="font-mono break-all" key={index}>
                          {item.path}
                          {item.start_line ? `:${item.start_line}` : ""}
                        </div>
                      ))
                    : "—"}
                </FindingMetadataRow>
              </dl>
              {observation && <FindingEvidenceMetadata finding={observation} />}
              <CanonicalFindingChat
                key={JSON.stringify([
                  cloud.accountId,
                  cloud.identity?.userId,
                  finding.id,
                ])}
                finding={finding}
              />
            </>
          )
        }
      >
        {design ? (
          <>
            <div className="df-canonical-finding-intro">
              {!finding.duplicate && (
                <FindingFixCard
                  state={fix.state}
                  action={
                    <FindingFixLink {...fixLinkProps} color="outlineSurface" />
                  }
                />
              )}
              {overview.overview && <Report>{overview.overview}</Report>}
              <CanonicalAffectedAreas
                locations={finding.locations}
                observation={observation}
                sourcePanelId={sourcePanelId}
                actionForLocation={affectedAreaAction}
              />
            </div>
            <div>
              {observations}
              {activity && <div className="pb-5">{activity}</div>}
              {(representativeId || finding.confidence) && (
                <FindingSupportingSection
                  collapsible
                  open={openReports.analysis}
                  detailsRef={technicalAnalysisRef}
                  onOpenChange={(open) => setDisclosureOpen("analysis", open)}
                  title={
                    <FormattedMessage
                      id="defenseFactory.canonical.technicalAnalysis"
                      defaultMessage="Technical analysis"
                      description="Expandable scanner analysis and validation for a canonical finding."
                    />
                  }
                >
                  <div className="df-canonical-technical-report">
                    <EmbeddedFindingReportContext.Provider
                      value={{
                        ...overview,
                        confidenceTarget: confidenceHelp?.fromReport
                          ? confidenceTarget
                          : undefined,
                      }}
                    >
                      {!canonicalInReport && (
                        <FindingConfidence
                          confidence={finding.confidence}
                          explanationTarget={
                            confidenceHelp?.fromReport
                              ? undefined
                              : confidenceTarget
                          }
                        />
                      )}
                      {representativeReport}
                    </EmbeddedFindingReportContext.Provider>
                  </div>
                </FindingSupportingSection>
              )}
              {observation && sourceFiles.length > 0 && (
                <FindingSupportingSection
                  collapsible
                  id={sourcePanelId}
                  detailsRef={sourcePanelRef}
                  open={openReports.source}
                  onOpenChange={(open) => setDisclosureOpen("source", open)}
                  title={
                    <FormattedMessage
                      id="defenseFactory.canonical.sourceEvidence"
                      defaultMessage="Source evidence"
                      description="Expandable repository files, code excerpts, and cited lines for a finding."
                    />
                  }
                >
                  <div className="df-finding-report-body">
                    <RepositorySupportingEvidence
                      key={observation.id}
                      selectedPath={
                        selectedFile?.canonicalId === id &&
                        selectedFile.observationId === observation.id
                          ? selectedFile.path
                          : undefined
                      }
                      onSelectPath={selectSourceFile}
                      sourcePanelId={sourcePanelId}
                      finding={observation}
                      files={sourceFiles}
                    />
                  </div>
                </FindingSupportingSection>
              )}
              {observation && (
                <OriginalReportLink
                  finding={observation}
                  returnState={{
                    expandedFindingEvidence: openReports.analysis
                      ? id
                      : undefined,
                    expandedFindingSourceEvidence:
                      openReports.source && sourceFiles.length > 0
                        ? id
                        : undefined,
                  }}
                />
              )}
              {triageNotes}
            </div>
            {publishedEvidence}
          </>
        ) : (
          <>
            {publishedEvidence}
            {representativeReport}
            {fallbackReport}
            {observations}
            {activity}
          </>
        )}
        <CanonicalFindingFeedback
          compact={design}
          state={feedback}
          reviewedObservation={reviewedObservation}
          clearObservation={() => setReviewedObservation(null)}
        />
        {!design && triageNotes}
        {!design && <CanonicalFindingHistory id={id} />}
      </FindingDetailLayout>
    </section>
  );
}

function FindingConfidence({
  confidence,
  explanationTarget,
}: {
  confidence: DefenseFactoryResponse<"canonical_findings_get">["confidence"];
  explanationTarget?: ConfidenceExplanationTarget;
}) {
  const intl = useIntl();
  if (!confidence) return null;
  return (
    <CanonicalAssessment
      title={intl.formatMessage({
        id: "defenseFactory.canonical.findingConfidence",
        defaultMessage: "Finding confidence",
        description:
          "Heading in a security finding’s technical evidence for the confidence assessment of the canonical finding.",
      })}
      value={confidence}
      explanationTarget={explanationTarget}
    />
  );
}

function findingOverviewText(
  finding: DefenseFactoryResponse<"canonical_findings_get">,
  observation?: DefenseFactoryResponse<"findings_get">,
) {
  const summary =
    finding.summary?.trim() ||
    observation?.summary?.trim() ||
    findingPreviewSummary(observation);
  const rationale = finding.severity.rationale?.trim();
  const overview = [
    summary,
    rationale && !summary?.includes(rationale) ? rationale : undefined,
  ]
    .filter(Boolean)
    .join("\n\n");
  const evidence =
    observation?.repository_evidence ??
    observation?.pull_request_review_evidence;
  const guidance = evidence?.remediation;
  const guidanceSummary =
    guidance && typeof guidance === "object" && "summary" in guidance
      ? guidance.summary
      : guidance;
  const reportedRemediation =
    typeof guidanceSummary === "string" ? guidanceSummary.trim() : undefined;
  const remediation = finding.remediation?.trim() || reportedRemediation;
  return { summary, overview, remediation };
}

function FindingFixCard({
  state,
  action,
}: {
  state: ReturnType<typeof useFindingRemediation>["state"];
  action: ReactNode;
}) {
  const headingId = useId();
  if (state?.stage !== "preparing" && state?.stage !== "ready") return null;
  return (
    <section className="df-canonical-remediation" aria-labelledby={headingId}>
      <header className="df-canonical-remediation-heading">
        <h2
          id={headingId}
          className="flex items-center gap-2"
          aria-live="polite"
        >
          {state.stage === "preparing" ? (
            <>
              <LoadingIndicator aria-hidden="true" />
              <FormattedMessage
                id="defenseFactory.canonical.preparingFix"
                defaultMessage="Preparing fix"
                description="Heading while an explicitly requested fix is queued or being generated."
              />
            </>
          ) : (
            <FormattedMessage
              id="defenseFactory.canonical.design.potentialFix"
              defaultMessage="Potential fix"
              description="Heading above the generated patch that is ready to review."
            />
          )}
        </h2>
        {action}
      </header>
      {state.stage === "ready" && (
        <>
          {state.summary && <Report>{state.summary}</Report>}
          <CompactPatchDiff diff={state.diff} />
        </>
      )}
    </section>
  );
}

export function RawFindingPage() {
  const cloud = useCloud();
  const { rawFindingUrl } = useFindingDetailUrls();
  const location = useLocation();
  const { id } = useParams();
  if (!cloud.canonicalFindingsEnabled || !id)
    return <Navigate replace to="/findings" />;
  if (
    location.pathname.startsWith("/findings/raw/") !==
    rawFindingUrl(id).startsWith("/findings/raw/")
  ) {
    return (
      <Navigate
        replace
        to={{
          pathname: rawFindingUrl(id),
          search: location.search,
          hash: location.hash,
        }}
        state={location.state}
      />
    );
  }
  return <RawFindingEvidence key={id} id={id} />;
}
function RawFindingEvidence({ id }: { id: string }) {
  const cloud = useCloud();
  const design = useFindingDetailDesign();
  const raw = useQuery({
    queryKey: ["finding", cloud.accountId, cloud.identity?.userId, id],
    queryFn: () =>
      securityClient.request({
        operation: "findings_get",
        parameters: {
          path: { finding_id: id },
          query: { api_version: "v2", view: "report" },
        },
      }),
    refetchOnMount: "always",
    refetchInterval: (query) => {
      const commit = query.state.data?.commit_detail;
      return commit && isFindingPatchPending(commit) ? 4_000 : false;
    },
  });
  useFindingPageView(id, raw.data, raw.isFetchedAfterMount && !raw.error);
  if (raw.isPending || (raw.isFetching && !raw.isFetchedAfterMount))
    return (
      <FindingPageState variant="panel">
        <FormattedMessage
          id="defenseFactory.canonical.rawLoading"
          defaultMessage="Loading original evidence…"
          description="Read-only source loading."
        />
      </FindingPageState>
    );
  if (raw.error || !raw.data)
    return (
      <FindingPageState
        variant="panel"
        action={
          <RequestRetry retrying={raw.isFetching} retry={() => raw.refetch()} />
        }
      >
        <FormattedMessage
          id="defenseFactory.canonical.rawUnavailable"
          defaultMessage="This original finding is missing or inaccessible."
          description="Privacy-preserving missing raw evidence state."
        />
      </FindingPageState>
    );
  const finding = raw.data;
  return (
    <div className="space-y-4">
      {!design && (
        <div className="rounded-lg border border-default p-4 space-y-2">
          <p>
            <FormattedMessage
              id="defenseFactory.canonical.rawNotice"
              defaultMessage="Original observation · read-only evidence. Its reported status and severity may differ from the canonical finding."
              description="Distinguishes saved raw evidence from canonical state."
            />
          </p>
          <CommitReportVersionNotice finding={finding} />
          <details>
            <summary className="cursor-pointer">
              <FormattedMessage
                id="defenseFactory.canonical.provenance"
                defaultMessage="Source provenance"
                description="The original finding's saved source reference."
              />
            </summary>
            <pre className="mt-3 overflow-x-auto whitespace-pre-wrap text-xs">
              {JSON.stringify(finding.source, null, 2)}
            </pre>
          </details>
          <RawFindingCanonicalLink id={id} />
        </div>
      )}
      {!finding.commit_detail &&
        !finding.repository_evidence &&
        !finding.pull_request_review_evidence && (
          <p>
            <FormattedMessage
              id="defenseFactory.canonical.evidenceUnavailable"
              defaultMessage="Detailed evidence is unavailable for this original finding."
              description="Missing original evidence is explicit rather than fabricated."
            />
          </p>
        )}
      {finding.commit_detail || design ? (
        <OriginalFindingEvidence
          finding={finding}
          refreshFinding={raw.refetch}
        />
      ) : (
        <RepositoryFindingDetail finding={finding} readOnly />
      )}
    </div>
  );
}

function RepresentativeReportNotice({
  finding,
}: {
  finding: DefenseFactoryResponse<"findings_get">;
}) {
  return (
    <section className="space-y-2 text-sm text-secondary">
      <OriginalReportLink finding={finding} />
      <CommitReportVersionNotice finding={finding} />
    </section>
  );
}

function OriginalReportLink({
  finding,
  returnState,
}: {
  finding: DefenseFactoryResponse<"findings_get">;
  returnState?: {
    expandedFindingEvidence?: string;
    expandedFindingSourceEvidence?: string;
  };
}) {
  const { rawFindingUrl } = useFindingDetailUrls();
  const location = useLocation();
  const link = useRef<HTMLAnchorElement>(null);
  const returning =
    !!returnState && location.state?.returnToReportLink === finding.id;
  useEffect(() => {
    if (returning) link.current?.focus();
  }, [returning]);
  return (
    <p
      className="text-sm text-secondary"
      hidden={
        returnState &&
        !returnState.expandedFindingEvidence &&
        !returnState.expandedFindingSourceEvidence
      }
    >
      <AppLink
        ref={link}
        to={{
          pathname: rawFindingUrl(finding.id),
          search: location.search,
          hash: location.hash,
        }}
        state={
          returnState
            ? {
                ...location.state,
                ...returnState,
                // Return to the focused link, whose position can move as the report expands.
                workbenchScrollEntry: undefined,
                returnToReportLink: finding.id,
              }
            : location.state
        }
        className="underline"
      >
        {returnState ? (
          <FormattedMessage
            id="defenseFactory.canonical.originalReport"
            defaultMessage="{kind, select, pr_review {View original PR review} commit_scan {View original commit report} other {View original scan report}}"
            values={{ kind: finding.source.kind }}
            description="Link below the open analysis or source evidence section that opens the original observation report."
          />
        ) : (
          <FormattedMessage
            id="defenseFactory.canonical.original"
            defaultMessage="View original evidence"
            description="Open the read-only original finding."
          />
        )}
      </AppLink>
    </p>
  );
}

function CommitReportVersionNotice({
  finding,
}: {
  finding: DefenseFactoryResponse<"findings_get">;
}) {
  return (
    <>
      {finding.source.kind === "commit_scan" && (
        <p className="text-sm text-secondary">
          <FormattedMessage
            id="defenseFactory.canonical.rawCommitVersion"
            defaultMessage="This is the currently available commit report, which may have changed since it was linked. Historical report versions may be unavailable."
            description="Avoid presenting a mutable commit report as an immutable historical snapshot."
          />
        </p>
      )}
    </>
  );
}

function RawFindingCanonicalLink({ id }: { id: string }) {
  const { canonicalFindingUrl } = useFindingDetailUrls();
  const location = useLocation();
  const resolution = useCanonicalFindingResolution(id);
  if (
    resolution.isPending ||
    (resolution.isFetching && !resolution.isFetchedAfterMount)
  )
    return (
      <p className="text-sm text-secondary" role="status">
        <FormattedMessage
          id="defenseFactory.canonical.rawResolving"
          defaultMessage="Loading"
          description="Loading the authorized canonical link while original evidence remains readable."
        />
      </p>
    );
  if (resolution.error)
    return (
      <div className="space-y-2">
        <p className="text-sm text-secondary">
          <FormattedMessage
            id="defenseFactory.canonical.rawResolutionError"
            defaultMessage="The canonical finding could not be loaded. You can still inspect this original evidence."
            description="Canonical navigation failed without blocking read-only evidence."
          />
        </p>
        <RequestRetry
          retrying={resolution.isFetching}
          retry={() => resolution.refetch()}
        />
      </div>
    );
  const canonicalId = resolution.data?.canonical_finding_id;
  if (!canonicalId)
    return (
      <p className="text-sm text-secondary">
        <FormattedMessage
          id="defenseFactory.canonical.unmapped"
          defaultMessage="No canonical finding is available for this observation."
          description="No current authorized canonical assignment for a raw finding."
        />
      </p>
    );
  return (
    <AppLink
      to={{
        pathname: canonicalFindingUrl(canonicalId),
        search: location.search,
        hash: location.hash,
      }}
      state={location.state}
      className="underline"
    >
      <FormattedMessage
        id="defenseFactory.canonical.openCanonical"
        defaultMessage="Open canonical finding"
        description="Open the authorized canonical finding for this read-only observation."
      />
    </AppLink>
  );
}

function FindingPageState(props: ComponentProps<typeof WorkbenchState>) {
  return (
    <section className="df-finding-detail">
      <FindingDetailToolbar />
      <WorkbenchState {...props} />
    </section>
  );
}
