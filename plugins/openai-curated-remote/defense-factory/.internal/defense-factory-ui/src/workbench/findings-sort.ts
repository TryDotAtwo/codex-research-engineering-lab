import { defineMessages } from "react-intl";

import { logFindingFilters } from "../analytics";
import type { FindingSortField } from "./findings-fields";
import { clearPagination } from "./table-pagination";

export const findingSortLabels = defineMessages({
  sev_desc: {
    id: "codexSecurity.findings.sort.highestSeverity",
    defaultMessage: "Highest severity first",
    description: "Sort findings from highest to lowest severity.",
  },
  sev_asc: {
    id: "codexSecurity.findings.sort.lowestSeverity",
    defaultMessage: "Lowest severity first",
    description: "Sort findings from lowest to highest severity.",
  },
  date_desc: {
    id: "codexSecurity.findings.sort.newest",
    defaultMessage: "Newest first",
    description: "Sort findings from newest to oldest detection date.",
  },
  date_asc: {
    id: "codexSecurity.findings.sort.oldest",
    defaultMessage: "Oldest first",
    description: "Sort findings from oldest to newest detection date.",
  },
});

type FindingOrder = keyof typeof findingSortLabels;

export function getFindingsSort(
  search: string,
  onSearchChange: (next: string) => void,
) {
  const primary = new URLSearchParams(search)
    .get("sort")
    ?.split(",")[0]
    ?.trim();
  const field = primary?.startsWith("date") ? "detected" : "severity";
  const direction = primary?.endsWith("_asc") ? "asc" : "desc";
  const order =
    `${field === "severity" ? "sev" : "date"}_${direction}` as const;

  function select(next: FindingOrder) {
    const params = new URLSearchParams(search);
    const secondary = next.startsWith("sev") ? "date_desc" : "sev_desc";
    params.set("sort", `${next},${secondary}`);
    clearPagination(params);
    const nextSearch = params.toString();
    logFindingFilters(search, nextSearch);
    onSearchChange(nextSearch);
  }

  function toggle(nextField: FindingSortField) {
    const nextDirection =
      nextField === field && direction === "desc" ? "asc" : "desc";
    select(`${nextField === "severity" ? "sev" : "date"}_${nextDirection}`);
  }

  return { field, direction, order, select, toggle } as const;
}

export type FindingsSort = ReturnType<typeof getFindingsSort>;
