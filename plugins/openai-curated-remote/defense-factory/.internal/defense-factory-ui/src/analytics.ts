import type {
  DefenseFactoryBootstrap,
  DefenseFactoryProductEvent,
} from "./contract";
import { logSecurityEvent } from "./client";
import { getCodexSecurityFindingsFilterState } from "./workbench/findings-utils";
import { parseFindingSource } from "./workbench/finding-source-types";

type OnboardingAttempt = { id: string; completed: boolean };
const attempts = new Map<string, OnboardingAttempt>();

function attemptKey(cloud: DefenseFactoryBootstrap) {
  return `csc-onboarding:${JSON.stringify([cloud.accountId, cloud.identity?.userId])}`;
}

function persistAttempt(key: string, attempt: OnboardingAttempt) {
  attempts.set(key, attempt);
  try {
    sessionStorage.setItem(key, JSON.stringify(attempt));
  } catch {
    // Sandboxed hosts may deny storage; retain correlation for this mounted app.
  }
}

/** Tab-local, identity-scoped correlation survives setup remounts and reloads. */
export function onboardingAttempt(
  cloud: DefenseFactoryBootstrap,
  create = false,
): Readonly<OnboardingAttempt> | undefined {
  const key = attemptKey(cloud);
  const cached = attempts.get(key);
  if (cached) return cached;
  try {
    const stored = JSON.parse(sessionStorage.getItem(key) ?? "null");
    if (
      stored &&
      typeof stored.id === "string" &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        stored.id,
      ) &&
      typeof stored.completed === "boolean"
    ) {
      const attempt = { id: stored.id, completed: stored.completed };
      attempts.set(key, attempt);
      return attempt;
    }
  } catch {
    /* Storage is optional for analytics. */
  }
  if (!create) return undefined;
  const attempt = { id: crypto.randomUUID(), completed: false };
  persistAttempt(key, attempt);
  return attempt;
}

export function completeOnboardingAttempt(
  cloud: DefenseFactoryBootstrap,
): boolean {
  const attempt = onboardingAttempt(cloud);
  if (!attempt || attempt.completed) return false;
  persistAttempt(attemptKey(cloud), { ...attempt, completed: true });
  return true;
}

export function findingFilterMetadata(search: string) {
  const params = new URLSearchParams(search);
  const source = parseFindingSource(params.get("source"));
  const filterState = getCodexSecurityFindingsFilterState(search);
  const statuses = (
    [
      "new",
      "triaged",
      "in_progress",
      "fixed",
      "wontfix",
      "duplicate",
      "false_positive",
    ] as const
  ).filter((value) => filterState.statuses.includes(value));
  const criticalities = (
    ["critical", "high", "medium", "low", "informational"] as const
  ).filter((value) =>
    (params.get("criticality") || params.get("sev") || "")
      .split(",")
      .includes(value),
  );
  const selectedRepositoryCount = (
    params.get("repo_id") ||
    params.get("repo") ||
    ""
  )
    .split(",")
    .filter(Boolean).length;
  const date = (name: string) => {
    const value = params.get(name);
    const parsed = value ? new Date(value) : null;
    return parsed && !Number.isNaN(parsed.getTime())
      ? parsed.toISOString()
      : undefined;
  };
  const sort = (params.get("sort") || "sev_desc,date_desc")
    .split(",")
    .flatMap((token) =>
      (["sev_desc", "sev_asc", "date_desc", "date_asc"] as const).filter(
        (value) => value === token,
      ),
    );
  return {
    statuses,
    criticalities,
    selectedRepositoryCount,
    allRepositoriesSelected: selectedRepositoryCount === 0,
    statusView: filterState.statusView,
    startAt: date("start_at"),
    endAt: date("end_at"),
    sort,
    keywordLength: (params.get("q") ?? "").trim().length,
    activeFilterCount:
      ["status", "criticality", "source", "q", "start_at", "end_at"].filter(
        (name) =>
          params.get(name) || (name === "criticality" && params.get("sev")),
      ).length + (selectedRepositoryCount ? 1 : 0),
    source: source === "imported" ? undefined : source ?? undefined,
  };
}

export function logFindingFilters(
  previous: string,
  next: string,
  cleared = false,
) {
  const before = new URLSearchParams(previous);
  const after = new URLSearchParams(next);
  if (
    [
      "status",
      "criticality",
      "sev",
      "source",
      "q",
      "start_at",
      "end_at",
      "repo",
      "repo_id",
      "sort",
    ].every((name) => before.get(name) === after.get(name))
  )
    return;
  logSecurityEvent({
    name: "CodexSecurityFindingFiltersChanged",
    // Clear events describe the filters that remain, not the removed filters.
    data: {
      ...findingFilterMetadata(next),
      filterAction: cleared ? "clear" : "apply",
    },
  });
}

const scanFilterNames = [
  "scan_q",
  "scan_status",
  "scan_type",
  "scan_sort",
  "scan_direction",
  "repo_id",
  "repo",
  "scan_configuration_id",
] as const;
export function logScanFilters(
  previous: URLSearchParams,
  next: URLSearchParams,
  scope?: { repoId?: string; scanConfigurationId?: string },
) {
  const changedFilterNames = scanFilterNames.filter(
    (name) => previous.get(name) !== next.get(name),
  );
  if (!changedFilterNames.length) return;
  logSecurityEvent({
    name: "CodexSecurityScanFiltersChanged",
    data: {
      changedFilterNames,
      keywordLength: (next.get("scan_q") ?? "").trim().length,
      statusFilter:
        (["active", "finished", "failed", "canceled", "timeout"] as const).find(
          (value) => value === next.get("scan_status"),
        ) ?? "all",
      scanTypeFilter:
        (["commit_scan", "repository_scan"] as const).find(
          (value) => value === next.get("scan_type"),
        ) ?? "all",
      sortField: next.get("scan_sort") === "source" ? "source" : "started",
      sortDescending: next.get("scan_direction") !== "asc",
      hasSearch: !!next.get("scan_q")?.trim(),
      repoId: next.get("repo_id") || scope?.repoId,
      scanConfigurationId:
        next.get("scan_configuration_id") || scope?.scanConfigurationId,
    },
  });
}

export type PageViewData = Extract<
  DefenseFactoryProductEvent,
  { name: "CodexSecurityPageViewed" }
>["data"];
