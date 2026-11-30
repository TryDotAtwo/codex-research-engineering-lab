import {
  type InfiniteData,
  type QueryClient,
  useInfiniteQuery,
  useQuery,
} from "@tanstack/react-query";
import type { DefenseFactoryBootstrap } from "./contract";
import { repositoryIdentityKey } from "./repository-connector";

import { useCloud } from "./app-context";
import { securityClient } from "./client";
import { requiresGithubAuthorization } from "./request-error";
import { useRepositoryMembership } from "./use-repository-membership";
import {
  membershipSelection,
  mergeCscRepositoryCatalog,
} from "./repository-selection";
import { scanListData, scanListQueries } from "./scan-list-queries";
import { useWorkflowSchedules } from "./workflow-schedules";
import {
  getDiscoveryConnectorIds,
  loadRepositoryCatalogPage,
  mergeRepositoryCatalogPages,
  RepositoryCatalogError,
  type RepositoryCatalogPage,
} from "./repository-catalog";

const catalogFreshness = 60_000;

function catalogKey(cloud: DefenseFactoryBootstrap) {
  return [
    "repository-catalog",
    cloud.accountId,
    cloud.identity?.workspaceId,
    cloud.identity?.userId,
    getDiscoveryConnectorIds(cloud),
  ] as const;
}

/** Recover names already returned by an authorized catalog page in this guest. */
export function cachedFindingRepositoryNames(
  cache: QueryClient,
  cloud: DefenseFactoryBootstrap,
  findings: readonly { repo_id: string; repo_connector_id?: string | null }[],
) {
  const names = new Map<string, string>();
  if (!cloud.githubConnected || !cloud.identity?.userId || !findings.length)
    return names;
  const visible = new Set(
    findings.map((row) =>
      repositoryIdentityKey(row.repo_id, row.repo_connector_id),
    ),
  );
  // A partial query-key match can also include a different set of connections.
  const scope = JSON.stringify(catalogKey(cloud));
  const pages = cache.getQueriesData<InfiniteData<RepositoryCatalogPage>>({
    queryKey: ["repository-catalog"],
    predicate: (query) =>
      query.state.status === "success" &&
      !query.isStaleByTime(catalogFreshness) &&
      JSON.stringify(query.queryKey.slice(0, -1)) === scope,
  });
  for (const [, data] of pages) {
    for (const page of data?.pages ?? []) {
      for (const repo of page.repositories) {
        const key = repositoryIdentityKey(repo.id);
        if (visible.has(key)) names.set(key, repo.repository_full_name);
      }
    }
  }
  return names;
}

export function useRepositoryCatalog(
  search: string,
  enabled = true,
  refetchOnMount?: "always",
) {
  const cloud = useCloud();
  const connectorIds = getDiscoveryConnectorIds(cloud);
  const canQuery = enabled && connectorIds.length > 0;
  const query = useInfiniteQuery({
    queryKey: [...catalogKey(cloud), search],
    queryFn: ({ pageParam }) =>
      loadRepositoryCatalogPage(securityClient, pageParam, search),
    initialPageParam: connectorIds.map((connectorId) => ({
      connectorId,
      page: 1,
    })),
    getNextPageParam: (last) =>
      last.nextPage.length > 0 ? last.nextPage : undefined,
    enabled: canQuery,
    staleTime: refetchOnMount === "always" ? 0 : catalogFreshness,
    refetchOnMount,
    retry: (count, error) =>
      count < 1 &&
      !(
        error instanceof RepositoryCatalogError &&
        error.failedConnections.every(({ error }) =>
          requiresGithubAuthorization(error),
        )
      ),
  });
  const pages = query.data?.pages ?? [];
  const failedConnections =
    query.error instanceof RepositoryCatalogError
      ? query.error.failedConnections
      : pages.flatMap((page) => page.failedConnections);
  return {
    ...query,
    canQuery,
    connectorIds,
    repositories: mergeRepositoryCatalogPages(pages),
    failedConnections,
    error: failedConnections[0]?.error ?? query.error ?? null,
  };
}

/** Preserve the Repositories table's discovery, continuous and schedule membership. */
export function useRepositoryManagementCatalog(search: string, enabled = true) {
  const cloud = useCloud();
  const discovery = useRepositoryCatalog(search, enabled);
  const monitoring = useQuery({
    queryKey: ["monitoring-metadata", cloud.accountId, cloud.identity?.userId],
    queryFn: () => securityClient.request({ operation: "monitoring_metadata" }),
    enabled,
    staleTime: 15_000,
    refetchInterval: enabled ? 15_000 : false,
  });
  const schedules = useWorkflowSchedules(enabled);
  const repositories = mergeCscRepositoryCatalog(
    discovery.repositories,
    monitoring.data?.items.filter(
      (configuration) => configuration.state != null,
    ) ?? [],
    schedules.isError ? [] : (schedules.data ?? []),
  );
  return {
    discovery,
    monitoring,
    schedules,
    repositories,
    data:
      discovery.data || monitoring.data || schedules.data?.length
        ? { items: repositories }
        : undefined,
    isPending:
      enabled &&
      ((discovery.canQuery && discovery.isPending) ||
        monitoring.isPending ||
        schedules.isPending),
    isFetching:
      discovery.isFetching || monitoring.isFetching || schedules.isFetching,
    error:
      discovery.error ??
      monitoring.error ??
      (schedules.isError ? schedules.error : null),
    errorUpdatedAt: Math.max(
      discovery.errorUpdatedAt,
      monitoring.errorUpdatedAt,
      schedules.errorUpdatedAt,
    ),
    refetch: () =>
      Promise.all(
        [discovery, monitoring, schedules]
          .filter((query) => query.isEnabled)
          .map((query) => query.refetch({ cancelRefetch: false })),
      ),
  };
}

/** Every picker retains the options previously available on any collection page. */
function useDiscoveryScopeCatalog(search: string, enabled: boolean) {
  const cloud = useCloud();
  const catalog = useRepositoryManagementCatalog(search, enabled);
  const history = useQuery({
    ...scanListQueries(securityClient, cloud).repositories(),
    enabled,
  });
  const historyData = scanListData(history);
  const repositories = mergeCscRepositoryCatalog(
    catalog.discovery.repositories,
    catalog.monitoring.data?.items ?? [],
    catalog.schedules.isError ? [] : (catalog.schedules.data ?? []),
    historyData?.items ?? [],
  );
  return {
    ...catalog,
    repositories,
    data: catalog.data || historyData ? { items: repositories } : undefined,
    isPending: catalog.isPending || (enabled && history.isPending),
    isFetching: catalog.isFetching || history.isFetching,
    error: catalog.error ?? history.error,
    errorUpdatedAt: Math.max(catalog.errorUpdatedAt, history.errorUpdatedAt),
    refetch: () =>
      Promise.all([
        catalog.refetch(),
        ...(history.isEnabled
          ? [history.refetch({ cancelRefetch: false })]
          : []),
      ]),
  };
}

/** Resolve selection metadata from the same source as the active Repositories experience. */
export function useCscRepositoryCatalog(
  search: string,
  enabled = true,
  membershipRequested = enabled,
) {
  const membershipEnabled = useCloud().securityReviewRolloutEnabled === true;
  const discovery = useDiscoveryScopeCatalog(
    search,
    enabled && !membershipEnabled,
  );
  const membership = useRepositoryMembership(
    membershipRequested && membershipEnabled,
  );
  if (!membershipEnabled) return discovery;
  const repositories = membership.rows.map(membershipSelection);
  return {
    repositories,
    discovery: undefined,
    data:
      repositories.length || (!membership.isPending && !membership.error)
        ? { items: repositories }
        : undefined,
    isPending: membership.isPending,
    isFetching: membership.isFetching,
    error: membership.error,
    refetch: membership.refresh,
  };
}
