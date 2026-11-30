import type { DefenseFactoryImportJobReadResult } from "./native-imports";
import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { FormattedMessage } from "react-intl";

import { getImportUploads } from "./client";
import type { PrivateImportIdentity } from "./private-import-scope";
import { WorkbenchButton } from "./workbench/controls";
import { importRowDisposition, type ActivityRow } from "./report-row-decision";

// The committed reader may withhold a changing publication. A missing link
// cannot distinguish that case from an assessment that was never published.
function visiblePublications(rows: ActivityRow[]) {
  const memberships = new Map<
    string,
    { issue: string; outcome: ActivityRow["publication_outcome"] }
  >();
  const issues = new Set<string>();
  for (const row of rows) {
    if (importRowDisposition(row) !== "reportable") continue;
    const {
      membership_id: id,
      canonical_finding_id: issue,
      publication_outcome: outcome,
    } = row;
    if (!id || !issue) return;
    const previous = memberships.get(id);
    if (previous && (previous.issue !== issue || previous.outcome !== outcome))
      return;
    memberships.set(id, { issue, outcome });
    issues.add(issue);
  }
  if (!memberships.size) return;
  const outcomes = [...memberships.values()].map((link) => link.outcome);
  const created = outcomes.filter((outcome) => outcome === "created").length;
  const attached = outcomes.filter((outcome) => outcome === "attached").length;
  return {
    memberships: memberships.size,
    canonical_findings: issues.size,
    created,
    attached,
    outcome_unrecorded: memberships.size - created - attached,
  };
}

type Summary = NonNullable<
  Extract<DefenseFactoryImportJobReadResult, { status: "ok" }>["job"]["summary"]
>;

async function readSummary(
  jobId: string,
  version: string,
  signal: AbortSignal,
  onAccessLost: () => void,
) {
  const host = await getImportUploads();
  if (!host) throw new Error("Import history unavailable");
  try {
    signal.throwIfAborted();
    const context = await host.getContext();
    if (
      !context.can_read ||
      context.context_version !== version ||
      context.nativeJobSummaryVersion !== 1 ||
      !host.getJob
    ) {
      onAccessLost();
      throw new Error("Import context changed");
    }
    const receipt = await host.getJob(jobId, version, {
      include_summary: true,
    });
    if (receipt.status !== "ok") {
      if ([401, 403, 404, 410, 412].includes(receipt.httpStatus))
        onAccessLost();
      throw new Error(receipt.code);
    }
    if (receipt.job.id !== jobId) {
      onAccessLost();
      throw new Error("Report unavailable");
    }
    return receipt.job.summary ?? null;
  } finally {
    await host.cancel().catch(() => {});
  }
}

export function useReportSummary(
  scope: PrivateImportIdentity,
  jobId: string | undefined,
  version: string | undefined,
  onAccessLost: () => void,
) {
  return useQuery({
    queryKey: ["private-job-summary", scope, jobId, version],
    queryFn: ({ signal }) =>
      jobId && version
        ? readSummary(jobId, version, signal, onAccessLost)
        : null,
    enabled: Boolean(jobId && version),
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
    refetchInterval: ({ state }) =>
      !state.error && state.data?.state === "building" ? 5000 : false,
    retry: false,
    gcTime: 0,
  });
}

export function SourceRowCount({ count }: { count: number }) {
  return (
    <FormattedMessage
      id="defenseFactory.activity.sourceRows"
      defaultMessage="{count, plural, one {# source row} other {# source rows}}"
      values={{ count }}
    />
  );
}

export function ReportDecisionSummary({
  rows,
  total,
  completePage,
  rejected,
  mappingAction,
  summarySupported,
  onReviewMapping,
  onReviewRejected,
  verified,
}: {
  rows: ActivityRow[];
  total: number;
  verified: Summary | null;
  summarySupported: boolean;
  onReviewMapping?: () => void;
  onReviewRejected?: () => void;
  completePage: boolean;
  rejected?: number;
  mappingAction?: ReactNode;
}) {
  const firstError = rows.find((row) => row.outcome === "error");
  const dispositions =
    completePage && !summarySupported
      ? rows
          .map(importRowDisposition)
          .filter(
            (disposition) => disposition !== undefined && disposition !== null,
          )
      : undefined;
  const ready = verified?.state === "ready" ? verified : undefined;
  const publications = summarySupported
    ? ready?.visible_publication
    : completePage
      ? visiblePublications(rows)
      : undefined;
  const assessed = summarySupported
    ? ready
      ? Object.values(ready.dispositions).reduce((sum, n) => sum + n, 0)
      : undefined
    : dispositions?.length;
  const reportable = summarySupported
    ? ready?.dispositions.reportable
    : dispositions?.filter((disposition) => disposition === "reportable")
        .length;
  return (
    <div className="space-y-3">
      {assessed === undefined && reportable === undefined ? (
        <p className="text-sm text-token-text-secondary">
          <SourceRowCount count={total} />
          {rejected !== undefined && rejected > 0 && (
            <>
              {" · "}
              <FormattedMessage
                id="defenseFactory.activity.ingestionRejected"
                defaultMessage="{count, number} rejected"
                values={{ count: rejected }}
              />
            </>
          )}
        </p>
      ) : (
        <dl className="flex flex-wrap items-baseline gap-x-6 gap-y-2">
          {[
            [
              <FormattedMessage
                id="defenseFactory.activity.summaryRows"
                defaultMessage="Source rows"
              />,
              total,
            ],
            [
              <FormattedMessage
                id="defenseFactory.activity.summaryAssessed"
                defaultMessage="Assessed"
              />,
              assessed,
            ],
            [
              <FormattedMessage
                id="defenseFactory.activity.summaryReportable"
                defaultMessage="Reportable"
              />,
              reportable,
            ],
            [
              <FormattedMessage
                id="defenseFactory.activity.summaryRejected"
                defaultMessage="Rejected"
              />,
              rejected || undefined,
            ],
          ].map(([label, value], i) =>
            value == null ? null : (
              <div key={i} className="flex items-baseline gap-1.5">
                <dt className="text-xs text-token-text-secondary">{label}</dt>
                <dd className="font-medium tabular-nums">{value}</dd>
              </div>
            ),
          )}
        </dl>
      )}
      {mappingAction ??
        (ready?.needs_mapping && onReviewMapping ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>
              <FormattedMessage
                id="defenseFactory.activity.mappingCount"
                defaultMessage="{count, plural, one {# finding needs a repository} other {# findings need a repository}}"
                values={{ count: ready.needs_mapping }}
              />
            </span>
            <WorkbenchButton onClick={onReviewMapping}>
              <FormattedMessage
                id="defenseFactory.activity.reviewFindings"
                defaultMessage="Review findings"
              />
            </WorkbenchButton>
          </div>
        ) : null)}
      {!firstError &&
        rejected !== undefined &&
        rejected > 0 &&
        onReviewRejected && (
          <button
            type="button"
            className="text-left text-xs text-token-text-secondary underline underline-offset-2"
            onClick={onReviewRejected}
          >
            <FormattedMessage
              id="defenseFactory.activity.filterRejected"
              defaultMessage="{count, plural, one {Review the rejected source row} other {Review # rejected source rows}}"
              values={{ count: rejected }}
            />
          </button>
        )}
      {firstError && rejected !== undefined && (
        <details
          className={
            mappingAction
              ? "text-xs text-token-text-secondary"
              : "rounded-xl border border-token-border-light px-4 py-3"
          }
        >
          <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 text-sm font-medium [&::-webkit-details-marker]:hidden">
            <FormattedMessage
              id="defenseFactory.activity.reviewRejected"
              defaultMessage="{count, plural, one {One source row was rejected} other {# source rows were rejected}}"
              values={{ count: rejected }}
            />
            <span className="text-token-text-secondary">
              <FormattedMessage
                id="defenseFactory.activity.reviewRow"
                defaultMessage="Review row {row}"
                values={{ row: firstError.record.record_index + 1 }}
              />{" "}
              ›
            </span>
          </summary>
          <p className="mt-2 wrap-anywhere text-token-text-secondary">
            {firstError.error?.message}
          </p>
          {firstError.error?.code === "invalid_record" && (
            <p className="mt-1 text-token-text-secondary">
              <FormattedMessage
                id="defenseFactory.activity.fixRecord"
                defaultMessage="Correct this row in the source report, then import the corrected report."
              />
            </p>
          )}
        </details>
      )}
      {publications && (
        <details className="text-sm text-token-text-secondary">
          <summary className="cursor-pointer">
            <FormattedMessage
              id="defenseFactory.activity.publishedEvidence"
              defaultMessage="Published evidence"
            />
          </summary>
          <p className="mt-1">
            <FormattedMessage
              id="defenseFactory.activity.visiblePublications"
              defaultMessage="{memberships, plural, one {# visible publication} other {# visible publications}} on {issues, plural, one {# shared issue} other {# shared issues}}."
              values={{
                memberships: publications.memberships,
                issues: publications.canonical_findings,
              }}
            />
            {publications.created > 0 && (
              <>
                {" "}
                <FormattedMessage
                  id="defenseFactory.activity.createdCount"
                  defaultMessage="{count} created a new issue."
                  values={{ count: publications.created }}
                />
              </>
            )}
            {publications.attached > 0 && (
              <>
                {" "}
                <FormattedMessage
                  id="defenseFactory.activity.attachedCount"
                  defaultMessage="{count} added evidence to an existing issue."
                  values={{ count: publications.attached }}
                />
              </>
            )}
            {publications.outcome_unrecorded > 0 && (
              <>
                {" "}
                <FormattedMessage
                  id="defenseFactory.activity.unknownPublicationActions"
                  defaultMessage="{count, plural, one {# publication has no recorded action.} other {# publications have no recorded action.}}"
                  values={{ count: publications.outcome_unrecorded }}
                />
              </>
            )}
          </p>
        </details>
      )}
    </div>
  );
}
