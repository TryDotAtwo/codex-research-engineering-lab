import type { DefenseFactoryClient } from "./contract";

export async function readRepositoryCoverageStats(
  client: DefenseFactoryClient,
) {
  const { summary } = await client.request({
    operation: "repository_coverage_stats",
  });
  if (
    summary.need_attention == null ||
    summary.scheduled_scan_configured == null ||
    summary.pr_review_and_scheduled_scan_configured == null
  ) {
    throw new Error("Repository coverage display data is unavailable");
  }
  return {
    total: summary.total_repositories,
    prReviews: summary.pr_security_review_enabled,
    commitScans: summary.commit_scanning_enabled,
    enabledScheduledScans: summary.at_least_one_scheduled_scan_enabled,
    recurringScans: summary.recurring_scanning,
    noRecurringScans: summary.no_recurring_scanning,
    needAttention: summary.need_attention,
    scheduledScans: summary.scheduled_scan_configured,
    fullyCovered: summary.pr_review_and_scheduled_scan_configured,
  };
}

export async function readRepositoryCoveragePage(
  client: DefenseFactoryClient,
  cursor?: string,
  limit = 200,
) {
  const page = await client.request({
    operation: "repository_coverage",
    parameters: { query: { cursor, limit } },
  });
  return {
    repositories: page.repositories.map((row) => {
      if (row.scheduled_scan_configured == null) {
        throw new Error("Repository coverage display data is unavailable");
      }
      return {
        id: row.repository_id,
        name: row.full_name,
        prReviewEnabled: row.pr_security_review_enabled,
        commitScanEnabled: row.commit_scan_enabled,
        scheduledScanConfigured: row.scheduled_scan_configured,
        scheduledScanEnabled: row.at_least_one_scheduled_scan,
      };
    }),
    nextCursor: page.next_cursor,
  };
}
