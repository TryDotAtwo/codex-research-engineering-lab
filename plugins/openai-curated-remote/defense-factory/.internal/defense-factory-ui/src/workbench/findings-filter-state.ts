import { clearPagination } from "./table-pagination";
import type { DefenseFactoryRequest } from "../contract";
import { FINDINGS_CURSOR_VERSION, pageSize } from "./findings-pagination";
import {
  parseFindingSource,
  parseFindingProvider,
  type FindingProvider,
  type FindingSourceType,
} from "./finding-source-types";
import {
  getCsvFilterValues,
  retiredFindingFilterParams,
} from "./findings-fields";
import {
  CLOSED_FINDING_STATUSES,
  OPEN_FINDING_STATUSES,
} from "./findings-utils";

export type FindingsMode = "canonical" | "observations";

export type FindingsFilters = Readonly<{
  keyword: string;
  // Preserve unknown URL values so existing and future links still behave as before.
  statuses: readonly string[];
  criticalities: readonly string[];
  source: FindingSourceType | null;
  provider: FindingProvider | null;
  evidenceSource: FindingProvider | "codex_cloud" | null;
  discoveredFrom: string | null;
  discoveredBefore: string | null;
  pathPrefix: string | null;
  environmentId: string | null;
}>;

export type FindingsFiltersChange = (
  changes: Partial<FindingsFilters>,
  cleared?: boolean,
) => void;

export function normalizeFindingsSearch(
  search: string,
  mode: FindingsMode = "observations",
) {
  const params = new URLSearchParams(search);
  let changed = false;
  let resetPaging = false;
  const cursorVersion = params.get("cursor_version");
  if (
    (mode === "canonical" && cursorVersion !== null) ||
    (mode === "observations" &&
      cursorVersion !== FINDINGS_CURSOR_VERSION &&
      (params.has("cursor") ||
        params.has("previous_page") ||
        params.has("page")))
  ) {
    // Start at page one when switching readers. Their cursors are not interchangeable.
    resetPaging = true;
    changed = true;
    params.delete("cursor_version");
  }
  if (!params.has("status")) {
    params.set("status", OPEN_FINDING_STATUSES.join(","));
    changed = true;
    resetPaging = true;
  } else if (params.get("status")?.trim().toLowerCase() === "all") {
    params.set("status", "");
    changed = true;
  }
  if (params.has("sev")) {
    if (!params.has("criticality")) {
      params.set("criticality", params.get("sev") ?? "");
      resetPaging = true;
    }
    params.delete("sev");
    changed = true;
  }
  for (const key of retiredFindingFilterParams) {
    if (params.has(key) && !(mode === "canonical" && key === "path_prefix")) {
      params.delete(key);
      changed = true;
      resetPaging = true;
    }
  }
  if (params.has("source") && !parseFindingSource(params.get("source"))) {
    params.delete("source");
    changed = true;
    resetPaging = true;
  }
  if (
    params.has("published_evidence_provider") &&
    !parseFindingProvider(params.get("published_evidence_provider"))
  ) {
    params.delete("published_evidence_provider");
    changed = true;
    resetPaging = true;
  }
  if (
    params.has("evidence_source") &&
    (params.get("evidence_source") !== "codex_cloud" ||
      params.has("published_evidence_provider"))
  ) {
    params.delete("evidence_source");
    changed = true;
    resetPaging = true;
  }
  if (params.has("provider") && !parseFindingProvider(params.get("provider"))) {
    params.delete("provider");
    changed = true;
    resetPaging = true;
  }
  if (parseFindingProvider(params.get("provider"))) {
    if (!params.has("source")) {
      params.set("source", "imported");
      changed = true;
      resetPaging = true;
    } else if (params.get("source") !== "imported") {
      params.delete("provider");
      changed = true;
      resetPaging = true;
    }
  }
  if (resetPaging) {
    clearPagination(params);
  }
  const nextSearch = params.toString();
  return changed ? (nextSearch ? `?${nextSearch}` : "") : search;
}

export function readFindingsSearch(
  rawSearch: string,
  mode: FindingsMode = "observations",
) {
  const search = normalizeFindingsSearch(rawSearch, mode);
  const params = new URLSearchParams(search);
  const filters: FindingsFilters = {
    keyword: params.get("q") ?? "",
    statuses: getCsvFilterValues(search, "status"),
    criticalities: getCsvFilterValues(search, "criticality"),
    source: parseFindingSource(params.get("source")),
    provider: parseFindingProvider(params.get("provider")),
    evidenceSource:
      params.get("evidence_source") === "codex_cloud"
        ? "codex_cloud"
        : parseFindingProvider(params.get("published_evidence_provider")),
    discoveredFrom: params.get("start_at"),
    discoveredBefore: params.get("end_at"),
    pathPrefix: mode === "canonical" ? params.get("path_prefix") : null,
    environmentId: mode === "canonical" ? params.get("environment_id") : null,
  };
  const requestedCursor = params.get("cursor");
  const cursor =
    requestedCursor && !/^\d+$/.test(requestedCursor)
      ? requestedCursor
      : undefined;
  const limit = pageSize(search);
  const query = {
    api_version: "v2",
    q: filters.keyword || undefined,
    repo: params.get("repo") || undefined,
    status: params.get("status")!,
    criticality: params.get("criticality") || undefined,
    start_at: filters.discoveredFrom || undefined,
    end_at: filters.discoveredBefore || undefined,
    source: filters.source ?? undefined,
    provider: filters.provider ?? undefined,
    sort: params.get("sort") ?? "sev_desc,date_desc",
    cursor,
    limit,
  } satisfies NonNullable<
    DefenseFactoryRequest<"findings_list">["parameters"]
  >["query"];
  return { search, filters, query };
}

export function updateFindingsSearch(
  search: string,
  changes: Partial<FindingsFilters>,
  mode: FindingsMode = "observations",
) {
  const params = new URLSearchParams(normalizeFindingsSearch(search, mode));
  function setOptional(key: string, value: string | null) {
    if (value) params.set(key, value);
    else params.delete(key);
  }
  if (changes.keyword !== undefined) setOptional("q", changes.keyword);
  if (changes.statuses !== undefined) {
    // An empty status is explicitly All; an absent status means Open.
    params.set("status", changes.statuses.join(","));
  }
  if (changes.criticalities !== undefined) {
    setOptional("criticality", changes.criticalities.join(","));
    params.delete("sev");
  }
  if (changes.source !== undefined) {
    setOptional("source", changes.source);
    if (changes.source !== "imported") params.delete("provider");
  }
  if (changes.evidenceSource !== undefined) {
    const source = changes.evidenceSource;
    setOptional("evidence_source", source === "codex_cloud" ? source : null);
    setOptional(
      "published_evidence_provider",
      source === "codex_cloud" ? null : source,
    );
  }
  if (changes.provider !== undefined) {
    setOptional("provider", changes.provider);
    if (changes.provider) setOptional("source", "imported");
  }
  if (changes.discoveredFrom !== undefined) {
    setOptional("start_at", changes.discoveredFrom);
  }
  if (changes.discoveredBefore !== undefined) {
    setOptional("end_at", changes.discoveredBefore);
  }
  if (changes.pathPrefix !== undefined && mode === "canonical") {
    setOptional("path_prefix", changes.pathPrefix);
  }
  if (changes.environmentId !== undefined && mode === "canonical") {
    setOptional("environment_id", changes.environmentId);
  }
  clearPagination(params);
  const next = params.toString();
  return next ? `?${next}` : "";
}

export function getFindingsStatusView(statuses: readonly string[]) {
  const matches = (expected: readonly string[]) =>
    statuses.length === expected.length &&
    expected.every((status) => statuses.includes(status));
  return statuses.length === 0 ||
    matches([...OPEN_FINDING_STATUSES, ...CLOSED_FINDING_STATUSES])
    ? "all"
    : matches(OPEN_FINDING_STATUSES)
      ? "open"
      : matches(CLOSED_FINDING_STATUSES)
        ? "closed"
        : "custom";
}
