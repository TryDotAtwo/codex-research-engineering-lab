import { canonicalFindingKeys } from "../canonical-findings";
import type {
  DefenseFactoryRequest,
  DefenseFactoryResponse,
} from "../contract";
import { readFindingsSearch } from "./findings-filter-state";

export type CanonicalFinding =
  DefenseFactoryResponse<"canonical_findings_list">["items"][number];

export function hasFindingFixContext(finding: CanonicalFinding) {
  return Boolean(
    finding.environment_id && finding.repo_connector_id && !finding.duplicate,
  );
}

export type CanonicalFindingsQuery = NonNullable<
  NonNullable<
    DefenseFactoryRequest<"canonical_findings_list">["parameters"]
  >["query"]
>;

export type CanonicalFindingsSummaryQuery = Omit<
  CanonicalFindingsQuery,
  "cursor" | "limit" | "sort"
>;

export type CanonicalRepositoryMetadata = Omit<
  DefenseFactoryResponse<"workflow_repositories">["items"][number],
  "repository_full_name"
> & {
  repository_full_name?: string;
  repo_url?: string;
};

export function normalizeCanonicalRepositoryUrl(value: string) {
  return value
    .trim()
    .replace(/\/+$/, "")
    .replace(/\.git$/i, "")
    .replace(/\/+$/, "")
    .toLowerCase();
}

type QueryScope<Query> = {
  accountId: string;
  userId: string | undefined;
  query: Query;
};

export const canonicalFindingsKeys = {
  all: canonicalFindingKeys.all,
  list({ accountId, userId, query }: QueryScope<CanonicalFindingsQuery>) {
    return [
      ...canonicalFindingKeys.all,
      accountId,
      userId,
      "list",
      query,
    ] as const;
  },
  summary({
    accountId,
    userId,
    query,
  }: QueryScope<CanonicalFindingsSummaryQuery>) {
    return [
      ...canonicalFindingKeys.all,
      accountId,
      userId,
      "summary",
      query,
    ] as const;
  },
  repositorySummary({
    accountId,
    userId,
    query,
  }: QueryScope<CanonicalFindingsSummaryQuery>) {
    return [
      ...canonicalFindingKeys.all,
      accountId,
      userId,
      "repository-summary",
      query,
    ] as const;
  },
};

export function getCanonicalFindingsQuery({
  search,
  repositoryId,
  repositories = [],
}: {
  search: string;
  repositoryId?: string;
  repositories?: readonly Pick<
    CanonicalRepositoryMetadata,
    "repo_id" | "repo_url" | "repo_connector_id"
  >[];
}): CanonicalFindingsQuery {
  const parsed = readFindingsSearch(search, "canonical");
  const params = new URLSearchParams(parsed.search);
  const selectedUrls = (params.get("repo") ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter((value) => value && value.toLowerCase() !== "all");
  let selectedIds = (params.get("repo_id") ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  if (repositoryId) {
    selectedIds = [repositoryId];
  } else if (selectedUrls.length) {
    selectedIds = selectedUrls.map((url) => {
      const normalized = normalizeCanonicalRepositoryUrl(url);
      const matches = repositories.filter(
        (item) =>
          item.repo_url &&
          normalizeCanonicalRepositoryUrl(item.repo_url) === normalized,
      );
      const repository = matches[0];
      if (
        !repository ||
        !repository.repo_id ||
        matches.some(
          (item) =>
            item.repo_id !== repository.repo_id ||
            item.repo_connector_id !== repository.repo_connector_id,
        )
      ) {
        throw new Error(
          "A selected repository could not be resolved. Refresh repositories and try again.",
        );
      }
      return repository.repo_id;
    });
  }
  const [sort, secondary, ...extra] = parsed.query.sort.split(",");
  if (
    sort !== "sev_desc" &&
    sort !== "sev_asc" &&
    sort !== "date_desc" &&
    sort !== "date_asc"
  ) {
    throw new Error("The selected finding sort is not supported.");
  }
  if (
    extra.length ||
    (secondary !== undefined &&
      secondary !== (sort.startsWith("sev_") ? "date_desc" : "sev_desc"))
  ) {
    throw new Error("The selected finding sort is not supported.");
  }
  return {
    q: parsed.query.q,
    repo_id: selectedIds.length
      ? [...new Set(selectedIds)].sort().join(",")
      : undefined,
    status: [...new Set(parsed.filters.statuses)].sort().join(","),
    criticality: parsed.filters.criticalities.length
      ? [...new Set(parsed.filters.criticalities)].sort().join(",")
      : undefined,
    source: parsed.query.source,
    ...(parsed.filters.evidenceSource === "codex_cloud"
      ? { evidence_source: parsed.filters.evidenceSource }
      : {
          published_evidence_provider:
            parsed.filters.evidenceSource ?? undefined,
        }),
    start_at: parsed.query.start_at,
    end_at: parsed.query.end_at,
    path_prefix: parsed.filters.pathPrefix || undefined,
    environment_id: parsed.filters.environmentId || undefined,
    sort,
    cursor: parsed.query.cursor,
    limit: parsed.query.limit,
  };
}

export function getCanonicalFindingsSummaryQuery(
  query: CanonicalFindingsQuery,
) {
  const filters = { ...query };
  delete filters.cursor;
  delete filters.limit;
  delete filters.sort;
  return filters satisfies CanonicalFindingsSummaryQuery;
}
