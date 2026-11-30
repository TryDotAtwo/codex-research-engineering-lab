/** Display data only; callers own discovery, authorization, and loading. */
export type RepositoryCoverageItem = {
  id: string;
  name: string;
  prReviewEnabled: boolean;
  scheduledScanConfigured: boolean;
  commitScanEnabled: boolean;
};

export function summarizeRepositoryCoverage(
  repositories: readonly RepositoryCoverageItem[],
) {
  let prReviews = 0;
  let scheduledScans = 0;
  let fullyCovered = 0;
  let recurringScans = 0;
  let needAttention = 0;
  for (const repo of repositories) {
    const hasRecurringScan =
      repo.commitScanEnabled || repo.scheduledScanConfigured;
    if (hasRecurringScan) recurringScans++;
    if (!hasRecurringScan && !repo.prReviewEnabled) needAttention++;
    if (repo.prReviewEnabled) prReviews++;
    if (repo.scheduledScanConfigured) scheduledScans++;
    if (repo.prReviewEnabled && repo.scheduledScanConfigured) fullyCovered++;
  }
  return {
    total: repositories.length,
    prReviews,
    scheduledScans,
    fullyCovered,
    recurringScans,
    needAttention,
  };
}
