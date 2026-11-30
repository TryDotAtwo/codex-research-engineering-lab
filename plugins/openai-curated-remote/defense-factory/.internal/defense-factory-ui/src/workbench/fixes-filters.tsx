import { defineMessages, useIntl } from "react-intl";

import type { DefenseFactoryResponse } from "../contract";
import { CRITICALITY_MESSAGES } from "./messages";
import {
  type FixStatusFilter,
  fixStatusMessages,
  matchesFixStatuses,
  proposedFixStatuses,
} from "./suggested-fix";
import {
  TableFilterChoice,
  TableFilterMenu,
  TableFilterRadioGroup,
  TableFilterSelectAll,
} from "./table-filter-menu";

const messages = defineMessages({
  sort: {
    id: "codex.security.fixes.sort.label",
    defaultMessage: "Sort",
    description: "Sort order for the complete Fixes collection.",
  },
  defaultSort: {
    id: "codex.security.fixes.sort.default",
    defaultMessage: "Default (severity)",
    description: "Default Fixes order, by severity and then newest finding.",
  },
  newestFirst: {
    id: "codex.security.fixes.sort.newest",
    defaultMessage: "Newest first",
    description: "Show the most recently created fixes first.",
  },
  oldestFirst: {
    id: "codex.security.fixes.sort.oldest",
    defaultMessage: "Oldest first",
    description: "Show the earliest created fixes first.",
  },
  status: {
    id: "codex.security.fixes.column.status",
    defaultMessage: "Status",
    description: "Current stage or outcome of the latest fix.",
  },
  severity: {
    id: "codex.security.fixes.filters.severity",
    defaultMessage: "Severity",
    description: "Filter fixes by the severity of their finding.",
  },
  allSeverities: {
    id: "codex.security.fixes.filters.allSeverities",
    defaultMessage: "All severities",
    description: "Show fixes for findings of any severity.",
  },
});

const statusOptions = Object.keys(
  fixStatusMessages,
) as (keyof typeof fixStatusMessages)[];
const severities = [
  "critical",
  "high",
  "medium",
  "low",
  "informational",
] as const;

type FixSeverityFilter = "all" | (typeof severities)[number];
export type FixesSortOrder = "sev_desc" | "date_desc" | "date_asc";
const sortMessages = {
  sev_desc: messages.defaultSort,
  date_desc: messages.newestFirst,
  date_asc: messages.oldestFirst,
};

export function getFixesSort(search: URLSearchParams): FixesSortOrder {
  const sort = search.get("fix_sort");
  return sort === "date_desc" || sort === "date_asc" ? sort : "sev_desc";
}

export type FixesFilters = {
  statuses: FixStatusFilter[];
  severity: FixSeverityFilter;
  query: string;
};
type Fix = DefenseFactoryResponse<"patches_list">["items"][number];

export function getFixesFilters(search: URLSearchParams): FixesFilters {
  const rawStatus = search.get("fix_status");
  // Older Findings links used one value for these two statuses.
  const selected: readonly string[] =
    rawStatus === "reviewable"
      ? proposedFixStatuses
      : rawStatus?.split(",").map((value) => value.trim()) ?? [];
  const statuses: FixStatusFilter[] = statusOptions.filter((status) =>
    selected.includes(status),
  );
  // A saved merged-only link has no matches. Dropping the filter would show all fixes.
  if (!statuses.length && selected.includes("pr_merged"))
    statuses.push("pr_merged");
  return {
    statuses,
    severity:
      severities.find((value) => value === search.get("fix_severity")) ?? "all",
    query: search.get("fix_q") ?? "",
  };
}

export function matchesFixesFilters(fix: Fix, filters: FixesFilters) {
  if (filters.statuses.length && !matchesFixStatuses(fix, filters.statuses)) {
    return false;
  }
  if (filters.severity !== "all" && fix.severity !== filters.severity)
    return false;
  const query = filters.query.trim().toLocaleLowerCase();
  return (
    !query ||
    [fix.finding_title, fix.summary, fix.repo_full_name, fix.repo_id].some(
      (value) => value?.toLocaleLowerCase().includes(query),
    )
  );
}

export function hasFixesFilters(filters: FixesFilters) {
  return (
    filters.statuses.length > 0 ||
    filters.severity !== "all" ||
    filters.query.trim().length > 0
  );
}

export function FixesFilterMenu({
  filters,
  onStatusChange,
  onSeverityChange,
  onClearFilters,
  sort,
}: {
  filters: FixesFilters;
  onStatusChange: (values: FixStatusFilter[]) => void;
  onSeverityChange: (value: FixSeverityFilter) => void;
  onClearFilters: () => void;
  sort?: {
    order: FixesSortOrder;
    select: (order: FixesSortOrder) => void;
  };
}) {
  const intl = useIntl();
  const selectedStatuses = statusOptions.filter((status) =>
    filters.statuses.includes(status),
  );
  const activeFilterCount =
    filters.statuses.length + Number(filters.severity !== "all");
  return (
    <TableFilterMenu
      mobileSheet
      ariaLabel={intl.formatMessage(
        {
          id: "codex.security.fixes.filters.label",
          defaultMessage:
            "Filter fixes{count, plural, =0 {} other {, # active}}",
          description: "Accessible name for the Fixes filter menu.",
        },
        { count: activeFilterCount },
      )}
      activeFilterCount={activeFilterCount}
      sections={[
        ...(sort
          ? [
              {
                id: "sort",
                label: intl.formatMessage(messages.sort),
                valueLabel: intl.formatMessage(sortMessages[sort.order]),
                count: 0,
                choices: (
                  <TableFilterRadioGroup
                    ariaLabel={intl.formatMessage(messages.sort)}
                    value={sort.order}
                    onChange={sort.select}
                    closeOnSelect
                    closeSheetOnSelect
                    options={(
                      ["sev_desc", "date_desc", "date_asc"] as const
                    ).map((value) => ({
                      value,
                      label: intl.formatMessage(sortMessages[value]),
                    }))}
                  />
                ),
              },
            ]
          : []),
        {
          id: "status",
          label: intl.formatMessage(messages.status),
          count: filters.statuses.length,
          choices: (
            <div className="flex flex-col">
              {statusOptions.map((status) => (
                <TableFilterChoice
                  key={status}
                  checked={selectedStatuses.includes(status)}
                  onCheckedChange={(checked) =>
                    onStatusChange(
                      checked
                        ? [...selectedStatuses, status]
                        : selectedStatuses.filter((value) => value !== status),
                    )
                  }
                >
                  {intl.formatMessage(fixStatusMessages[status])}
                </TableFilterChoice>
              ))}
              <TableFilterSelectAll
                selectedCount={selectedStatuses.length}
                optionCount={statusOptions.length}
                onCheckedChange={(checked) =>
                  onStatusChange(checked ? statusOptions : [])
                }
              />
            </div>
          ),
        },
        {
          id: "severity",
          label: intl.formatMessage(messages.severity),
          count: Number(filters.severity !== "all"),
          choices: (
            <TableFilterRadioGroup
              ariaLabel={intl.formatMessage(messages.severity)}
              value={filters.severity}
              onChange={onSeverityChange}
              closeOnSelect={false}
              options={[
                {
                  value: "all" as const,
                  label: intl.formatMessage(messages.allSeverities),
                },
                ...severities.map((value) => ({
                  value,
                  label: intl.formatMessage(CRITICALITY_MESSAGES[value]),
                })),
              ]}
            />
          ),
        },
      ]}
      onClearFilters={onClearFilters}
    />
  );
}
