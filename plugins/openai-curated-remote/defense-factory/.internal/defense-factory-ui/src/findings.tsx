import { cachedFindingRepositoryNames } from "./use-repository-catalog";
import { repositoryIdentityKey } from "./repository-connector";
import { FindingsImportWork } from "./report-import-activity";
import { repositoryScopeOptions } from "./workbench/repository-scope-options";
import { useRepositoryScope } from "./use-repository-selection";
import { CanonicalFindingPage } from "./canonical-finding-detail";
import { isCanonicalFindingId } from "./published-finding";
import { useFindingDetailUrls } from "./use-finding-detail-urls";
import { useProposedUI } from "./validation-preview/preview-context";
import { useMediaQuery } from "./hooks/use-media-query";
import { Download as DownloadIcon } from "@oai/ds/icons/download";
import { Menu } from "@oai/ds/ui/menu";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useDeferredValue, useEffect, useState } from "react";
import { FormattedMessage, useIntl } from "react-intl";
import {
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router";

import {
  DefenseFactoryRequestError,
  downloadFile,
  getShareUrl,
  logSecurityEvent,
  securityClient,
} from "./client";
import { findingFilterMetadata } from "./analytics";
import { usePageView } from "./use-page-view";
import { getCodexSecurityFindingsFilterState } from "./workbench/findings-utils";
import { FindingDetail } from "./finding-detail";
import { useCanonicalFindingsScope } from "./workbench/canonical-findings-scope";
import { RequestRetry } from "./ui";
import { useCloud, useFindingDetailDesign } from "./app-context";
import {
  FindingsFilterMenu,
  FindingsFilterSummary,
  FindingsStatusView,
} from "./workbench/findings-filters";
import {
  FindingsTableView,
  type FindingTableRow,
} from "./workbench/findings-table";
import { SelectableFindingsTable } from "./workbench/selectable-findings-table";
import type { Finding } from "./workbench/types";
import { WorkbenchState, WorkbenchToolbar } from "./workbench/layout";
import {
  WorkbenchButton as Button,
  WorkbenchLink,
  WorkbenchSearchInput,
} from "./workbench/controls";
import { workbenchStyles } from "./workbench/styles";
import { findingSearchMessage } from "./workbench/findings-fields";
import { getFindingsSort } from "./workbench/findings-sort";
import { useFindingsFilters } from "./workbench/use-findings-filters";
import { FindingsSankey } from "./workbench/findings-sankey";
import { FindingsProposedFixes } from "./workbench/findings-proposed-fixes";
import { useProposedFixCountQuery } from "./workbench/proposed-fixes-query";
import { getFindingsSummaryQuery } from "./workbench/findings-summary";
import {
  canonicalFindingsKeys,
  getCanonicalFindingsQuery,
  getCanonicalFindingsSummaryQuery,
  hasFindingFixContext,
  type CanonicalFindingsQuery,
  type CanonicalRepositoryMetadata,
} from "./workbench/canonical-findings-query";
import { canOpenReportImports } from "./private-import-access";
import { detailRepositorySearch } from "./workbench/collection-navigation";
import { FindingsActionsMenu } from "./workbench/findings-actions-menu";
import { WorkbenchIcon } from "./workbench/icons";
import { WorkbenchNavigation } from "./workbench/navigation";
import { WorkbenchRefreshControls } from "./workbench/refresh-controls";
import "./workbench/findings-presentation.css";

function combinedFindingRow(finding: Finding): FindingTableRow {
  return {
    id: finding.id,
    repo_id: finding.repo_id,
    repo_url: finding.repo_url,
    title: finding.title,
    assignment: finding.assignment,
    criticality: finding.criticality,
    status: finding.status,
    created_at: finding.created_at,
    scanType: finding.source.kind,
    importedSource:
      finding.source.kind === "imported" ? finding.source : undefined,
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

export function Findings() {
  const { id, repositoryId } = useParams();
  const cloud = useCloud();
  const design = useFindingDetailDesign();
  const [search] = useSearchParams();
  const searchRepositoryIds = (search.get("repo_id") ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  const searchRepositoryUrls = (search.get("repo") ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  const scopedRepositoryId =
    repositoryId ??
    (searchRepositoryIds.length === 1 ? searchRepositoryIds[0] : null);
  const scopedRepositoryUrl = repositoryId
    ? null
    : searchRepositoryUrls.length === 1
      ? searchRepositoryUrls[0]
      : null;
  if (id) {
    const detail = (
      <FindingDetail
        key={`${id}:${scopedRepositoryId ?? scopedRepositoryUrl ?? "all"}`}
        id={id}
        repositoryId={scopedRepositoryId}
        repositoryUrl={scopedRepositoryUrl}
      />
    );
    if (
      !repositoryId &&
      cloud.canonicalFindingsEnabled &&
      isCanonicalFindingId(id)
    ) {
      if (!cloud.externalFindingsEnabled) return <CanonicalFindingPage />;
      // Published evidence links select a workspace membership directly.
      if (design && !search.has("membership_id")) {
        return <CanonicalFindingPage importedFallback={detail} />;
      }
    }
    return detail;
  }
  return cloud.canonicalFindingsEnabled === true ? (
    <CanonicalFindings />
  ) : (
    <FindingsCollection />
  );
}

function CanonicalFindings() {
  const { repositoryId } = useParams();
  const [search] = useSearchParams();
  const scope = useCanonicalFindingsScope(search.toString(), repositoryId);
  if (!scope.isPending && !scope.error && scope.query) {
    return <CanonicalFindingsCollection repositories={scope.repositories} />;
  }
  return (
    <>
      <WorkbenchNavigation />
      {scope.isPending ? (
        <WorkbenchState variant="panel">
          <FormattedMessage
            id="codex.security.canonical.scope.loading"
            defaultMessage="Loading findings…"
            description="Loading authorized repository scope for canonical findings."
          />
        </WorkbenchState>
      ) : (
        <WorkbenchState
          variant="panel"
          action={
            <RequestRetry retrying={false} retry={() => scope.refetch()} />
          }
        >
          <FormattedMessage
            id="codex.security.canonical.scope.unavailable"
            defaultMessage="These findings could not be loaded. Refresh repositories and try again."
            description="Selected repository scope cannot be resolved; no broader findings are shown."
          />
        </WorkbenchState>
      )}
    </>
  );
}

type CanonicalFindingsConfiguration = {
  repositories?: readonly CanonicalRepositoryMetadata[];
};

export function CanonicalFindingsCollection(
  configuration: CanonicalFindingsConfiguration,
) {
  return <FindingsCollection canonical={configuration} />;
}

export function FindingsCollection(
  props: { scanId?: string; canonical?: CanonicalFindingsConfiguration } = {},
) {
  const { repositoryId } = useParams();
  const { githubConnections } = useCloud();
  const scope = useRepositoryScope(props.canonical ? "id" : "url");
  if (!repositoryId && !props.scanId && (scope.error || !scope.values))
    return (
      <div className={workbenchStyles.collectionPage}>
        <WorkbenchNavigation actions={<></>} />
        <WorkbenchState
          loading={scope.isPending}
          action={
            scope.error ? (
              <RequestRetry retrying={scope.isFetching} retry={scope.refetch} />
            ) : undefined
          }
        >
          <FormattedMessage
            id="codexSecurity.findings.repositoryScopeError"
            defaultMessage="Selected repositories could not be loaded."
            description="Keep the selected repository scope when metadata is unavailable."
          />
        </WorkbenchState>
      </div>
    );
  return (
    <FindingsCollectionContent
      {...props}
      repositorySearch={scope.search}
      repositoryNames={
        repositoryId || props.scanId || scope.selected.length < 2
          ? []
          : repositoryScopeOptions(scope.selected, githubConnections).map(
              (option) => option.label,
            )
      }
    />
  );
}

function FindingsCollectionContent({
  scanId,
  canonical,
  repositorySearch,
  repositoryNames,
}: {
  scanId?: string;
  canonical?: CanonicalFindingsConfiguration;
  repositorySearch?: string;
  repositoryNames: string[];
}) {
  const { canonicalFindingUrl } = useFindingDetailUrls();
  const proposed = useProposedUI();
  const isPhone = useMediaQuery("(max-width: 639px)");
  const [actionsOpen, setActionsOpen] = useState(false);
  const intl = useIntl();
  const { repositoryId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const isWorkspaceFindings = !repositoryId && !scanId;
  const discloseChart = isWorkspaceFindings && canonical && isPhone;
  const cloud = useCloud();
  const cache = useQueryClient();
  const showReportImport =
    isPhone && isWorkspaceFindings && canOpenReportImports(cloud);
  const {
    accountId,
    identity,
    externalFindingsEnabled,
    canImportFindings,
    remediationEnabled,
  } = cloud;
  const FindingsTable =
    canonical && remediationEnabled === true && !scanId
      ? SelectableFindingsTable
      : FindingsTableView;
  const filters = useFindingsFilters(
    canonical ? "canonical" : "observations",
    repositorySearch,
  );
  const filterMetadata = findingFilterMetadata(filters.search);
  usePageView(
    {
      page: "findings",
      repoId: repositoryId,
      statusView: filterMetadata.statusView,
      allRepositoriesSelected: filterMetadata.allRepositoriesSelected,
      selectedRepositoryCount: filterMetadata.selectedRepositoryCount,
    },
    filterMetadata.statusView,
  );
  const keywordQuery = filters.keyword;
  const [keywordDraft, setKeywordDraft] = useState(keywordQuery);
  const deferredText = useDeferredValue(keywordQuery);
  useEffect(() => setKeywordDraft(keywordQuery), [keywordQuery]);
  useEffect(() => {
    const normalizedKeyword = keywordDraft.trim();
    if (normalizedKeyword === keywordQuery) return;
    const timeout = window.setTimeout(() => {
      filters.onKeywordChange(normalizedKeyword);
    }, 300);
    return () => window.clearTimeout(timeout);
  }, [keywordDraft, keywordQuery, filters.onKeywordChange]);
  const tableSearch = new URLSearchParams(filters.search);
  const linkedScanId =
    proposed && !canonical && !scanId
      ? (tableSearch.get("scan_id") ?? undefined)
      : undefined;
  const query = {
    ...filters.query,
    q: deferredText || undefined,
    ...(proposed ? { scan_id: scanId ?? linkedScanId } : {}),
  };
  if (scanId) tableSearch.set("scan_id", scanId);
  const sort = getFindingsSort(tableSearch.toString(), filters.onSearchChange);

  const externalOnly = query.source === "imported" || query.provider != null;
  const canReadImported = !canonical && externalFindingsEnabled === true;
  const canRead =
    (!externalOnly || canReadImported) &&
    (Boolean(canonical) || !filters.evidenceSource);
  let canonicalQuery: CanonicalFindingsQuery | undefined;
  let canonicalQueryError: unknown;
  if (canonical) {
    try {
      canonicalQuery = getCanonicalFindingsQuery({
        search: filters.search,
        repositoryId,
        repositories: canonical.repositories,
      });
    } catch (error) {
      canonicalQueryError = error;
    }
  }
  const { data, error, isPending, isFetching, refetch } = useQuery({
    queryKey: canonical
      ? canonicalQuery
        ? canonicalFindingsKeys.list({
            accountId,
            userId: identity?.userId,
            query: canonicalQuery,
          })
        : [
            "canonical-findings",
            accountId,
            identity?.userId,
            "invalid",
            repositoryId,
            filters.search,
          ]
      : ["findings", accountId, identity?.userId, query],
    queryFn: async () => {
      if (canonical) {
        if (!canonicalQuery) throw canonicalQueryError;
        return securityClient.request({
          operation: "canonical_findings_list",
          parameters: { query: canonicalQuery },
        });
      }
      return securityClient.request({
        operation: "findings_list",
        parameters: { query },
      });
    },
    select: (response) => {
      const cachedNames = canonical
        ? cachedFindingRepositoryNames(cache, cloud, response.items)
        : undefined;
      const repositories = new Map(
        canonical?.repositories?.map((repo) => [
          repositoryIdentityKey(repo.repo_id, repo.repo_connector_id),
          repo,
        ]),
      );
      const items = response.items.map((finding): FindingTableRow => {
        if ("severity" in finding) {
          const key = repositoryIdentityKey(
            finding.repo_id,
            finding.repo_connector_id,
          );
          const repository = repositories.get(key);
          return {
            id: finding.id,
            repo_id: finding.repo_id,
            repo_url: repository?.repo_url ?? null,
            repository_full_name:
              repository?.repository_full_name ?? cachedNames?.get(key),
            hasFixContext: hasFindingFixContext(finding),
            title: finding.title,
            criticality: finding.severity.level,
            status: finding.status ?? "new",
            created_at: finding.created_at,
            scanType: finding.source?.kind ?? null,
            publishedProvider: finding.published_source_provider,
            visibleSources: finding.visible_sources,
            commit_hash: null,
            environmentSource: {
              kind: "environment",
              id: finding.environment_id,
            },
          };
        }
        return combinedFindingRow(finding);
      });
      return { ...response, items };
    },
    staleTime: 15_000,
    enabled: canRead,
  });
  const summaryFilters = getFindingsSummaryQuery(query);
  const canonicalSummaryFilters = canonicalQuery
    ? getCanonicalFindingsSummaryQuery(canonicalQuery)
    : undefined;
  const summary = useQuery({
    enabled: !scanId && canRead,
    // Share finding-mutation invalidation without depending on table pagination.
    queryKey: canonical
      ? canonicalSummaryFilters
        ? canonicalFindingsKeys.summary({
            accountId,
            userId: identity?.userId,
            query: canonicalSummaryFilters,
          })
        : [
            "canonical-findings",
            accountId,
            identity?.userId,
            "summary-invalid",
            repositoryId,
            filters.search,
          ]
      : ["findings", accountId, identity?.userId, "summary", summaryFilters],
    queryFn: () => {
      if (canonical) {
        if (!canonicalSummaryFilters) throw canonicalQueryError;
        return securityClient.request({
          operation: "canonical_findings_summary",
          parameters: { query: canonicalSummaryFilters },
        });
      }
      return securityClient.request({
        operation: "findings_summary",
        parameters: { query: summaryFilters },
      });
    },
    staleTime: 15_000,
  });
  const showProposedFixes =
    canonicalQuery != null &&
    !repositoryId &&
    !scanId &&
    canRead &&
    remediationEnabled === true;
  const proposedFixes = useProposedFixCountQuery(
    canonicalQuery?.repo_id?.split(",").filter(Boolean) ?? [],
    showProposedFixes,
  );
  const isRefreshing =
    isFetching ||
    summary.isFetching ||
    (showProposedFixes && proposedFixes.isFetching);
  function refreshFindings() {
    void refetch({ cancelRefetch: false });
    if (!scanId) void summary.refetch({ cancelRefetch: false });
    if (showProposedFixes) void proposedFixes.refetch({ cancelRefetch: false });
  }
  const {
    mutate: exportFindings,
    isPending: exporting,
    error: exportError,
  } = useMutation({
    mutationFn: async () => {
      if (canonical && !canonicalQuery) throw canonicalQueryError;
      const exportedQuery = canonicalQuery ?? query;
      const exportedSearch = new URLSearchParams(filters.search);
      if (exportedQuery.q) exportedSearch.set("q", exportedQuery.q);
      else exportedSearch.delete("q");
      const metadata = {
        ...findingFilterMetadata(exportedSearch.toString()),
        archived: getCodexSecurityFindingsFilterState(filters.search)
          .closedOnly,
      };
      const { api_version: _readerVersion, ...exportQuery } = query;
      const { findingCount, ...file } = canonicalQuery
        ? await securityClient.request({
            operation: "canonical_findings_export",
            parameters: {
              query: {
                ...canonicalQuery,
                cursor: undefined,
                limit: undefined,
                // The host owns the outer route, deployment origin and account.
                finding_url_template: await getShareUrl(
                  canonicalFindingUrl("CANONICAL_FINDING_ID"),
                ),
              },
            },
          })
        : await securityClient.request({
            operation: "findings_export",
            parameters: {
              query: { ...exportQuery, cursor: undefined, limit: undefined },
            },
          });
      await downloadFile(file);
      logSecurityEvent({
        name: "CodexSecurityFindingsCsvDownloaded",
        data: { ...metadata, findingCount },
      });
    },
    onSuccess: () => setActionsOpen(false),
    onError: () => setActionsOpen(true),
  });
  const [requestedPage, setRequestedPage] = useState<{
    key: string;
    offset: number;
    total: number;
  } | null>(null);
  const pageKey = (search: string) =>
    JSON.stringify([
      accountId,
      identity?.userId,
      identity?.workspaceId,
      Boolean(canonical),
      repositoryId,
      new URLSearchParams(search).toString(),
    ]);
  const pendingPage =
    !data &&
    !error &&
    isPending &&
    requestedPage?.key === pageKey(filters.search)
      ? requestedPage
      : undefined;
  const offset = data?.offset ?? pendingPage?.offset ?? 0;
  function changePage(nextOffset: number) {
    const nextSearch = filters.onPageChange(
      nextOffset > offset ? "next" : "previous",
      data?.next_cursor,
    );
    if (data && nextSearch !== undefined) {
      setRequestedPage({
        key: pageKey(nextSearch),
        offset:
          filters.previousIsFirst && nextOffset < offset
            ? 0
            : Math.max(0, nextOffset),
        total: data.total,
      });
    }
  }
  function clearFilters() {
    setKeywordDraft("");
    filters.onClearFilters();
  }
  if (!canRead) {
    return (
      <WorkbenchState
        action={
          <Button onClick={clearFilters}>
            <FormattedMessage
              id="codexSecurity.findings.external.filters.clear"
              defaultMessage="Clear filters"
              description="Clears an external-finding filter when the selected Security Cloud account does not support external findings."
            />
          </Button>
        }
      >
        {canonical ? (
          <FormattedMessage
            id="codexSecurity.findings.canonical.externalFiltersUnavailable"
            defaultMessage="Canonical findings do not support imported scanner filters."
            description="Shown when a saved external scanner filter cannot be applied to the canonical findings list."
          />
        ) : (
          <FormattedMessage
            id="codexSecurity.findings.external.unavailable"
            defaultMessage="External findings are not available for this account."
            description="Shown when an external-finding link is opened in a Security Cloud account where that feature is unavailable."
          />
        )}
      </WorkbenchState>
    );
  }
  const chartState =
    !summary.data && summary.error ? (
      <WorkbenchState
        action={
          <Button
            color="outlineSurface"
            size="toolbar"
            onClick={() => void summary.refetch()}
          >
            <FormattedMessage
              id="defenseFactory.plugin.retry"
              defaultMessage="Try again"
              description="Retry loading the finding chart."
            />
          </Button>
        }
      >
        <FormattedMessage
          id="codexSecurity.findings.sankey.error"
          defaultMessage="Chart could not be loaded."
          description="Error loading the distribution of all matching findings."
        />
      </WorkbenchState>
    ) : summary.data?.total === 0 ? (
      <WorkbenchState>
        <FormattedMessage
          id="codexSecurity.findings.sankey.empty.label"
          defaultMessage="No findings match your current filters."
          description="Empty state in the Severity and status chart on the global or repository Findings page in Codex Security Cloud, after a successful summary request returns no matching findings."
        />
      </WorkbenchState>
    ) : null;
  const chart = (
    <FindingsSankey
      distribution={summary.data?.distribution}
      state={chartState}
      loading={summary.isPending}
      recovery={
        summary.data && summary.error
          ? { retry: summary.refetch, retrying: summary.isFetching }
          : undefined
      }
    />
  );
  const importFindingsPath = repositoryId
    ? `/repositories/${encodeURIComponent(repositoryId)}/import`
    : "/import";
  const importFindingsLabel = (
    <FormattedMessage
      id="codexSecurity.findings.import.action"
      defaultMessage="Import findings"
      description="Opens instructions for importing selected external scanner findings into this repository's Security Cloud Findings list."
    />
  );
  return (
    <>
      {!repositoryId && !scanId ? (
        <WorkbenchNavigation
          hasFindingsActions
          actions={
            <WorkbenchRefreshControls
              showRefresh={data != null}
              isRefreshing={isRefreshing}
              onRefresh={refreshFindings}
            />
          }
        />
      ) : null}
      <section className={`${workbenchStyles.collectionPage} df-findings-page`}>
        {canonical && !repositoryId && !scanId ? <FindingsImportWork /> : null}
        {showProposedFixes ? (
          <FindingsProposedFixes query={proposedFixes} />
        ) : null}
        {repositoryId && !scanId ? chart : null}
        <WorkbenchToolbar compactOnMobile>
          <WorkbenchSearchInput
            id="finding-search"
            searchQuery={keywordDraft}
            onSearchQueryChange={setKeywordDraft}
            label={intl.formatMessage(findingSearchMessage)}
            placeholder={intl.formatMessage(findingSearchMessage)}
          />
          <div className="df-findings-toolbar-actions">
            {!isPhone && canImportFindings && (
              <WorkbenchLink
                to={importFindingsPath}
                color="outlineSurface"
                size="toolbar"
              >
                {importFindingsLabel}
              </WorkbenchLink>
            )}
            {!isPhone ? (
              <FindingsStatusView
                filters={filters}
                onFiltersChange={filters.onFiltersChange}
              />
            ) : null}
            <FindingsFilterMenu
              filters={filters}
              onFiltersChange={filters.onFiltersChange}
              onClearFilters={clearFilters}
              canonical={Boolean(canonical)}
              externalFindingsEnabled={canReadImported}
              sort={isPhone ? sort : undefined}
              includeStatusView={isPhone}
            />
            <FindingsActionsMenu
              reportImport={showReportImport}
              open={actionsOpen}
              onOpenChange={setActionsOpen}
              loading={exporting}
            >
              {isPhone && canImportFindings && (
                <Menu.Item
                  onSelect={() => {
                    const repositoryReturnSearch = detailRepositorySearch(
                      location,
                      importFindingsPath,
                    );
                    void navigate(importFindingsPath, {
                      state: repositoryReturnSearch
                        ? { repositoryReturnSearch }
                        : undefined,
                    });
                  }}
                >
                  <WorkbenchIcon name="import" />
                  {importFindingsLabel}
                </Menu.Item>
              )}
              {exportError instanceof DefenseFactoryRequestError &&
              exportError.code === "canonical_export_limit" ? (
                <p
                  role="alert"
                  className="max-w-xs px-3 py-2 text-sm text-secondary"
                >
                  <FormattedMessage
                    id="codex.security.workbench.findings.export.limit"
                    defaultMessage="Export is limited to 10,000 findings. Narrow your filters and try again."
                    description="Export limit error; no partial file was downloaded."
                  />
                </p>
              ) : null}
              <Menu.Item
                disabled={exporting || externalOnly}
                onSelect={(event) => {
                  event.preventDefault();
                  exportFindings();
                }}
              >
                <DownloadIcon className="icon-sm" aria-hidden />
                {exportError ? (
                  <span aria-live="polite">
                    <FormattedMessage
                      id="codex.security.workbench.findings.export.retry"
                      defaultMessage="Export failed · Retry"
                      description="Retry exporting findings in the export menu after the download failed. The table and filters remain unchanged."
                    />
                  </span>
                ) : canReadImported ? (
                  <FormattedMessage
                    id="codexSecurity.findings.export.native.label"
                    defaultMessage="Export Daybreak findings"
                    description="Downloads Codex scan findings matching the filters. External scanner findings are excluded."
                  />
                ) : (
                  <FormattedMessage
                    id="codex.security.workbench.findings.export.button.label"
                    defaultMessage="Export CSV"
                    description="Action that downloads all Security findings matching the current filters."
                  />
                )}
              </Menu.Item>
              {repositoryId ? (
                <Menu.Item disabled={isRefreshing} onSelect={refreshFindings}>
                  <FormattedMessage
                    id="defenseFactory.plugin.refresh"
                    defaultMessage="Refresh"
                    description="Reload the current Security data"
                  />
                </Menu.Item>
              ) : null}
            </FindingsActionsMenu>
          </div>
        </WorkbenchToolbar>
        <FindingsFilterSummary
          filters={filters}
          repositories={repositoryNames}
          scanId={linkedScanId}
        />
        {isWorkspaceFindings && !discloseChart ? chart : null}
        <FindingsTable
          key={pageKey(tableSearch.toString())}
          pageSort={sort}
          compact={Boolean(scanId)}
          canonical={Boolean(canonical)}
          hasLinkedFilters={Boolean(
            linkedScanId || filters.pathPrefix || filters.environmentId,
          )}
          search={tableSearch.toString()}
          onSearchChange={filters.onSearchChange}
          detailBasePath={
            repositoryId
              ? `/repositories/${encodeURIComponent(repositoryId)}/findings`
              : "/findings"
          }
          findingHref={
            canonical ? (finding) => canonicalFindingUrl(finding.id) : undefined
          }
          cursor={offset}
          pendingPage={pendingPage}
          loadingStyle="skeleton"
          hasPrevious={Boolean(filters.cursor)}
          previousIsFirst={filters.previousIsFirst}
          hasNext={Boolean(data?.next_cursor)}
          onPageChange={changePage}
          findingsQuery={{
            data: data && {
              items: data.items,
              total: data.total,
            },
            error,
            isLoading: isPending,
            isFetching,
            refetch,
          }}
        />
        {discloseChart ? (
          <details>
            <summary className="cursor-pointer rounded-md py-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-(--color-ring)">
              <FormattedMessage
                id="codexSecurity.findings.mobileChart"
                defaultMessage="Severity and status chart"
                description="Expands or collapses the chart below the findings on phones."
              />
              {summary.data ? (
                <span className="ms-2 text-token-text-secondary tabular-nums">
                  {intl.formatNumber(summary.data.total)}
                </span>
              ) : null}
            </summary>
            {chart}
          </details>
        ) : null}
      </section>
    </>
  );
}
