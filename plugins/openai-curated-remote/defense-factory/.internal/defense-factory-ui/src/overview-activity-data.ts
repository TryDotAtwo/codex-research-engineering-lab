import type { DefenseFactoryResponse } from "./contract";

export function requireOverviewActivitySeries(
  activity: DefenseFactoryResponse<"dashboard_activity">,
) {
  // An older server can omit the series (or serialize it as null). Do not
  // cache an incomplete response over the last usable chart for this scope.
  const daily = activity.findings.daily;
  if (
    !Array.isArray(daily) ||
    (daily.length === 0 && activity.findings.new_total > 0)
  ) {
    throw new Error("Incomplete dashboard activity series");
  }
  return activity;
}
