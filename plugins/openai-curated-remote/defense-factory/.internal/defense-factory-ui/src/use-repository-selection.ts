import { useQuery } from "@tanstack/react-query";
import { useLocation } from "react-router";
import { useCloud } from "./app-context";
import { securityClient } from "./client";
import { getDiscoveryConnectorIds } from "./repository-catalog";
import { useCscRepositoryCatalog } from "./use-repository-catalog";
import {
  matchRepositorySelection,
  readRepositorySelection,
  repositorySelectionSearch,
  repositorySelectionValues,
  resolveRepositorySelection,
  type RepositorySelection,
} from "./repository-selection";

// Resolve metadata without navigating: this hook also runs in collection pages
// kept behind the New Scan drawer. Picker changes and outgoing links persist
// repository IDs explicitly; the shared catalog and lookup cache retain metadata.
export function useRepositorySelection(search?: string) {
  const location = useLocation();
  const cloud = useCloud();
  let requested: RepositorySelection[] = [];
  let error: unknown;
  try {
    requested = readRepositorySelection(search ?? location.search);
  } catch (failure) {
    error = failure;
  }
  const incomplete = (repo: RepositorySelection) =>
    !repo.id || !repo.url || !repo.name || !repo.connectorId;
  const catalog = useCscRepositoryCatalog("", requested.some(incomplete));
  let matched = requested;
  try {
    matched = requested.map((repo) =>
      matchRepositorySelection(repo, catalog.repositories),
    );
  } catch (failure) {
    error = failure;
  }
  const connectorIds = getDiscoveryConnectorIds(cloud);
  const missing = matched.filter(incomplete);
  const lookup = useQuery({
    queryKey: [
      "repository-selection",
      cloud.accountId,
      cloud.identity?.workspaceId,
      cloud.identity?.userId,
      connectorIds,
      missing,
    ],
    queryFn: async () => {
      const results: PromiseSettledResult<RepositorySelection>[] = [];
      for (let offset = 0; offset < missing.length; offset += 4) {
        results.push(
          ...(await Promise.allSettled(
            missing
              .slice(offset, offset + 4)
              .map((repo) =>
                resolveRepositorySelection(securityClient, repo, connectorIds),
              ),
          )),
        );
      }
      return results;
    },
    enabled: !error && !catalog.isPending && missing.length > 0,
    staleTime: 60_000,
    retry: false,
  });
  const selected = matched.map((repo) => {
    const result = lookup.data?.[missing.indexOf(repo)];
    return result?.status === "fulfilled" ? result.value : repo;
  });
  const metadataFailure = lookup.data?.find(
    (result) => result.status === "rejected",
  );
  const isFetching = catalog.isFetching || lookup.isFetching;
  return {
    selected,
    error,
    isFetching,
    isPending: catalog.isPending || (lookup.isEnabled && lookup.isPending),
    metadataError:
      metadataFailure?.status === "rejected"
        ? metadataFailure.reason
        : lookup.error,
    refetch: () =>
      Promise.all([
        catalog.refetch(),
        ...(lookup.isEnabled ? [lookup.refetch()] : []),
      ]),
  };
}

/** Pages only choose the representation their endpoint accepts. */
export function useRepositoryScope(kind: "id" | "url", search?: string) {
  const location = useLocation();
  const selection = useRepositorySelection(search);
  let error = selection.error;
  let values: string[] | undefined;
  let mappedSearch: string | undefined;
  if (!error) {
    try {
      values = repositorySelectionValues(selection.selected, kind);
      mappedSearch = repositorySelectionSearch(
        search ?? location.search,
        selection.selected,
        kind,
      );
    } catch (failure) {
      if (!selection.isPending) error = failure;
    }
  }
  return {
    ...selection,
    values,
    search: mappedSearch,
    error,
    isPending: !error && values === undefined,
  };
}
