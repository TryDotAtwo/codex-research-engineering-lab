import type { QueryClient } from "@tanstack/react-query";

import type { DefenseFactoryResponse } from "./contract";

export async function cacheSavedMonitoring(
  cache: QueryClient,
  configuration: DefenseFactoryResponse<"monitoring_update">,
) {
  const repositoryKey = [
    "repository-monitoring",
    configuration.scan_input.repo_id,
  ];
  const detailKey = ["monitoring", configuration.hid];
  // Reads started before the save must not overwrite the mutation response.
  await Promise.all([
    cache.cancelQueries({ queryKey: repositoryKey, exact: true }),
    cache.cancelQueries({ queryKey: detailKey, exact: true }),
  ]);
  cache.setQueryData(detailKey, configuration);
  cache.setQueryData<DefenseFactoryResponse<"monitoring_list">>(
    repositoryKey,
    (current) =>
      current && {
        ...current,
        items: [
          configuration,
          ...current.items.filter((item) => item.id !== configuration.id),
        ],
      },
  );
}
