import { useMutation } from "@tanstack/react-query";
import { stopScannerPublication } from "./client";
import type {
  DefenseFactoryImportContext,
  DefenseFactoryImportJobReadResult,
  DefenseFactoryReportActivity,
} from "./native-imports";
import { ChevronRight } from "@oai/ds/icons/chevron-right";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useLayoutEffect, useState } from "react";
import { defineMessage, FormattedMessage, useIntl } from "react-intl";

import { useLocation } from "react-router";
import { useCloud } from "./app-context";
import { getImportUploads } from "./client";
import { AppLink } from "./link";
import type { FileImportRequest } from "./pending-import-request";
import {
  canOpenReportImports,
  PrivateImportScope,
  type PrivateImportIdentity,
} from "./private-import-scope";
import { ReportFileDownloads } from "./report-file-downloads";
import { ReportPublicationControl } from "./report-publication-control";
import { ReportImportTargetGroups } from "./report-import-target-groups";
import { ReportAttemptHistory } from "./report-attempt-history";
import {
  ReportDecisionSummary,
  SourceRowCount,
  useReportSummary,
} from "./report-decision-summary";
import { ScannerProviderMark } from "./scanner-provider-mark";
import {
  hasPendingAssessment,
  ImportRunStatus,
} from "./scanner-intake-progress";
import {
  importRowDisposition,
  ReportRowDecision,
  ReportRowStatus,
  SavedRunDecision,
  restoreImportLinkFocus,
} from "./report-row-decision";
import { ReportRunAssessment } from "./report-run-assessment";
import { WorkbenchBadge, WorkbenchButton } from "./workbench/controls";
import { findingProviderLabels } from "./workbench/finding-source-types";
import { WorkbenchTableContainer, WorkbenchState } from "./workbench/layout";
import { WorkbenchPagination } from "./workbench/pagination";

type Cursor = { token: string; contextVersion: string };

const jobStatus = defineMessage({
  id: "defenseFactory.activity.jobStatus",
  defaultMessage:
    "{status, select, queued {Queued} in_progress {Importing} cancelling {Cancelling} completed {Report imported} failed {Import failed} cancelled {Import cancelled} other {Checking progress}}",
  description: "Current processing state of a private report.",
});

const outcomes = [
  "created",
  "updated",
  "unchanged",
  "error",
  "unprocessed",
] as const;

const resultFilters = [
  "rejected",
  "reportable",
  "deferred",
  "suppressed",
  "not_applicable",
  "needs_mapping",
] as const;
type ResultFilter = (typeof resultFilters)[number];
const filterNames = defineMessage({
  id: "defenseFactory.activity.resultFilterValue",
  defaultMessage:
    "{value, select, rejected {Rejected input} reportable {Reportable} deferred {Deferred} suppressed {Suppressed} not_applicable {Not applicable} needs_mapping {Needs repository} other {All results}}",
});

type ResultReader = DefenseFactoryReportActivity["listJobResults"];

// A signed filter can examine a bounded window without finding a match. Continue
// with the server's cursor until there is a matching page or the run is exhausted.
async function readResultPage(
  read: ResultReader,
  jobId: string,
  version: string,
  filter: ResultFilter | undefined,
  token: string | undefined,
  limit: number,
  signal: AbortSignal,
) {
  const seen = new Set<string>();
  for (;;) {
    signal.throwIfAborted();
    if (token) {
      if (seen.has(token))
        throw new Error("Import result cursor did not advance");
      seen.add(token);
    }
    const query = {
      limit,
      page: token,
      ...(filter === "rejected"
        ? { outcome: "error" as const }
        : filter
          ? { decision_filter: filter }
          : {}),
    };
    const result = await read(jobId, query, version);
    if (result.status !== "ok") throw new Error(result.code);
    if (!filter || result.page.data.length || !result.page.has_more)
      return result.page;
    if (!result.page.next) throw new Error("Missing import result cursor");
    token = result.page.next;
  }
}

type JobReceipt = Extract<
  DefenseFactoryImportJobReadResult,
  { status: "ok" }
>["job"];

function sourceRowCount(job: Pick<JobReceipt, "counts" | "status">) {
  const counts = job.counts;
  if (
    "total" in counts &&
    typeof counts.total === "number" &&
    Number.isSafeInteger(counts.total) &&
    counts.total >= 0
  )
    return counts.total;
  if (job.status !== "completed") return undefined;
  return outcomes.reduce<number | undefined>((sum, outcome) => {
    const count = counts[outcome];
    return sum === undefined || count === undefined ? undefined : sum + count;
  }, 0);
}

function fileImportProvider(input: JobReceipt["input"] | undefined) {
  if (input?.type !== "file") return undefined;
  switch (input.format) {
    case "snyk.issues_csv.v1":
    case "snyk.sarif.v2_1_0":
    case "snyk.open_source_json.v1":
      return "snyk";
    case "endor.findings_json.v1":
    case "endor.sarif.v1":
      return "endor";
    case "wiz.vulnerability_json.v1":
      return "wiz";
    default:
      return undefined;
  }
}

function importProvider(
  job?: Pick<JobReceipt, "input" | "scan_provider"> & {
    source?: { provider: string };
  },
) {
  const provider = job?.source?.provider;
  return (
    job?.scan_provider ??
    (provider === "snyk" ||
    provider === "wiz" ||
    provider === "endor" ||
    provider === "github"
      ? provider
      : fileImportProvider(job?.input))
  );
}

function importTitle(provider: JobReceipt["scan_provider"]) {
  return provider ? (
    <FormattedMessage
      id="defenseFactory.activity.providerImport"
      defaultMessage="{provider} import"
      values={{
        provider:
          provider === "github" ? "GitHub" : findingProviderLabels[provider],
      }}
    />
  ) : (
    <FormattedMessage
      id="defenseFactory.activity.findingsImport"
      defaultMessage="Findings import"
    />
  );
}

function reportInputDescription(
  input: Exclude<JobReceipt["input"], { type: "file" }>,
) {
  return (
    <p className="wrap-anywhere">
      {input.type === "retry" ? (
        <FormattedMessage
          id="defenseFactory.activity.retryOf"
          defaultMessage="Retry of {id}"
          values={{ id: input.import_id }}
        />
      ) : (
        <FormattedMessage
          id="defenseFactory.activity.batch"
          defaultMessage="{count, plural, one {# record in this batch} other {# records in this batch}}"
          values={{ count: input.record_count }}
        />
      )}
    </p>
  );
}

type ActivitySelection = {
  jobId?: string;
  source?: {
    provider: FileImportRequest["source"]["provider"];
    source_key?: string;
  };
  recent?: boolean;
  inDialog?: boolean;
};

function RecentImportWork({ scope }: { scope: PrivateImportIdentity }) {
  const query = useQuery({
    queryKey: ["private-import-work", scope],
    queryFn: async ({ signal }) => {
      const host = await getImportUploads();
      if (!host) return null;
      try {
        const context = await host.getContext();
        const version = context.context_version;
        if (
          !context.can_read ||
          !version ||
          context.nativeActivityVersion !== 1 ||
          !host.listJobs
        )
          return null;
        signal.throwIfAborted();
        const jobs = await host.listJobs({ limit: 3 }, version);
        if (jobs.status !== "ok") throw new Error(jobs.code);
        const matches = [];
        let more = jobs.page.has_more || !!jobs.page.next;
        for (const job of jobs.page.data.slice(0, 3)) {
          signal.throwIfAborted();
          if (["queued", "in_progress", "cancelling"].includes(job.status)) {
            matches.push({ job, mapping: null });
          } else if (
            "nativeResultFiltersVersion" in context &&
            context.nativeResultFiltersVersion === 1 &&
            context.nativeTargetGroupVersion === 1 &&
            host.listJobResults
          ) {
            const filter = {
              limit: 1,
              decision_filter: "needs_mapping" as const,
            };
            const result = await host.listJobResults(job.id, filter, version);
            if (result.status !== "ok") throw new Error(result.code);
            const mapping = result.page.data[0];
            if (mapping) matches.push({ job, mapping });
            else more ||= result.page.has_more || !!result.page.next;
          }
        }
        return { matches, more };
      } finally {
        await host.cancel().catch(() => {});
      }
    },
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
  const view = query.data;
  if (
    !view ||
    query.isFetching ||
    query.error ||
    (!view.matches.length && !view.more)
  )
    return null;
  const history = (
    <AppLink
      className="underline"
      to="/imports/activity"
      state={{ importOrigin: "findings" }}
    >
      <FormattedMessage
        id="defenseFactory.reportImport.myImports"
        defaultMessage="My recent imports"
      />
    </AppLink>
  );
  if (!view.matches.length) return history;
  const needsMapping = view.matches.filter((match) => match.mapping);
  const active = view.matches.filter((match) => !match.mapping);
  return (
    <details className="rounded-lg border border-token-border-light px-4 py-3 text-sm">
      <summary className="cursor-pointer font-medium">
        {needsMapping.length > 0 && (
          <FormattedMessage
            id="defenseFactory.findings.recentNeedsRepository"
            defaultMessage="{count, plural, one {# recent import needs a repository} other {# recent imports need a repository}}"
            values={{ count: needsMapping.length }}
          />
        )}
        {needsMapping.length > 0 && active.length > 0 && " · "}
        {active.length > 0 && (
          <FormattedMessage
            id="defenseFactory.findings.recentInProgress"
            defaultMessage="{count, plural, one {# recent import in progress} other {# recent imports in progress}}"
            values={{ count: active.length }}
          />
        )}
      </summary>
      <ul className="divide-y divide-token-border-light">
        {[...needsMapping, ...active].map(({ job, mapping }) => (
          <li key={job.id} className="flex flex-wrap items-center gap-2 py-2">
            {importTitle(importProvider(job))}
            {mapping?.title && (
              <span className="break-words">{mapping.title}</span>
            )}
            <WorkbenchBadge>
              {mapping ? (
                <FormattedMessage
                  id="defenseFactory.findings.repositoryNeeded"
                  defaultMessage="Needs repository"
                />
              ) : (
                <FormattedMessage
                  {...jobStatus}
                  values={{ status: job.status }}
                />
              )}
            </WorkbenchBadge>
            <AppLink
              className="underline"
              to={`/imports/activity/${encodeURIComponent(job.id)}`}
              state={{
                importOrigin: "findings",
                ...(mapping && { mappingRecord: mapping.record.record_index }),
              }}
            >
              {mapping ? (
                <FormattedMessage
                  id="defenseFactory.activity.reviewMapping"
                  defaultMessage="Review repository mapping"
                />
              ) : (
                <FormattedMessage
                  id="defenseFactory.findings.viewImport"
                  defaultMessage="View import"
                />
              )}
            </AppLink>
          </li>
        ))}
      </ul>
      {history}
    </details>
  );
}

export function FindingsImportWork() {
  const cloud = useCloud();
  return canOpenReportImports(cloud) ? (
    <PrivateImportScope>
      {(scope) => <RecentImportWork scope={scope} />}
    </PrivateImportScope>
  ) : null;
}

export function ReportImportActivity(selection: ActivitySelection) {
  return (
    <PrivateImportScope>
      {(scope) => (
        <Activity
          key={JSON.stringify([
            scope.accountId,
            scope.userId,
            scope.workspaceId,
            selection.jobId,
            selection.recent,
            selection.source?.provider,
            selection.source?.source_key,
          ])}
          scope={scope}
          {...selection}
        />
      )}
    </PrivateImportScope>
  );
}

type ResultPage = Awaited<ReturnType<typeof readResultPage>>;
type RunResults = {
  kind: "results";
  context: DefenseFactoryImportContext;
  contextVersion: string;
  job: JobReceipt;
  page: ResultPage;
  filtersAvailable: boolean;
  summarySupported: boolean;
  canReadAttemptHistory: boolean;
  mappingRow?: ResultPage["data"][number];
};

async function readActivity(
  { jobId, source, recent }: ActivitySelection,
  cursor: Cursor | undefined,
  filter: ResultFilter | undefined,
  signal: AbortSignal,
  onReadRows: (results: RunResults) => void,
  onReadContext: (version?: string) => void,
) {
  if (!jobId && !source && !recent) return { kind: "select" as const };
  const host = await getImportUploads();
  if (!host) return { kind: "unavailable" as const };
  try {
    const context = await host.getContext();
    const contextVersion = context.context_version;
    if (jobId && !signal.aborted)
      onReadContext(
        context.can_read && context.nativeJobVersion === 1 && host.getJob
          ? contextVersion
          : undefined,
      );
    if (
      !context.can_read ||
      !contextVersion ||
      (cursor && cursor.contextVersion !== contextVersion)
    ) {
      throw new Error("Private import context changed");
    }
    const pagination = { limit: 20, page: cursor?.token };
    if (jobId) {
      if (context.nativeJobVersion !== 1 || !host.getJob)
        return { kind: "unavailable" as const };
      const summarySupported = context.nativeJobSummaryVersion === 1;
      const receipt = await host.getJob(jobId, contextVersion);
      if (receipt.status !== "ok" || receipt.job.id !== jobId)
        throw new Error("Report unavailable");
      const job = receipt.job;
      if (context.nativeActivityVersion !== 1 || !host.listJobResults) {
        return { kind: "receipt" as const, job, context, summarySupported };
      }
      const filtersAvailable =
        "nativeResultFiltersVersion" in context &&
        context.nativeResultFiltersVersion === 1;
      if (filter && !filtersAvailable)
        throw new Error("Result filtering unavailable");
      const read: ResultReader = (id, query, version) =>
        host.listJobResults!(id, query, version);
      const page = await readResultPage(
        read,
        jobId,
        contextVersion,
        filter,
        cursor?.token,
        20,
        signal,
      );
      signal.throwIfAborted();
      const results: RunResults = {
        kind: "results",
        context,
        contextVersion,
        job,
        page,
        filtersAvailable,
        summarySupported,
        canReadAttemptHistory: context.nativeRowAssessmentHistoryVersion === 1,
      };
      onReadRows(results);
      const positions = sourceRowCount(job);
      // The mapping predicate also checks assessment intent and any accepted or
      // reserved attempt. A null repository or withheld assessment alone is insufficient.
      let mappingRow =
        filter === "needs_mapping"
          ? page.data[0]
          : page.data.find((row) => row.intake_status === "needs_mapping");
      if (
        !mappingRow &&
        filter !== "needs_mapping" &&
        filtersAvailable &&
        positions !== undefined &&
        positions <= 20 &&
        context.nativeTargetGroupVersion === 1 &&
        ["completed", "failed", "cancelled"].includes(job.status)
      ) {
        const pending = await readResultPage(
          read,
          jobId,
          contextVersion,
          "needs_mapping",
          undefined,
          1,
          signal,
        );
        mappingRow = pending.data[0];
      }
      return { ...results, mappingRow };
    }
    if (context.nativeActivityVersion !== 1 || !host.listJobs)
      return { kind: "unavailable" as const };
    const result = await host.listJobs(
      source ? { ...source, ...pagination } : pagination,
      contextVersion,
    );
    if (result.status !== "ok") throw new Error(result.code);
    return { kind: "activity" as const, page: result.page, contextVersion };
  } catch (error) {
    if (jobId && !signal.aborted) onReadContext();
    throw error;
  } finally {
    await host.cancel().catch(() => {});
  }
}

function Activity({
  scope,
  jobId,
  source,
  recent,
  inDialog,
}: ActivitySelection & { scope: PrivateImportIdentity }) {
  const queries = useQueryClient();
  const intl = useIntl();
  const location = useLocation();
  const record = location.state?.mappingRecord;
  const mappingRecord =
    typeof record === "number" && Number.isSafeInteger(record) && record >= 0
      ? record
      : undefined;
  const stopSharing = useMutation({
    mutationFn: ({ id, version }: { id: string; version: string }) =>
      stopScannerPublication(id, version),
    onSuccess: () => void query.refetch(),
  });
  const [filter, setFilter] = useState<ResultFilter | undefined>(
    mappingRecord !== undefined ? "needs_mapping" : undefined,
  );
  const [pages, setPages] = useState<Cursor[]>([]);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const cursor = pages.at(-1);
  const [withdrawnProgressAt, setWithdrawnProgressAt] = useState<number>();
  const [rowRead, setRowRead] = useState<{
    results: RunResults;
    focusedLink: HTMLAnchorElement | null;
    href: string | undefined;
    signal: AbortSignal;
  }>();
  const query = useQuery({
    queryKey: [
      "private-import-activity",
      scope,
      jobId,
      source,
      recent,
      cursor,
      filter,
    ],
    queryFn: ({ signal }) => {
      const focused = document.activeElement;
      const focusedLink =
        focused instanceof HTMLAnchorElement &&
        focused.dataset.assessmentJob === jobId &&
        jobId !== undefined
          ? focused
          : null;
      const href = focusedLink?.href;
      setRowRead(undefined);
      return readActivity(
        { jobId, source, recent },
        cursor,
        filter,
        signal,
        (results) => setRowRead({ results, focusedLink, href, signal }),
        (version): void => {
          const previous = query.data;
          if (
            (previous?.kind === "results" || previous?.kind === "receipt") &&
            previous.context.context_version !== version
          ) {
            setWithdrawnProgressAt(query.dataUpdatedAt);
          }
        },
      );
    },
    refetchInterval: ({ state }) => {
      const view = state.data;
      if (
        !state.error &&
        view?.kind === "results" &&
        view.page.data.some(
          (row) =>
            (row.intake_status &&
              ["waiting", "assessing", "enrolling"].includes(
                row.intake_status,
              )) ||
            hasPendingAssessment(row),
        )
      )
        return 15000;
      return !cursor &&
        !state.error &&
        view &&
        (view.kind === "results" || view.kind === "receipt") &&
        ["queued", "in_progress", "cancelling"].includes(view.job.status)
        ? Math.max(1, view.job.poll_after_seconds ?? 5) * 1000
        : false;
    },
    retry: false,
    gcTime: 0,
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
  });
  // Keep a run's editors mounted but hidden while the host rechecks access.
  const cached =
    query.isFetchedAfterMount && !query.error && (jobId || !query.isFetching)
      ? query.data
      : undefined;
  const refreshingRun = Boolean(jobId && cached && query.isFetching);
  // The job receipt does not authorize each assessment. Use the newly read rows
  // while the separate lookup for findings needing a mapping finishes.
  const refreshed =
    refreshingRun &&
    cached?.kind === "results" &&
    rowRead &&
    !rowRead.signal.aborted &&
    rowRead.results.contextVersion === cached.contextVersion
      ? rowRead.results
      : undefined;
  const view = refreshed ?? cached;
  const checkingRun = refreshingRun && !refreshed;
  useLayoutEffect(() => {
    if (!checkingRun && !rowRead?.signal.aborted) {
      restoreImportLinkFocus(rowRead?.focusedLink, rowRead?.href);
    }
  }, [checkingRun, rowRead]);
  const knownPositions =
    view?.kind === "results" || view?.kind === "receipt"
      ? sourceRowCount(view.job)
      : undefined;
  const visibleRows = view?.kind === "results" ? view.page.data : [];
  const refreshActivity = () => {
    if (cursor) setPages([]);
    else void query.refetch();
  };
  const showProgress =
    !checkingRun || query.dataUpdatedAt !== withdrawnProgressAt;
  const job =
    showProgress && view && (view.kind === "results" || view.kind === "receipt")
      ? view.job
      : undefined;
  const contextVersion =
    view && (view.kind === "receipt" || view.kind === "results")
      ? view.context.context_version
      : undefined;
  const [summaryVersion, setSummaryVersion] = useState<string>();
  const canReadSummary =
    view?.kind === "results" || view?.kind === "receipt"
      ? view.summarySupported
      : undefined;
  useEffect(() => {
    if (query.error || canReadSummary === false) setSummaryVersion(undefined);
    else if (canReadSummary && contextVersion)
      setSummaryVersion(contextVersion);
  }, [canReadSummary, contextVersion, query.error]);
  const summary = useReportSummary(scope, jobId, summaryVersion, () => {
    // A denied summary invalidates every cached page of this job, including
    // activity that finished after this summary request started.
    setPages([]);
    void queries.resetQueries({
      queryKey: ["private-import-activity", scope, jobId],
    });
  });
  const refresh = () => {
    refreshActivity();
    if (canReadSummary && summaryVersion && summaryVersion === contextVersion)
      void summary.refetch();
  };
  const lastSummary =
    summaryVersion === contextVersion && !summary.error
      ? summary.data
      : undefined;
  const verified = summary.isFetching ? null : (lastSummary ?? null);
  const editorView = refreshed ? cached : view;
  const pendingMember =
    editorView?.kind !== "results"
      ? undefined
      : mappingRecord === undefined
        ? editorView.mappingRow
        : editorView.page.data.find(
            (row) =>
              row.record.record_index === mappingRecord &&
              filter === "needs_mapping",
          );
  const mappingAction = view?.kind === "results" && pendingMember && (
    <div
      className={
        refreshingRun
          ? "hidden"
          : "grid justify-items-start gap-2 rounded-xl border border-token-border-light p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center [&>section]:col-span-full"
      }
    >
      <p className="min-w-0 wrap-anywhere font-medium">
        {pendingMember.title?.trim() ? (
          <FormattedMessage
            id="defenseFactory.activity.findingNeedsRepository"
            defaultMessage="{title} needs a repository"
            values={{ title: pendingMember.title.trim() }}
          />
        ) : (
          <FormattedMessage
            id="defenseFactory.activity.oneFindingNeedsRepository"
            defaultMessage="A finding needs a repository"
          />
        )}
      </p>
      {scope.workspaceId &&
      view.context.nativeTargetGroupVersion === 1 &&
      ["completed", "failed", "cancelled"].includes(view.job.status) &&
      (mappingRecord !== undefined ||
        (knownPositions !== undefined && knownPositions <= 16)) ? (
        <ReportImportTargetGroups
          context={view.context}
          job={view.job}
          scope={scope}
          recordIndex={mappingRecord}
        />
      ) : (
        pendingMember.imported_finding_id &&
        pendingMember.observation_id && (
          <AppLink
            className="underline"
            to={`/imports/${encodeURIComponent(pendingMember.imported_finding_id)}?observation=${encodeURIComponent(pendingMember.observation_id)}`}
          >
            <FormattedMessage
              id="defenseFactory.activity.reviewMapping"
              defaultMessage="Review repository mapping"
            />
          </AppLink>
        )
      )}
    </div>
  );
  const provider = importProvider(job);
  const fullResultPage =
    view?.kind === "results" &&
    !filter &&
    !cursor &&
    !view.page.has_more &&
    !view.page.next &&
    visibleRows.length === knownPositions;
  const nativeDecisionsKnown =
    fullResultPage &&
    visibleRows.length > 0 &&
    visibleRows.every(
      (row) => importRowDisposition(row) || row.outcome === "error",
    );
  const canSummarizeRows =
    view?.kind === "results" &&
    !["queued", "in_progress", "cancelling"].includes(view.job.status) &&
    (nativeDecisionsKnown ||
      ("assessments_included" in view.page &&
        view.page.assessments_included === true));
  const filtersAvailable = view?.kind === "results" && view.filtersAvailable;
  const changeResultFilter = (next: ResultFilter | undefined) => {
    setFilter(next);
    setPages([]);
  };
  return (
    <section
      className={
        inDialog
          ? "flex min-w-0 flex-col gap-5 text-sm text-token-text-primary"
          : "mx-auto flex w-full max-w-5xl min-w-0 flex-col gap-5 py-4 text-sm text-token-text-primary sm:px-6 sm:py-6"
      }
    >
      {(!inDialog || jobId) && (
        <header
          className={
            jobId
              ? "flex flex-wrap items-start justify-between gap-3 rounded-xl border border-token-border-light p-5"
              : "flex flex-wrap items-start justify-between gap-3"
          }
        >
          <div className="min-w-0">
            <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight">
              {jobId && provider && (
                <ScannerProviderMark provider={provider} compact />
              )}
              {jobId ? (
                importTitle(provider)
              ) : (
                <FormattedMessage
                  id="defenseFactory.activity.recentTitle"
                  defaultMessage="Recent imports"
                />
              )}
            </h1>
            {job && provider && (
              <p className="mt-1 text-token-text-secondary">
                <FormattedMessage
                  id="defenseFactory.activity.privateReport"
                  defaultMessage="Private import run"
                />
              </p>
            )}
          </div>
          {job && (
            <ImportRunStatus
              status={job.status}
              rows={visibleRows}
              completePage={fullResultPage}
              rejected={(job.counts.error ?? 0) > 0}
              needsMapping={
                lastSummary?.state === "ready" && lastSummary.needs_mapping > 0
              }
            />
          )}
        </header>
      )}
      {checkingRun && (
        <>
          {showProgress && knownPositions !== undefined && (
            <p className="text-sm text-token-text-secondary">
              <SourceRowCount count={knownPositions} />
            </p>
          )}
          <WorkbenchState loading />
        </>
      )}
      {query.error ? (
        <WorkbenchState
          tone="danger"
          action={
            <WorkbenchButton
              color="outlineSurface"
              size="compact"
              onClick={refresh}
            >
              <FormattedMessage
                id="defenseFactory.activity.refresh"
                defaultMessage="Refresh"
              />
            </WorkbenchButton>
          }
        >
          <FormattedMessage
            id="defenseFactory.activity.failed"
            defaultMessage="Report activity could not be loaded. Refresh to check current access."
          />
        </WorkbenchState>
      ) : !view ? (
        <WorkbenchState loading />
      ) : view.kind === "select" ? (
        <WorkbenchState>
          <FormattedMessage
            id="defenseFactory.activity.select"
            defaultMessage="Open a run from recent imports in Findings or choose a report source in Settings."
          />
        </WorkbenchState>
      ) : view.kind === "unavailable" ? (
        <WorkbenchState>
          <FormattedMessage
            id="defenseFactory.activity.unsupported"
            defaultMessage="Import history is unavailable on this host."
          />
        </WorkbenchState>
      ) : (
        <div
          key={contextVersion}
          className={checkingRun ? "hidden" : "contents"}
        >
          {view.kind === "activity" ? (
            view.page.data.length > 0 && (
              <WorkbenchTableContainer fullWidth={false}>
                <ul className="divide-y divide-token-border-light">
                  {view.page.data.map((run) => {
                    const count = sourceRowCount(run);
                    return (
                      <li
                        key={run.id}
                        className="flex flex-wrap items-center justify-between gap-2 px-4 py-3"
                      >
                        <div className="min-w-0">
                          <AppLink
                            className="font-medium hover:underline"
                            to={`/imports/activity/${encodeURIComponent(run.id)}`}
                            replace={!!location.state?.backgroundLocation}
                            state={{
                              backgroundLocation:
                                location.state?.backgroundLocation,
                              scansReturnSearch:
                                location.state?.scansReturnSearch,
                              fromRecentImports: recent === true,
                              importOrigin:
                                location.pathname ===
                                "/app-settings/integrations"
                                  ? "settings"
                                  : location.state?.importOrigin,
                            }}
                          >
                            {importTitle(importProvider(run))}
                          </AppLink>
                          <p className="mt-1 flex flex-wrap gap-x-2 text-xs text-token-text-secondary">
                            {Number.isFinite(run.created_at) && (
                              <time
                                dateTime={new Date(
                                  run.created_at * 1000,
                                ).toISOString()}
                              >
                                {intl.formatDate(run.created_at * 1000, {
                                  dateStyle: "medium",
                                  timeStyle: "short",
                                })}
                              </time>
                            )}
                            {run.counts.total != null && (
                              <FormattedMessage
                                id="defenseFactory.activity.historyRows"
                                defaultMessage="{count, plural, one {# source row} other {# source rows}}"
                                values={{ count: run.counts.total }}
                              />
                            )}
                          </p>
                        </div>
                        <WorkbenchBadge>
                          {intl.formatMessage(jobStatus, {
                            status: run.status,
                          })}
                        </WorkbenchBadge>
                      </li>
                    );
                  })}
                </ul>
              </WorkbenchTableContainer>
            )
          ) : (
            <>
              {view.kind === "receipt" && (
                <p className="text-token-text-secondary">
                  <FormattedMessage
                    id="defenseFactory.activity.nativeRows"
                    defaultMessage="Row details are unavailable on this host."
                  />
                </p>
              )}
              {view.job.error && (
                <WorkbenchState variant="inline" tone="danger">
                  {view.job.error.message}
                </WorkbenchState>
              )}
              {knownPositions !== undefined ? (
                <ReportDecisionSummary
                  verified={verified}
                  rows={visibleRows}
                  total={knownPositions}
                  summarySupported={view.summarySupported}
                  onReviewRejected={
                    filtersAvailable
                      ? () => changeResultFilter("rejected")
                      : undefined
                  }
                  onReviewMapping={
                    filtersAvailable
                      ? () => changeResultFilter("needs_mapping")
                      : undefined
                  }
                  mappingAction={mappingAction}
                  rejected={view.job.counts.error}
                  completePage={fullResultPage && canSummarizeRows}
                />
              ) : (
                mappingAction
              )}
              {view.kind === "results" && (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-base font-semibold">
                      <FormattedMessage
                        id="defenseFactory.activity.findings"
                        defaultMessage="Findings"
                      />
                    </h2>

                    {view.filtersAvailable && (
                      <select
                        className="rounded-lg border border-token-border-light px-2 py-1 text-xs"
                        aria-label={intl.formatMessage({
                          id: "defenseFactory.activity.filterRun",
                          defaultMessage: "Filter findings in this report",
                        })}
                        value={filter ?? ""}
                        onChange={(event) => {
                          changeResultFilter(
                            resultFilters.find(
                              (value) => value === event.target.value,
                            ),
                          );
                        }}
                      >
                        {["", ...resultFilters].map((value) => (
                          <option key={value} value={value}>
                            {intl.formatMessage(filterNames, { value })}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                  {visibleRows.length > 0 && (
                    <WorkbenchTableContainer fullWidth={false}>
                      <div
                        className="flex items-center justify-between border-b border-token-border-light bg-token-bg-secondary px-4 py-2 text-xs text-token-text-secondary"
                        aria-hidden
                      >
                        <span>
                          <FormattedMessage
                            id="defenseFactory.activity.finding"
                            defaultMessage="Finding"
                          />
                        </span>
                        <span>
                          <FormattedMessage
                            id="defenseFactory.activity.result"
                            defaultMessage="Result"
                          />
                        </span>
                      </div>
                      <ul className="divide-y divide-token-border-light">
                        {visibleRows.map((row) => (
                          <ImportFindingRow
                            key={row.record.record_index}
                            row={row}
                            view={view}
                            filter={filter}
                            scope={scope}
                            refreshingRun={refreshingRun}
                            focusHref={
                              !rowRead?.signal.aborted
                                ? rowRead?.href
                                : undefined
                            }
                          />
                        ))}
                      </ul>
                    </WorkbenchTableContainer>
                  )}
                </>
              )}
            </>
          )}
          {((view.kind === "activity" && view.page.data.length === 0) ||
            (view.kind === "results" && visibleRows.length === 0)) && (
            <WorkbenchState>
              {view.kind === "activity" ? (
                <FormattedMessage
                  id="defenseFactory.activity.emptyPrivateHistory"
                  defaultMessage="{page, select, next {No imports on this page.} source {No imports for this source.} other {No private imports yet.}}"
                  values={{
                    page:
                      cursor || view.page.has_more || view.page.next
                        ? "next"
                        : source
                          ? "source"
                          : "first",
                  }}
                />
              ) : (
                <FormattedMessage
                  id="defenseFactory.activity.noRows"
                  defaultMessage="No findings match this view."
                />
              )}
            </WorkbenchState>
          )}
          {(view.kind === "activity" || view.kind === "results") &&
            (cursor || view.page.has_more) && (
              <div className="flex items-center justify-end gap-3 text-xs text-token-text-secondary">
                {view.kind === "results" && view.page.data.length > 0 && (
                  <span>
                    <FormattedMessage
                      id="defenseFactory.activity.pageFindings"
                      defaultMessage="{count, plural, one {# finding on this page} other {# findings on this page}}"
                      values={{ count: view.page.data.length }}
                    />
                  </span>
                )}
                <WorkbenchPagination
                  busy={query.isFetching}
                  canGoPrevious={Boolean(cursor)}
                  canGoNext={Boolean(view.page.next)}
                  previousLabel={intl.formatMessage({
                    id: "defenseFactory.activity.previous",
                    defaultMessage: "Previous page",
                  })}
                  nextLabel={intl.formatMessage({
                    id: "defenseFactory.activity.next",
                    defaultMessage: "Next page",
                  })}
                  onPrevious={() =>
                    setPages((previous) => previous.slice(0, -1))
                  }
                  onNext={() => {
                    const token = view.page.next;
                    if (token)
                      setPages((previous) => [
                        ...previous,
                        { token, contextVersion: view.contextVersion },
                      ]);
                  }}
                />
              </div>
            )}
          {(view.kind === "receipt" || view.kind === "results") && (
            <details
              hidden={refreshingRun}
              open={optionsOpen}
              onToggle={(event) => setOptionsOpen(event.currentTarget.open)}
              className="border-t border-token-border-light pt-3 text-sm text-token-text-secondary"
            >
              <summary className="cursor-pointer">
                <FormattedMessage
                  id="defenseFactory.activity.reportOptions"
                  defaultMessage="Report details and actions"
                />
              </summary>
              {optionsOpen && (
                <div className="mt-3 flex flex-col items-start gap-3">
                  {view.job.input.type !== "file" &&
                    reportInputDescription(view.job.input)}
                  {(view.job.input.type === "file" ||
                    !!view.job.evidence_file_ids?.length) && (
                    <ReportFileDownloads
                      originalFileId={
                        view.job.input.type === "file"
                          ? view.job.input.file_id
                          : undefined
                      }
                      evidenceFileIds={view.job.evidence_file_ids}
                    />
                  )}
                  {view.job.publication_scope_recorded &&
                    view.contextVersion &&
                    (view.job.publication_revoked ? (
                      <p>
                        <FormattedMessage
                          id="defenseFactory.import.sharingStopped"
                          defaultMessage="Automatic sharing stopped."
                        />
                      </p>
                    ) : (
                      <div>
                        <WorkbenchButton
                          color="ghost"
                          disabled={stopSharing.isPending}
                          onClick={() => {
                            if (view.contextVersion)
                              stopSharing.mutate({
                                id: view.job.id,
                                version: view.contextVersion,
                              });
                          }}
                        >
                          <FormattedMessage
                            id="defenseFactory.import.stopSharing"
                            defaultMessage="Stop automatic sharing"
                          />
                        </WorkbenchButton>
                        {stopSharing.isError && (
                          <p role="alert">
                            <FormattedMessage
                              id="defenseFactory.import.stopSharingFailed"
                              defaultMessage="Couldn’t confirm that sharing stopped. Check again."
                            />
                          </p>
                        )}
                      </div>
                    ))}
                  <ReportPublicationControl
                    jobId={view.job.id}
                    context={view.context}
                    scope={scope}
                  />
                  {!pendingMember && (
                    <ReportImportTargetGroups
                      context={view.context}
                      job={view.job}
                      scope={scope}
                    />
                  )}
                  {view.kind === "results" && (
                    <ReportRunAssessment
                      scope={scope}
                      jobId={view.job.id}
                      contextVersion={view.contextVersion}
                      rows={visibleRows}
                    />
                  )}
                  <WorkbenchButton
                    size="compact"
                    color="ghost"
                    onClick={refresh}
                  >
                    <FormattedMessage
                      id="defenseFactory.activity.refresh"
                      defaultMessage="Refresh"
                    />
                  </WorkbenchButton>
                </div>
              )}
            </details>
          )}
        </div>
      )}
    </section>
  );
}

function ImportFindingRow({
  row,
  view,
  filter,
  scope,
  refreshingRun,
  focusHref,
}: {
  row: ResultPage["data"][number];
  view: RunResults;
  filter?: ResultFilter;
  scope: PrivateImportIdentity;
  refreshingRun: boolean;
  focusHref?: string;
}) {
  const intl = useIntl();
  const [open, setOpen] = useState(false);
  const nextStep =
    row.intake_status &&
    intl.formatMessage(
      {
        id: "defenseFactory.activity.rowNextStep",
        defaultMessage:
          "{status, select, needs_mapping {Choose a repository and revision to assess this finding.} source_changed {Review the saved observation. Its source or target changed.} access_changed {Assessment or destination access changed.} access_unavailable {Refresh to check current access.} source_committed {Evidence was shared. Submission for deduplication could not be confirmed.} enrolling {Evidence was shared. Submission for deduplication is pending.} missing_severity {The scanner supplied no severity for this reportable finding.} expired {The import’s processing deadline passed.} assessment_failed {The private assessment ended without a validated result.} permission_withdrawn {Automatic sharing stopped.} other {}}",
      },
      { status: row.intake_status },
    );
  const observationPath =
    row.imported_finding_id && row.observation_id
      ? `/imports/${encodeURIComponent(row.imported_finding_id)}?observation=${encodeURIComponent(row.observation_id)}`
      : undefined;
  const observationLink = observationPath && (
    <AppLink className="underline underline-offset-2" to={observationPath}>
      <FormattedMessage
        id="defenseFactory.activity.openObservation"
        defaultMessage="Open saved observation"
      />
    </AppLink>
  );
  return (
    <li>
      <details
        className="group"
        onToggle={(e) => {
          if (e.target === e.currentTarget) setOpen(e.currentTarget.open);
        }}
      >
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 hover:bg-token-bg-secondary focus-visible:outline-2 focus-visible:-outline-offset-2 [&::-webkit-details-marker]:hidden">
          <span className="min-w-0 wrap-anywhere font-medium">
            {row.title?.trim() ||
              row.source_finding_id?.trim() ||
              intl.formatMessage(
                {
                  id: "defenseFactory.activity.untitledRow",
                  defaultMessage: "Source row {number}",
                },
                { number: row.record.record_index + 1 },
              )}
          </span>
          <span className="flex max-w-[45%] items-center gap-2 text-end text-xs text-token-text-secondary">
            {row.canonical_finding_id && row.membership_id ? (
              <FormattedMessage
                id="defenseFactory.activity.committedRowOutcome"
                defaultMessage="{outcome, select, created {New shared issue} attached {Matched existing issue} other {Published}}"
                values={{
                  outcome: row.publication_outcome ?? "published",
                }}
              />
            ) : row.intake_status ? (
              <FormattedMessage
                id="defenseFactory.activity.intakeAssessment"
                defaultMessage="{status, select, waiting {Queued} needs_mapping {Needs repository} assessing {Assessing} source_changed {Source changed} access_changed {Access changed} access_unavailable {Access unavailable} assessment_failed {Assessment failed} reportable {Reportable} suppressed {Suppressed} deferred {Deferred} not_applicable {Not applicable} missing_severity {Severity needed} permission_withdrawn {Sharing stopped} enrolling {Preparing for deduplication} source_committed {Deduplication unconfirmed} matching {Sent for deduplication} expired {Expired} other {Status unavailable}}"
                values={{ status: row.intake_status }}
              />
            ) : filter === "needs_mapping" ||
              (view.mappingRow &&
                view.mappingRow.observation_id === row.observation_id &&
                view.mappingRow.imported_finding_id ===
                  row.imported_finding_id) ? (
              <FormattedMessage
                id="defenseFactory.activity.needsRepository"
                defaultMessage="Needs repository"
              />
            ) : (
              <ReportRowStatus row={row} />
            )}
            <ChevronRight aria-hidden className="size-3 group-open:rotate-90" />
          </span>
        </summary>
        <div className="space-y-3 px-4 pb-4 text-sm text-token-text-secondary">
          {nextStep && <p>{nextStep}</p>}
          {open &&
          !refreshingRun &&
          row.intake_assessment_id &&
          row.imported_finding_id &&
          row.observation_id &&
          row.version != null &&
          importRowDisposition(row) &&
          (!row.assessment?.assessment ||
            (row.intake_status === "matching" && !row.membership_id)) ? (
            <SavedRunDecision
              row={row}
              assessmentId={row.intake_assessment_id}
              jobId={view.job.id}
              focusHref={focusHref}
              findingId={row.imported_finding_id}
              scope={scope}
              contextVersion={view.contextVersion}
            />
          ) : (
            <ReportRowDecision row={row} jobId={view.job.id} />
          )}
          {row.error && <p>{row.error.message}</p>}
          {row.error?.code === "invalid_record" && (
            <p>
              <FormattedMessage
                id="defenseFactory.activity.fixRecord"
                defaultMessage="Correct this row in the source report, then import the corrected report."
              />
            </p>
          )}
          {row.intake_assessment_id && observationPath ? (
            <AppLink
              data-assessment-job={view.job.id}
              className="me-3 inline-flex underline underline-offset-2"
              to={`${observationPath}&assessment=${encodeURIComponent(row.intake_assessment_id)}`}
            >
              <FormattedMessage
                id="defenseFactory.activity.openPrivateAssessment"
                defaultMessage="Open private assessment"
              />
            </AppLink>
          ) : (
            observationLink
          )}
          {row.warnings.map((warning, i) => (
            <p key={i}>{warning}</p>
          ))}
          <details className="text-xs text-token-text-secondary">
            <summary className="cursor-pointer">
              <FormattedMessage
                id="defenseFactory.activity.sourceDetails"
                defaultMessage="Source details"
              />
            </summary>
            <div className="mt-2 space-y-2">
              <p className="text-xs">
                <FormattedMessage
                  id="defenseFactory.activity.untitledRow"
                  defaultMessage="Source row {number}"
                  values={{
                    number: row.record.record_index + 1,
                  }}
                />
              </p>
              {row.source_finding_id && (
                <p className="wrap-anywhere select-text">
                  <FormattedMessage
                    id="defenseFactory.activity.scannerFindingId"
                    defaultMessage="Scanner finding ID {id}"
                    values={{ id: row.source_finding_id }}
                  />
                </p>
              )}
              {row.intake_assessment_id && observationLink}
            </div>
          </details>
          {view.canReadAttemptHistory && row.imported_finding_id && (
            <div hidden={refreshingRun}>
              <ReportAttemptHistory
                key={
                  row.intake_assessment_id ??
                  row.assessment?.id ??
                  row.intake_status
                }
                scope={scope}
                jobId={view.job.id}
                index={row.record.record_index}
                contextVersion={view.contextVersion}
              />
            </div>
          )}
        </div>
      </details>
    </li>
  );
}
