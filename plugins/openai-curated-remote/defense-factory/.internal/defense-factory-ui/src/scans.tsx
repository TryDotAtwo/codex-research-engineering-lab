import type { components } from "@oai/aardvark-client/components";
import { Tooltip } from "@oai/ds/ui/tooltip";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useIntl } from "react-intl";
import { useLocation, useParams, useSearchParams } from "react-router";

import { logScanFilters } from "./analytics";
import { usePageView } from "./use-page-view";
import { useCloud } from "./app-context";
import { canOpenReportImports } from "./private-import-access";
import { securityClient } from "./client";
import type { DefenseFactoryResponse } from "./contract";
import { ContinuousScanDetail } from "./continuous-scans";
import { getVerifiedRepositoryScanScope } from "./repository-connector";
import { ScanLaunch } from "./scan-launch";
import { useScanHistoryProgress, useScanProgress } from "./use-scan-progress";
import { useScanStatuses } from "./use-scan-statuses";
import { scanStatusKey, type ScanStatusReference } from "./scan-status-queries";
import {
  invalidateScanLists,
  runningWorkflowStatuses as running,
  scanListData,
  scanListQueries,
  scanQueryIdentityKey,
} from "./scan-list-queries";
import { repositoryLabel, RequestRetry } from "./ui";
import {
  WorkbenchButton as Button,
  WorkbenchSearchInput,
} from "./workbench/controls";
import { WorkbenchIcon } from "./workbench/icons";
import { WorkbenchNavigation } from "./workbench/navigation";
import { WorkbenchRefreshControls } from "./workbench/refresh-controls";
import {
  ScanCancelConfirmation,
  ScanDetailPresentation,
} from "./workbench/scan-detail-presentation";
import { ScanDetailState } from "./workbench/scan-detail-navigation";
import { ScanFindings, useScanFindingsPage } from "./workbench/scan-findings";
import { ScanWorkflowOutput } from "./workbench/scan-workflow-output";
import {
  appendPreviousPage,
  clearPagination,
  hasPreviousPage,
  restorePreviousPage,
} from "./workbench/table-pagination";
import { ScansFilterMenu } from "./workbench/scans-filters";
import { useRepositoryScope } from "./use-repository-selection";
import { scanMessages } from "./workbench/scans-messages";
import {
  filterAndSortWorkbenchScans,
  getScanDisplayStatus,
  getScanStartedAt,
  getScanStatus,
  getScanStatusReference,
  isImportScan,
  type ScanSortField,
  type ScanStatusFilter,
  type ScanTypeFilter,
  type WorkbenchScan,
} from "./workbench/scans-model";
import { WorkbenchScansTable } from "./workbench/scans-table";
import { WorkbenchState, WorkbenchToolbar } from "./workbench/layout";
import { workbenchStyles } from "./workbench/styles";

type ScanConfiguration =
  components["schemas"]["AardvarkScanConfigurationListItem"];
type WorkflowRepository =
  components["schemas"]["WorkflowRunRepositoryMetadataItem"];

type RepositoryScope = {
  configuration?: ScanConfiguration;
  repoConnectorId: string | null;
  repoId: string;
  repoUrl?: string;
};

function isContinuousConfiguration(configuration: ScanConfiguration) {
  return (
    configuration.scan_type === "continuous_scan" &&
    !configuration.soft_deleted_at
  );
}

function normalizedRepositoryUrl(repositoryUrl?: string | null) {
  return repositoryUrl?.replace(/\.git$/, "");
}

function configurationMatchesScope(
  configuration: ScanConfiguration,
  repoId?: string,
  repoUrl?: string,
) {
  return (
    isContinuousConfiguration(configuration) &&
    (!repoId || configuration.scan_input.repo_id === repoId) &&
    (!repoUrl ||
      normalizedRepositoryUrl(configuration.scan_input.repo_url) ===
        normalizedRepositoryUrl(repoUrl))
  );
}

function publicRepositoryUrl(repository: WorkflowRepository) {
  return repository.repo_connector_id == null
    ? `https://github.com/${repository.repository_full_name}`
    : undefined;
}

function repositoryIdentityKey(repository: {
  repo_id: string;
  repo_connector_id?: string | null;
}) {
  return `${repository.repo_id}:${repository.repo_connector_id ?? "public"}`;
}

export function Scans({
  repository,
}: {
  repository?: DefenseFactoryResponse<"github_get">;
}) {
  const { id, repositoryId } = useParams();
  const location = useLocation();
  const [search] = useSearchParams();
  const configurationId = search.get("scan_configuration_id");
  const isWorkflowRunId = Boolean(id && /^wfr_[0-9a-f]{64}$/.test(id));
  if (id && !isWorkflowRunId) {
    return (
      <ContinuousScanDetail
        key={id}
        configurationId={configurationId}
        repositoryId={repositoryId}
        scanId={id}
      />
    );
  }
  return location.pathname === "/scans/new" ? (
    <ScanLaunch key={search.get("repo_id") ?? ""} />
  ) : id ? (
    <ScanDetail key={id} id={id} />
  ) : (
    <ScanList repository={repository} />
  );
}

/**
 * Render paginated scan history using execution and publication evidence for statuses and
 * filters.
 */
function ScanList({
  repository,
}: {
  repository?: DefenseFactoryResponse<"github_get">;
}) {
  const intl = useIntl();
  const { repositoryId: routeRepositoryId } = useParams();
  const cloud = useCloud();
  const cache = useQueryClient();
  const queries = scanListQueries(securityClient, cloud);
  const [search, setSearch] = useSearchParams();
  const location = useLocation();
  const text = search.get("scan_q") ?? "";
  const q = text.trim() || undefined;
  const [searchDraft, setSearchDraft] = useState(text);
  useEffect(() => setSearchDraft(text), [text]);
  // Commit a search after typing pauses so host history does not record each key.
  useEffect(() => {
    if (searchDraft === text) return;
    const timeout = window.setTimeout(() => {
      setSearch(
        (current) => {
          const next = new URLSearchParams(current);
          if (searchDraft) next.set("scan_q", searchDraft);
          else next.delete("scan_q");
          clearPagination(next);
          return next;
        },
        { state: location.state },
      );
    }, 300);
    return () => window.clearTimeout(timeout);
  }, [searchDraft, text, setSearch, location.state]);
  const status: ScanStatusFilter =
    (["active", "finished", "failed", "canceled", "timeout"] as const).find(
      (value) => value === search.get("scan_status"),
    ) ?? "all";
  const scanType: ScanTypeFilter =
    (["repository_scan", "commit_scan"] as const).find(
      (value) => value === search.get("scan_type"),
    ) ?? "all";
  const sortField: ScanSortField =
    search.get("scan_sort") === "source" ? "source" : "started";
  const sortDescending = search.get("scan_direction") !== "asc";
  const configurationId = search.get("scan_configuration_id");
  const hasRepoIdParameter = search.has("repo_id");
  const hasRepoUrlParameter = search.has("repo");
  const repoIdParameter = search.get("repo_id") ?? undefined;
  const repoUrlParameter = search.get("repo") ?? undefined;
  const sharedScope = useRepositoryScope("id");
  // The collection endpoint accepts the shared IDs for single and multi selection.
  // Configuration-specific and nested detail links retain their existing behavior.
  const useCombinedHistory = !routeRepositoryId && !configurationId;
  const multiScopePending = useCombinedHistory && sharedScope.isPending;
  const multiScopeError = useCombinedHistory ? sharedScope.error : null;
  const historyRepoIds = useCombinedHistory ? sharedScope.values ?? [] : [];
  const requestedRepoId = routeRepositoryId ?? repoIdParameter;
  const requestedRepoUrl = repoUrlParameter;
  const hintsConflict = Boolean(
    (routeRepositoryId &&
      repoIdParameter &&
      routeRepositoryId !== repoIdParameter) ||
      (hasRepoIdParameter && !repoIdParameter?.trim()) ||
      (hasRepoUrlParameter && !repoUrlParameter?.trim()),
  );
  const hasExplicitRepositoryScope = Boolean(
    routeRepositoryId ||
      hasRepoIdParameter ||
      hasRepoUrlParameter ||
      configurationId,
  );

  const repositories = useQuery({
    ...queries.repositories(),
    enabled: !useCombinedHistory,
  });
  const configurationById = useQuery({
    ...queries.configuration(configurationId),
    enabled: Boolean(!useCombinedHistory && configurationId && !hintsConflict),
  });
  const configurationsForScope = useQuery({
    ...queries.configurations(requestedRepoId, requestedRepoUrl),
    enabled: Boolean(
      !useCombinedHistory &&
        !configurationId &&
        !hintsConflict &&
        (requestedRepoId || requestedRepoUrl),
    ),
  });

  const authorizedRepositories = scanListData(repositories);
  const authorizedConfigurationById = scanListData(configurationById);
  const authorizedConfigurationsForScope = scanListData(configurationsForScope);
  const matchingConfigurations = (
    authorizedConfigurationsForScope?.items ?? []
  ).filter((configuration) =>
    configurationMatchesScope(configuration, requestedRepoId, requestedRepoUrl),
  );
  const configurationScopeConflicts = Boolean(
    requestedRepoId &&
      requestedRepoUrl &&
      authorizedConfigurationsForScope?.items.some(isContinuousConfiguration) &&
      matchingConfigurations.length === 0,
  );
  const matchingWorkflowRepositories = Array.from(
    new Map(
      (authorizedRepositories?.items ?? [])
        .filter(
          (repository) =>
            (!requestedRepoId || repository.repo_id === requestedRepoId) &&
            (!requestedRepoUrl ||
              normalizedRepositoryUrl(publicRepositoryUrl(repository)) ===
                normalizedRepositoryUrl(requestedRepoUrl) ||
              // Nested repository pages render this child only after their
              // wrapper resolves and normalizes the requested repository URL.
              // That lets connector-scoped repositories use the matching
              // authorized repository identity without inventing a public URL.
              Boolean(routeRepositoryId && repository.repo_connector_id)),
        )
        .map((repository) => [repositoryIdentityKey(repository), repository]),
    ).values(),
  );

  let resolvedScope: RepositoryScope | null = null;
  let scopeIsPending = false;
  let scopeIsUnavailable = hintsConflict;
  if (useCombinedHistory) {
    scopeIsPending = multiScopePending;
    scopeIsUnavailable = hintsConflict || Boolean(multiScopeError);
  } else if (!scopeIsUnavailable && configurationId) {
    if (configurationById.isPending) {
      scopeIsPending = true;
    } else if (
      configurationById.error ||
      !authorizedConfigurationById ||
      (authorizedConfigurationById.id !== configurationId &&
        authorizedConfigurationById.hid !== configurationId) ||
      !configurationMatchesScope(
        authorizedConfigurationById,
        requestedRepoId,
        requestedRepoUrl,
      )
    ) {
      scopeIsUnavailable = true;
    } else {
      resolvedScope = {
        configuration: authorizedConfigurationById,
        repoConnectorId:
          authorizedConfigurationById.scan_input.repo_connector_id ?? null,
        repoId: authorizedConfigurationById.scan_input.repo_id,
        repoUrl: authorizedConfigurationById.scan_input.repo_url,
      };
    }
  } else if (!scopeIsUnavailable && hasExplicitRepositoryScope) {
    if (configurationsForScope.isPending || repositories.isPending) {
      scopeIsPending = true;
    } else if (configurationsForScope.error || configurationScopeConflicts) {
      // A failed lookup cannot establish scope. Likewise, a configuration for
      // another URL must not fall back to workflow history.
      scopeIsUnavailable = true;
    } else if (
      matchingConfigurations.length > 1 ||
      authorizedConfigurationsForScope?.next_cursor
    ) {
      scopeIsUnavailable = true;
    } else if (matchingConfigurations.length === 1) {
      const configuration = matchingConfigurations[0];
      resolvedScope = {
        configuration,
        repoConnectorId: configuration.scan_input.repo_connector_id ?? null,
        repoId: configuration.scan_input.repo_id,
        repoUrl: configuration.scan_input.repo_url,
      };
    } else if (repositories.error) {
      scopeIsUnavailable = true;
    } else if (matchingWorkflowRepositories.length === 1) {
      const repository = matchingWorkflowRepositories[0];
      resolvedScope = {
        repoConnectorId: repository.repo_connector_id ?? null,
        repoId: repository.repo_id,
        repoUrl: publicRepositoryUrl(repository),
      };
    } else if (matchingWorkflowRepositories.length === 0) {
      // History metadata omits repositories with no runs. The parent can
      // still establish their identity through a successful GitHub lookup.
      resolvedScope = getVerifiedRepositoryScanScope(
        repository,
        requestedRepoId,
        requestedRepoUrl,
      );
      scopeIsUnavailable = resolvedScope == null;
    } else {
      scopeIsUnavailable = true;
    }
  }

  const workflowCursor = search.get("cursor") || undefined;
  // Saved URLs from before start-time ordering carry a creation-time cursor.
  const legacyHistoryPage =
    workflowCursor && search.get("cursor_version") !== "2";
  const oldestFirst = sortField === "started" && !sortDescending;
  const commitCursor = search.get("commit_cursor") || undefined;
  const workflowPageIsExhausted = search.get("workflow_exhausted") === "true";
  // Old workflow-only deep links do not have a paired commit cursor. Do not
  // repeat the first commit page alongside a later workflow page.
  const commitPageIsExhausted =
    search.get("commit_exhausted") === "true" ||
    Boolean(
      workflowCursor &&
        !search.has("commit_cursor") &&
        !search.has("commit_exhausted"),
    );
  const canQueryHistory = useCombinedHistory
    ? !scopeIsUnavailable && !scopeIsPending
    : !hasExplicitRepositoryScope || Boolean(resolvedScope);
  const historyQuery = useQuery({
    ...queries.history(
      historyRepoIds,
      workflowCursor,
      scanType === "all" ? undefined : scanType,
      legacyHistoryPage ? null : oldestFirst ? "asc" : "desc",
      scanType === "all" && canOpenReportImports(cloud),
      q,
    ),
    enabled: useCombinedHistory && canQueryHistory,
  });
  const workflowQuery = useQuery({
    ...queries.workflows(
      resolvedScope?.repoId,
      resolvedScope?.repoConnectorId,
      workflowCursor,
      q,
    ),
    enabled:
      !useCombinedHistory &&
      canQueryHistory &&
      !scopeIsPending &&
      !workflowPageIsExhausted,
  });
  const configuration = resolvedScope?.configuration;
  usePageView(
    canQueryHistory
      ? {
          page: hasExplicitRepositoryScope
            ? "repository_scan_history"
            : "scans",
          repoId: resolvedScope?.repoId,
          scanConfigurationId:
            configuration?.id ?? configurationId ?? undefined,
          statusFilter: status,
          scanTypeFilter: scanType,
          sortField,
          sortDescending,
          hasSearch: !!text.trim(),
        }
      : null,
    requestedRepoId ?? requestedRepoUrl ?? configurationId ?? "scans",
  );
  const configurationRequestId = configuration
    ? configuration.hid || configuration.id
    : undefined;
  const commitQuery = useQuery({
    ...queries.commits(
      configurationRequestId,
      commitCursor,
      search.get("include_deleted") === "true",
      q,
    ),
    enabled: Boolean(
      !useCombinedHistory &&
        canQueryHistory &&
        !scopeIsPending &&
        configurationRequestId &&
        !commitPageIsExhausted,
    ),
  });
  const environments = useQuery(queries.environments());
  const environmentLabels = new Map(
    (scanListData(environments) ?? []).map((environment) => [
      environment.id,
      environment.label,
    ]),
  );
  const workflowPage =
    canQueryHistory &&
    !scopeIsPending &&
    workflowQuery.isEnabled &&
    !workflowPageIsExhausted
      ? scanListData(workflowQuery)
      : undefined;
  const commitPage =
    canQueryHistory &&
    !scopeIsPending &&
    commitQuery.isEnabled &&
    !commitPageIsExhausted
      ? scanListData(commitQuery)
      : undefined;
  const historyPage = historyQuery.isEnabled
    ? scanListData(historyQuery)
    : undefined;
  const workflowScans: WorkbenchScan[] = (
    historyPage?.repository_scans ??
    workflowPage?.items ??
    []
  )
    .filter((workflow) =>
      useCombinedHistory
        ? !historyRepoIds.length || historyRepoIds.includes(workflow.repo_id)
        : !resolvedScope ||
          (workflow.repo_id === resolvedScope.repoId &&
            (workflow.repo_connector_id ?? null) ===
              resolvedScope.repoConnectorId),
    )
    .map((workflow) => {
      const scopedConfiguration =
        configuration?.scan_input.repo_id === workflow.repo_id &&
        (configuration.scan_input.repo_connector_id ?? null) ===
          (workflow.repo_connector_id ?? null)
          ? configuration
          : undefined;
      const repositoryUrl =
        workflow.repository_url ??
        scopedConfiguration?.scan_input.repo_url ??
        (workflow.repo_connector_id == null && workflow.repository_full_name
          ? `https://github.com/${workflow.repository_full_name}`
          : "");
      const environmentId =
        workflow.environment_id ??
        scopedConfiguration?.scan_input.environment_id;
      return {
        id: workflow.run_id,
        workflow,
        scanType: "repository_scan",
        repositoryId: workflow.repo_id,
        repositoryName:
          workflow.repository_full_name ??
          (repositoryUrl ? repositoryLabel(repositoryUrl) : workflow.repo_id),
        repositoryUrl,
        environmentLabel: environmentId
          ? environmentLabels.get(environmentId)
          : null,
      };
    });
  const commitScans: WorkbenchScan[] = (
    historyPage?.commit_scans ??
    commitPage?.items ??
    []
  )
    .filter((scan) =>
      useCombinedHistory
        ? !historyRepoIds.length ||
          historyRepoIds.includes(scan.scan_input.repo_id)
        : configuration &&
          (scan.scan_configuration_id === configuration.id ||
            scan.scan_configuration_id === configuration.hid) &&
          scan.scan_input.repo_id === configuration.scan_input.repo_id &&
          normalizedRepositoryUrl(scan.scan_input.repo_url) ===
            normalizedRepositoryUrl(configuration.scan_input.repo_url) &&
          (scan.scan_input.repo_connector_id ?? null) ===
            (configuration.scan_input.repo_connector_id ?? null),
    )
    .map((commitScan) => {
      const environmentId =
        commitScan.scan_input.environment_id ||
        configuration?.scan_input.environment_id;
      const repositoryUrl = commitScan.scan_input.repo_url;
      return {
        id: commitScan.id,
        commitScan,
        scanType: "commit_scan",
        repositoryId: commitScan.scan_input.repo_id,
        repositoryName:
          repositoryLabel(repositoryUrl) || commitScan.scan_input.repo_id,
        repositoryUrl,
        environmentLabel: environmentId
          ? environmentLabels.get(environmentId)
          : null,
      };
    });
  const scans = [...workflowScans, ...commitScans];
  const processingStatuses = useScanStatuses(
    scans.map((scan) => ({
      reference: getScanStatusReference(scan),
      startedAt: getScanStartedAt(scan),
      status: getScanStatus(scan),
    })),
  );
  const scansWithProgress = useScanHistoryProgress(
    scans.map((scan) => ({
      ...scan,
      processing: processingStatuses.byReference.get(
        scanStatusKey(getScanStatusReference(scan)),
      ),
    })),
    search.get("include_deleted") === "true",
  );
  const filteredScans = filterAndSortWorkbenchScans({
    scans: [...scansWithProgress, ...(historyPage?.private_imports ?? [])],
    searchQuery: text,
    statusFilter: status,
    scanTypeFilter: scanType,
    sortField,
    sortDescending,
    legacyHistoryPage: Boolean(legacyHistoryPage),
    intl,
  });
  function updateSearch(parameters: URLSearchParams) {
    const sameRepository = ["repo_id", "repo", "scan_configuration_id"].every(
      (name) => search.get(name) === parameters.get(name),
    );
    logScanFilters(
      search,
      parameters,
      sameRepository
        ? {
            repoId: resolvedScope?.repoId,
            scanConfigurationId: configuration?.id,
          }
        : undefined,
    );
    const value = parameters.toString();
    setSearch(value ? `?${value}` : "", { state: location.state });
  }

  function updateFilter(key: "scan_status" | "scan_type", value: string) {
    const parameters = new URLSearchParams(search);
    if (value && value !== "all") parameters.set(key, value);
    else parameters.delete(key);
    clearPagination(parameters);
    updateSearch(parameters);
  }

  function clearFilters() {
    setSearchDraft("");
    const parameters = new URLSearchParams(search);
    parameters.delete("scan_q");
    parameters.delete("scan_status");
    parameters.delete("scan_type");
    clearPagination(parameters);
    updateSearch(parameters);
  }

  function toggleSort(nextField: ScanSortField, nextDescending?: boolean) {
    const parameters = new URLSearchParams(search);
    const descending =
      nextDescending ??
      (sortField === nextField ? !sortDescending : nextField === "started");
    parameters.set("scan_sort", nextField);
    parameters.set("scan_direction", descending ? "desc" : "asc");
    const nextOldestFirst = nextField === "started" && !descending;
    if (
      useCombinedHistory &&
      (oldestFirst !== nextOldestFirst ||
        (legacyHistoryPage && nextField === "started"))
    ) {
      clearPagination(parameters);
    }
    updateSearch(parameters);
  }

  const hasClientFilters =
    text.trim() !== "" || status !== "all" || scanType !== "all";
  const configurationLookupError =
    !useCombinedHistory &&
    (Boolean(configurationId && configurationById.error) ||
      Boolean(!configurationId && configurationsForScope.error));
  const workflowError = workflowQuery.isEnabled && workflowQuery.error;
  const commitError = commitQuery.isEnabled && commitQuery.error;
  const historyError = historyQuery.isEnabled && historyQuery.error;
  const scanHistoryError =
    scopeIsUnavailable ||
    Boolean(workflowError) ||
    Boolean(commitError) ||
    Boolean(historyError) ||
    configurationLookupError ||
    Boolean(
      !useCombinedHistory &&
        hasExplicitRepositoryScope &&
        !resolvedScope?.configuration &&
        repositories.error,
    );
  const isPending =
    scopeIsPending ||
    (historyQuery.isEnabled && historyQuery.isPending) ||
    (workflowQuery.isEnabled && workflowQuery.isPending) ||
    (commitQuery.isEnabled && commitQuery.isPending) ||
    ((status === "active" || status === "finished") &&
      scansWithProgress.some((scan) => scan.checkingCompletion));
  const isFetching =
    historyQuery.isFetching ||
    (useCombinedHistory && sharedScope.isFetching) ||
    configurationById.isFetching ||
    configurationsForScope.isFetching ||
    (hasExplicitRepositoryScope && repositories.isFetching) ||
    workflowQuery.isFetching ||
    commitQuery.isFetching;
  const refreshLabel = intl.formatMessage({
    id: "defenseFactory.plugin.refresh",
    defaultMessage: "Refresh",
    description: "Refresh the current view.",
  });
  const isRefreshing =
    isFetching || repositories.isFetching || environments.isFetching;
  const refresh = () =>
    void Promise.all([
      ...[
        repositories,
        environments,
        configurationById,
        configurationsForScope,
        workflowQuery,
        commitQuery,
        historyQuery,
      ]
        .filter((query) => query.isEnabled)
        .map((query) => query.refetch({ cancelRefetch: false })),
      cache.refetchQueries(
        { queryKey: ["scan-progress", ...scanQueryIdentityKey(cloud)], type: "active" },
        { cancelRefetch: false },
      ),
    ]);
  const retry = () => {
    if (configurationById.error) void configurationById.refetch();
    if (configurationsForScope.error) void configurationsForScope.refetch();
    if (repositories.error) void repositories.refetch();
    if (workflowError) void workflowQuery.refetch();
    if (commitError) void commitQuery.refetch();
    if (historyError) void historyQuery.refetch();
    if (multiScopeError) void sharedScope.refetch();
  };
  const retryAction =
    configurationLookupError ||
    repositories.error ||
    workflowError ||
    historyError ||
    multiScopeError ||
    commitError ? (
      <RequestRetry retrying={isFetching} retry={retry} />
    ) : undefined;
  const content = (
    <section
      className={`${workbenchStyles.collectionPage} df-scans-page`}
      aria-busy={isFetching}
    >
      <WorkbenchToolbar compactOnMobile>
        <WorkbenchSearchInput
          id="scan-search"
          searchQuery={searchDraft}
          onSearchQueryChange={setSearchDraft}
          label={intl.formatMessage(scanMessages.searchScans)}
          placeholder={intl.formatMessage(scanMessages.searchScans)}
        />
        <div className="contents sm:flex sm:min-w-0 sm:items-center sm:gap-2">
          {routeRepositoryId && (
            <Tooltip content={refreshLabel}>
              <Button
                className="hidden sm:inline-flex"
                color="outlineSurface"
                uniform
                loading={isRefreshing}
                aria-busy={isRefreshing}
                aria-label={refreshLabel}
                onClick={refresh}
              >
                <WorkbenchIcon name="refresh" />
              </Button>
            </Tooltip>
          )}
          <ScansFilterMenu
            scanType={scanType}
            status={status}
            sort={{ field: sortField, descending: sortDescending }}
            onSort={toggleSort}
            onScanTypeChange={(value) => updateFilter("scan_type", value)}
            onStatusChange={(value) => updateFilter("scan_status", value)}
            onClearFilters={clearFilters}
          />
        </div>
      </WorkbenchToolbar>
      <WorkbenchScansTable
        mobileHeader={false}
        scans={filteredScans}
        privateRepositoryName={
          historyRepoIds.length === 1
            ? historyPage?.repository_scans.find(
                (run) => run.repo_id === historyRepoIds[0],
              )?.repository_full_name
            : undefined
        }
        emptyState={
          filteredScans.length > 0
            ? null
            : isPending
              ? "loading"
              : scanHistoryError
                ? "unavailable"
                : hasClientFilters
                  ? "filtered"
                  : "unfiltered"
        }
        sort={{ field: sortField, descending: sortDescending }}
        onSort={toggleSort}
        retryAction={retryAction}
        partialError={
          scanHistoryError && scans.length > 0
            ? { retry, retrying: isFetching }
            : undefined
        }
        pagination={{
          busy: isFetching,
          canGoPrevious: hasPreviousPage(search),
          canGoNext:
            !scanHistoryError &&
            Boolean(
              historyPage?.next_cursor ||
                workflowPage?.next_cursor ||
                commitPage?.next_cursor,
            ),
          onPrevious: () => {
            const parameters = new URLSearchParams(search);
            if (restorePreviousPage(parameters)) updateSearch(parameters);
          },
          onNext: () => {
            const parameters = new URLSearchParams(search);
            if (useCombinedHistory) {
              if (!historyPage?.next_cursor) return;
              appendPreviousPage(parameters);
              parameters.set("cursor", historyPage.next_cursor);
              if (!legacyHistoryPage) parameters.set("cursor_version", "2");
              updateSearch(parameters);
              return;
            }
            const nextWorkflowCursor = workflowPage?.next_cursor;
            const nextCommitCursor = commitPage?.next_cursor;
            if (!nextWorkflowCursor && !nextCommitCursor) return;
            appendPreviousPage(parameters);
            if (workflowQuery.isEnabled) {
              if (nextWorkflowCursor) {
                parameters.set("cursor", nextWorkflowCursor);
                parameters.delete("workflow_exhausted");
              } else {
                parameters.set("workflow_exhausted", "true");
              }
            }
            if (commitQuery.isEnabled) {
              if (nextCommitCursor) {
                parameters.set("commit_cursor", nextCommitCursor);
                parameters.delete("commit_exhausted");
              } else {
                parameters.set("commit_exhausted", "true");
              }
            }
            updateSearch(parameters);
          },
        }}
      />
    </section>
  );
  if (routeRepositoryId) return content;
  return (
    <>
      <WorkbenchNavigation
        actions={
          <WorkbenchRefreshControls
            showRefresh
            isRefreshing={isRefreshing}
            onRefresh={refresh}
          />
        }
      />
      {content}
    </>
  );
}

/**
 * Load a repository run and coordinate its lifecycle, processing status, progress, and
 * findings views.
 */
function ScanDetail({ id }: { id: string }) {
  const { repositoryId: routeRepositoryId } = useParams();
  const cloud = useCloud();
  const identityKey = scanQueryIdentityKey(cloud);
  const cache = useQueryClient();
  const [confirmCancel, setConfirmCancel] = useState(false);
  const {
    data: run,
    error,
    isPending,
    isFetching,
    isFetchedAfterMount,
    refetch,
  } = useQuery({
    queryKey: ["scan", ...identityKey, id],
    queryFn: () =>
      securityClient.request({
        operation: "workflow_get",
        parameters: {
          path: { run_id: id },
          query: { include_ownership: true },
        },
      }),
    refetchOnMount: "always",
    staleTime: 0,
    refetchInterval: (query) => {
      const run = query.state.data;
      return run &&
        (running.has(run.status) ||
          (run.status === "completed" && run.usage?.billing_pending))
        ? 4_000
        : false;
    },
  });
  const authorizedRun =
    isFetchedAfterMount &&
    !error &&
    run?.run_id === id &&
    (!routeRepositoryId || routeRepositoryId === run.repo_id)
      ? run
      : undefined;
  const statusReference: ScanStatusReference = {
    kind: "repository",
    scan_id: id,
  };
  const processingStatuses = useScanStatuses(
    authorizedRun
      ? [
          {
            reference: statusReference,
            startedAt: authorizedRun.created_at,
            status: authorizedRun.status,
          },
        ]
      : [],
  );
  const processing = processingStatuses.byReference.get(
    scanStatusKey(statusReference),
  );
  const { progress, checkingCompletion } = useScanProgress(
    {
      operation: "workflow_scan_progress",
      parameters: { path: { run_id: id } },
    },
    authorizedRun,
    processing,
  );
  const findingsReady =
    authorizedRun?.status === "completed" &&
    !authorizedRun.output_validation_warning &&
    (processing?.processing_state === "complete" || !checkingCompletion) &&
    getScanDisplayStatus(authorizedRun.status, progress, processing) ===
      "finished";
  // The canonical index cannot report whether a repository has published its
  // results. Its existing legacy read gates access to the canonical page.
  const publication = useScanFindingsPage({
    enabled: findingsReady && cloud.canonicalFindingsEnabled === true,
    queryParameters: {
      api_version: "v2",
      source: "repository_scan",
      scan_id: id,
      status: "",
      sort: "sev_desc,date_desc",
      limit: 50,
    },
    scanStatus: run?.status,
    progress,
    processing,
    scanAuthorized: isFetchedAfterMount && !error && Boolean(run),
  });
  // Cached identifiers can start independently authorized reads sooner. Only
  // fresh responses are rendered below, after the scan's own check succeeds.
  const repositories = useQuery({
    ...scanListQueries(securityClient, cloud).repositories(),
    refetchOnMount: "always",
    staleTime: 0,
  });
  const repositoryRuns = useQuery({
    queryKey: ["scan-detail-repository-runs", ...identityKey, run?.repo_id],
    queryFn: () =>
      securityClient.request({
        operation: "workflow_list",
        parameters: {
          query: {
            repo_id: run?.repo_id,
            limit: 50,
            include_ownership: true,
          },
        },
      }),
    enabled: Boolean(run?.repo_id),
    refetchOnMount: "always",
    staleTime: 0,
  });
  const monitoring = useQuery({
    queryKey: ["scan-detail-monitoring", ...identityKey, run?.repo_id],
    queryFn: () =>
      securityClient.request({
        operation: "monitoring_list",
        parameters: {
          query: {
            repo_id: run?.repo_id,
            scan_type: "continuous_scan",
            limit: 25,
          },
        },
      }),
    enabled: Boolean(run?.repo_id),
    refetchOnMount: "always",
    staleTime: 0,
  });
  const environments = useQuery({
    queryKey: ["scan-environments", ...identityKey],
    queryFn: () => securityClient.request({ operation: "environments_list" }),
    enabled: Boolean(run?.environment_id),
    refetchOnMount: "always",
    staleTime: 0,
  });
  const {
    mutate: cancel,
    error: cancelError,
    isPending: canceling,
    reset: resetCancel,
  } = useMutation({
    mutationFn: () =>
      securityClient.request({
        operation: "workflow_cancel",
        parameters: { path: { run_id: id } },
      }),
    onSuccess: async () => {
      setConfirmCancel(false);
      await Promise.all([refetch(), invalidateScanLists(cache, cloud)]);
    },
  });
  const findingsPath = routeRepositoryId
    ? `/repositories/${encodeURIComponent(routeRepositoryId)}/findings`
    : "/findings";
  // Cached data can outlive this user's access. Recheck before displaying it,
  // including on remount after an earlier denial.
  if (isPending || !isFetchedAfterMount || checkingCompletion) {
    return (
      <ScanDetailPresentation loading id={id} scanType="repository_scan" />
    );
  }
  if (error || !run) {
    return (
      <ScanDetailState
        error={error}
        retrying={isFetching}
        retry={() => refetch()}
      />
    );
  }
  if (routeRepositoryId && routeRepositoryId !== run.repo_id) {
    return <ScanDetailState />;
  }

  const repositoryMetadata = (
    repositories.isFetchedAfterMount && !repositories.error
      ? repositories.data?.items
      : undefined
  )?.find(
    (repository) =>
      repository.repo_id === run.repo_id &&
      (repository.repo_connector_id ?? null) ===
        (run.repo_connector_id ?? null),
  );
  const repositoryRun = (
    repositoryRuns.isFetchedAfterMount && !repositoryRuns.error
      ? repositoryRuns.data?.items
      : undefined
  )?.find(
    (candidate) =>
      candidate.run_id === run.run_id &&
      candidate.repo_id === run.repo_id &&
      (candidate.repo_connector_id ?? null) === (run.repo_connector_id ?? null),
  );
  const repositoryConfiguration = (
    monitoring.isFetchedAfterMount && !monitoring.error
      ? monitoring.data?.items
      : undefined
  )?.find(
    (configuration) =>
      configuration.scan_input.repo_id === run.repo_id &&
      (configuration.scan_input.repo_connector_id ?? null) ===
        (run.repo_connector_id ?? null),
  );
  const repositoryUrl =
    repositoryRun?.repository_url ??
    repositoryConfiguration?.scan_input.repo_url ??
    (run.repo_connector_id == null && repositoryMetadata?.repository_full_name
      ? `https://github.com/${repositoryMetadata.repository_full_name}`
      : "");
  const repositoryName =
    repositoryRun?.repository_full_name ??
    repositoryMetadata?.repository_full_name ??
    (repositoryUrl ? repositoryLabel(repositoryUrl) : run.repo_id);
  const environment =
    environments.isFetchedAfterMount && !environments.error
      ? environments.data?.find(
          (environment) => environment.id === run.environment_id,
        )
      : undefined;
  const repositoryIsLoading =
    !repositoryUrl &&
    [repositories, repositoryRuns, monitoring].some(
      (query) =>
        !query.isFetchedAfterMount && (query.isFetching || !query.error),
    );
  const scan: WorkbenchScan = {
    id: run.run_id,
    workflow: run,
    processing,
    scanType: "repository_scan",
    repositoryId: run.repo_id,
    repositoryName,
    repositoryUrl,
    environmentId: run.environment_id,
    environmentLabel: environment?.label,
    canEditEnvironment: environment?.permissions?.can_write === true,
    isRepositoryLoading: repositoryIsLoading,
    isEnvironmentLoading:
      Boolean(run.environment_id) &&
      !environments.isFetchedAfterMount &&
      !environments.error,
  };
  const outputs = run.output_ids?.length ? (
    <div className="space-y-6">
      {run.output_ids.map((outputId) => (
        <div key={outputId} className="min-h-[28rem]">
          <ScanWorkflowOutput runId={id} outputId={outputId} />
        </div>
      ))}
    </div>
  ) : undefined;

  return (
    <ScanDetailPresentation
      scan={scan}
      progress={progress}
      outputs={outputs}
      findings={
        findingsReady && (
          <ScanFindings
            detailBasePath={findingsPath}
            repositoryId={run.repo_id}
            repositoryUrl={repositoryUrl}
            scanId={run.run_id}
            scanStatus={run.status}
            progress={progress}
            processing={processing}
            source="repository_scan"
            initialPage={
              cloud.canonicalFindingsEnabled ? publication : undefined
            }
          />
        )
      }
      billingError={run.usage?.billing_error}
      isCanceling={canceling}
      onRequestCancel={() => {
        resetCancel();
        setConfirmCancel(true);
      }}
      cancelConfirmation={
        <ScanCancelConfirmation
          open={confirmCancel}
          canceling={canceling}
          failed={Boolean(cancelError)}
          onOpenChange={(open) => {
            setConfirmCancel(open);
            if (!open) resetCancel();
          }}
          onConfirm={() => cancel()}
        />
      }
    />
  );
}
