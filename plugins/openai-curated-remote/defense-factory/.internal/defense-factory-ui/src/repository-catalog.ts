import type {
  DefenseFactoryBootstrap,
  DefenseFactoryClient,
  DefenseFactoryResponse,
} from "./contract";

export type RepositoryCatalogSource = {
  connectorId: string | undefined;
  page: number;
};

export type RepositoryCatalogPage = {
  repositories: DefenseFactoryResponse<"github_repositories">["repositories"];
  nextPage: RepositoryCatalogSource[];
  failedConnections: Array<{
    connectorId: string | undefined;
    error: unknown;
  }>;
};

export class RepositoryCatalogError extends Error {
  readonly failedConnections: RepositoryCatalogPage["failedConnections"];

  constructor(failedConnections: RepositoryCatalogPage["failedConnections"]) {
    super("Repositories could not be loaded", {
      cause: failedConnections[0]?.error,
    });
    this.failedConnections = failedConnections;
  }
}

export function getDiscoveryConnectorIds(
  cloud: DefenseFactoryBootstrap,
): Array<string | undefined> {
  // The backend lists installed links; host summaries also include setup choices.
  if (cloud.githubConnectorIds != null)
    return [...new Set(cloud.githubConnectorIds)].sort();
  if (cloud.githubConnected === false) return [];
  if (cloud.githubConnections != null)
    return [
      ...new Set(
        cloud.githubConnections
          .filter(
            (connection) =>
              connection.status === "connected" ||
              connection.status === "error",
          )
          .map((connection) => connection.connectorId),
      ),
    ].sort();
  if (cloud.github)
    return cloud.github.status === "connected" ||
      cloud.github.status === "error"
      ? [cloud.github.connectorId]
      : [];
  // Older hosts may not supply summaries; let the existing public route authorize.
  return [undefined];
}

export function mergeRepositoryCatalogPages(
  pages: ReadonlyArray<Pick<RepositoryCatalogPage, "repositories">>,
): RepositoryCatalogPage["repositories"] {
  return [
    ...new Map(
      pages.flatMap((page) =>
        page.repositories.map((repo) => [repo.id, repo] as const),
      ),
    ).values(),
  ];
}

function scanRepositoryMatchRank(fullName: string, term: string) {
  const [owner, name] = fullName.split("/");
  const [first, fragment] = term.split("/");
  if (fragment !== undefined && owner !== first) return Infinity;
  const needle = fragment ?? term;
  if (name === needle) return 0;
  if (name?.startsWith(needle)) return 1;
  if (name?.includes(needle)) return 2;
  return fragment === undefined && owner?.includes(term) ? 3 : Infinity;
}

export function normalizeRepositorySearch(search: string): string {
  const repositoryUrl =
    /^https?:\/\/github\.com\/([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/i.exec(
      search.trim(),
    );
  return repositoryUrl?.[1] ?? search;
}

type CatalogRepository = RepositoryCatalogPage["repositories"][number];

export function scanRepositoryOptions(
  repositories: RepositoryCatalogPage["repositories"],
  selected: CatalogRepository | undefined,
  search: string,
  showHost: boolean,
  locale: string,
) {
  const term = normalizeRepositorySearch(search).trim().toLowerCase();
  const literal = /^[\w.-]+(?:\/[\w.-]*)?$/.test(term);
  const option = (repo: CatalogRepository, rank: number) => ({
    value: repo.id,
    label: repo.repository_full_name,
    description: showHost ? repo.clone_url.replace(/\.git$/, "") : undefined,
    rank,
  });
  const exactFullName =
    literal &&
    term.includes("/") &&
    repositories.some(
      (repo) => repo.repository_full_name.toLowerCase() === term,
    );
  const options = repositories.map((repo) => {
    const fullName = repo.repository_full_name.toLowerCase();
    // Explicit GitHub queries keep the provider's result membership.
    if (!literal) return option(repo, 0);
    const rank =
      exactFullName && fullName !== term
        ? Infinity
        : scanRepositoryMatchRank(fullName, term);
    return option(repo, rank);
  });
  // Select needs the current value for its trigger even when it is off-page.
  if (selected && !repositories.some((repo) => repo.id === selected.id))
    options.push(option(selected, term ? Infinity : 0));
  options.sort(
    (a, b) =>
      a.rank - b.rank ||
      a.label.localeCompare(b.label, locale) ||
      a.value.localeCompare(b.value),
  );
  return { options, exactFullName };
}

export async function loadRepositoryCatalogPage(
  client: DefenseFactoryClient,
  sources: ReadonlyArray<RepositoryCatalogSource>,
  search: string,
): Promise<RepositoryCatalogPage> {
  const pageSize = 50;
  const results = await Promise.allSettled(
    sources.map(({ connectorId, page }) =>
      search
        ? client.request({
            operation: "github_search",
            parameters: {
              query: {
                query: normalizeRepositorySearch(search),
                connector_id: connectorId,
                page,
                limit: pageSize,
              },
            },
          })
        : client.request({
            operation: "github_repositories",
            parameters: {
              query: { connector_id: connectorId, page, per_page: pageSize },
            },
          }),
    ),
  );
  const successfulPages: Array<Pick<RepositoryCatalogPage, "repositories">> =
    [];
  const nextPage: RepositoryCatalogSource[] = [];
  const failedConnections: RepositoryCatalogPage["failedConnections"] = [];
  results.forEach((result, index) => {
    const source = sources[index]!;
    if (result.status === "rejected") {
      failedConnections.push({
        connectorId: source.connectorId,
        error: result.reason,
      });
      return;
    }
    successfulPages.push(result.value);
    // Each connector paginates independently. Use its raw count before deduping;
    // exhausted or failed connectors resume only when discovery is refreshed.
    if (result.value.repositories.length === pageSize)
      nextPage.push({ ...source, page: source.page + 1 });
  });
  if (sources.length > 0 && failedConnections.length === sources.length)
    throw new RepositoryCatalogError(failedConnections);
  return {
    repositories: mergeRepositoryCatalogPages(successfulPages),
    nextPage,
    failedConnections,
  };
}
