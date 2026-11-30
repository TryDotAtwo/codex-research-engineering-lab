import { useQuery } from "@tanstack/react-query";
import { useCallback, type RefCallback } from "react";
import { FormattedMessage } from "react-intl";

import { AppLink } from "./link";
import {
  isCanonicalFindingId,
  isFindingMembershipId,
  publishedFindingPath,
} from "./published-finding";
import { useCloud } from "./app-context";
import { securityClient } from "./client";
import type { DefenseFactoryResponse } from "./contract";
import type { DefenseFactoryReportActivity } from "./native-imports";
import { canOpenReportImports } from "./private-import-access";
import { matchesAssessmentSelection } from "./private-assessment-selection";
import type { PrivateImportIdentity } from "./private-import-scope";

export type ActivityRow = Extract<
  Awaited<ReturnType<DefenseFactoryReportActivity["listJobResults"]>>,
  { status: "ok" }
>["page"]["data"][number];

// Automatic sharing starts only after the assessor records a reportable decision.
export function importRowDisposition(row: ActivityRow) {
  switch (row.intake_status) {
    case "reportable":
    case "suppressed":
    case "deferred":
    case "not_applicable":
      return row.intake_status;
    case "missing_severity":
    case "permission_withdrawn":
    case "enrolling":
    case "source_committed":
    case "matching":
      return "reportable";
    default:
      return row.intake_status
        ? undefined
        : row.assessment?.assessment?.disposition;
  }
}

export type DecisionRow = Pick<
  ActivityRow,
  | "imported_finding_id"
  | "intake_status"
  | "assessment_reserved"
  | "canonical_finding_id"
  | "membership_id"
  | "publication_outcome"
> & {
  assessment?:
    | ActivityRow["assessment"]
    | DefenseFactoryResponse<"imported_findings_assessments_get">;
};

export function ReportRowStatus({ row }: { row: ActivityRow }) {
  const status =
    row.assessment?.assessment?.disposition ??
    row.assessment?.status ??
    (row.assessment_reserved ? "reserved" : row.outcome);
  return (
    <FormattedMessage
      id="defenseFactory.activity.findingResult"
      defaultMessage="{status, select, reportable {Reportable} deferred {Deferred} suppressed {Suppressed} not_applicable {Not applicable} error {Rejected} unprocessed {Unprocessed} created {Saved} updated {Updated} unchanged {Unchanged} failed {Assessment failed} canceled {Canceled} cancel_requested {Cancelling} reserved {Requested} queued {Queued} completed {Assessed} other {Assessing}}"
      values={{ status }}
    />
  );
}

export function restoreImportLinkFocus(
  link: HTMLAnchorElement | null | undefined,
  href: string | undefined,
) {
  if (
    link?.isConnected &&
    link.href === href &&
    document.activeElement === document.body &&
    document.hasFocus() &&
    link.getClientRects().length > 0
  ) {
    link.focus({ preventScroll: true });
  }
}

export function ReportRowDecision({
  row,
  historical = false,
  jobId,
  sharedLinkRef,
}: {
  row: DecisionRow;
  historical?: boolean;
  jobId?: string;
  sharedLinkRef?: RefCallback<HTMLAnchorElement>;
}) {
  if (!row.imported_finding_id) return null;
  const assessment = row.assessment,
    verdict = assessment?.assessment;
  return (
    <div className="space-y-2">
      {assessment && verdict ? (
        <>
          {historical && (
            <p className="font-medium text-token-text-primary">
              <FormattedMessage
                id="defenseFactory.activity.rowDisposition"
                defaultMessage="{verdict, select, reportable {Reportable} deferred {Deferred} suppressed {Suppressed} not_applicable {Not applicable} other {Assessment complete}}"
                values={{ verdict: verdict.disposition }}
              />
            </p>
          )}
          <p className="wrap-anywhere text-token-text-primary">
            {verdict.rationale}
          </p>
          {verdict.disposition === "deferred" &&
            verdict.proof_gaps.length > 0 && (
              <div>
                <FormattedMessage
                  id="defenseFactory.activity.reassessmentEvidence"
                  defaultMessage="Evidence needed for reassessment"
                />
                <ul className="list-inside list-disc">
                  {verdict.proof_gaps.map((gap, i) => (
                    <li key={i}>{gap}</li>
                  ))}
                </ul>
              </div>
            )}
          <details className="text-xs text-token-text-secondary">
            <summary className="cursor-pointer">
              <FormattedMessage
                id="defenseFactory.activity.assessedEvidence"
                defaultMessage="Assessed evidence"
              />
            </summary>
            <p className="mt-1 wrap-anywhere">
              <FormattedMessage
                id="defenseFactory.activity.assessedVersion"
                defaultMessage="Assessed evidence version {version} in {repository} at {commit}."
                values={{
                  version: assessment.source.observation_version,
                  repository: assessment.target.repo_id,
                  commit: assessment.target.commit_sha,
                }}
              />
            </p>
          </details>
        </>
      ) : !row.intake_status ? (
        <p>
          <FormattedMessage
            id="defenseFactory.activity.rowAssessmentProgress"
            defaultMessage="{status, select, unknown {No assessment decision was recorded on this import row.} reserved {Assessment requested. A result is not available.} failed {Assessment failed.} canceled {Assessment canceled.} cancel_requested {Assessment cancellation requested.} queued {Assessment queued.} completed {Assessment complete.} other {Assessment in progress.}}"
            values={{
              status:
                assessment?.status ??
                (row.assessment_reserved ? "reserved" : "unknown"),
            }}
          />
        </p>
      ) : null}
      {row.canonical_finding_id && row.membership_id && (
        <AppLink
          ref={sharedLinkRef}
          data-assessment-job={jobId}
          to={publishedFindingPath({
            canonicalId: row.canonical_finding_id,
            membershipId: row.membership_id,
          })}
          className="underline"
        >
          {row.publication_outcome === "created" ? (
            <FormattedMessage
              id="defenseFactory.activity.createdIssue"
              defaultMessage="Created a shared issue"
            />
          ) : row.publication_outcome === "attached" ? (
            <FormattedMessage
              id="defenseFactory.activity.attachedEvidence"
              defaultMessage="Added evidence to an existing issue"
            />
          ) : (
            <FormattedMessage
              id="defenseFactory.activity.published"
              defaultMessage="Open shared issue"
            />
          )}
        </AppLink>
      )}
    </div>
  );
}

// Native import rows can carry an assessment ID without its verdict or publication receipt.
// Read it only while its row is expanded, using the same owner read as the assessment detail.
export function SavedRunDecision({
  row,
  assessmentId,
  findingId,
  scope,
  contextVersion,
  jobId,
  focusHref,
}: {
  row: ActivityRow;
  assessmentId: string;
  findingId: string;
  scope: PrivateImportIdentity;
  contextVersion: string;
  jobId: string;
  focusHref?: string;
}) {
  const cloud = useCloud();
  const restoreSharedLink = useCallback(
    (link: HTMLAnchorElement | null) => restoreImportLinkFocus(link, focusHref),
    [focusHref],
  );
  const canRead = canOpenReportImports(cloud);
  const read = useQuery({
    queryKey: [
      "import-row-saved-decision",
      scope,
      contextVersion,
      findingId,
      row.observation_id,
      row.version,
      assessmentId,
    ],
    enabled: canRead,
    queryFn: async () => {
      const context = await securityClient.request({
        operation: "finding_import_context_get",
      });
      if (!context.can_read || context.context_version !== contextVersion)
        throw new Error("Import context changed");
      const path = { imported_finding_id: findingId };
      const [report, saved] = await Promise.all([
        securityClient.request({
          operation: "imported_findings_get",
          parameters: { path },
        }),
        securityClient.request({
          operation: "imported_findings_assessments_get",
          parameters: { path: { ...path, assessment_id: assessmentId } },
        }),
      ]);
      if (report.id !== findingId || !row.observation_id)
        throw new Error("Finding changed");
      const observation =
        report.observation.id === row.observation_id
          ? report.observation
          : await securityClient.request({
              operation: "imported_observations_get",
              parameters: {
                path: { ...path, observation_id: row.observation_id },
              },
            });
      if (
        observation.id !== row.observation_id ||
        observation.version !== row.version ||
        observation.imported_finding_id !== findingId ||
        !matchesAssessmentSelection(saved, assessmentId, report, observation)
      )
        throw new Error(
          "Assessment does not belong to this observation or current repository selection",
        );
      return saved;
    },
    refetchInterval: ({ state }) =>
      !state.error && state.data?.publication?.status === "pending"
        ? 5000
        : false,
    retry: false,
    gcTime: 0,
    staleTime: 0,
    refetchOnMount: "always",
  });
  const saved =
    canRead && read.isFetchedAfterMount && !read.isFetching && !read.error
      ? read.data
      : undefined;
  if (read.isError)
    return (
      <p role="status">
        <FormattedMessage
          id="defenseFactory.activity.decisionReadFailed"
          defaultMessage="Couldn’t verify the saved result. Open the private assessment to check access."
        />
      </p>
    );
  if (!saved || saved.status !== "completed" || !saved.assessment)
    return <ReportRowDecision row={row} />;
  const receipt = saved.publication;
  const published =
    saved.assessment.disposition === "reportable" &&
    receipt?.status === "published" &&
    receipt.assessment_id === assessmentId &&
    receipt.canonical_finding_id &&
    isCanonicalFindingId(receipt.canonical_finding_id) &&
    receipt.membership_id &&
    isFindingMembershipId(receipt.membership_id);
  return (
    <ReportRowDecision
      sharedLinkRef={restoreSharedLink}
      jobId={jobId}
      row={{
        ...row,
        assessment: saved,
        canonical_finding_id: published
          ? (receipt.canonical_finding_id ?? null)
          : null,
        membership_id: published ? receipt.membership_id : null,
        publication_outcome:
          published &&
          row.membership_id === receipt.membership_id &&
          row.canonical_finding_id === receipt.canonical_finding_id
            ? row.publication_outcome
            : null,
      }}
    />
  );
}
