import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCloud } from "./app-context";
import { securityClient } from "./client";
import type { DefenseFactoryRequest, DefenseFactoryResponse } from "./contract";

export type RepositoryThreatModels =
  DefenseFactoryResponse<"repository_threat_models_get">;
export type RepositoryThreatModel = RepositoryThreatModels["models"][number];

function useThreatModelsKey(repoId: string) {
  const cloud = useCloud();
  return [
    "repository-threat-models",
    cloud.accountId,
    cloud.identity?.userId,
    cloud.identity?.workspaceId,
    repoId,
  ] as const;
}

export function useRepositoryThreatModels(repoId: string, enabled = true) {
  return useQuery({
    queryKey: useThreatModelsKey(repoId),
    queryFn: () =>
      securityClient.request({
        operation: "repository_threat_models_get",
        parameters: { path: { repo_id: repoId } },
      }),
    enabled: enabled && Boolean(repoId),
    refetchOnMount: "always",
    retry: false,
  });
}

export function useSaveRepositoryThreatModels(repoId: string) {
  const cloud = useCloud();
  const cache = useQueryClient();
  const queryKey = useThreatModelsKey(repoId);
  return useMutation({
    mutationFn: (
      requestBody: DefenseFactoryRequest<"repository_threat_models_update">["requestBody"],
    ) =>
      securityClient.request({
        operation: "repository_threat_models_update",
        parameters: { path: { repo_id: repoId } },
        requestBody,
      }),
    onSuccess: async (data) => {
      await cache.cancelQueries({ queryKey, exact: true });
      cache.setQueryData(queryKey, data);
      // Guidance and threat models share the repository-context version.
      void cache.invalidateQueries({
        queryKey: [
          "repository-context",
          cloud.accountId,
          cloud.identity?.userId,
          repoId,
          "guidance",
        ],
      });
    },
  });
}
