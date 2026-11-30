import type { DefenseFactoryClient, DefenseFactoryResponse } from "./contract";
import {
  loadRepositoryCatalogPage,
  RepositoryCatalogError,
} from "./repository-catalog";
import {
  getGithubConnectorIdFromRepositoryId,
  PUBLIC_GITHUB_CONNECTOR_ID,
  repositoryIdentityKey,
} from "./repository-connector";

/** Missing metadata is explicit. An ID-only schedule remains a catalog member. */
export type RepositorySelection = {
  id: string | null;
  url: string | null;
  name: string | null;
  connectorId: string | null;
};
export type CatalogRepository = RepositorySelection & {
  id: string;
  configuration?: DefenseFactoryResponse<"monitoring_metadata">["items"][number];
};

export const REPOSITORY_IDS_PARAM = "repo_ids";
export function normalizeRepositoryUrl(value: string) {
  return value
    .trim()
    .replace(/\/+$/, "")
    .replace(/\.git$/i, "")
    .replace(/\/+$/, "")
    .toLowerCase();
}
export function repositoryConnection(id: string) {
  return getGithubConnectorIdFromRepositoryId(id) ?? PUBLIC_GITHUB_CONNECTOR_ID;
}
export function repositorySelectionKey(repository: RepositorySelection) {
  return repository.id
    ? repositoryIdentityKey(repository.id, repository.connectorId)
    : JSON.stringify([
        repository.connectorId,
        normalizeRepositoryUrl(repository.url ?? ""),
      ]);
}
export function discoveredRepository(
  repo: DefenseFactoryResponse<"github_get">,
): CatalogRepository {
  return {
    id: repo.id,
    url: repo.clone_url.replace(/\.git$/i, ""),
    name: repo.repository_full_name,
    connectorId: repositoryConnection(repo.id),
  };
}

/** Union existing authorized lists without requiring any one source to contain a repo. */
export function mergeCscRepositoryCatalog(
  discovery: DefenseFactoryResponse<"github_repositories">["repositories"],
  configurations: DefenseFactoryResponse<"monitoring_metadata">["items"],
  schedules: DefenseFactoryResponse<"workflow_schedule_list">["schedules"],
  history: DefenseFactoryResponse<"workflow_repositories">["items"] = [],
): CatalogRepository[] {
  const entries = new Map<string, CatalogRepository>();
  for (const repo of discovery) {
    const entry = discoveredRepository(repo);
    entries.set(repositorySelectionKey(entry), entry);
  }
  for (const configuration of configurations) {
    const entry = {
      id: configuration.repo_id,
      url: configuration.repo_url.replace(/\.git$/i, ""),
      name: new URL(configuration.repo_url).pathname
        .replace(/^\//, "")
        .replace(/\.git$/i, ""),
      connectorId: repositoryConnection(configuration.repo_id),
      configuration,
    };
    const key = repositorySelectionKey(entry);
    entries.set(key, { ...entry, ...entries.get(key), configuration });
  }
  for (const { configuration } of schedules) {
    const entry = {
      id: configuration.repo_id,
      url: null,
      name: null,
      connectorId:
        configuration.repo_connector_id ??
        repositoryConnection(configuration.repo_id),
    };
    const key = repositorySelectionKey(entry);
    if (!entries.has(key)) entries.set(key, entry);
  }
  for (const repo of history) {
    const entry = {
      id: repo.repo_id,
      url: null,
      name: repo.repository_full_name,
      connectorId: repo.repo_connector_id ?? repositoryConnection(repo.repo_id),
    };
    const key = repositorySelectionKey(entry);
    const previous = entries.get(key);
    entries.set(key, {
      ...entry,
      ...previous,
      name: previous?.name ?? entry.name,
    });
  }
  return [...entries.values()];
}

export function membershipSelection(row: {
  id: string;
  name: string;
  url: string;
  connectorId?: string | null;
}): RepositorySelection {
  return {
    id: row.id,
    name: row.name,
    url: row.url,
    connectorId: row.connectorId ?? repositoryConnection(row.id),
  };
}

export class RepositorySelectionError extends Error {
  constructor() {
    super(
      "A selected repository could not be resolved. Refresh repositories or change the selection.",
    );
  }
}
const csv = (value: string | null) =>
  (value ?? "")
    .split(",")
    .map((v) => v.trim())
    .filter((v) => v && v.toLowerCase() !== "all");

export function readRepositorySelection(search: string): RepositorySelection[] {
  const params = new URLSearchParams(search);
  if (params.has(REPOSITORY_IDS_PARAM)) {
    const ids = params
      .get(REPOSITORY_IDS_PARAM)!
      .split(",")
      .map((id) => id.trim());
    if (ids.length > 100 || ids.some((id) => !id || id.toLowerCase() === "all"))
      throw new RepositorySelectionError();
    return [...new Set(ids)].map((id) => ({
      id,
      url: null,
      name: null,
      connectorId: repositoryConnection(id),
    }));
  }
  // Unmerged preview links must not silently become an unfiltered selection.
  if (params.has("repo_scope")) throw new RepositorySelectionError();
  const ids = csv(params.get("repo_id") ?? params.get("usage_repo"));
  const urls = csv(params.get("repo"));
  if (Math.max(ids.length, urls.length) > 100)
    throw new RepositorySelectionError();
  if (
    (params.has("repo_id") && !ids.length) ||
    (params.has("repo") &&
      !urls.length &&
      params.get("repo")?.toLowerCase() !== "all")
  )
    throw new RepositorySelectionError();
  // Older links carry an ID as a sidecar to the URL filter. The URL remains
  // authoritative if that sidecar became stale; new links use repository IDs.
  if (urls.length)
    return urls.map((url) => ({
      id: null,
      url,
      name: null,
      connectorId: null,
    }));
  return Array.from({ length: ids.length }, (_, index) => ({
    id: ids[index] ?? null,
    url: urls[index] ?? null,
    name: null,
    connectorId: ids[index] ? repositoryConnection(ids[index]!) : null,
  }));
}

export function writeRepositorySelection(
  search: string,
  selected: readonly RepositorySelection[],
) {
  const params = new URLSearchParams(search);
  for (const key of [
    REPOSITORY_IDS_PARAM,
    "repo_scope",
    "repo",
    "repo_id",
    "usage_repo",
  ])
    params.delete(key);
  if (selected.length)
    params.set(
      REPOSITORY_IDS_PARAM,
      repositorySelectionValues(selected, "id").join(","),
    );
  return params.toString();
}

/** Endpoint adapters must either keep the entire selection or fail closed. */
export function repositorySelectionValues(
  selected: readonly RepositorySelection[],
  kind: "id" | "url",
) {
  const values = selected.map((repo) => repo[kind]);
  if (values.some((value) => !value)) throw new RepositorySelectionError();
  return [...new Set(values as string[])].sort();
}
export function repositorySelectionSearch(
  search: string,
  selected: readonly RepositorySelection[],
  kind: "id" | "url",
) {
  const params = new URLSearchParams(search);
  params.delete("repo");
  params.delete("repo_id");
  const values = repositorySelectionValues(selected, kind);
  if (values.length)
    params.set(kind === "id" ? "repo_id" : "repo", values.join(","));
  return params.toString();
}

export function matchRepositorySelection(
  selected: RepositorySelection,
  catalog: readonly RepositorySelection[],
) {
  const matches = catalog.filter((repo) =>
    selected.id
      ? repo.id === selected.id &&
        (!selected.connectorId || repo.connectorId === selected.connectorId)
      : repo.url &&
        normalizeRepositoryUrl(repo.url) ===
          normalizeRepositoryUrl(selected.url ?? "") &&
        (!selected.connectorId || selected.connectorId === repo.connectorId),
  );
  if (new Set(matches.map(repositorySelectionKey)).size > 1)
    throw new RepositorySelectionError();
  const match = matches[0];
  if (
    match &&
    selected.id &&
    selected.url &&
    match.url &&
    normalizeRepositoryUrl(selected.url) !== normalizeRepositoryUrl(match.url)
  )
    throw new RepositorySelectionError();
  return match
    ? {
        id: match.id ?? selected.id,
        url: match.url ?? selected.url,
        name: match.name ?? selected.name,
        connectorId: match.connectorId ?? selected.connectorId,
      }
    : selected;
}

/** Resolve bookmarks once in the shared layer, never through workflow history. */
export async function resolveRepositorySelection(
  client: DefenseFactoryClient,
  selected: RepositorySelection,
  connectorIds: readonly (string | undefined)[],
): Promise<RepositorySelection> {
  if (selected.id) {
    const repo = discoveredRepository(
      await client.request({
        operation: "github_get",
        parameters: {
          path: { repo_id: selected.id },
          query: {
            connector_id:
              selected.connectorId ?? repositoryConnection(selected.id),
          },
        },
      }),
    );
    if (
      repo.id !== selected.id ||
      (selected.url &&
        repo.url &&
        normalizeRepositoryUrl(selected.url) !==
          normalizeRepositoryUrl(repo.url))
    )
      throw new RepositorySelectionError();
    return repo;
  }
  if (!selected.url) throw new RepositorySelectionError();
  const url = new URL(selected.url);
  let sources = connectorIds
    .filter((id) => !selected.connectorId || id === selected.connectorId)
    .map((connectorId) => ({ connectorId, page: 1 }));
  const matches: RepositorySelection[] = [];
  while (sources.length) {
    const page = await loadRepositoryCatalogPage(
      client,
      sources,
      url.pathname.replace(/^\//, "").replace(/\.git$/i, ""),
    );
    if (page.failedConnections.length)
      throw new RepositoryCatalogError(page.failedConnections);
    matches.push(
      ...page.repositories
        .filter(
          (repo) =>
            normalizeRepositoryUrl(repo.clone_url) ===
            normalizeRepositoryUrl(selected.url!),
        )
        .map(discoveredRepository),
    );
    sources = page.nextPage;
  }
  const result = matchRepositorySelection(selected, matches);
  if (!result.id) throw new RepositorySelectionError();
  return result;
}
