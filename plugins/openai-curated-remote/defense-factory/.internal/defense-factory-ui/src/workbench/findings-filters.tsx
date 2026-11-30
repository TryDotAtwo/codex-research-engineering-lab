import { useProposedUI } from "../validation-preview/preview-context";
import { Select } from "@oai/ds/ui/select";
import { useRef, type ReactNode } from "react";
import { useIntl } from "react-intl";

import {
  TableFilterChoice,
  TableFilterMenu,
  TableFilterRadioGroup,
  TableFilterSelectAll,
} from "./table-filter-menu";
import {
  FindingsDiscoveryBounds,
  useFindingsDiscoveryDate,
} from "./findings-discovery-date";
import type { TableFilterSection } from "./table-filter-sheet";
import { findingSortLabels, type FindingsSort } from "./findings-sort";
import { findingFilters } from "./findings-fields";
import {
  getFindingsStatusView,
  type FindingsFilters,
  type FindingsFiltersChange,
} from "./findings-filter-state";
import {
  CLOSED_FINDING_STATUSES,
  OPEN_FINDING_STATUSES,
} from "./findings-utils";
import { CRITICALITY_MESSAGES, STATUS_MESSAGES } from "./messages";
import {
  FINDING_PROVIDERS,
  FINDING_SOURCES,
  type FindingProvider,
  findingSourceLabels,
  type FindingSourceType,
} from "./finding-source-types";
import { scanMessages } from "./scans-messages";
import { scanTypeMessages } from "./scan-types";
import type { FindingCriticality } from "./types";

const CRITICALITY_OPTIONS: FindingCriticality[] = [
  "critical",
  "high",
  "medium",
  "low",
  "informational",
];

const STATUS_OPTIONS = [...OPEN_FINDING_STATUSES, ...CLOSED_FINDING_STATUSES];

const evidenceSourceNames = {
  codex_cloud: "Codex Security",
  wiz: "Wiz",
  snyk: "Snyk Open Source",
  endor: "Endor Labs",
} satisfies Record<NonNullable<FindingsFilters["evidenceSource"]>, string>;

type FilterSection =
  | "view"
  | "source"
  | "severity"
  | "scanType"
  | "status"
  | "discoveryDate";

const findingViewLabel = {
  id: "defenseFactory.findings.view.label",
  defaultMessage: "Finding view",
  description: "Accessible label for the finding status view selector.",
};

type FindingsFilterControlsProps = {
  filters: FindingsFilters;
  onFiltersChange: FindingsFiltersChange;
};

export function FindingsStatusView({
  filters,
  onFiltersChange,
  inMenu = false,
}: FindingsFilterControlsProps & { inMenu?: boolean }) {
  const intl = useIntl();
  const proposed = useProposedUI();
  const statusView =
    proposed &&
    filters.statuses.length === 1 &&
    filters.statuses[0] === "false_positive"
      ? "false_positive"
      : getFindingsStatusView(filters.statuses);
  const views = [
    {
      value: "open",
      label: intl.formatMessage({
        id: "defenseFactory.findings.view.open",
        defaultMessage: "Open findings",
        description:
          "Finding view containing new, triaged, and in-progress findings.",
      }),
    },
    {
      value: "closed",
      label: intl.formatMessage({
        id: "defenseFactory.findings.view.closed",
        defaultMessage: "Closed findings",
        description:
          "Finding view containing fixed, won't-fix, duplicate, and false-positive findings.",
      }),
    },
    {
      value: "all",
      label: intl.formatMessage({
        id: "defenseFactory.findings.view.all",
        defaultMessage: "All findings",
        description: "Finding view containing all finding statuses.",
      }),
    },
  ];
  if (proposed)
    views.splice(1, 0, { value: "false_positive", label: "False positives" });
  const options =
    statusView === "custom"
      ? [
          ...views,
          {
            value: "custom",
            label: intl.formatMessage({
              id: "defenseFactory.findings.view.custom",
              defaultMessage: "Custom statuses",
              description: "Finding view with individually selected statuses.",
            }),
          },
        ]
      : views;
  function changeView(value: string) {
    if (
      value !== "open" &&
      value !== "closed" &&
      value !== "all" &&
      value !== "false_positive"
    )
      return;
    onFiltersChange({
      statuses:
        value === "open"
          ? OPEN_FINDING_STATUSES
          : value === "closed"
            ? CLOSED_FINDING_STATUSES
            : value === "false_positive"
              ? ["false_positive"]
              : [],
    });
  }
  if (inMenu)
    return (
      <TableFilterRadioGroup
        value={statusView}
        onChange={changeView}
        options={options}
        closeOnSelect={false}
      />
    );
  return (
    <Select
      value={statusView}
      aria-label={intl.formatMessage(findingViewLabel)}
      pill={false}
      triggerClassName="df-control df-findings-view"
      options={options}
      onChange={({ value }) => changeView(value)}
    />
  );
}

export function FindingsFilterMenu({
  onClearFilters,
  filters,
  onFiltersChange,
  canonical = false,
  externalFindingsEnabled = false,
  includeStatusView = false,
  sort,
}: FindingsFilterControlsProps & {
  onClearFilters: () => void;
  canonical?: boolean;
  externalFindingsEnabled?: boolean;
  includeStatusView?: boolean;
  sort?: FindingsSort;
}) {
  const intl = useIntl();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const discoveryDate = useFindingsDiscoveryDate(
    filters,
    onFiltersChange,
    triggerRef,
  );
  const showSource =
    canonical || (externalFindingsEnabled && filters.source === "imported");
  const selectedSource = canonical ? filters.evidenceSource : filters.provider;
  const statusCount =
    canonical && getFindingsStatusView(filters.statuses) !== "custom"
      ? 0
      : filters.statuses.length;
  const activeFilterCount =
    filters.criticalities.length +
    statusCount +
    (showSource && selectedSource ? 1 : 0) +
    (filters.source ? 1 : 0) +
    discoveryDate.count;
  const selectedCriticalities = new Set(filters.criticalities);
  const selectedStatuses = new Set(filters.statuses);
  const selectedScanType = filters.source;

  const sections: Array<{
    id: FilterSection;
    label: string;
    count: number;
    valueLabel?: string;
  }> = [
    ...(includeStatusView
      ? [
          {
            id: "view" as const,
            label: intl.formatMessage(findingViewLabel),
            count: 0,
          },
        ]
      : []),
    {
      id: "severity",
      label: intl.formatMessage(
        findingFilters.find((filter) => filter.kind === "severity")!.label,
      ),
      count: selectedCriticalities.size,
    },
    {
      id: "scanType",
      label: intl.formatMessage(scanTypeMessages.label),
      count: selectedScanType ? 1 : 0,
    },
    {
      id: "status",
      label: intl.formatMessage(
        findingFilters.find((filter) => filter.kind === "status")!.label,
      ),
      count: statusCount,
    },
    {
      id: "discoveryDate",
      label: discoveryDate.label,
      count: discoveryDate.count,
      valueLabel: discoveryDate.valueLabel,
    },
  ];

  if (showSource) {
    sections.push({
      id: "source",
      label: intl.formatMessage(scanMessages.source),
      count: selectedSource ? 1 : 0,
    });
  }

  function toggleValue(values: readonly string[], value: string) {
    return values.includes(value)
      ? values.filter((candidate) => candidate !== value)
      : [...values, value];
  }

  function changeScanType(source: FindingSourceType | "all") {
    onFiltersChange(
      { source: source === "all" ? null : source },
      source === "all",
    );
  }

  function toggleAllValues(
    values: readonly string[],
    options: readonly string[],
  ) {
    return options.every((option) => values.includes(option))
      ? values.filter((value) => !options.includes(value))
      : [...new Set([...values, ...options])];
  }

  function sectionChoices(section: FilterSection) {
    if (section === "view")
      return (
        <FindingsStatusView
          filters={filters}
          onFiltersChange={onFiltersChange}
          inMenu
        />
      );
    if (section === "discoveryDate") return discoveryDate.choices;
    if (section === "source") {
      const sources = canonical
        ? (["codex_cloud", ...FINDING_PROVIDERS] as const)
        : FINDING_PROVIDERS;
      return (
        <TableFilterRadioGroup<FindingProvider | "codex_cloud" | "all">
          value={selectedSource ?? "all"}
          options={[
            {
              value: "all",
              label: intl.formatMessage({
                id: "codexSecurity.findings.filters.source.all",
                defaultMessage: "All sources",
                description: "Include findings from every eligible source.",
              }),
            },
            ...sources.map((value) => ({ value, label: evidenceSourceNames[value] })),
          ]}
          onChange={(value) => {
            if (canonical) {
              onFiltersChange(
                { evidenceSource: value === "all" ? null : value },
                value === "all",
              );
            } else if (value !== "codex_cloud") {
              onFiltersChange(
                { provider: value === "all" ? null : value },
                value === "all",
              );
            }
          }}
        />
      );
    }
    return section === "severity" ? (
      <div className="flex flex-col">
        {CRITICALITY_OPTIONS.map((criticality) => (
          <TableFilterChoice
            key={criticality}
            checked={selectedCriticalities.has(criticality)}
            onCheckedChange={() =>
              onFiltersChange(
                {
                  criticalities: toggleValue(
                    filters.criticalities,
                    criticality,
                  ),
                },
                selectedCriticalities.has(criticality),
              )
            }
          >
            {intl.formatMessage(CRITICALITY_MESSAGES[criticality])}
          </TableFilterChoice>
        ))}
        <TableFilterSelectAll
          selectedCount={
            CRITICALITY_OPTIONS.filter((value) =>
              selectedCriticalities.has(value),
            ).length
          }
          optionCount={CRITICALITY_OPTIONS.length}
          onCheckedChange={() =>
            onFiltersChange(
              {
                criticalities: toggleAllValues(
                  filters.criticalities,
                  CRITICALITY_OPTIONS,
                ),
              },
              CRITICALITY_OPTIONS.every((value) =>
                selectedCriticalities.has(value),
              ),
            )
          }
        />
      </div>
    ) : section === "status" ? (
      <div className="flex flex-col">
        {STATUS_OPTIONS.map((status) => (
          <TableFilterChoice
            key={status}
            checked={selectedStatuses.has(status)}
            onCheckedChange={() =>
              onFiltersChange(
                {
                  statuses: toggleValue(filters.statuses, status),
                },
                selectedStatuses.has(status),
              )
            }
          >
            {intl.formatMessage(STATUS_MESSAGES[status])}
          </TableFilterChoice>
        ))}
        <TableFilterSelectAll
          selectedCount={
            STATUS_OPTIONS.filter((value) => selectedStatuses.has(value)).length
          }
          optionCount={STATUS_OPTIONS.length}
          onCheckedChange={() =>
            onFiltersChange(
              {
                statuses: toggleAllValues(filters.statuses, STATUS_OPTIONS),
              },
              STATUS_OPTIONS.every((value) => selectedStatuses.has(value)),
            )
          }
        />
      </div>
    ) : (
      <TableFilterRadioGroup
        value={selectedScanType ?? "all"}
        onChange={(value) => changeScanType(value as FindingSourceType | "all")}
        closeOnSelect={false}
        options={[
          { value: "all", label: intl.formatMessage(scanTypeMessages.all) },
          ...FINDING_SOURCES.filter(
            (source) => source !== "imported" || externalFindingsEnabled,
          ).map((scanType) => ({
            value: scanType,
            label: intl.formatMessage(findingSourceLabels[scanType]),
          })),
        ]}
      />
    );
  }

  const menuSections: TableFilterSection[] = sections.map((section) => ({
    ...section,
    choices: sectionChoices(section.id),
  }));
  if (sort) {
    const orders = ["sev_desc", "sev_asc", "date_desc", "date_asc"] as const;
    menuSections.unshift({
      id: "sort",
      label: intl.formatMessage({
        id: "codexSecurity.workbench.table.sort",
        defaultMessage: "Sort",
        description: "Opens sorting options above a mobile collection of Security cards.",
      }),
      valueLabel: intl.formatMessage(findingSortLabels[sort.order]),
      count: 0,
      choices: (
        <TableFilterRadioGroup
          value={sort.order}
          onChange={sort.select}
          options={orders.map((value) => ({
            value,
            label: intl.formatMessage(findingSortLabels[value]),
          }))}
        />
      ),
    });
  }
  return (
    <>
      <TableFilterMenu
        mobileSheet
        triggerRef={triggerRef}
        onCloseAutoFocus={(event) => {
          if (discoveryDate.open) event.preventDefault();
        }}
        ariaLabel={intl.formatMessage(
          {
            id: "codex.security.workbench.findings.filters.active_aria",
            defaultMessage:
              "Filter findings, {count, plural, one {# active filter} other {# active filters}}",
            description:
              "Accessible label on the Filters button above the Security Findings table. Counts selected severities, scan type, evidence source, custom statuses, and discovery date. The separate status view and repository scope are excluded.",
          },
          { count: activeFilterCount },
        )}
        activeFilterCount={activeFilterCount}
        sections={menuSections}
        onClearFilters={onClearFilters}
      />
      {discoveryDate.dialog}
    </>
  );
}

export function FindingsFilterSummary({
  filters,
  repositories,
  scanId,
}: {
  filters: FindingsFilters;
  repositories: string[];
  scanId?: string;
}) {
  const intl = useIntl();
  const entries: [string, ReactNode][] = [];
  if (repositories.length > 1)
    entries.push([
      intl.formatMessage({
        id: "codexSecurity.overview.repositories.filter.label",
        defaultMessage: "Repositories",
        description: "Label for the Security overview repository scope filter.",
      }),
      intl.formatList(repositories),
    ]);
  const source = filters.evidenceSource ?? filters.provider;
  if (source) {
    entries.push([
      intl.formatMessage(scanMessages.source),
      evidenceSourceNames[source],
    ]);
  }
  for (const field of findingFilters) {
    // Search and the standard status views already name their values in the toolbar.
    let values: string[] = [];
    if (field.kind === "severity")
      values = filters.criticalities.map((value) => {
        const known = CRITICALITY_OPTIONS.find((option) => option === value);
        return known ? intl.formatMessage(CRITICALITY_MESSAGES[known]) : value;
      });
    if (
      field.kind === "status" &&
      getFindingsStatusView(filters.statuses) === "custom"
    )
      values = filters.statuses.map((value) => {
        const known = STATUS_OPTIONS.find((option) => option === value);
        return known ? intl.formatMessage(STATUS_MESSAGES[known]) : value;
      });
    if (field.kind === "scanType" && filters.source)
      values = [intl.formatMessage(findingSourceLabels[filters.source])];
    if (values.length)
      entries.push([intl.formatMessage(field.label), intl.formatList(values)]);
  }
  if (scanId)
    entries.push([
      intl.formatMessage({
        id: "defenseFactory.findings.filters.scan",
        defaultMessage: "Scan",
        description: "Scan restricting the findings list.",
      }),
      scanId,
    ]);
  if (filters.pathPrefix)
    entries.push([
      intl.formatMessage({
        id: "defenseFactory.findings.filters.pathPrefix",
        defaultMessage: "Path prefix",
        description: "Path prefix applied to the findings list.",
      }),
      filters.pathPrefix,
    ]);
  if (filters.environmentId)
    entries.push([
      intl.formatMessage({
        id: "defenseFactory.plugin.cloudEnvironment",
        defaultMessage: "Environment",
        description: "Environment selected for the findings list.",
      }),
      filters.environmentId,
    ]);
  if (filters.discoveredFrom || filters.discoveredBefore)
    entries.push([
      intl.formatMessage({
        id: "codex.security.workbench.findings.discoveryDate.label",
        defaultMessage: "Discovery date",
        description: "Discovery date filter on findings.",
      }),
      <FindingsDiscoveryBounds filters={filters} />,
    ]);
  if (!entries.length) return null;
  return (
    <dl
      aria-label={intl.formatMessage({
        id: "defenseFactory.findings.filters.summary",
        defaultMessage: "Active filters",
        description: "Filter values currently narrowing the findings list.",
      })}
      className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-secondary"
    >
      {entries.map(([label, value]) => (
        <div key={label} className="flex min-w-0 flex-wrap gap-x-2">
          <dt className="font-medium">{label}</dt>
          <dd className="min-w-0 wrap-anywhere">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
