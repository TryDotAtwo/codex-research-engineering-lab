import { useQueries, useQuery } from "@tanstack/react-query";
import { useCloud } from "./app-context";
import { securityClient } from "./client";
import { getDiscoveryConnectorIds } from "./repository-catalog";
import type { DefenseFactoryBootstrap } from "./contract";
import { repositoryIdentityKey } from "./repository-connector";
import { repositoryConnection } from "./repository-selection";
import { useWorkflowSchedules } from "./workflow-schedules";
import {
  listSecurityReviewRepositories,
  repositoryMembership,
  resolveMembershipRows,
} from "./repository-membership";
import {
  scanListData,
  scanListQueries,
  scanQueryIdentityKey,
} from "./scan-list-queries";

/** Resolve URLs for authorized history/schedule identities without enumerating a connector. */
function useRepositoryMetadata(
  repositories: readonly {
    repo_id: string;
    repo_connector_id?: string | null;
  }[],
  knownKeys: ReadonlySet<string>,
  refetchOnMount?: "always",
) {
  const cloud = useCloud();
  const configurations = [
    ...new Map(
      repositories
        .filter(
          (repository) =>
            !knownKeys.has(
              repositoryIdentityKey(
                repository.repo_id,
                repository.repo_connector_id,
              ),
            ),
        )
        .map((repository) => [
          repositoryIdentityKey(
            repository.repo_id,
            repository.repo_connector_id,
          ),
          repository,
        ]),
    ).values(),
  ];
  const queries = useQueries({
    queries: configurations.map((configuration) => ({
      queryKey: [
        "membership-repository-metadata",
        ...scanQueryIdentityKey(cloud),
        getDiscoveryConnectorIds(cloud),
        configuration.repo_id,
        configuration.repo_connector_id,
      ],
      queryFn: async () => {
        const repository = await securityClient.request({
          operation: "github_get",
          parameters: {
            path: { repo_id: configuration.repo_id },
            query: {
              connector_id:
                configuration.repo_connector_id ??
                repositoryConnection(configuration.repo_id),
            },
          },
        });
        if (repository.id !== configuration.repo_id)
          throw new Error("Repository identity changed");
        return { ...repository, connectorId: configuration.repo_connector_id };
      },
      retry: false,
      staleTime: 15_000,
      refetchOnMount,
    })),
  });
  return {
    repositories: queries.flatMap((query) => {
      const repository = scanListData(query);
      return repository ? [repository] : [];
    }),
    isPending: queries.some((query) => query.isPending),
    isFetching: queries.some((query) => query.isFetching),
    error: queries.find((query) => query.isError)?.error,
    refresh: () =>
      Promise.all(
        queries.map((query) => query.refetch({ cancelRefetch: false })),
      ),
  };
}

export function membershipMonitoringKey(cloud: DefenseFactoryBootstrap) {
  return [
    "monitoring-metadata",
    ...scanQueryIdentityKey(cloud),
    "membership",
    getDiscoveryConnectorIds(cloud),
  ];
}

/** The complete authorized catalog. Scope, picker search and table filters are projections of these rows. */
export function useRepositoryMembership(
  requested = true,
  refetchOnMount?: "always",
) {
  const cloud = useCloud();
  const connectorIds = getDiscoveryConnectorIds(cloud);
  const enabled = requested && cloud.securityReviewRolloutEnabled === true;
  const historyEnabled = enabled && cloud.identity?.workflowsEnabled === true;
  const reviewsEnabled =
    enabled &&
    cloud.securityReviewEnabled === true &&
    cloud.securityReviewRolloutEnabled === true &&
    connectorIds.length > 0;
  const monitoring = useQuery({
    queryKey: membershipMonitoringKey(cloud),
    queryFn: () =>
      securityClient.request({
        operation: "monitoring_metadata",
        parameters: { query: { include_scan_history: true } },
      }),
    enabled,
    refetchOnMount,
    retry: false,
    staleTime: 15_000,
    refetchInterval: enabled ? 15_000 : false,
  });
  const schedules = useWorkflowSchedules(enabled);
  const history = useQuery({
    ...scanListQueries(securityClient, cloud).repositories(connectorIds),
    enabled: historyEnabled,
    refetchOnMount,
    retry: false,
  });
  const reviews = useQuery({
    queryKey: [
      "repository-review-membership",
      ...scanQueryIdentityKey(cloud),
      connectorIds,
    ],
    queryFn: ({ signal }) =>
      listSecurityReviewRepositories(securityClient, connectorIds, signal),
    enabled: reviewsEnabled,
    refetchOnMount,
    staleTime: 15_000,
    // Review settings open in another tab; returning must reconcile membership.
    refetchOnWindowFocus: "always",
    retry: false,
  });
  const historyItems = historyEnabled
    ? (scanListData(history)?.items ?? [])
    : [];
  const metadata = enabled ? scanListData(monitoring) : undefined;
  const scheduleConfigs = (schedules.isError ? [] : (schedules.data ?? [])).map(
    (schedule) => schedule.configuration,
  );
  const known = repositoryMembership({
    monitoring: metadata?.items ?? [],
    legacyHistory: metadata?.scanned_repositories ?? [],
    history: historyItems,
    reviews: reviewsEnabled ? (scanListData(reviews) ?? []) : [],
  });
  const details = useRepositoryMetadata(
    enabled ? [...historyItems, ...scheduleConfigs] : [],
    new Set(
      known
        .filter((row) => row.url)
        .map((row) => repositoryIdentityKey(row.id, row.connectorId)),
    ),
    refetchOnMount,
  );
  const rows = resolveMembershipRows(known, details.repositories);
  const sourcesPending =
    enabled &&
    (monitoring.isPending ||
      (historyEnabled && history.isPending) ||
      (reviewsEnabled && reviews.isPending) ||
      details.isPending);
  const error =
    (enabled && monitoring.error) ||
    (historyEnabled && history.error) ||
    (reviewsEnabled && reviews.error) ||
    (schedules.isError && schedules.error) ||
    details.error ||
    (enabled && !monitoring.isPending && metadata?.scanned_repositories == null
      ? new Error("Scan repository history is unavailable")
      : null);
  return {
    rows,
    monitoring,
    schedules,
    isPending: sourcesPending || schedules.isPending,
    // Known rows can show pending schedule cells while the picker waits for complete membership.
    rowsPending: sourcesPending || (schedules.isPending && rows.length === 0),
    error,
    historyState:
      !historyEnabled || history.isError
        ? ("unavailable" as const)
        : history.isPending
          ? ("loading" as const)
          : ("ready" as const),
    isFetching:
      enabled &&
      (monitoring.isFetching ||
        schedules.isFetching ||
        (historyEnabled && history.isFetching) ||
        (reviewsEnabled && reviews.isFetching) ||
        details.isFetching),
    refresh: () =>
      Promise.all([
        ...[monitoring, schedules, history, reviews]
          .filter((query) => query.isEnabled)
          .map((query) => query.refetch({ cancelRefetch: false })),
        details.refresh(),
      ]),
  };
}
