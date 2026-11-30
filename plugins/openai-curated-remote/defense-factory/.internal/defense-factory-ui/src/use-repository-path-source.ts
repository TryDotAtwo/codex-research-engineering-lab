import { useQuery } from "@tanstack/react-query";
import { useCloud } from "./app-context";
import { securityClient } from "./client";
import { scanQueryIdentityKey } from "./scan-list-queries";
import { useDebouncedValue } from "./use-debounced-value";
import { repositorySourceAccessDenied } from "./repository-tree-data";

export function useRepositoryPathSource({
  repoId,
  connectorId,
  paths,
  enabled,
}: {
  repoId: string;
  connectorId?: string;
  paths: string[] | null;
  enabled: boolean;
}) {
  const cloud = useCloud();
  const identity = [...scanQueryIdentityKey(cloud), connectorId, repoId];
  const root = useQuery({
    queryKey: ["repository-tree-root", ...identity],
    queryFn: () =>
      securityClient.request({
        operation: "repository_tree",
        parameters: { query: { repo_id: repoId, connector_id: connectorId } },
      }),
    enabled: enabled && !!repoId,
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: false,
    retry: false,
  });
  // Cached paths alone do not prove the current caller still has Contents access.
  const source =
    enabled && root.isFetchedAfterMount && !root.error && !root.isFetching
      ? root.data
      : undefined;
  const value = paths?.join("\n") ?? "";
  const debounced = useDebouncedValue(value, 250);
  const canValidate = !!source && !!paths?.length && value === debounced;
  const validation = useQuery({
    queryKey: [
      "repository-path-validation",
      ...identity,
      source?.revision,
      value,
    ],
    queryFn: () =>
      securityClient
        .request({
          operation: "repository_paths_validate",
          parameters: {
            query: {
              repo_id: repoId,
              connector_id: connectorId,
              revision: source!.revision,
              paths: paths!,
            },
          },
        })
        .catch((error: unknown) => {
          if (repositorySourceAccessDenied(error)) void root.refetch();
          throw error;
        }),
    enabled: canValidate,
    staleTime: 0,
    refetchOnMount: "always",
    retry: false,
  });
  const checked =
    canValidate &&
    validation.isFetchedAfterMount &&
    !validation.isFetching &&
    !validation.error;
  return {
    key: JSON.stringify([...identity, source?.revision]),
    repoId,
    connectorId,
    source,
    root,
    validation,
    checked,
    valid: checked && validation.data?.problems.length === 0,
  };
}

export type RepositoryPathSource = ReturnType<typeof useRepositoryPathSource>;
