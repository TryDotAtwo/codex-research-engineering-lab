import type { DefenseFactoryClient } from "./contract";

export async function loadRepositoryMonitoring(
  client: DefenseFactoryClient,
  repositoryId: string,
  includeDeleted: boolean,
) {
  const query = {
    repo_id: repositoryId,
    scan_type: "continuous_scan" as const,
    limit: 1,
  };
  const current = await client.request({
    operation: "monitoring_list",
    parameters: { query },
  });
  // Deleted configurations retain their ID during the recovery window, so
  // creating another configuration can conflict even when the active list is empty.
  const deleted =
    includeDeleted && current.items.length === 0
      ? await client.request({
          operation: "monitoring_list",
          parameters: { query: { ...query, recently_deleted: true } },
        })
      : undefined;
  return {
    ...current,
    deletedConfiguration:
      deleted?.items.find(
        (configuration) => configuration.scan_input.repo_id === repositoryId,
      ) ?? null,
  };
}
