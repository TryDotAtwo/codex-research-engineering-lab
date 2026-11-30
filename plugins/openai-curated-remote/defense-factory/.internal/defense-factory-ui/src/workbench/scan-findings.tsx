import { useFindingDetailUrls } from "../use-finding-detail-urls";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useProposedUI } from "../validation-preview/preview-context";
import { FormattedMessage } from "react-intl";
import { useLocation } from "react-router";

import { useCloud } from "../app-context";
import { DefenseFactoryRequestError, securityClient } from "../client";
import { canSetUpFirstUseReviews } from "../first-use-review-setup";
import {
  canonicalFindingsKeys,
  getCanonicalFindingsQuery,
  type CanonicalFinding,
  type CanonicalFindingsQuery,
} from "./canonical-findings-query";
import type { DefenseFactoryRequest } from "../contract";
import { scanQueryIdentityKey } from "../scan-list-queries";
import type { ScanProcessingStatus } from "../scan-status-queries";
import { RequestError } from "../ui";
import {
  FindingsTableView,
  pageSize,
  type FindingTableRow,
} from "./findings-table";
import { findingsTableMessages } from "./messages";
import { WorkbenchButton, WorkbenchLink } from "./controls";
import { scanMessages } from "./scans-messages";
import {
  getScanDisplayStatus,
  isScanInProgress,
  type CommitScanRun,
  type ScanExecutionStatus,
  type ScanProgress,
} from "./scans-model";
import { ScanResultsPending } from "./scan-results-pending";
import type { Finding } from "./types";

function findingRow(finding: Finding): FindingTableRow {
  return {
    id: finding.id,
    repo_id: finding.repo_id,
    repo_url: finding.repo_url,
    title: finding.title,
    criticality: finding.criticality,
    status: finding.status,
    created_at: finding.created_at,
    scanType: finding.source.kind,
    commit_hash:
      finding.source.kind === "commit_scan"
        ? (finding.observed_revision ?? null)
        : null,
    environmentSource:
      finding.source.kind === "repository_scan"
        ? { kind: "workflow_run", id: finding.source.workflow_run_id }
        : { kind: "finding", id: finding.id },
  };
}

function isTemporaryFindingsError(error: unknown) {
  if (!(error instanceof DefenseFactoryRequestError)) {
    return error instanceof Error && error.name === "TimeoutError";
  }
  if (error.status != null) {
    return error.status === 408 || (error.status >= 500 && error.status < 600);
  }
  return (
    error.category === "unavailable" || error.category === "deadline_exceeded"
  );
}

/**
 * Read the current findings page and refresh it when processing completes.
 *
 * Use scan authorization to control retries and polling. Keep the selected page and
 * existing rows during the single refresh associated with each completion signal.
 * Return projected table rows while preserving full findings in the shared cache.
 */
export function useScanFindingsPage({
  queryParameters,
  canonicalQuery,
  repositoryUrl,
  scanStatus,
  progress,
  processing,
  scanAuthorized = true,
  enabled = true,
}: {
  queryParameters: NonNullable<
    NonNullable<DefenseFactoryRequest<"findings_list">["parameters"]>["query"]
  >;
  canonicalQuery?: CanonicalFindingsQuery;
  repositoryUrl?: string;
  scanStatus?: ScanExecutionStatus;
  progress?: ScanProgress;
  processing?: ScanProcessingStatus;
  scanAuthorized?: boolean;
  enabled?: boolean;
}) {
  const cloud = useCloud();
  const status = getScanDisplayStatus(scanStatus, progress, processing);
  const queryKey = canonicalQuery
    ? [
        ...canonicalFindingsKeys.list({
          accountId: cloud.accountId,
          userId: cloud.identity?.userId,
          query: canonicalQuery,
        }),
        "scan",
        scanStatus,
      ]
    : [
        "findings",
        ...scanQueryIdentityKey(cloud),
        "scan",
        queryParameters,
        scanStatus,
      ];
  const activeCommit =
    queryParameters.source === "commit_scan" && isScanInProgress(status);
  const query = useQuery({
    enabled,
    ...(activeCommit && {
      retry: (failures: number, error: Error) =>
        scanAuthorized && failures < 2 && isTemporaryFindingsError(error),
    }),
    queryKey,
    queryFn: async () =>
      canonicalQuery
        ? securityClient.request({
            operation: "canonical_findings_list",
            parameters: { query: canonicalQuery },
          })
        : securityClient.request({
            operation: "findings_list",
            parameters: { query: queryParameters },
          }),
    // Detail previews read full findings from the shared cache. Keep row
    // projection local to this observer, preserving the API response there.
    select: (page) => ({
      ...page,
      results_pending: "results_pending" in page && page.results_pending,
      items: page.items.map((finding) =>
        "severity" in finding
          ? canonicalFindingRow(finding, repositoryUrl)
          : findingRow(finding),
      ),
    }),
    refetchOnMount: "always",
    staleTime: 0,
    refetchInterval: ({ state }) => {
      if (!enabled || !scanAuthorized || state.status === "error") return false;
      if (
        state.data &&
        "results_pending" in state.data &&
        state.data.results_pending
      )
        // Start promptly, then reduce load while publication takes longer.
        return Math.min(
          30_000,
          4_000 * 2 ** Math.min(3, state.dataUpdateCount - 1),
        );
      if (
        status === "created" ||
        status === "queued" ||
        status === "cancel_requested" ||
        isScanInProgress(status)
      )
        return 4_000;
      // Once publication is ready, the canonical page takes over polling.
      if (cloud.canonicalFindingsEnabled && !canonicalQuery) return false;
      // A terminal scan can still publish or index more findings.
      return status === "finished" &&
        !(canonicalQuery ?? queryParameters).cursor &&
        state.data?.total === 0
        ? state.dataUpdateCount < 6
          ? 4_000
          : 30_000
        : false;
    },
  });
  // Completion may be the first status we observe. Refresh the visible page
  // once for that completion, keeping its rows and pagination while fetching.
  // Verified publication also needs a read after an earlier progress response.
  const completion =
    processing?.processing_state === "complete"
      ? ["processing", processing.processing_completed_at]
      : progress?.phase === null
        ? ["progress"]
        : null;
  const completedPageKey = completion
    ? JSON.stringify([queryKey, completion])
    : null;
  const finalRead = useRef<string | null>(null);
  const resultsPending = Boolean(query.data?.results_pending);
  const { isError, isFetchedAfterMount, isFetching, isSuccess, refetch } =
    query;
  useEffect(() => {
    if (!enabled || !scanAuthorized || status !== "finished") {
      finalRead.current = null;
    } else if (isError) {
      // A manual retry will already read after this known completion.
      finalRead.current = completedPageKey;
    } else if (
      completedPageKey !== null &&
      finalRead.current !== completedPageKey &&
      !isFetching &&
      isFetchedAfterMount &&
      isSuccess
    ) {
      finalRead.current = completedPageKey;
      // Pending publication already polls. An extra read would advance its
      // backoff and delay the handoff to the canonical findings page.
      if (!resultsPending) void refetch({ cancelRefetch: false });
    }
  }, [
    enabled,
    isError,
    isFetchedAfterMount,
    isFetching,
    isSuccess,
    completedPageKey,
    refetch,
    resultsPending,
    scanAuthorized,
    status,
  ]);
  return query;
}

function canonicalFindingRow(
  finding: CanonicalFinding,
  repositoryUrl?: string,
): FindingTableRow {
  return {
    id: finding.id,
    repo_id: finding.repo_id,
    repo_url: repositoryUrl ?? null,
    title: finding.title,
    criticality: finding.severity.level,
    status: finding.status ?? "new",
    created_at: finding.created_at,
    scanType: finding.source?.kind ?? null,
    publishedProvider: finding.published_source_provider,
    visibleSources: finding.visible_sources,
    commit_hash: null,
    environmentSource: { kind: "environment", id: finding.environment_id },
  };
}

function completedCommitEmptyMessage(
  analysis: CommitScanRun["commit_analysis"],
) {
  if (!analysis) return scanMessages.commitAnalysisUnavailable;
  switch (analysis.bug_status) {
    case "none":
      return scanMessages.noNewCommitIssues;
    case "fixed":
      return scanMessages.fixedCommitIssue;
    case "pre-existing":
    case "preexisting":
      return scanMessages.preexistingCommitIssue;
    case "introduced":
      if (analysis.still_exists_in_head === "no")
        return scanMessages.commitIssueGone;
  }
  return scanMessages.commitNoReportedFindings;
}

/**
 * Render scan findings with pagination and source-specific pending, empty, and error
 * states.
 */
export function ScanFindings({
  detailBasePath,
  repositoryId,
  repositoryUrl,
  repositoryFilter,
  scanId,
  scanStatus,
  commitAnalysis,
  progress,
  processing,
  source,
  enabled = true,
  scanAuthorized = true,
  initialPage,
}: {
  detailBasePath: string;
  repositoryId?: string;
  repositoryUrl?: string;
  repositoryFilter?: string;
  scanId: string;
  scanStatus?: ScanExecutionStatus;
  commitAnalysis?: CommitScanRun["commit_analysis"];
  progress?: ScanProgress;
  processing?: ScanProcessingStatus;
  source: "repository_scan" | "commit_scan";
  enabled?: boolean;
  scanAuthorized?: boolean;
  initialPage?: ReturnType<typeof useScanFindingsPage>;
}) {
  const { canonicalFindingUrl } = useFindingDetailUrls();
  const cloud = useCloud();
  const location = useLocation();
  const proposed = useProposedUI();
  const canonical = cloud.canonicalFindingsEnabled === true;
  const [search, setSearch] = useState(() =>
    new URLSearchParams({
      source,
      status: "",
      limit: "50",
    }).toString(),
  );
  // These cursors belong to this scan, not the broader findings detail route.
  const [cursors, setCursors] = useState<(string | null)[]>([null]);
  const params = new URLSearchParams(search);
  if (proposed) params.set("scan_id", scanId);
  // Repository labels are only navigation context. The exact scan filter has
  // its own server-side access check, so it can load alongside scan details.
  if (repositoryUrl) params.set("repo", repositoryUrl);
  else params.delete("repo");
  if (repositoryId) params.set("repo_id", repositoryId);
  else params.delete("repo_id");
  const currentCursor = cursors.at(-1);
  const limit = pageSize(search);
  const queryParameters: NonNullable<
    DefenseFactoryRequest<"findings_list">["parameters"]
  >["query"] = {
    api_version: "v2",
    // A known repository narrows the lookup without authorizing its results.
    repo: repositoryFilter,
    source,
    scan_id: scanId,
    status: "",
    sort: params.get("sort") ?? "sev_desc,date_desc",
    limit,
    cursor: currentCursor ?? undefined,
  };
  // The table carries repository labels in its navigation search. Scope this
  // collection only with the stable repository ID and the selected scan.
  const canonicalSearch = new URLSearchParams(search);
  canonicalSearch.delete("repo");
  canonicalSearch.delete("repo_id");
  const canonicalQuery = canonical
    ? {
        ...getCanonicalFindingsQuery({
          search: canonicalSearch.toString(),
          repositoryId,
        }),
        source,
        scan_id: scanId,
        limit,
        cursor: currentCursor ?? undefined,
      }
    : undefined;
  const publicationPending = Boolean(
    initialPage?.isFetchedAfterMount &&
    !initialPage.error &&
    initialPage.data?.results_pending,
  );
  const publicationReady =
    !initialPage ||
    (initialPage.isFetchedAfterMount &&
      !initialPage.error &&
      !publicationPending);
  const localQuery = useScanFindingsPage({
    enabled: enabled && publicationReady,
    queryParameters,
    canonicalQuery,
    repositoryUrl,
    scanStatus,
    progress,
    processing,
    scanAuthorized,
  });
  const query = initialPage && !publicationReady ? initialPage : localQuery;
  // Scan access does not establish findings access. Recheck this request on
  // every mount before showing rows retained from an earlier visit.
  const page =
    scanAuthorized && query.isFetchedAfterMount && !query.error
      ? query.data
      : undefined;
  const [requestedPage, setRequestedPage] = useState<{
    key: string;
    offset: number;
    total: number;
  } | null>(null);
  const pageKey = (cursor: string | null | undefined) =>
    JSON.stringify([
      ...scanQueryIdentityKey(cloud),
      canonical,
      {
        ...(canonicalQuery ?? queryParameters),
        cursor: cursor ?? undefined,
      },
      scanStatus,
    ]);
  const pendingPage =
    scanAuthorized &&
    !page &&
    !query.error &&
    query.isPending &&
    requestedPage?.key === pageKey(currentCursor)
      ? requestedPage
      : undefined;
  const offset = page?.offset ?? pendingPage?.offset ?? 0;

  function changePage(nextOffset: number) {
    if (!scanAuthorized) return;
    const nextCursors =
      nextOffset > offset
        ? page?.next_cursor
          ? [...cursors, page.next_cursor]
          : null
        : cursors.length > 1
          ? cursors.slice(0, -1)
          : null;
    if (!nextCursors) return;
    setRequestedPage(
      page
        ? {
            key: pageKey(nextCursors.at(-1)),
            offset: Math.max(0, nextOffset),
            total: page.total,
          }
        : null,
    );
    setCursors(nextCursors);
  }

  const status = getScanDisplayStatus(scanStatus, progress, processing);
  const inProgress = source === "commit_scan" && isScanInProgress(status);
  if (!enabled) return null;
  if (inProgress && (!publicationReady || !page?.items.length)) {
    if (scanAuthorized && query.error) {
      return (
        <RequestError retry={query.refetch} retrying={query.isFetching}>
          {isTemporaryFindingsError(query.error) ? (
            <FormattedMessage
              id="codexSecurity.workbench.scans.detail.findingsTemporarilyUnavailable"
              defaultMessage="Findings are temporarily unavailable. The scan is still running."
              description="Status beside the Retry button when findings could not be refreshed during an active commit scan."
            />
          ) : (
            <FormattedMessage {...findingsTableMessages.loadError} />
          )}
        </RequestError>
      );
    }
    if (currentCursor && page) {
      return (
        <WorkbenchButton
          color="ghost"
          size="compact"
          onClick={() => setCursors([null])}
        >
          <FormattedMessage {...findingsTableMessages.firstPage} />
        </WorkbenchButton>
      );
    }
    return page?.total === 0 ? (
      <p className="text-sm text-token-text-secondary">
        <FormattedMessage
          id="codexSecurity.workbench.scans.detail.findingsNotYetAvailable"
          defaultMessage="No findings available yet"
          description="Scan findings have not appeared yet, and the final count is unknown."
        />
      </p>
    ) : null;
  }

  const emptyMessage = page?.results_pending
    ? scanMessages.processingResults
    : source === "commit_scan" && status === "finished" && page?.total === 0
      ? completedCommitEmptyMessage(commitAnalysis)
      : scanMessages.findingsEmpty;
  // Once rows are visible, users can refresh for findings indexed later.
  const refresh =
    canonical &&
    scanAuthorized &&
    status === "finished" &&
    !!page?.items.length ? (
      <div className="flex justify-end px-4 py-3">
        <WorkbenchButton
          color="ghost"
          size="compact"
          disabled={query.isFetching}
          onClick={() => {
            void query.refetch();
          }}
        >
          <FormattedMessage
            id="defenseFactory.scan.refreshCanonicalFindings"
            defaultMessage="Refresh findings"
            description="Reload canonical findings for this scan."
          />
        </WorkbenchButton>
      </div>
    ) : null;

  if (page?.total === 0 && (status === "created" || status === "queued"))
    return <ScanResultsPending />;

  return (
    <>
      {inProgress && !!page?.items.length && (
        <div className="mb-4 flex flex-col gap-1">
          <h2 className="font-semibold text-token-text-primary">
            <FormattedMessage
              id="codexSecurity.workbench.scans.detail.findingsSoFar"
              defaultMessage="Findings so far"
              description="Heading above findings that are already available while a commit scan is still processing."
            />
          </h2>
          <p className="text-sm text-token-text-secondary">
            <FormattedMessage
              id="codexSecurity.workbench.scans.detail.reviewFindingsSoFar"
              defaultMessage="{count, plural, one {You can review this finding now. More may appear as processing finishes.} other {You can review these findings now. More may appear as processing finishes.}}"
              description="Tells users they can open published findings while a commit scan is still processing. Count is the number of available findings."
              values={{ count: page?.total ?? 0 }}
            />
          </p>
        </div>
      )}
      {refresh}
      <FindingsTableView
        compact
        loadingStyle="skeleton"
        detailBasePath={detailBasePath}
        findingHref={
          canonical ? (finding) => canonicalFindingUrl(finding.id) : undefined
        }
        dateLabel={
          canonical
            ? {
                id: "codexSecurity.workbench.findings.table.column.created",
                defaultMessage: "Created",
                description:
                  "Canonical snapshot creation time, not the date of first discovery.",
              }
            : undefined
        }
        search={params.toString()}
        onSearchChange={(nextSearch) => {
          if (!scanAuthorized) return;
          setSearch(nextSearch);
          setCursors([null]);
        }}
        cursor={offset}
        pendingPage={pendingPage}
        hasPrevious={cursors.length > 1}
        hasNext={Boolean(page?.next_cursor)}
        onPageChange={changePage}
        emptyMessage={
          currentCursor ? undefined : <FormattedMessage {...emptyMessage} />
        }
        findingsQuery={{
          data: page?.results_pending ? { items: [], total: 0 } : page,
          isLoading:
            !scanAuthorized ||
            query.isPending ||
            (!query.isFetchedAfterMount && !query.error),
          isFetching: !scanAuthorized || query.isFetching,
          error: scanAuthorized ? query.error : null,
          refetch: query.refetch,
        }}
      />
      {location.state?.offerPrReviewsForRun === scanId &&
        source === "repository_scan" &&
        status === "finished" &&
        page &&
        !page.results_pending &&
        canSetUpFirstUseReviews(cloud) && (
          <WorkbenchLink
            color="outlineSurface"
            size="compact"
            to="/repositories?setup=security-review"
          >
            <FormattedMessage
              id="security.firstScan.reviews"
              defaultMessage="Set up PR reviews"
              description="Start configuring automatic pull request reviews."
            />
          </WorkbenchLink>
        )}
    </>
  );
}
