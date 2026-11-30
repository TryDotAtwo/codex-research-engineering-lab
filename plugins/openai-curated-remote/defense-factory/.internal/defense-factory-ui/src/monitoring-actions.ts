import { useQueryClient } from "@tanstack/react-query";

import { useCloud } from "./app-context";
import { securityClient } from "./client";
import type { DefenseFactoryRequest, DefenseFactoryResponse } from "./contract";
import { cacheSavedMonitoring } from "./monitoring-cache";
import { invalidateScanLists } from "./scan-list-queries";

type Configuration = Pick<
  DefenseFactoryResponse<"monitoring_get">,
  "hid" | "id" | "version"
>;

export function useMonitoringActions(repoId: string) {
  const cache = useQueryClient();
  const cloud = useCloud();

  async function update(
    configuration: Configuration,
    changes: Omit<
      DefenseFactoryRequest<"monitoring_update">["requestBody"],
      "version"
    >,
  ) {
    const id = configuration.hid || configuration.id;
    const saved = await securityClient.request({
      operation: "monitoring_update",
      parameters: { path: { id } },
      requestBody: { ...changes, version: configuration.version },
    });
    await Promise.all([
      cacheSavedMonitoring(cache, saved),
      invalidateScanLists(cache, cloud, true),
      cache.invalidateQueries({ queryKey: ["monitoring-metadata"] }),
    ]);
    return saved;
  }

  async function remove(configuration: Configuration) {
    const result = await securityClient.request({
      operation: "monitoring_delete",
      parameters: { path: { id: configuration.hid || configuration.id } },
    });
    if (result.deleted === false)
      throw new Error("Continuous monitoring could not be deleted.");
    await Promise.all([
      cache.invalidateQueries({ queryKey: ["repository-monitoring", repoId] }),
      cache.invalidateQueries({ queryKey: ["monitoring-metadata"] }),
      cache.invalidateQueries({ queryKey: ["deleted-monitoring"] }),
      invalidateScanLists(cache, cloud),
    ]);
  }

  return { update, remove };
}
