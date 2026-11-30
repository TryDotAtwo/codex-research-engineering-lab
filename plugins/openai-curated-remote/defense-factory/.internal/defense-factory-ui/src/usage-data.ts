import type { DefenseFactoryResponse } from "./contract";

export type UsageBucket = NonNullable<
  DefenseFactoryResponse<"usage_history">["buckets"]
>[number];
export type ScanKind = UsageBucket["scan_type"];
// Presentation data for an activity view, without requiring billing fields.
export type UsageActivityBucket = Pick<
  UsageBucket,
  "date" | "repository_key" | "repository_name" | "scan_type" | "scan_count"
>;
type UsageRecord = UsageActivityBucket & Partial<UsageBucket>;
export const moneyFields = [
  "recorded_cost_usd",
  "allowance_applied_usd",
  "billable_usd",
  "exempt_usd",
] as const;
export type MoneyField = (typeof moneyFields)[number];
export type UsageTotal = Record<MoneyField, number> & {
  repository_scan: number;
  commit_scan: number;
  repository_cost: number;
  commit_cost: number;
  pending: number;
  pendingBilling: number;
  recorded: number;
};

export type UsageDay = UsageTotal & {
  repositoryCosts: Map<string, number>;
  repositoryScans: Map<string, number>;
};

function emptyTotal(): UsageTotal {
  return {
    recorded_cost_usd: 0,
    allowance_applied_usd: 0,
    billable_usd: 0,
    exempt_usd: 0,
    repository_scan: 0,
    commit_scan: 0,
    repository_cost: 0,
    commit_cost: 0,
    pending: 0,
    pendingBilling: 0,
    recorded: 0,
  };
}

function addUsage(total: UsageTotal, bucket: UsageRecord) {
  for (const field of moneyFields) total[field] += Number(bucket[field] ?? 0);
  total[bucket.scan_type] += bucket.scan_count ?? 0;
  total[
    bucket.scan_type === "repository_scan" ? "repository_cost" : "commit_cost"
  ] += Number(bucket.recorded_cost_usd ?? 0);
  total.pending += bucket.pending_usage_count ?? 0;
  total.pendingBilling += bucket.pending_billing_count ?? 0;
  total.recorded += bucket.recorded_activity_count ?? 0;
}

function usageRepositoryName(name: string): string {
  if (!name.includes("://")) return name;
  try {
    return new URL(name).pathname.replace(/^\/|\/$/g, "");
  } catch {
    return name;
  }
}

export function usageSummary(
  buckets: UsageRecord[],
  repositories: readonly string[],
  kind: ScanKind | "",
) {
  const names = new Map<string, string>();
  const byRepository = new Map<string, UsageTotal>();
  const byDate = new Map<string, UsageDay>();
  const total = emptyTotal();
  const selected = new Set(repositories);
  for (const bucket of buckets) {
    names.set(bucket.repository_key, bucket.repository_name);
    if (
      (selected.size > 0 &&
        !selected.has(usageRepositoryId(bucket.repository_key))) ||
      (kind && kind !== bucket.scan_type)
    )
      continue;
    addUsage(total, bucket);
    let row = byRepository.get(bucket.repository_key);
    if (!row) {
      row = emptyTotal();
      byRepository.set(bucket.repository_key, row);
    }
    addUsage(row, bucket);
    let day = byDate.get(bucket.date);
    if (!day) {
      day = {
        ...emptyTotal(),
        repositoryCosts: new Map(),
        repositoryScans: new Map(),
      };
      byDate.set(bucket.date, day);
    }
    addUsage(day, bucket);
    day.repositoryCosts.set(
      bucket.repository_key,
      (day.repositoryCosts.get(bucket.repository_key) ?? 0) +
        Number(bucket.recorded_cost_usd ?? 0),
    );
    day.repositoryScans.set(
      bucket.repository_key,
      (day.repositoryScans.get(bucket.repository_key) ?? 0) +
        (bucket.scan_count ?? 0),
    );
  }
  const repositoryNames = [...names]
    .map(([key, name]): [string, string] => [key, usageRepositoryName(name)])
    .sort((a, b) => a[1].localeCompare(b[1]));
  const rows = repositoryNames.flatMap(([key, name]) => {
    const row = byRepository.get(key);
    return row ? [{ key, name, total: row }] : [];
  });
  rows.sort(
    (a, b) =>
      b.total.recorded_cost_usd - a.total.recorded_cost_usd ||
      a.name.localeCompare(b.name) ||
      a.key.localeCompare(b.key),
  );
  return { rows, total, byDate };
}

export function usageDays(
  start: string,
  end: string,
  byDay: ReadonlyMap<string, UsageDay>,
) {
  const days: Array<UsageDay & { date: string }> = [];
  const endAt = Date.parse(end);
  for (let day = Date.parse(start); day <= endAt; day += 86_400_000) {
    const date = new Date(day).toISOString().slice(0, 10);
    days.push({
      date,
      ...(byDay.get(date) ?? {
        ...emptyTotal(),
        repositoryCosts: new Map(),
        repositoryScans: new Map(),
      }),
    });
  }
  return days;
}

// The API's repository_key is the JSON [repo_id, connector_id] pair.
export function usageRepositoryId(key: string): string {
  const [repoId] = JSON.parse(key) as [string, string | null];
  return repoId;
}

export function usageRepositoryPath(key: string) {
  return `/repositories/${encodeURIComponent(usageRepositoryId(key))}`;
}
