import { skipToken, useQuery } from "@tanstack/react-query";
import { useCloud } from "./app-context";
import { securityClient } from "./client";
import {
  readRepositoryCoveragePage,
  readRepositoryCoverageStats,
} from "./repository-coverage-data";
import { scanQueryIdentityKey } from "./scan-list-queries";
import {
  coverageForSelection,
  type OverviewCoverageRepository,
} from "./workbench/repository-coverage";

const cellLimit = 200;

async function readOverviewCoverage(
  repoIds: readonly string[],
  signal: AbortSignal,
) {
  if (!repoIds.length) {
    const [stats, page] = await Promise.all([
      readRepositoryCoverageStats(securityClient),
      readRepositoryCoveragePage(securityClient, undefined, cellLimit),
    ]);
    // Need attention counts repositories with neither protection. This gives
    // the exact union, including repositories beyond the visible page.
    const protectedByEither = stats.total - stats.needAttention;
    return {
      repositories: page.repositories,
      total: stats.total,
      prReviews: stats.prReviews,
      recurringScans: stats.recurringScans,
      fullyCovered: stats.prReviews + stats.recurringScans - protectedByEither,
    };
  }

  // The API's stats cover the whole workspace. Collect every selected ID, or
  // exhaust the authorized pages when the selection contains an ineligible ID.
  const remaining = new Set(repoIds);
  const repositories: OverviewCoverageRepository[] = [];
  const seen = new Set<string>();
  let cursor: string | undefined;
  do {
    signal.throwIfAborted();
    const page = await readRepositoryCoveragePage(
      securityClient,
      cursor,
      cellLimit,
    );
    for (const repo of page.repositories) {
      if (remaining.delete(repo.id)) repositories.push(repo);
    }
    if (!remaining.size || page.nextCursor == null) break;
    cursor = page.nextCursor;
    if (seen.has(cursor))
      throw new Error("Repeated repository coverage cursor");
    seen.add(cursor);
  } while (true);
  return coverageForSelection(repositories);
}

export function useOverviewRepositoryCoverage(
  repoIds: readonly string[] | undefined,
) {
  const cloud = useCloud();
  return useQuery({
    queryKey: [
      "overview",
      "repository-coverage",
      ...scanQueryIdentityKey(cloud),
      repoIds,
    ],
    queryFn: cloud.repositoryCoverageEnabled === true && repoIds
      ? ({ signal }) => readOverviewCoverage(repoIds, signal)
      : skipToken,
    staleTime: 60_000,
  });
}
