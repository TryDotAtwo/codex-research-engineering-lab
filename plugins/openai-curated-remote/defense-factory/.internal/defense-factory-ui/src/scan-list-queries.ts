import { queryOptions, type QueryClient } from "@tanstack/react-query";

import type { DefenseFactoryBootstrap, DefenseFactoryClient } from "./contract";

export type ScanListIdentity = Pick<
  DefenseFactoryBootstrap,
  "accountId" | "identity"
>;

const repositoryHistoryFreshness = 60_000;

export const runningWorkflowStatuses = new Set([
  "queued",
  "preparing",
  "running",
  "validating_output",
  "cancel_requested",
]);

export function scanQueryIdentityKey({
  accountId,
  identity,
}: ScanListIdentity) {
  return [accountId, identity?.userId ?? null, identity?.workspaceId ?? null];
}

export function repositoryReviewKey(identity: ScanListIdentity) {
  return ["repository-security-review", ...scanQueryIdentityKey(identity)];
}

export function onboardingDiscoveryKey(
  identity: ScanListIdentity,
  mode?: "welcome",
) {
  return [
    mode === "welcome" ? "welcome-scan-history" : "onboarding-scans",
    ...scanQueryIdentityKey(identity),
  ] as const;
}

// The legacy discovery result can also mean the user has a configuration or a
// finding. Only an actual repository or commit scan completes guided Welcome.
export async function hasVisibleScanRun(
  client: DefenseFactoryClient,
  cache: QueryClient,
  identity: ScanListIdentity,
  signal: AbortSignal,
  repositoryIds: string[] = [],
) {
  signal.throwIfAborted();
  const repositories = scanListQueries(client, identity).repositories();
  const warmed = cache
    .getQueryCache()
    .find({ queryKey: repositories.queryKey });
  // App already warms the repositories with actual workflow history. Reuse that
  // request when available, without starting repository enumeration here.
  if (warmed?.state.fetchStatus === "fetching") {
    await warmed.promise?.catch(() => undefined);
    signal.throwIfAborted();
  }
  if (
    warmed?.state.status === "success" &&
    !warmed.isStaleByTime(repositoryHistoryFreshness) &&
    cache.getQueryData(repositories.queryKey)?.items.some(
      ({ repo_id }) =>
        !repositoryIds.length || repositoryIds.includes(repo_id),
    )
  ) {
    return true;
  }
  const page = await client.request({
    operation: "scan_history",
    parameters: {
      query: {
        limit: 1,
        ...(repositoryIds.length ? { repo_ids: repositoryIds } : {}),
      },
    },
  });
  return page.repository_scans.length > 0 || page.commit_scans.length > 0;
}

export function visibleScanRunQuery(
  client: DefenseFactoryClient,
  identity: ScanListIdentity,
  repositoryIds: readonly string[] = [],
) {
  const ids = [...new Set(repositoryIds)].sort();
  return queryOptions({
    queryKey: [
      "scan-history",
      ...scanQueryIdentityKey(identity),
      "has-visible-run",
      ...(ids.length ? [ids] : []),
    ],
    queryFn: ({ client: cache, signal }) =>
      hasVisibleScanRun(client, cache, identity, signal, ids),
    staleTime: repositoryHistoryFreshness,
    retry: false,
  });
}

export function scanListData<Data>(query: {
  data: Data | undefined;
  error: unknown;
}): Data | undefined {
  // A background failure may be a permission change. Do not keep displaying
  // React Query's retained result after an unsuccessful revalidation.
  return query.error ? undefined : query.data;
}

// Remounts reuse these results until their existing freshness window expires.
// The server still authorizes every request; errors must not expose cached data.
export function scanListQueries(
  client: DefenseFactoryClient,
  identity: ScanListIdentity,
) {
  const key = scanQueryIdentityKey(identity);
  return {
    repositories: (connectorIds?: readonly (string | undefined)[]) =>
      queryOptions({
        queryKey: [
          "scan-filter-repositories",
          ...key,
          ...(connectorIds ? [connectorIds] : []),
        ],
        queryFn: () =>
          client.request({
            operation: "workflow_repositories",
            ...(connectorIds
              ? { parameters: { query: { include_last_completed_at: true } } }
              : {}),
          }),
        staleTime: repositoryHistoryFreshness,
      }),
    configuration: (configurationId: string | null) =>
      queryOptions({
        queryKey: ["scan-configuration-scope", ...key, configurationId],
        queryFn: () =>
          client.request({
            operation: "monitoring_get",
            parameters: { path: { id: configurationId ?? "" } },
          }),
        staleTime: 15_000,
      }),
    configurations: (repoId?: string, repoUrl?: string) =>
      queryOptions({
        queryKey: ["scan-configurations-for-scope", ...key, repoId, repoUrl],
        queryFn: () =>
          client.request({
            operation: "monitoring_list",
            parameters: {
              query: {
                repo_id: repoId,
                repo_url: repoId ? undefined : repoUrl,
                scan_type: "continuous_scan",
                limit: 2,
              },
            },
          }),
        staleTime: 15_000,
      }),
    workflows: (
      repoId?: string,
      repoConnectorId?: string | null,
      cursor?: string,
      q?: string,
    ) =>
      queryOptions({
        queryKey: ["scans", ...key, repoId, repoConnectorId, cursor, q],
        queryFn: () =>
          client.request({
            operation: "workflow_list",
            parameters: {
              query: {
                repo_id: repoId,
                cursor,
                q,
                limit: 50,
                include_ownership: true,
              },
            },
          }),
        staleTime: 4_000,
        refetchInterval: (query) =>
          query.state.data?.items.some(
            (run) =>
              runningWorkflowStatuses.has(run.status) ||
              (run.status === "completed" && run.usage?.billing_pending),
          )
            ? 4_000
            : false,
      }),
    commits: (
      configurationId: string | undefined,
      cursor: string | undefined,
      includeDeleted: boolean,
      q?: string,
    ) =>
      queryOptions({
        queryKey: [
          "continuous-scans",
          ...key,
          configurationId,
          cursor,
          includeDeleted,
          q,
        ],
        queryFn: () =>
          client.request({
            operation: "monitoring_scans",
            parameters: {
              path: { id: configurationId ?? "" },
              query: { limit: 25, cursor, include_deleted: includeDeleted, q },
            },
          }),
        staleTime: 4_000,
        refetchInterval: (query) =>
          query.state.data?.items.some(
            (scan) =>
              scan.status === "created" || scan.status === "in_progress",
          )
            ? 4_000
            : false,
      }),
    history: (
      repoIds: string[],
      cursor?: string,
      scanType?: "repository_scan" | "commit_scan",
      startTimeOrder: "asc" | "desc" | null = "desc",
      includePrivateImports = false,
      q?: string,
    ) => {
      const selectedIds = [...new Set(repoIds)].sort();
      return queryOptions({
        queryKey: [
          "scan-history",
          ...key,
          selectedIds,
          cursor,
          scanType,
          startTimeOrder,
          includePrivateImports,
          q,
        ],
        queryFn: () =>
          client.request({
            operation: "scan_history",
            parameters: {
              query: {
                ...(selectedIds.length ? { repo_ids: selectedIds } : {}),
                cursor,
                q,
                scan_type: scanType,
                ...(startTimeOrder && { start_time_order: startTimeOrder }),
                ...(includePrivateImports && { include_private_imports: true }),
                limit: 50,
              },
            },
          }),
        staleTime: 4_000,
        refetchInterval: (query) =>
          query.state.data?.private_imports?.some(
            (job) =>
              job.status === "queued" ||
              job.status === "in_progress" ||
              job.status === "cancelling",
          ) ||
          query.state.data?.repository_scans.some(
            (run) =>
              runningWorkflowStatuses.has(run.status) ||
              (run.status === "completed" && run.usage?.billing_pending),
          ) ||
          query.state.data?.commit_scans.some(
            (scan) =>
              scan.status === "created" || scan.status === "in_progress",
          )
            ? 4_000
            : false,
      });
    },
    environments: () =>
      queryOptions({
        queryKey: ["scan-environments", ...key],
        queryFn: () => client.request({ operation: "environments_list" }),
        staleTime: 60_000,
      }),
  };
}

export function invalidateScanLists(
  cache: QueryClient,
  identity: ScanListIdentity,
  includeEnvironments = false,
) {
  return Promise.all(
    [
      "scans",
      "scan-history",
      "scan-progress",
      "continuous-scans",
      "scan-filter-repositories",
      "scan-configuration-scope",
      "scan-configurations-for-scope",
      ...(includeEnvironments ? ["scan-environments"] : []),
    ].map((name) =>
      cache.invalidateQueries({
        queryKey: [name, ...scanQueryIdentityKey(identity)],
      }),
    ),
  );
}
