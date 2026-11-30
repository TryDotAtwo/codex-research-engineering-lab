import type { DefenseFactoryResponse } from "../contract";
import { OPEN_FINDING_STATUSES } from "./findings-utils";
import type { FindingStatus } from "./types";

type CanonicalSummary = DefenseFactoryResponse<"canonical_findings_summary">;

export type OverviewRepositoryMetadata = {
  repo_id: string;
  repo_url?: string;
  repository_full_name?: string;
};

export function canonicalStatusCounts(
  summary: CanonicalSummary,
): Record<FindingStatus, number> {
  const counts = {
    new: 0,
    triaged: 0,
    in_progress: 0,
    fixed: 0,
    wontfix: 0,
    duplicate: 0,
    false_positive: 0,
  };
  for (const item of summary.distribution) counts[item.status] += item.count;
  return counts;
}

export function canonicalOpenFindings(summary: CanonicalSummary) {
  const counts = new Map<string, number>();
  let openTotal = 0;
  for (const item of summary.distribution) {
    if (!OPEN_FINDING_STATUSES.includes(item.status)) continue;
    const key = item.criticality ?? "unknown";
    counts.set(key, (counts.get(key) ?? 0) + item.count);
    openTotal += item.count;
  }
  return {
    findings: {
      open_total: openTotal,
      by_severity: [...counts].map(([key, count]) => ({
        key,
        label: key,
        count,
      })),
    },
  };
}
