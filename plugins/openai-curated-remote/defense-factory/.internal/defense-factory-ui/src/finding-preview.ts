import type { QueryClient } from "@tanstack/react-query";
import type { DefenseFactoryResponse } from "./contract";
import type { Finding } from "./workbench/types";

type FindingDetail = DefenseFactoryResponse<"findings_get">;
type FindingPreview = Finding | FindingDetail;

export function commitFindingSummary(
  finding: NonNullable<FindingDetail["commit_detail"]>,
): string {
  const analysis = finding.commit_analysis;
  return [analysis?.bugs_found_or_fixed, analysis?.description]
    .filter((value, index, values): value is string =>
      Boolean(value && values.indexOf(value) === index),
    )
    .join("\n\n");
}

export function findingPreviewSummary(
  finding: FindingPreview | undefined,
): string | undefined {
  if (!finding) return undefined;
  if (finding.source.kind !== "commit_scan") return finding.summary;
  // Commit list summaries omit the introduction rendered by the detail view.
  // Keep the entire summary skeleton until an authorized detail is cached.
  return "commit_detail" in finding && finding.commit_detail
    ? commitFindingSummary(finding.commit_detail)
    : undefined;
}

function normalizeRepositoryUrlForLookup(url: string): string {
  return url
    .trim()
    .replace(/\/+$/, "")
    .replace(/\.git$/, "")
    .replace(/\/+$/, "");
}

export function matchesRepositoryScope(
  finding: Finding,
  repositoryId: string | null,
  repositoryUrl: string | null,
): boolean {
  if (repositoryId) return finding.repo_id === repositoryId;
  if (!repositoryUrl) return true;
  const actual = finding.repo_url.trim().replace(/\/+$/, "");
  const expected = repositoryUrl.trim().replace(/\/+$/, "");
  if (actual.toLowerCase() === expected.toLowerCase()) return true;
  const normalizedActual =
    finding.source.kind === "repository_scan"
      ? actual
      : normalizeRepositoryUrlForLookup(actual);
  return (
    normalizedActual.toLowerCase() ===
    normalizeRepositoryUrlForLookup(expected).toLowerCase()
  );
}

// Preview data stays separate from the detail query so a list row cannot be
// mistaken for a complete report or enable mutations before the request succeeds.
export function findingPreview(
  cache: QueryClient,
  accountId: string,
  userId: string | undefined,
  id: string,
  repositoryId: string | null,
  repositoryUrl: string | null,
): FindingPreview | undefined {
  const detail = cache.getQueryState<DefenseFactoryResponse<"findings_get">>([
    "finding",
    accountId,
    userId,
    id,
  ]);
  const preview = detail?.status === "success" ? detail.data : undefined;
  const lists = cache.getQueriesData<
    Partial<DefenseFactoryResponse<"findings_list">>
  >({
    queryKey: ["findings", accountId, userId],
    predicate: (query) => query.state.status === "success",
  });
  let result: FindingPreview | undefined = preview;
  for (const [, list] of lists) {
    // Summary and status-count queries share the scoped findings prefix.
    const candidate = list?.items?.find((item) => item.id === id);
    if (
      candidate &&
      (!result ||
        Date.parse(candidate.updated_at) > Date.parse(result.updated_at))
    ) {
      result = candidate;
    }
  }
  return result && matchesRepositoryScope(result, repositoryId, repositoryUrl)
    ? result
    : undefined;
}
