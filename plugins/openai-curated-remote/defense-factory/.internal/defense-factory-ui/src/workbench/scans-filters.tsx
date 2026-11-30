import { useIntl } from "react-intl";

import { useMediaQuery } from "../hooks/use-media-query";
import { TableFilterMenu, TableFilterRadioGroup } from "./table-filter-menu";
import type { TableFilterSection } from "./table-filter-sheet";
import {
  scanScopeLabels,
  scanTypeLabels,
  scanTypeMessages,
  SCAN_TYPES,
} from "./scan-types";
import { scanMessages as messages } from "./scans-messages";
import type {
  ScanSortField,
  ScanStatusFilter,
  ScanTypeFilter,
} from "./scans-model";

const STATUS_OPTIONS: Array<{
  value: ScanStatusFilter;
  message: (typeof messages)[
    | "allStatuses"
    | "active"
    | "completed"
    | "failed"
    | "canceled"
    | "timedOut"];
}> = [
  { value: "all", message: messages.allStatuses },
  { value: "active", message: messages.active },
  { value: "finished", message: messages.completed },
  { value: "failed", message: messages.failed },
  { value: "canceled", message: messages.canceled },
  { value: "timeout", message: messages.timedOut },
];

type FilterSection = "scanType" | "status";

const SORT_OPTIONS = [
  { value: "started_desc", field: "started", descending: true },
  { value: "started_asc", field: "started", descending: false },
  { value: "source_asc", field: "source", descending: false },
  { value: "source_desc", field: "source", descending: true },
] as const;

export function ScansFilterMenu({
  scanType,
  status,
  sort,
  onSort,
  onScanTypeChange,
  onStatusChange,
  onClearFilters,
}: {
  scanType: ScanTypeFilter;
  status: ScanStatusFilter;
  sort: { field: ScanSortField; descending: boolean };
  onSort: (field: ScanSortField, descending: boolean) => void;
  onScanTypeChange: (value: ScanTypeFilter) => void;
  onStatusChange: (value: ScanStatusFilter) => void;
  onClearFilters: () => void;
}) {
  const intl = useIntl();
  const isPhone = useMediaQuery("(max-width: 639px)");
  const sections: Array<{
    id: FilterSection;
    label: string;
    count: number;
  }> = [
    {
      id: "scanType",
      label: intl.formatMessage(scanTypeMessages.label),
      count: Number(scanType !== "all"),
    },
    {
      id: "status",
      label: intl.formatMessage(messages.statusFilter),
      count: Number(status !== "all"),
    },
  ];
  const activeFilterCount = sections.reduce(
    (count, section) => count + section.count,
    0,
  );
  function sectionChoices(section: FilterSection) {
    return section === "scanType" ? (
      <TableFilterRadioGroup<ScanTypeFilter>
        ariaLabel={intl.formatMessage(scanTypeMessages.label)}
        value={scanType}
        onChange={onScanTypeChange}
        options={[
          { value: "all", label: intl.formatMessage(scanTypeMessages.all) },
          ...SCAN_TYPES.map((value) => ({
            value,
            label: intl.formatMessage(
              value === "commit_scan"
                ? scanScopeLabels.commit_scan
                : scanTypeLabels[value],
            ),
          })),
        ]}
      />
    ) : (
      <TableFilterRadioGroup
        ariaLabel={intl.formatMessage(messages.statusFilter)}
        value={status}
        onChange={onStatusChange}
        options={STATUS_OPTIONS.map((option) => ({
          value: option.value,
          label: intl.formatMessage(option.message),
        }))}
      />
    );
  }

  const menuSections: TableFilterSection[] = sections.map((section) => ({
    ...section,
    choices: sectionChoices(section.id),
  }));
  if (isPhone) {
    const options = SORT_OPTIONS.map((option) => ({
      value: option.value,
      label: intl.formatMessage(messages.sortOrder, {
        field: intl.formatMessage(
          option.field === "started" ? messages.started : messages.scan,
        ),
        direction: option.descending ? "desc" : "asc",
      }),
    }));
    const order = `${sort.field}_${sort.descending ? "desc" : "asc"}` as const;
    menuSections.unshift({
      id: "sort",
      label: intl.formatMessage({
        id: "codexSecurity.workbench.table.sort",
        defaultMessage: "Sort",
        description:
          "Opens sorting options above a mobile collection of Security cards.",
      }),
      count: 0,
      valueLabel: options.find((option) => option.value === order)?.label,
      choices: (
        <TableFilterRadioGroup
          value={order}
          options={options}
          onChange={(value) => {
            const option = SORT_OPTIONS.find(
              (option) => option.value === value,
            );
            if (option) onSort(option.field, option.descending);
          }}
        />
      ),
    });
  }

  return (
    <TableFilterMenu
      mobileSheet
      ariaLabel={
        activeFilterCount > 0
          ? intl.formatMessage(messages.activeFiltersLabel, {
              count: activeFilterCount,
            })
          : intl.formatMessage(messages.filterScans)
      }
      activeFilterCount={activeFilterCount}
      sections={menuSections}
      onClearFilters={onClearFilters}
    />
  );
}
