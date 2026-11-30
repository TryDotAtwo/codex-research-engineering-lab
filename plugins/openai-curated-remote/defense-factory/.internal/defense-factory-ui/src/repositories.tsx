import { DetailBreadcrumbs } from "./workbench/breadcrumbs";
import { DotsHorizontal as DotsHorizontalIcon } from "@oai/ds/icons/dots-horizontal";
import { Menu } from "@oai/ds/ui/menu";
import {
  type InfiniteData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { FormattedMessage, useIntl } from "react-intl";
import {
  Navigate,
  useLocation,
  useParams,
  useSearchParams,
} from "react-router";

import { usePageView } from "./use-page-view";
import { useCloud } from "./app-context";
import { BulkSecurityReview } from "./bulk-security-review";
import {
  useRepositoryCatalog,
  useRepositoryManagementCatalog,
} from "./use-repository-catalog";
import {
  canSetUpFirstUseReviews,
  useRecordEnabledReviews,
} from "./first-use-review-setup";
import { canonicalAccessLost } from "./canonical-access";
import {
  membershipMonitoringKey,
  useRepositoryMembership,
} from "./use-repository-membership";
import { connectGithub, securityClient } from "./client";
import {
  invalidateScanLists,
  scanListData,
  scanQueryIdentityKey,
} from "./scan-list-queries";
import type { DefenseFactoryResponse } from "./contract";
import { Findings } from "./findings";
import { WorkflowScheduleSettings } from "./workflow-schedule-settings";
import { getMonitoringState } from "./workflow-monitoring-state";
import {
  EnablePaidScanning,
  MemberBillingGuidance,
  useLegacyBilling,
} from "./legacy-billing";
import { MonitoringSettings } from "./monitoring-settings";
import { cacheSavedMonitoring } from "./monitoring-cache";
import {
  monitoringPauseCounts,
  monitoringStatus,
} from "./monitoring-status-model";
import { PersonalCredits } from "./personal-credits";
import {
  RepositoryAccessMenuItem,
  useRepositoryAccessRefresh,
} from "./repository-access";
import { readRepositoryCoverageStats } from "./repository-coverage-data";
import {
  getDiscoveryConnectorIds,
  normalizeRepositorySearch,
  type RepositoryCatalogPage,
} from "./repository-catalog";
import {
  getRepositoryConnectionState,
  repositoryIdentityKey,
} from "./repository-connector";
import { Scans } from "./scans";
import { useProposedUI } from "./validation-preview/preview-context";
import {
  ActionError,
  Empty,
  RefreshError,
  RequestRetry,
  repositoryLabel,
  RequestState,
} from "./ui";
import {
  WorkbenchButton as Button,
  WorkbenchSearchInput,
} from "./workbench/controls";
import { useRepositoryScope } from "./use-repository-selection";
import { WorkbenchNavigation } from "./workbench/navigation";
import { WorkbenchRefreshControls } from "./workbench/refresh-controls";
import { TableFilterMenu, TableFilterRadioGroup } from "./workbench/table-filter-menu";
import { InfiniteScroll } from "./workbench/infinite-scroll";
import {
  WorkbenchSkeleton,
  WorkbenchState,
  WorkbenchTableContainer,
  WorkbenchTableFooter,
  WorkbenchToolbar,
} from "./workbench/layout";
import { overviewRecovery } from "./workbench/overview-components";
import { RepositoriesStats } from "./workbench/repositories-stats";
import { WorkbenchRepositoryDetail } from "./workbench/repository-detail";
import { RepositorySecurityReviews } from "./workbench/repository-security-reviews";
import { workbenchStyles } from "./workbench/styles";
import {
  repositorySelectionKey,
  type CatalogRepository,
  type RepositorySelection,
} from "./repository-selection";
import {
  RepositoriesTable,
  type RepositoryTableRow,
} from "./workbench/repositories-table";
import {
  useWorkspaceCreditAction,
  WorkspaceCredits,
} from "./workspace-credits";

export function Repositories() {
  const proposed = useProposedUI();
  const { id, repositoryId, section } = useParams();
  const cloud = useCloud();
  const { search, state } = useLocation();
  const selectedRepositoryId = repositoryId ?? id;
  if (proposed && repositoryId && section === "threat-models") {
    return (
      <Navigate
        replace
        state={state}
        to={{
          pathname: `/repositories/${encodeURIComponent(repositoryId)}`,
          search,
        }}
      />
    );
  }
  const repositorySection =
    section === "findings" ||
    section === "scans" ||
    section === "threat-models" ||
    (section === "security-reviews" &&
      cloud.securityReviewRolloutEnabled === true) ||
    (proposed && section === "context")
      ? section
      : "overview";
  if (repositoryId && section === "findings" && id === "triage-context") {
    return (
      <Navigate
        replace
        state={state}
        to={{
          pathname: `/repositories/${encodeURIComponent(repositoryId)}/findings`,
          search,
        }}
      />
    );
  }
  if (repositoryId && section === "findings" && id) {
    return <Findings />;
  }
  return selectedRepositoryId ? (
    <RepositoryDetail
      key={selectedRepositoryId}
      id={selectedRepositoryId}
      section={repositorySection}
    />
  ) : (
    <RepositoryList />
  );
}

function discoveryRows(
  repositories: CatalogRepository[],
  selected: RepositorySelection[],
) {
  const rows = new Map<string, RepositoryTableRow>();
  for (const repo of repositories) {
    rows.set(repositorySelectionKey(repo), {
      id: repo.id,
      name: repo.name ?? repo.id,
      url: repo.url ?? "",
      configuration: repo.configuration,
      owner: repo.configuration?.owner_email ?? null,
    });
  }
  for (const repo of selected) {
    if (!repo.id) continue;
    const key = repositorySelectionKey(repo);
    const previous = rows.get(key);
    rows.set(key, {
      id: repo.id,
      owner: null,
      ...previous,
      name: repo.name ?? previous?.name ?? repo.id,
      url: repo.url ?? previous?.url ?? "",
    });
  }
  return [...rows.values()];
}

function RepositoryList() {
  const cloud = useCloud();
  const recordEnabledReviews = useRecordEnabledReviews();
  const [search, setSearch] = useSearchParams();
  const scope = useRepositoryScope("id");
  const selectedRepositoryIds = scope.values ?? [];
  const setupRequested =
    search.get("setup") === "security-review" && canSetUpFirstUseReviews(cloud);
  const setupCatalog = useRepositoryCatalog("", setupRequested);
  const requestedMonitoringFilter = search.get("monitoring");
  const monitoringFilter =
    requestedMonitoringFilter === "enabled"
      ? "active"
      : requestedMonitoringFilter &&
          ["active", "paused", "disabled", "unmonitored"].includes(
            requestedMonitoringFilter,
          )
        ? requestedMonitoringFilter
        : "all";
  const intl = useIntl();
  const cache = useQueryClient();
  const term = search.get("q") ?? "";
  const repositorySearch = normalizeRepositorySearch(term).toLowerCase();
  const [text, setText] = useState(term);
  useEffect(() => setText(term), [term]);
  useEffect(() => {
    const query = text.trim();
    if (query === term) return;
    const timeout = window.setTimeout(() => {
      setSearch((current) => {
        const next = new URLSearchParams(current);
        if (query) next.set("q", query);
        else next.delete("q");
        return next;
      });
    }, 300);
    return () => window.clearTimeout(timeout);
  }, [text, term, setSearch]);
  const [deleted, setDeleted] = useState(false);
  const coverageEnabled = cloud.repositoryCoverageEnabled === true;
  const coverage = useQuery({
    queryKey: [
      "repository-coverage-stats",
      cloud.accountId,
      cloud.identity?.workspaceId,
      cloud.identity?.userId,
    ],
    queryFn: () => readRepositoryCoverageStats(securityClient),
    enabled: coverageEnabled && !deleted,
  });
  const { refresh: refreshAccess, onOpen: onOpenAccess } =
    useRepositoryAccessRefresh();
  const searchInputRef = useRef<HTMLInputElement>(null);
  const focusSearchOnReturn = useRef(false);
  useEffect(() => {
    if (!deleted && focusSearchOnReturn.current) {
      searchInputRef.current?.focus();
      focusSearchOnReturn.current = false;
    }
  }, [deleted]);
  const { connectorId, status } = getRepositoryConnectionState(cloud);
  const membershipEnabled = cloud.securityReviewRolloutEnabled === true;
  const membership = useRepositoryMembership(membershipEnabled && !deleted);
  const catalog = useRepositoryManagementCatalog(
    term,
    !membershipEnabled && !deleted,
  );
  const discovery = catalog.discovery;
  const { monitoring, schedules } = membershipEnabled ? membership : catalog;
  const rows = membershipEnabled
    ? membership.rows
    : discoveryRows(catalog.repositories, scope.selected);
  const connectorIds = getDiscoveryConnectorIds(cloud);
  const canQuery = membershipEnabled
    ? connectorIds.length > 0
    : discovery.canQuery;
  const listError =
    (membershipEnabled ? membership.error : catalog.error) ||
    scope.error ||
    scope.metadataError;
  const {
    data: removed,
    error: deletedError,
    fetchNextPage: loadMoreDeleted,
    hasNextPage: hasMoreDeleted,
    isPending: deletedPending,
    isFetching: refreshingDeleted,
    isFetchingNextPage: loadingMoreDeleted,
    isFetchNextPageError: deletedNextPageError,
    refetch: refreshDeleted,
  } = useInfiniteQuery({
    queryKey: ["deleted-monitoring"],
    queryFn: ({ pageParam }) =>
      securityClient.request({
        operation: "monitoring_list",
        parameters: {
          query: {
            scan_type: "continuous_scan",
            recently_deleted: true,
            limit: 50,
            cursor: pageParam,
          },
        },
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.next_cursor ?? undefined,
    enabled: deleted,
    staleTime: 15_000,
  });
  const {
    mutate: restore,
    error: restoreError,
    isPending: restoring,
    variables: restoringId,
  } = useMutation({
    mutationFn: (id: string) =>
      securityClient.request({
        operation: "monitoring_recover",
        parameters: { path: { id } },
      }),
    onSuccess: () =>
      Promise.all([
        invalidateScanLists(cache, cloud),
        cache.invalidateQueries({ queryKey: ["deleted-monitoring"] }),
        cache.invalidateQueries({ queryKey: ["monitoring-metadata"] }),
      ]),
  });
  const {
    mutate: connect,
    error: connectError,
    isPending: connecting,
  } = useMutation({
    mutationFn: () => connectGithub(connectorId!),
    onSuccess: () => cache.invalidateQueries({ queryKey: ["bootstrap"] }),
  });
  const filtered = rows
    .map((row) => {
      const commitState =
        monitoringStatus(row.configuration)?.state ?? "unmonitored";
      const rowKey = repositoryIdentityKey(row.id, row.connectorId);
      const rowSchedules = schedules.isError
        ? undefined
        : schedules.data?.filter(({ configuration }) =>
            membershipEnabled
              ? repositoryIdentityKey(
                  configuration.repo_id,
                  configuration.repo_connector_id,
                ) === rowKey
              : configuration.repo_id === row.id,
          );
      return {
        ...row,
        schedules: rowSchedules,
        monitoringState: getMonitoringState(
          commitState,
          rowSchedules ?? [],
          (schedules.isError && !schedules.isFetching) ||
            (monitoring.isError && !monitoring.data)
            ? "unavailable"
            : schedules.isPending || (schedules.isError && schedules.isFetching)
              ? "loading"
              : "ready",
        ),
      };
    })
    .filter(
      (row) =>
        !scope.error &&
        scope.values !== undefined &&
        (!selectedRepositoryIds.length ||
          selectedRepositoryIds.includes(row.id)) &&
        row.name.toLowerCase().includes(repositorySearch) &&
        (monitoringFilter === "all" ||
          row.monitoringState === monitoringFilter),
    );
  const sourcesLoaded = membershipEnabled
    ? !membership.isPending && !scope.isPending && !listError
    : !monitoring.isPending &&
      !monitoring.error &&
      (!canQuery || (!discovery.isPending && !discovery.error));
  usePageView(
    sourcesLoaded
      ? { page: "repositories", visibleRepositoryCount: filtered.length }
      : null,
    "repositories",
  );
  const loadingRepositories =
    scope.isPending ||
    (membershipEnabled
      ? membership.rowsPending
      : monitoring.isPending ||
        (canQuery && discovery.isPending) ||
        (schedules.isPending && rows.length === 0));
  const paused = monitoringPauseCounts(rows.map((row) => row.configuration));
  const resolvingSearchNames =
    !membershipEnabled &&
    term &&
    scope.isFetching &&
    scope.selected.some((repo) => !repo.name);
  const showCount =
    term === text.trim() &&
    !loadingRepositories &&
    !resolvingSearchNames &&
    (filtered.length > 0 ||
      (!listError && (membershipEnabled || !schedules.isPending)));
  const countIsPartial =
    schedules.isPending ||
    Boolean(listError) ||
    (!membershipEnabled &&
      discovery.hasNextPage &&
      !selectedRepositoryIds.length);
  const legacyBilling = useLegacyBilling();
  const insufficientCredits =
    paused.credits > 0 && (cloud.billingAccess ?? "supported") === "supported";
  const needsOptIn =
    legacyBilling.notice?.expired === true && paused.legacy > 0;
  const otherPausedCount =
    paused.credits + paused.other + (needsOptIn ? 0 : paused.legacy);
  const isWorkspace = cloud.identity?.workspaceId != null;
  const { data: workspaceCreditAction } = useWorkspaceCreditAction(
    isWorkspace && insufficientCredits,
  );
  const requestSent =
    insufficientCredits && workspaceCreditAction === "requested";
  const hasOtherPauseReasons =
    paused.other > 0 || (!needsOptIn && paused.legacy > 0);

  let unavailableCreditsDescription: ReactNode = null;
  if (insufficientCredits) {
    if (!isWorkspace) {
      unavailableCreditsDescription = (
        <FormattedMessage
          id="defenseFactory.monitoring.noPersonalCredits"
          defaultMessage="You have no available credits."
          description="Why continuous monitoring is paused for a personal account."
        />
      );
    } else if (cloud.workspaceName) {
      unavailableCreditsDescription = (
        <FormattedMessage
          id="defenseFactory.monitoring.workspaceNoCredits"
          defaultMessage="{workspaceName} has no available credits."
          description="Why continuous monitoring is paused; workspaceName is the selected workspace's display name."
          values={{ workspaceName: cloud.workspaceName }}
        />
      );
    } else {
      unavailableCreditsDescription = (
        <FormattedMessage
          id="defenseFactory.monitoring.noWorkspaceCredits"
          defaultMessage="This workspace has no available credits."
          description="Why continuous monitoring is paused when the workspace name is unavailable."
        />
      );
    }
  }

  const mixedPauseMessage =
    insufficientCredits && hasOtherPauseReasons ? (
      <>
        {" "}
        <FormattedMessage
          id="defenseFactory.monitoring.mixedPauseReasons"
          defaultMessage="Some repositories are also paused for other reasons shown below."
          description="The paused repositories have a mix of insufficient-credit and other billing reasons."
        />
      </>
    ) : null;

  let pauseNotice: ReactNode = (
    <>
      <FormattedMessage
        id="defenseFactory.monitoring.pausedRepositories"
        defaultMessage="Continuous monitoring is paused for {count, plural, one {# repository} other {# repositories}}."
        description="Summary of service-paused repository monitoring."
        values={{ count: otherPausedCount }}
      />
      {insufficientCredits ? <> {unavailableCreditsDescription}</> : null}
      {mixedPauseMessage}
    </>
  );
  let creditAction: ReactNode = null;
  if (insufficientCredits && !requestSent) {
    creditAction = isWorkspace ? (
      <WorkspaceCredits primary />
    ) : (
      <PersonalCredits primary />
    );
  }
  if (requestSent) {
    pauseNotice = (
      <FormattedMessage
        id="defenseFactory.monitoring.workspaceCreditsRequested"
        defaultMessage="Request sent to your workspace admin. Continuous monitoring remains paused until credits are available."
        description="Paused repository notice after a workspace member successfully requests credits."
      />
    );
  }

  if (needsOptIn) {
    pauseNotice = (
      <>
        <h2 className="font-medium text-primary">
          <FormattedMessage
            id="defenseFactory.billing.legacy.pausedHeading"
            defaultMessage="Continuous monitoring is paused for {count, plural, one {# repository} other {# repositories}}"
            description="Heading for the legacy continuous monitoring opt-in banner."
            values={{ count: paused.legacy }}
          />
        </h2>
        <p className="mt-1 text-secondary">
          {legacyBilling.notice?.canEnablePaidScanning ? (
            <FormattedMessage
              id="defenseFactory.billing.legacy.pausedBanner"
              defaultMessage="Your free scanning period has ended. Re-enable these scans to continue searching for vulnerabilities at regular token rates."
              description="Opt-in prompt for an expired legacy account with paused continuous monitoring."
            />
          ) : (
            <MemberBillingGuidance expired />
          )}
        </p>
      </>
    );
    creditAction = legacyBilling.notice?.canEnablePaidScanning ? (
      <EnablePaidScanning />
    ) : null;
  }

  const removedConfigurations = (
    removed?.pages.flatMap((page) => page.items) ?? []
  ).filter(
    (item) =>
      !scope.error &&
      scope.values !== undefined &&
      (!selectedRepositoryIds.length ||
        selectedRepositoryIds.includes(item.scan_input.repo_id)),
  );
  const searchLabel = intl.formatMessage({
    id: "defenseFactory.plugin.searchRepos",
    defaultMessage: "Search repositories",
    description: "Search accessible GitHub repositories",
  });
  const activeFilterCount = Number(monitoringFilter !== "all");
  const monitoringLabel = intl.formatMessage({
    id: "codexSecurity.workbench.repositories.filters.monitoring.label",
    defaultMessage: "Monitoring",
    description: "Label for the repository list's monitoring-state filter options.",
  });
  function updateMonitoringFilter(value: string) {
    setSearch((current) => {
      const next = new URLSearchParams(current);
      if (value === "all") next.delete("monitoring");
      else next.set("monitoring", value);
      return next;
    });
  }
  const isRefreshing = deleted
    ? refreshingDeleted
    : (coverageEnabled && coverage.isFetching) ||
      (membershipEnabled ? membership.isFetching : catalog.isFetching) ||
      scope.isFetching;
  const refresh = () =>
    void (deleted
      ? refreshDeleted()
      : Promise.all([
          membershipEnabled
            ? membership.refresh()
            : Promise.all([monitoring.refetch(), schedules.refetch()]),
          scope.refetch(),
          ...(coverageEnabled ? [coverage.refetch()] : []),
          ...(canQuery ? [refreshAccess()] : []),
        ]));
  const accessConnectorIds = connectorIds.filter((id) => id !== undefined);
  const repositoryMenu = (
    <Menu>
      <Menu.Trigger>
        <Button
          color="outlineSurface"
          radius={membershipEnabled && !deleted ? "full" : undefined}
          uniform
          className="df-toolbar-icon"
          aria-label={intl.formatMessage({
            id: "defenseFactory.plugin.moreRepositoryActions",
            defaultMessage: "More repository actions",
            description: "Accessible label for the repository overflow menu.",
          })}
        >
          <DotsHorizontalIcon className="icon-sm" aria-hidden />
        </Button>
      </Menu.Trigger>
      <Menu.Content align="end" minWidth={240}>
        {canQuery &&
          cloud.githubAccessEnabled &&
          accessConnectorIds.map((connectorId) => (
            <RepositoryAccessMenuItem
              key={connectorId}
              connectorId={connectorId}
              multiple={accessConnectorIds.length > 1}
              onOpen={onOpenAccess}
            />
          ))}
        <Menu.Item disabled={deleted} onSelect={() => setDeleted(true)}>
          <FormattedMessage
            id="defenseFactory.plugin.restoreDeletedMonitoring"
            defaultMessage="Restore deleted configurations…"
            description="Open the list of deleted monitoring configurations available to restore."
          />
        </Menu.Item>
      </Menu.Content>
    </Menu>
  );
  const reviewSetup = (
    <BulkSecurityReview
      key={JSON.stringify(connectorIds)}
      headerAction={membershipEnabled}
      repositories={
        setupRequested
          ? setupCatalog.repositories
              .filter(
                (repo) =>
                  !selectedRepositoryIds.length ||
                  selectedRepositoryIds.includes(repo.id),
              )
              .map((repo) => ({
                id: repo.id,
                name: repo.repository_full_name,
              }))
          : filtered
      }
      onEnabled={recordEnabledReviews}
      onSetupReady={
        setupRequested &&
        setupCatalog.canQuery &&
        !setupCatalog.isPending &&
        !setupCatalog.error &&
        !scope.isPending &&
        !scope.error
          ? () =>
              setSearch(
                (current) => {
                  const next = new URLSearchParams(current);
                  next.delete("setup");
                  return next;
                },
                { replace: true },
              )
          : undefined
      }
    />
  );
  return (
    <div className={`${workbenchStyles.collectionPage} df-repositories-page`}>
      <WorkbenchNavigation
        actions={
          <>
            <WorkbenchRefreshControls
              showRefresh
              isRefreshing={isRefreshing}
              onRefresh={refresh}
            />
            {membershipEnabled && !deleted && (
              <>
                {repositoryMenu}
                {reviewSetup}
              </>
            )}
          </>
        }
      />
      {!deleted && (
        <div className="flex items-center justify-between gap-2 sm:hidden">
          <h1 className="text-token-text-primary text-[17px] leading-5 font-semibold">
            <FormattedMessage
              id="defenseFactory.navigation.repositories"
              defaultMessage="Repositories"
              description="Navigation tab for configured repositories."
            />
          </h1>
          <span
            className={`${workbenchStyles.description} whitespace-nowrap`}
            aria-live="polite"
          >
            {showCount &&
              (countIsPartial ? (
                <FormattedMessage
                  id="defenseFactory.repositories.count.loaded"
                  defaultMessage="{count, number} loaded"
                  description="Mobile repository list count when more matching repositories may be available."
                  values={{ count: filtered.length }}
                />
              ) : (
                <FormattedMessage
                  id="defenseFactory.repositories.count.total"
                  defaultMessage="{count, number} total"
                  description="Total repositories matching the current selection, search and filters in the mobile list."
                  values={{ count: filtered.length }}
                />
              ))}
          </span>
        </div>
      )}
      {!deleted && otherPausedCount > 0 && (
        <div
          role="status"
          className="flex flex-col items-start justify-between gap-3 rounded-xl bg-surface-secondary px-4 py-3 text-[14px] leading-5 sm:flex-row sm:flex-wrap sm:items-center"
        >
          <div className="min-w-0 flex-1">{pauseNotice}</div>
          {creditAction}
        </div>
      )}
      {!deleted && needsOptIn && (
        <div
          role="status"
          className="flex flex-col items-start justify-between gap-3 rounded-xl bg-surface-secondary px-4 py-3 text-[14px] leading-5 sm:flex-row sm:items-center"
        >
          <div className="min-w-0 flex-1">
            <h2 className="font-medium text-primary">
              <FormattedMessage
                id="defenseFactory.billing.legacy.pausedHeading"
                defaultMessage="Continuous monitoring is paused for {count, plural, one {# repository} other {# repositories}}"
                description="Heading for the legacy continuous monitoring opt-in banner."
                values={{ count: paused.legacy }}
              />
            </h2>
            <p className="mt-1 text-secondary">
              {legacyBilling.notice?.canEnablePaidScanning ? (
                <FormattedMessage
                  id="defenseFactory.billing.legacy.pausedBanner"
                  defaultMessage="Your free scanning period has ended. Re-enable these scans to continue searching for vulnerabilities at regular token rates."
                  description="Opt-in prompt for repositories explicitly paused because legacy billing consent is missing."
                />
              ) : (
                <MemberBillingGuidance expired />
              )}
            </p>
          </div>
          {legacyBilling.notice?.canEnablePaidScanning && (
            <EnablePaidScanning />
          )}
        </div>
      )}
      {coverageEnabled && !deleted && (
        <RepositoriesStats
          summary={coverage.data}
          unavailable={overviewRecovery(coverage)}
        />
      )}
      <WorkbenchToolbar compactOnMobile={!deleted}>
        {deleted ? (
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-3">
            <Button
              color="ghostSecondary"
              onClick={() => {
                focusSearchOnReturn.current = true;
                setDeleted(false);
              }}
            >
              <FormattedMessage
                id="defenseFactory.plugin.backToRepositories"
                defaultMessage="Back to repositories"
                description="Return from deleted monitoring to the repository list."
              />
            </Button>
            <h2 className="text-[16px] leading-6 font-medium">
              <FormattedMessage
                id="defenseFactory.plugin.deletedMonitoring"
                defaultMessage="Deleted scanning configurations"
                description="Heading for monitoring configurations that can be restored."
              />
            </h2>
          </div>
        ) : (
          <WorkbenchSearchInput
            id="repository-search"
            inputRef={searchInputRef}
            searchQuery={text}
            onSearchQueryChange={setText}
            label={searchLabel}
            placeholder={searchLabel}
          />
        )}
        {!deleted && !membershipEnabled && (
          <div className="empty:hidden max-sm:order-last max-sm:basis-full sm:contents">
            {reviewSetup}
          </div>
        )}
        {!deleted && (
          <TableFilterMenu
            flat
            ariaLabel={intl.formatMessage(
              {
                id: "codexSecurity.workbench.repositories.filters.trigger",
                defaultMessage:
                  "{count, plural, =0 {Filters} one {Filters, # active filter} other {Filters, # active filters}}",
                description:
                  "Accessible label for the repository list filter menu and its active filter count.",
              },
              { count: activeFilterCount },
            )}
            activeFilterCount={activeFilterCount}
            onClearFilters={() => updateMonitoringFilter("all")}
            sections={[
              {
                id: "monitoring",
                label: monitoringLabel,
                count: activeFilterCount,
                choices: (
                  <TableFilterRadioGroup
                    value={monitoringFilter}
                    ariaLabel={monitoringLabel}
                    onChange={updateMonitoringFilter}
                    options={[
                      {
                        value: "all",
                        label: (
                          <FormattedMessage
                            id="codexSecurity.workbench.repositories.filters.all.label"
                            defaultMessage="All repositories"
                            description="Show all monitoring states in the repository list."
                          />
                        ),
                      },
                      {
                        value: "active",
                        label: (
                          <FormattedMessage
                            id="codexSecurity.monitoring.status.active.label"
                            defaultMessage="Monitoring"
                            description="Repository monitoring is active through continuous monitoring or a recurring scan schedule."
                          />
                        ),
                      },
                      {
                        value: "paused",
                        label: (
                          <FormattedMessage
                            id="defenseFactory.monitoring.paused"
                            defaultMessage="Paused"
                            description="Continuous monitoring is paused by the service."
                          />
                        ),
                      },
                      {
                        value: "disabled",
                        label: (
                          <FormattedMessage
                            id="defenseFactory.monitoring.disabled"
                            defaultMessage="Disabled"
                            description="Continuous monitoring has been disabled in settings."
                          />
                        ),
                      },
                      {
                        value: "unmonitored",
                        label: (
                          <FormattedMessage
                            id="codexSecurity.monitoring.status.unmonitored.label"
                            defaultMessage="Not monitored"
                            description="Repository has no continuous monitoring configuration or recurring scan schedule owned by the current user."
                          />
                        ),
                      },
                    ]}
                  />
                ),
              },
            ]}
          />
        )}
        {(!membershipEnabled || deleted) && repositoryMenu}
      </WorkbenchToolbar>
      {!deleted && !canQuery && status === "connect" && (
        <div className="flex flex-wrap items-center gap-3 text-[14px] text-secondary">
          <p>
            <FormattedMessage
              id="defenseFactory.plugin.connectRepositoryDiscovery"
              defaultMessage="Connect GitHub to discover repositories and configure continuous monitoring"
              description="A GitHub connection is needed to discover unmonitored repositories"
            />
          </p>
          <ActionError
            error={connectError}
            message={
              <FormattedMessage
                id="defenseFactory.request.error.connect"
                defaultMessage="GitHub couldn’t be connected. Please try again."
                description="Inline connection failure beside the Connect GitHub action in Security repository management."
              />
            }
          >
            <Button
              color="outlineSurface"
              loading={connecting}
              disabled={connecting}
              onClick={() => connect()}
            >
              <FormattedMessage
                id="defenseFactory.plugin.connectGithub"
                defaultMessage="Connect GitHub"
                description="Open GitHub connection setup"
              />
            </Button>
          </ActionError>
        </div>
      )}
      {!deleted && !canQuery && status === "disabled" && (
        <p role="status" className="text-[14px] text-secondary">
          <FormattedMessage
            id="defenseFactory.plugin.githubDisabled"
            defaultMessage="Your workspace administrator has disabled GitHub connections"
            description="GitHub cannot be connected under workspace policy"
          />
        </p>
      )}
      {deleted ? (
        <div className="flex flex-col gap-3">
          {(deletedPending ||
            (deletedError && !removedConfigurations.length)) && (
            <RequestState error={deletedError} retry={() => refreshDeleted()}>
              <FormattedMessage
                id="defenseFactory.request.error.deleted"
                defaultMessage="Deleted configurations couldn’t be loaded."
                description="Error in the recently deleted monitoring list. Try again reloads this list without restoring anything."
              />
            </RequestState>
          )}
          {!deletedPending &&
            !deletedError &&
            !removedConfigurations.length && (
              <Empty>
                <FormattedMessage
                  id="defenseFactory.plugin.noDeletedMonitoring"
                  defaultMessage="No recently deleted scanning configurations"
                  description="There are no monitoring configurations available to restore"
                />
              </Empty>
            )}
          {removedConfigurations.map((config) => (
            <div
              key={config.hid}
              className="flex items-center justify-between rounded-xl border border-default p-4"
            >
              <span>{repositoryLabel(config.scan_input.repo_url)}</span>
              <ActionError
                error={
                  restoringId === (config.hid || config.id)
                    ? restoreError
                    : null
                }
                message={
                  <FormattedMessage
                    id="defenseFactory.request.error.restore"
                    defaultMessage="The configuration couldn’t be restored. Try Restore again."
                    description="Failure anchored to the Restore button for the configuration that could not be restored."
                  />
                }
              >
                <Button
                  color="outlineSurface"
                  loading={
                    restoring && restoringId === (config.hid || config.id)
                  }
                  disabled={
                    restoring ||
                    (!cloud.identity?.isAdmin &&
                      config.owner_id !== cloud.identity?.userId &&
                      !config.permissions?.can_write)
                  }
                  onClick={() => restore(config.hid || config.id)}
                >
                  <FormattedMessage
                    id="defenseFactory.plugin.restore"
                    defaultMessage="Restore"
                    description="Restore a deleted monitoring configuration"
                  />
                </Button>
              </ActionError>
            </div>
          ))}
          {(removedConfigurations.length > 0 || hasMoreDeleted) && (
            <WorkbenchTableFooter
              summary={
                deletedError ? (
                  <RefreshError
                    retrying={refreshingDeleted}
                    retry={() =>
                      deletedNextPageError
                        ? loadMoreDeleted({ cancelRefetch: false })
                        : refreshDeleted({ cancelRefetch: false })
                    }
                  />
                ) : (
                  <FormattedMessage
                    id="defenseFactory.plugin.deletedMonitoringLoadedCount"
                    defaultMessage="{count, plural, one {# configuration loaded} other {# configurations loaded}}"
                    description="Number of recently deleted monitoring configurations loaded so far."
                    values={{ count: removedConfigurations.length }}
                  />
                )
              }
            >
              <InfiniteScroll
                key={removed?.pages.length}
                enabled={
                  !!hasMoreDeleted && !refreshingDeleted && !deletedError
                }
                loading={loadingMoreDeleted}
                onLoadMore={() => {
                  void loadMoreDeleted({ cancelRefetch: false });
                }}
              />
            </WorkbenchTableFooter>
          )}
        </div>
      ) : (
        <WorkbenchTableContainer>
          <RepositoriesTable
            rows={filtered}
            schedulesState={
              !schedules.enabled || (schedules.isError && !schedules.isFetching)
                ? "unavailable"
                : schedules.isPending ||
                    (schedules.isError && schedules.isFetching)
                  ? "loading"
                  : "ready"
            }
            historyState={
              monitoring.isPending
                ? "loading"
                : monitoring.isError || !monitoring.data?.scanned_repositories
                  ? "unavailable"
                  : membership.historyState
            }
            emptyState={
              loadingRepositories ? (
                <WorkbenchState variant="table" loading>
                  <FormattedMessage
                    id="codexSecurity.workbench.repositories.loading.label"
                    defaultMessage="Loading repositories…"
                    description="Loading status inside the Codex Security Repositories table while repository discovery and continuous monitoring metadata are fetched."
                  />
                </WorkbenchState>
              ) : !filtered.length ? (
                <WorkbenchState variant="table">
                  {listError ? (
                    <FormattedMessage
                      id="defenseFactory.request.error.repositories"
                      defaultMessage="Repositories couldn’t be loaded."
                      description="Repository list loading failure. The footer offers a retry for the failed requests."
                    />
                  ) : (
                    <FormattedMessage
                      id="defenseFactory.plugin.noRepos"
                      defaultMessage="No repositories match this search"
                      description="Empty repository list"
                    />
                  )}
                </WorkbenchState>
              ) : null
            }
          />
          <WorkbenchTableFooter
            summary={
              loadingRepositories ? null : listError ? (
                <span role="status" className="inline-flex items-center gap-2">
                  <RequestRetry
                    retrying={isRefreshing}
                    retry={() =>
                      membershipEnabled
                        ? Promise.all([membership.refresh(), scope.refetch()])
                        : Promise.all([
                            ...(monitoring.error
                              ? [monitoring.refetch({ cancelRefetch: false })]
                              : []),
                            ...(schedules.isError ? [schedules.refetch()] : []),
                            ...(scope.error || scope.metadataError
                              ? [scope.refetch()]
                              : []),
                            ...(discovery.error
                              ? [
                                  discovery.isFetchNextPageError
                                    ? discovery.fetchNextPage({
                                        cancelRefetch: false,
                                      })
                                    : discovery.refetch({
                                        cancelRefetch: false,
                                      }),
                                ]
                              : []),
                          ])
                    }
                  />
                  <span>
                    <FormattedMessage
                      id="defenseFactory.repositories.error.incomplete"
                      defaultMessage="Some repositories couldn’t be loaded. Results may be incomplete."
                      description="Visible explanation in the repository table footer when discovery, monitoring metadata, or pagination fails. Available repository rows remain visible beside a retry action."
                    />
                  </span>
                </span>
              ) : (
                <FormattedMessage
                  id="defenseFactory.plugin.repositoriesLoadedCount"
                  defaultMessage="{count, plural, one {# repository loaded} other {# repositories loaded}}"
                  description="Number of repositories currently displayed after filtering. More may remain on the server."
                  values={{ count: filtered.length }}
                />
              )
            }
          >
            {!membershipEnabled && (
              <InfiniteScroll
                key={discovery.data?.pages.length}
                enabled={
                  canQuery &&
                  !loadingRepositories &&
                  term === text.trim() &&
                  !!discovery.hasNextPage &&
                  !discovery.isFetching &&
                  !discovery.isError
                }
                loading={discovery.isFetchingNextPage}
                onLoadMore={() => {
                  void discovery.fetchNextPage({ cancelRefetch: false });
                }}
              />
            )}
          </WorkbenchTableFooter>
        </WorkbenchTableContainer>
      )}
    </div>
  );
}

function RepositoryDetail({
  id,
  section,
}: {
  id: string;
  section:
    | "overview"
    | "findings"
    | "scans"
    | "threat-models"
    | "security-reviews"
    | "context";
}) {
  const cloud = useCloud();
  const cache = useQueryClient();
  const location = useLocation();
  const { connectorId, canQuery } = getRepositoryConnectionState(cloud, id);
  // List data is a display hint only: keep detail requests authoritative for
  // repository scope and settings, and never reuse another account's catalog.
  const cachedMonitoring = scanListData(
    cache.getQueryState<DefenseFactoryResponse<"monitoring_metadata">>(
      cloud.securityReviewRolloutEnabled === true
        ? membershipMonitoringKey(cloud)
        : ["monitoring-metadata", cloud.accountId, cloud.identity?.userId],
    ) ?? { data: undefined, error: null },
  );
  // null preserves the list's known unmonitored state; undefined means unknown.
  // Non-continuous configurations do not establish continuous monitoring.
  const cachedMetadata = cachedMonitoring
    ? (cachedMonitoring.items.find(
        (item) => item.repo_id === id && item.state != null,
      ) ?? null)
    : undefined;
  const cachedRepository = cache
    .getQueriesData<InfiniteData<RepositoryCatalogPage>>({
      queryKey: [
        "repository-catalog",
        cloud.accountId,
        cloud.identity?.workspaceId,
        cloud.identity?.userId,
        ...(cloud.securityReviewRolloutEnabled === true
          ? [getDiscoveryConnectorIds(cloud)]
          : []),
      ],
      predicate: (query) => query.state.status === "success",
    })
    .flatMap(([, catalog]) => catalog?.pages ?? [])
    .flatMap((page) => page.repositories)
    .find((repo) => repo.id === id);
  const { data, error, isPending, refetch } = useQuery({
    queryKey: ["repository-monitoring", id],
    queryFn: () =>
      securityClient.request({
        operation: "monitoring_list",
        parameters: {
          query: { repo_id: id, scan_type: "continuous_scan", limit: 25 },
        },
      }),
    staleTime: 15_000,
    refetchInterval: 15_000,
  });
  const selected = data?.items.find(
    (config) => config.scan_input.repo_id === id,
  );
  const {
    data: workflowRepositoryData,
    error: workflowRepositoryError,
    isPending: workflowRepositoryPending,
    refetch: refreshWorkflowRepository,
  } = useQuery({
    queryKey: [
      "repository-workflow-metadata",
      cloud.accountId,
      cloud.identity?.userId,
      id,
    ],
    queryFn: () =>
      securityClient.request({
        operation: "workflow_list",
        parameters: {
          query: { repo_id: id, limit: 1, include_ownership: true },
        },
      }),
    enabled: !isPending && !selected,
    staleTime: 15_000,
  });
  const workflowRepository = workflowRepositoryData?.items.find((run) => {
    if (run.repo_id !== id) return false;
    return run.repo_connector_id
      ? id.startsWith(`github-${run.repo_connector_id}:`)
      : !id.includes(":");
  });
  const {
    data: repository,
    error: repositoryError,
    isPending: repositoryPending,
    refetch: refreshRepository,
  } = useQuery({
    queryKey: ["repository", id, connectorId],
    queryFn: () =>
      securityClient.request({
        operation: "github_get",
        parameters: {
          path: { repo_id: id },
          query: { connector_id: connectorId },
        },
      }),
    enabled: canQuery && (!selected || section === "overview"),
    staleTime: 60_000,
  });
  const {
    data: detail,
    isPending: detailPending,
    error: detailError,
    refetch: refreshDetail,
  } = useQuery({
    queryKey: ["monitoring", selected?.hid],
    queryFn: () =>
      securityClient.request({
        operation: "monitoring_get",
        parameters: { path: { id: selected?.hid || selected?.id || "" } },
      }),
    enabled: Boolean(selected),
    staleTime: 15_000,
    refetchInterval: 15_000,
  });

  const loading =
    isPending ||
    (!selected &&
      !repository &&
      !workflowRepository &&
      ((canQuery && repositoryPending) || workflowRepositoryPending));
  // A configured repository remains usable when optional GitHub metadata
  // or configuration detail refresh fails. The list response still provides
  // the repository scope required by nested findings and scans.
  const requestError =
    (data == null ? error : null) ??
    (!selected && !repository && !workflowRepository
      ? (repositoryError ?? workflowRepositoryError)
      : null);
  if (!loading && requestError) {
    return (
      <div className="space-y-6">
        <DetailBreadcrumbs collection="repositories" label={id} />
        <WorkbenchState
          variant="panel"
          action={
            <RequestRetry
              retry={() =>
                Promise.all([
                  refetch(),
                  ...(selected
                    ? [refreshDetail()]
                    : [refreshRepository(), refreshWorkflowRepository()]),
                ])
              }
            />
          }
        >
          <FormattedMessage
            id="codexSecurity.workbench.repositories.unavailableDescription"
            defaultMessage="This repository could not be found or is no longer accessible."
            description="Privacy-preserving repository unavailable message."
          />
        </WorkbenchState>
        <WorkflowScheduleSettings repoId={id} />
      </div>
    );
  }

  const repoUrl = (
    selected?.scan_input.repo_url ??
    repository?.clone_url ??
    workflowRepository?.repository_url ??
    (workflowRepository?.repo_connector_id == null &&
    workflowRepository?.repository_full_name
      ? `https://github.com/${workflowRepository.repository_full_name}`
      : undefined)
  )?.replace(/\.git$/, "");
  if (!loading && !repoUrl) {
    return (
      <div className="space-y-6">
        <DetailBreadcrumbs collection="repositories" label={id} />
        <WorkbenchState
          variant="panel"
          title={
            <FormattedMessage
              id="codexSecurity.workbench.repositories.unavailableHeading"
              defaultMessage="Repository unavailable"
              description="Heading when a repository cannot be loaded."
            />
          }
        >
          <FormattedMessage
            id="codexSecurity.workbench.repositories.unavailableDescription"
            defaultMessage="This repository could not be found or is no longer accessible."
            description="Privacy-preserving repository unavailable message."
          />
        </WorkbenchState>
        <WorkflowScheduleSettings repoId={id} />
      </div>
    );
  }

  const expectedSearch = new URLSearchParams(location.search);
  const selectedConfigurationId = selected?.hid || selected?.id || null;
  const needsCanonicalSearch =
    !loading &&
    Boolean(repoUrl) &&
    (expectedSearch.get("repo") !== repoUrl ||
      expectedSearch.get("repo_id") !== id ||
      expectedSearch.get("scan_configuration_id") !== selectedConfigurationId);
  if (needsCanonicalSearch && repoUrl) {
    expectedSearch.set("repo", repoUrl);
    expectedSearch.set("repo_id", id);
    if (selectedConfigurationId)
      expectedSearch.set("scan_configuration_id", selectedConfigurationId);
    else expectedSearch.delete("scan_configuration_id");
  }

  const canEditMonitoring = selected
    ? Boolean(detail) &&
      (cloud.identity?.isAdmin === true ||
        detail?.owner_id === cloud.identity?.userId ||
        detail?.permissions?.can_write === true)
    : true;
  const child =
    section !== "overview" && (loading || needsCanonicalSearch) ? (
      <div aria-busy="true" className="space-y-5">
        {[0, 1, 2, 3, 4].map((row) => (
          <WorkbenchSkeleton key={row} className="h-10 w-full" />
        ))}
      </div>
    ) : section === "findings" ? (
      <Findings />
    ) : section === "scans" ? (
      <Scans repository={repositoryError ? undefined : repository} />
    ) : section === "security-reviews" ? (
      <RepositorySecurityReviews repoId={id} repoConnectorId={connectorId} />
    ) : undefined;

  const displayRepoUrl =
    repoUrl ??
    (loading
      ? (cachedMetadata?.repo_url ?? cachedRepository?.clone_url)
      : undefined
    )?.replace(/\.git$/, "");
  const displayRepository =
    repository ?? (repositoryPending ? cachedRepository : undefined);

  const monitoringSettingsUnavailable = (
    <WorkbenchState variant="inline" action={<RequestRetry retry={() => refreshDetail()} />}>
      <FormattedMessage
        id="codexSecurity.workbench.repositories.monitoringSettings.unavailable"
        defaultMessage="Continuous monitoring settings are unavailable."
        description="Privacy-preserving message when repository monitoring settings cannot be loaded."
      />
    </WorkbenchState>
  );
  return (
    <>
      {needsCanonicalSearch && (
        <Navigate
          replace
          state={location.state}
          to={{
            pathname: location.pathname,
            search: expectedSearch.toString(),
            hash: location.hash,
          }}
        />
      )}
      <WorkbenchRepositoryDetail
        monitoringError={
          error ? (
            <RefreshError retry={() => refetch({ cancelRefetch: false })} />
          ) : undefined
        }
        canEditMonitoring={canEditMonitoring}
        configuration={selected ? detail : undefined}
        configurationSummary={selected}
        defaultBranch={displayRepository?.default_branch}
        scopeLoading={loading}
        monitoringLoading={isPending}
        configurationLoading={isPending || (Boolean(selected) && detailPending)}
        configurationError={
          selected &&
          detailError &&
          (!detail || canonicalAccessLost(detailError)) ? (
            <RefreshError retry={() => refreshDetail()} />
          ) : undefined
        }
        repositoryLoading={canQuery && repositoryPending}
        monitoringMetadata={isPending ? cachedMetadata : undefined}
        fullName={displayRepoUrl ? repositoryLabel(displayRepoUrl) : undefined}
        repoId={id}
        repoConnectorId={connectorId}
        repoUrl={displayRepoUrl}
        section={section}
        settings={(onClose, onBusyChange) => (
          <MonitoringSettings
            key={JSON.stringify([
              ...scanQueryIdentityKey(cloud),
              cloud.isWorkspaceAdmin,
              cloud.securityReviewRolloutEnabled && cloud.securityReviewBatchEnabled && cloud.securityReviewEnabled,
            ])}
            repoId={id}
            loading={isPending || (!!selected && detailPending)}
            configuration={selected ? detail : undefined}
            monitoringUnavailable={selected || !cloud.securityReviewRolloutEnabled ? monitoringSettingsUnavailable : undefined}
            repository={repository}
            onCancel={onClose}
            onBusyChange={onBusyChange}
            onSaved={async (configuration) => {
              await cacheSavedMonitoring(cache, configuration);
              onClose();
            }}
            onDeleted={async () => {
              await refetch();
              onClose();
            }}
          />
        )}
      >
        {child}
      </WorkbenchRepositoryDetail>
    </>
  );
}
