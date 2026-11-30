import type { DefenseFactoryClient, DefenseFactoryResponse } from "./contract";
import { repositoryIdentityKey } from "./repository-connector";
import type { RepositoryTableRow } from "./workbench/repositories-table";

type Monitoring =
  DefenseFactoryResponse<"monitoring_metadata">["items"][number];
type History = DefenseFactoryResponse<"workflow_repositories">["items"][number];
type LegacyHistory = NonNullable<
  DefenseFactoryResponse<"monitoring_metadata">["scanned_repositories"]
>[number];
type Review =
  DefenseFactoryResponse<"security_review_repositories">["repo_review_settings"][number];

/** Missing dates from an older service are unknown, not proof of no completed scans. */
export function latestCompletedAt(
  values: readonly (string | null | undefined)[],
) {
  if (
    values.some(
      (value) =>
        value === undefined ||
        (value !== null && !Number.isFinite(Date.parse(value))),
    )
  )
    return undefined;
  return values.reduce<string | null>(
    (latest, value) =>
      value && (!latest || Date.parse(value) > Date.parse(latest))
        ? value
        : latest,
    null,
  );
}

/** Inputs must come from successful, current-identity, authorized reads. */
export function repositoryMembership({
  monitoring,
  history,
  legacyHistory,
  reviews,
}: {
  monitoring: readonly Monitoring[];
  history: readonly History[];
  legacyHistory: readonly LegacyHistory[];
  reviews: readonly Review[];
}): RepositoryTableRow[] {
  const rows = new Map<string, RepositoryTableRow>();
  for (const repo of history) {
    rows.set(repositoryIdentityKey(repo.repo_id, repo.repo_connector_id), {
      id: repo.repo_id,
      connectorId: repo.repo_connector_id,
      name: repo.repository_full_name,
      url: "",
      owner: null,
    });
  }
  for (const repo of legacyHistory) {
    const url = repo.repo_url.replace(/\.git$/, "");
    rows.set(repositoryIdentityKey(repo.repo_id), {
      id: repo.repo_id,
      name: url.replace(/^https?:\/\/[^/]+\//, ""),
      url,
      owner: null,
    });
  }
  for (const { repository: repo, security_review: review } of reviews) {
    if (
      !review ||
      (review.global_review_preference !== "review_everyone" &&
        (review.global_review_preference === "never_review" ||
          review.review_preference !== "team"))
    )
      continue;
    rows.set(repositoryIdentityKey(repo.id), {
      id: repo.id,
      name: repo.repository_full_name,
      url: repo.clone_url.replace(/\.git$/, ""),
      owner: null,
      defaultBranch: repo.default_branch,
    });
  }
  for (const config of monitoring) {
    // A saved one-off configuration alone is not evidence of an executed scan.
    if (config.state == null) continue;
    const url = config.repo_url.replace(/\.git$/, "");
    const key = repositoryIdentityKey(config.repo_id);
    rows.set(key, {
      ...rows.get(key),
      id: config.repo_id,
      name: url.replace(/^https?:\/\/[^/]+\//, ""),
      url,
      configuration: config,
      owner: config.owner_email,
    });
  }
  const completions = new Map<string, (string | null | undefined)[]>();
  for (const repo of [...history, ...legacyHistory]) {
    const key = repositoryIdentityKey(
      repo.repo_id,
      "repo_connector_id" in repo ? repo.repo_connector_id : undefined,
    );
    const values = completions.get(key) ?? [];
    values.push(repo.last_completed_at);
    completions.set(key, values);
  }
  return [...rows.values()]
    .map((row) => ({
      ...row,
      lastCompletedAt: latestCompletedAt(
        completions.get(repositoryIdentityKey(row.id, row.connectorId)) ?? [],
      ),
    }))
    .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}

/** Resolve history and schedule identities through github_get before exposing them. */
export function resolveMembershipRows(
  known: readonly RepositoryTableRow[],
  resolved: readonly (DefenseFactoryResponse<"github_get"> & {
    connectorId?: string | null;
  })[],
): RepositoryTableRow[] {
  const byId = new Map(
    known.map((row) => [repositoryIdentityKey(row.id, row.connectorId), row]),
  );
  for (const repo of resolved) {
    const key = repositoryIdentityKey(repo.id, repo.connectorId);
    byId.set(key, {
      lastCompletedAt: null,
      owner: null,
      ...byId.get(key),
      connectorId: repo.connectorId,
      id: repo.id,
      name: repo.repository_full_name,
      url: repo.clone_url.replace(/\.git$/, ""),
      defaultBranch: repo.default_branch,
    });
  }
  return [...byId.values()]
    .filter((row) => row.url)
    .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}

export async function listSecurityReviewRepositories(
  client: DefenseFactoryClient,
  connectorIds: readonly (string | undefined)[],
  signal?: AbortSignal,
): Promise<Review[]> {
  const pages = await Promise.all(
    connectorIds.map(async (connector_id) => {
      const items: Review[] = [];
      let next_token: string | undefined;
      const cursors = new Set<string>();
      do {
        signal?.throwIfAborted();
        const page = await client.request({
          operation: "security_review_repositories",
          parameters: { query: { connector_id, per_page: 100, next_token } },
        });
        signal?.throwIfAborted();
        items.push(...page.repo_review_settings);
        next_token = page.next_token ?? undefined;
        if (next_token) {
          if (cursors.has(next_token))
            throw new Error("Repository pagination did not advance");
          cursors.add(next_token);
        }
        // Filtered pages may be empty and still have a continuation token.
      } while (next_token);
      return items;
    }),
  );
  return [
    ...new Map(pages.flat().map((item) => [item.repository.id, item])).values(),
  ];
}
