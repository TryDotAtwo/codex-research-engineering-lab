import { repositorySelectionKey } from "../repository-selection";
import { useCscRepositoryCatalog } from "../use-repository-catalog";
import { useRepositoryScope } from "../use-repository-selection";
import { PUBLIC_GITHUB_CONNECTOR_ID } from "../repository-connector";
import {
  getCanonicalFindingsQuery,
  type CanonicalFindingsQuery,
  type CanonicalRepositoryMetadata,
} from "./canonical-findings-query";

export function useCanonicalFindingsScope(
  search: string,
  repositoryId?: string,
) {
  const scope = useRepositoryScope(
    "id",
    repositoryId
      ? new URLSearchParams({ repo_id: repositoryId }).toString()
      : search,
  );
  const catalog = useCscRepositoryCatalog("");
  const entries = new Map(
    [...catalog.repositories, ...scope.selected].map((repo) => [
      repositorySelectionKey(repo),
      repo,
    ]),
  );
  const repositories: CanonicalRepositoryMetadata[] = [
    ...entries.values(),
  ].flatMap((repo) =>
    repo.id
      ? [
          {
            repo_id: repo.id,
            repo_connector_id:
              repo.connectorId === PUBLIC_GITHUB_CONNECTOR_ID
                ? null
                : repo.connectorId,
            repository_full_name: repo.name ?? undefined,
            ...(repo.url ? { repo_url: repo.url } : {}),
          },
        ]
      : [],
  );
  let query: CanonicalFindingsQuery | undefined;
  let error = scope.error;
  if (scope.values && !error) {
    try {
      const params = new URLSearchParams(search);
      params.delete("repo");
      params.delete("repo_id");
      if (scope.values.length) params.set("repo_id", scope.values.join(","));
      query = getCanonicalFindingsQuery({ search: params.toString() });
    } catch (failure) {
      error = failure;
    }
  }
  return {
    query,
    error,
    isPending: scope.isPending,
    repositories,
    refetch: scope.refetch,
  };
}
