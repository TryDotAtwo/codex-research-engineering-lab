import { useQuery } from "@tanstack/react-query";
import { Tooltip } from "@oai/ds/ui/tooltip";
import { Info as InfoIcon } from "@oai/ds/icons/info";
import { AppLink } from "./link";
import Table from "./workbench/table";
import { PageTableSortHeaderButton } from "./workbench/sort-header";
import { WorkbenchRadioSelect } from "./workbench/radio-select";
import { useMemo, useState, type ReactNode } from "react";
import {
  defineMessages,
  FormattedMessage,
  useIntl,
  type IntlShape,
} from "react-intl";
import { useLocation, useNavigate } from "react-router";
import { useCloud } from "./app-context";
import { DefenseFactoryRequestError, securityClient } from "./client";
import { useMediaQuery } from "./hooks/use-media-query";
import { useRepositoryScope } from "./use-repository-selection";
import {
  getOverviewDateRange,
  isOverviewDateRangeTooLong,
} from "./overview-dates";
import { RefreshError, RequestError } from "./ui";
import {
  moneyFields,
  usageDays,
  usageRepositoryPath,
  usageSummary,
  type MoneyField,
  type ScanKind,
  type UsageTotal,
  type UsageDay,
  type UsageBucket,
  type UsageActivityBucket,
} from "./usage-data";
import { WorkbenchNavigation } from "./workbench/navigation";
import { WorkbenchPagination } from "./workbench/pagination";
import { OverviewDateControls } from "./workbench/overview-date-controls";
import { WorkbenchRefreshControls } from "./workbench/refresh-controls";
import { WorkbenchState, WorkbenchTableFooter } from "./workbench/layout";
import { workbenchStyles } from "./workbench/styles";
import "./usage.css";

const REPOSITORY_PAGE_SIZE = 50;

const labels = defineMessages({
  recorded_cost_usd: {
    id: "codexSecurity.usage.cost",
    defaultMessage: "Scan cost",
    description: "Recorded cost before credits and exemptions.",
  },
  allowance_applied_usd: {
    id: "codexSecurity.usage.free",
    defaultMessage: "Covered by free credits",
    description: "Historical free scanning credits applied.",
  },
  billable_usd: {
    id: "codexSecurity.usage.billable",
    defaultMessage: "Current bill",
    description:
      "Recorded cost after free credits and exemptions for the selected dates; not an invoice total.",
  },
  exempt_usd: {
    id: "codexSecurity.usage.exempt",
    defaultMessage: "Exempt cost",
    description: "Cost exempt from billing, separate from free credits.",
  },
  scans: {
    id: "codexSecurity.usage.scans",
    defaultMessage: "Scans",
    description:
      "Total directly initiated scans in the personal activity view.",
  },
  repository_scan: {
    id: "codexSecurity.usage.repositoryScans",
    defaultMessage: "Repository scans",
    description: "Repository scan usage filter and count.",
  },
  commit_scan: {
    id: "codexSecurity.usage.commitScans",
    defaultMessage: "Commit scans",
    description: "Commit scan usage filter and count.",
  },
  repository: {
    id: "codexSecurity.usage.repository",
    defaultMessage: "Repository",
    description: "Repository filter and table heading.",
  },
  allScans: {
    id: "codexSecurity.usage.allScans",
    defaultMessage: "All scan types",
    description: "Show repository and commit scan usage.",
  },
  scanType: {
    id: "codexSecurity.usage.scanType",
    defaultMessage: "Scan type",
    description: "Page-wide scan type filter and chart grouping by scan type.",
  },
  breakdown: {
    id: "codexSecurity.usage.groupBy",
    defaultMessage: "Group by",
    description: "Choose how to group the chart without changing page filters.",
  },
  coverage: {
    id: "codexSecurity.usage.coverage",
    defaultMessage: "Credit coverage",
    description:
      "Group chart costs by free credits, current bill, and exemptions.",
  },
  pending: {
    id: "codexSecurity.usage.pending",
    defaultMessage: "Pending",
    description: "Cost has not been recorded; it is not zero.",
  },
});

const metricHelp = defineMessages({
  recorded_cost_usd: {
    id: "codexSecurity.usage.costHelp",
    defaultMessage:
      "Scan cost before free credits and exemptions. Only includes scans with recorded costs.",
    description: "Explanation of scan cost.",
  },
  allowance_applied_usd: {
    id: "codexSecurity.usage.freeHelp",
    defaultMessage: "Scan cost covered by free scanning credits.",
    description: "Explanation of historical free credit coverage.",
  },
  billable_usd: {
    id: "codexSecurity.usage.billableHelp",
    defaultMessage:
      "Recorded scan cost after free credits and exemptions for the selected period.",
    description: "Explanation of the current bill for the selected period.",
  },
  exempt_usd: {
    id: "codexSecurity.usage.exemptHelp",
    defaultMessage:
      "Scan cost excluded from billing. Does not use free credits.",
    description: "Explanation of exempt scan cost.",
  },
});

function useUsageParameters() {
  const repositoryScope = useRepositoryScope("id");
  const intl = useIntl();
  const location = useLocation();
  const navigate = useNavigate();
  const params = new URLSearchParams(location.search);
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const range = getOverviewDateRange(location.search, new Date(), timeZone);
  const tooLong = isOverviewDateRangeTooLong(range);
  const repositories = repositoryScope.values ?? [];
  const rawKind = params.get("scan_type");
  const kind: ScanKind | "" =
    rawKind === "repository_scan" || rawKind === "commit_scan" ? rawKind : "";
  const breakdown = params.get("usage_breakdown");
  const view =
    breakdown === "repository" || breakdown === "coverage" ? breakdown : "all";
  return {
    repositoryScope,
    intl,
    location,
    navigate,
    timeZone,
    range,
    tooLong,
    repositories,
    kind,
    view,
  };
}

// The live adapter retains the existing receipt API. Storybook can reuse the
// presentation with explicit activity fixtures while user attribution is designed.
export function useUsageHistory(enabled = true) {
  const { repositoryScope, range, timeZone, tooLong } = useUsageParameters();
  const cloud = useCloud();
  const query = useQuery({
    queryKey: [
      "usage-history",
      cloud.accountId,
      cloud.identity?.userId,
      range.startDate,
      range.endDate,
      timeZone,
    ],
    queryFn: () =>
      securityClient.request({
        operation: "usage_history",
        parameters: {
          query: {
            start_date: range.startDate,
            end_date: range.endDate,
            time_zone: timeZone,
          },
        },
      }),
    enabled:
      enabled &&
      !tooLong &&
      !repositoryScope.error &&
      !repositoryScope.isPending,
    staleTime: 60_000,
  });
  const accessLost =
    query.error instanceof DefenseFactoryRequestError &&
    [401, 403, 404].includes(query.error.status ?? 0);
  return {
    buckets: accessLost
      ? undefined
      : query.data?.buckets ?? (query.data ? [] : undefined),
    error: query.error,
    isFetching: query.isFetching,
    onRefresh: () => void query.refetch(),
  };
}

export function Usage({ scopeControl }: { scopeControl?: ReactNode } = {}) {
  const history = useUsageHistory();
  return <UsageView {...history} scopeControl={scopeControl} />;
}

export function UsageView({
  buckets,
  error,
  isFetching = false,
  onRefresh,
  measure = "cost",
  scopeControl,
}: {
  buckets?: UsageBucket[] | UsageActivityBucket[];
  error?: unknown;
  isFetching?: boolean;
  onRefresh: () => void;
  measure?: "cost" | "activity";
  scopeControl?: ReactNode;
}) {
  const isPhone = useMediaQuery("(max-width: 639px)");
  const {
    repositoryScope,
    intl,
    location,
    navigate,
    timeZone,
    range,
    tooLong,
    repositories,
    kind,
    view: requestedView,
  } = useUsageParameters();
  const activity = measure === "activity";
  const params = new URLSearchParams(location.search);
  const view = activity && requestedView === "coverage" ? "all" : requestedView;
  const { rows, total, byDate } = useMemo(
    () => usageSummary(buckets ?? [], repositories, kind),
    [buckets, repositories, kind],
  );
  const days = useMemo(
    () => (tooLong ? [] : usageDays(range.startDate, range.endDate, byDate)),
    [range.startDate, range.endDate, byDate, tooLong],
  );
  const fields = moneyFields.filter(
    (field) => !activity && (field !== "exempt_usd" || total.exempt_usd > 0),
  );
  const columns = [
    "repository",
    "repository_scan",
    "commit_scan",
    ...fields,
  ] as const;
  const sortField =
    columns.find((field) => field === params.get("usage_sort")) ??
    (activity ? kind || "repository_scan" : "recorded_cost_usd");
  const sortDirection = params.get("usage_order") === "asc" ? "asc" : "desc";
  const sortedRows = useMemo(
    () =>
      sortField === "recorded_cost_usd" && sortDirection === "desc"
        ? rows
        : [...rows].sort((a, b) => {
            const order =
              sortField === "repository"
                ? a.name.localeCompare(b.name)
                : a.total[sortField] - b.total[sortField];
            return (
              (sortDirection === "asc" ? order : -order) ||
              a.name.localeCompare(b.name) ||
              a.key.localeCompare(b.key)
            );
          }),
    [rows, sortField, sortDirection],
  );
  const requestedPage = Number(params.get("usage_page") ?? 1);
  const pageCount = Math.max(1, Math.ceil(rows.length / REPOSITORY_PAGE_SIZE));
  const page = Math.min(
    pageCount,
    Number.isSafeInteger(requestedPage) && requestedPage > 0
      ? requestedPage
      : 1,
  );
  const visibleRows = sortedRows.slice(
    (page - 1) * REPOSITORY_PAGE_SIZE,
    page * REPOSITORY_PAGE_SIZE,
  );
  function sort(field: (typeof columns)[number]) {
    const direction =
      field === sortField
        ? sortDirection === "asc"
          ? "desc"
          : "asc"
        : field === "repository"
          ? "asc"
          : "desc";
    filter({ usage_sort: field, usage_order: direction });
  }
  function filter(updates: Record<string, string>, resetPage = true) {
    const next = new URLSearchParams(location.search);
    if (resetPage) next.delete("usage_page");
    for (const [key, value] of Object.entries(updates)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    navigate({ search: next.toString() });
  }
  const usageActions = (
    <div className="df-usage-actions">
      {scopeControl}
      <div className="df-usage-filter">
        <WorkbenchRadioSelect
          value={kind || "all"}
          label={intl.formatMessage(labels.scanType)}
          onChange={(value) =>
            filter({
              scan_type: value === "all" ? "" : value,
            })
          }
          options={[
            { value: "all", label: intl.formatMessage(labels.allScans) },
            {
              value: "repository_scan",
              label: intl.formatMessage(labels.repository_scan),
            },
            {
              value: "commit_scan",
              label: intl.formatMessage(labels.commit_scan),
            },
          ]}
        />
      </div>
      <OverviewDateControls
        dateRange={range}
        timeZone={timeZone}
        onChange={(nextRange) =>
          filter({ start: nextRange.startDate, end: nextRange.endDate })
        }
      />
      <WorkbenchRefreshControls
        showRefresh={!tooLong && buckets !== undefined}
        isRefreshing={isFetching}
        onRefresh={onRefresh}
      />
    </div>
  );
  return (
    <div className={`${workbenchStyles.collectionPage} df-usage-page`}>
      <WorkbenchNavigation actions={isPhone ? undefined : usageActions} />
      {isPhone && usageActions}
      <h1 className="sr-only">
        <FormattedMessage
          id="codexSecurity.usage.title"
          defaultMessage="Usage"
          description="Security usage page title."
        />
      </h1>
      {tooLong ? (
        <WorkbenchState>
          <FormattedMessage
            id="codexSecurity.usage.rangeTooLong"
            defaultMessage="Choose a date range of 365 days or less."
            description="Usage date range exceeds the API limit."
          />
        </WorkbenchState>
      ) : repositoryScope.error ? (
        <RequestError retry={() => repositoryScope.refetch()}>
          <FormattedMessage
            id="codexSecurity.usage.repositoryScopeError"
            defaultMessage="The selected repositories couldn’t be loaded. Try again or change the repository selection."
            description="Usage cannot resolve the selected repository URLs; do not show unfiltered usage."
          />
        </RequestError>
      ) : repositoryScope.isPending || (buckets === undefined && !error) ? (
        <WorkbenchState loading />
      ) : buckets === undefined ? (
        <RequestError retry={onRefresh}>
          <FormattedMessage
            id="codexSecurity.usage.error"
            defaultMessage="Usage couldn’t be loaded. Try again or choose a shorter date range."
            description="Usage API failed; retry or reduce range to recover."
          />
        </RequestError>
      ) : (
        <>
          {error ? (
            <RefreshError retry={onRefresh} retrying={isFetching} />
          ) : null}
          {!activity && (total.pending > 0 || total.pendingBilling > 0) ? (
            <div role="status" className="df-usage-notice">
              <InfoIcon className="df-usage-notice-icon" aria-hidden />
              <div>
                <h2>
                  <FormattedMessage
                    id="codexSecurity.usage.updating"
                    defaultMessage="Usage is still updating"
                    description="Heading for recorded costs or billing still pending."
                  />
                </h2>
                {total.pending > 0 ? (
                  <p>
                    <FormattedMessage
                      id="codexSecurity.usage.pendingNotice"
                      defaultMessage="Cost is pending for {count, plural, one {# activity} other {# activities}}. Totals include recorded costs only."
                      description="Missing costs are excluded, never estimated as zero."
                      values={{ count: total.pending }}
                    />
                  </p>
                ) : null}
                {total.pendingBilling > 0 ? (
                  <p>
                    <FormattedMessage
                      id="codexSecurity.usage.billingPending"
                      defaultMessage="Some recorded costs are still being submitted for billing."
                      description="Recorded amount is known but billing acceptance is pending or unconfirmed."
                    />
                  </p>
                ) : null}
              </div>
            </div>
          ) : null}
          <div
            className="df-usage-metrics"
            data-columns={activity ? 3 : fields.length}
          >
            {activity
              ? (["scans", "repository_scan", "commit_scan"] as const).map(
                  (field) => (
                    <section
                      key={field}
                      aria-label={intl.formatMessage(labels[field])}
                    >
                      <h2>{intl.formatMessage(labels[field])}</h2>
                      <strong>
                        {intl.formatNumber(
                          field === "scans"
                            ? total.repository_scan + total.commit_scan
                            : total[field],
                        )}
                      </strong>
                    </section>
                  ),
                )
              : fields.map((field) => (
                  <section
                    key={field}
                    aria-label={intl.formatMessage(labels[field])}
                  >
                    <h2>
                      {intl.formatMessage(labels[field])}
                      <MetricHelp field={field} />
                    </h2>
                    <strong>
                      {formatUsageCost(intl, total, total[field])}
                    </strong>
                  </section>
                ))}
          </div>
          <UsageChart
            days={days}
            repositories={rows}
            view={view}
            fields={fields}
            measure={measure}
            onViewChange={(value) =>
              filter(
                {
                  usage_breakdown:
                    value === "repository" || value === "coverage" ? value : "",
                },
                false,
              )
            }
          />
          <section className="df-usage-table-section">
            <div className={workbenchStyles.table}>
              {rows.length === 0 ? (
                <WorkbenchState
                  variant="table"
                  title={
                    activity ? (
                      <FormattedMessage
                        id="codexSecurity.usage.activityEmpty"
                        defaultMessage="No scans started by you"
                        description="No personal activity for the selected period and filters."
                      />
                    ) : (
                      <FormattedMessage
                        id="codexSecurity.usage.empty"
                        defaultMessage="No recorded usage"
                        description="Empty usage result for the current filters."
                      />
                    )
                  }
                >
                  {activity ? (
                    <FormattedMessage
                      id="codexSecurity.usage.activityEmptyHint"
                      defaultMessage="Try another date range or repository."
                      description="Guidance for an empty personal activity view."
                    />
                  ) : (
                    <FormattedMessage
                      id="codexSecurity.usage.emptyHint"
                      defaultMessage="Try another date range or repository. Recent scans may take time to appear."
                      description="Explains that empty records do not prove zero scan activity."
                    />
                  )}
                </WorkbenchState>
              ) : (
                <Table.Root className="df-usage-table-scroll tabular-nums whitespace-nowrap">
                  <caption className="sr-only">
                    <FormattedMessage
                      id="codexSecurity.usage.byRepository"
                      defaultMessage="Usage by repository"
                      description="Accessible name for the repository usage table."
                    />
                  </caption>
                  <Table.Header>
                    {columns.map((field) => (
                      <Table.HeaderCell
                        textAlign={field === "repository" ? "left" : "right"}
                        key={field}
                        ariaSort={
                          field === sortField
                            ? sortDirection === "asc"
                              ? "ascending"
                              : "descending"
                            : "none"
                        }
                      >
                        <span className="df-usage-column-label">
                          <PageTableSortHeaderButton
                            active={field === sortField}
                            direction={sortDirection}
                            onClick={() => sort(field)}
                          >
                            {intl.formatMessage(labels[field])}
                          </PageTableSortHeaderButton>
                          {field !== "repository" &&
                          field !== "repository_scan" &&
                          field !== "commit_scan" ? (
                            <MetricHelp field={field} />
                          ) : null}
                        </span>
                      </Table.HeaderCell>
                    ))}
                  </Table.Header>
                  <Table.Body>
                    {visibleRows.map(({ key, name, total: row }) => (
                      <Table.Row key={key} className={workbenchStyles.tableRow}>
                        <Table.Cell>
                          <AppLink
                            to={usageRepositoryPath(key)}
                            className={workbenchStyles.tableLink}
                          >
                            {name}
                          </AppLink>
                        </Table.Cell>
                        <Table.Cell textAlign="right">
                          {intl.formatNumber(row.repository_scan)}
                        </Table.Cell>
                        <Table.Cell textAlign="right">
                          {intl.formatNumber(row.commit_scan)}
                        </Table.Cell>
                        {fields.map((field) => (
                          <Table.Cell textAlign="right" key={field}>
                            {formatUsageCost(intl, row, row[field])}
                            {row.pending > 0 && row.recorded > 0 ? "*" : ""}
                          </Table.Cell>
                        ))}
                      </Table.Row>
                    ))}
                  </Table.Body>
                </Table.Root>
              )}
              <WorkbenchTableFooter
                summary={
                  <FormattedMessage
                    id="codexSecurity.usage.repositoryPage"
                    defaultMessage="{start}–{end} of {count} repositories"
                    description="Repository usage table page range; summary totals include every matching repository."
                    values={{
                      start: rows.length
                        ? (page - 1) * REPOSITORY_PAGE_SIZE + 1
                        : 0,
                      end: Math.min(page * REPOSITORY_PAGE_SIZE, rows.length),
                      count: rows.length,
                    }}
                  />
                }
              >
                <WorkbenchPagination
                  busy={false}
                  canGoPrevious={page > 1}
                  canGoNext={page < pageCount}
                  previousLabel={intl.formatMessage({
                    id: "codexSecurity.usage.previousPage",
                    defaultMessage: "Previous repositories",
                    description: "Previous page of repository usage.",
                  })}
                  nextLabel={intl.formatMessage({
                    id: "codexSecurity.usage.nextPage",
                    defaultMessage: "Next repositories",
                    description: "Next page of repository usage.",
                  })}
                  onPrevious={() => filter({ usage_page: String(page - 1) })}
                  onNext={() => filter({ usage_page: String(page + 1) })}
                />
              </WorkbenchTableFooter>
            </div>
          </section>
        </>
      )}
    </div>
  );
}

function formatUsageCost(
  intl: IntlShape,
  total: UsageTotal,
  value = total.recorded_cost_usd,
) {
  return total.pending > 0 && total.recorded === 0
    ? intl.formatMessage(labels.pending)
    : intl.formatNumber(value, { style: "currency", currency: "USD" });
}

function MetricHelp({ field }: { field: MoneyField }) {
  const intl = useIntl();
  return (
    <Tooltip content={intl.formatMessage(metricHelp[field])}>
      <button
        type="button"
        className="interactive-button inline-flex rounded-sm"
        aria-label={intl.formatMessage(
          {
            id: "codexSecurity.usage.metricHelp",
            defaultMessage: "About {metric}",
            description: "Accessible label for usage metric explanation.",
          },
          { metric: intl.formatMessage(labels[field]) },
        )}
      >
        <InfoIcon className="icon-sm" aria-hidden />
      </button>
    </Tooltip>
  );
}

function usageChartMaximum(value: number) {
  const magnitude = 10 ** Math.floor(Math.log10(Math.max(1, value)));
  const scaled = value / magnitude;
  const step = scaled <= 1 ? 1 : scaled <= 2 ? 2 : scaled <= 5 ? 5 : 10;
  return step * magnitude;
}

function UsageChart({
  days,
  repositories,
  view,
  fields,
  onViewChange,
  measure,
}: {
  days: ReturnType<typeof usageDays>;
  repositories: ReturnType<typeof usageSummary>["rows"];
  view: string;
  fields: MoneyField[];
  measure: "cost" | "activity";
  onViewChange: (value: string) => void;
}) {
  const intl = useIntl();
  const [focused, setFocused] = useState<number | null>(null);
  const index = focused == null ? null : Math.min(focused, days.length - 1);
  const selected = index == null ? null : days[index];
  const activity = measure === "activity";
  const dailyValue = (day: UsageDay) =>
    activity ? day.repository_scan + day.commit_scan : day.recorded_cost_usd;
  const format = (value: number) =>
    activity
      ? intl.formatNumber(value, { maximumFractionDigits: 0 })
      : intl.formatNumber(value, { style: "currency", currency: "USD" });
  const formatDay = (day: UsageDay, value = dailyValue(day)) =>
    activity ? format(value) : formatUsageCost(intl, day, value);
  const date = (value: string) =>
    intl.formatDate(`${value}T00:00:00Z`, {
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    });
  const max = usageChartMaximum(Math.max(...days.map(dailyValue), 1));
  const axisValues = activity
    ? [...new Set([max, Math.floor(max / 2), 0])]
    : [max, max / 2, 0];
  const dateTickCount = Math.min(7, days.length);
  const dateTicks = new Set(
    Array.from({ length: dateTickCount }, (_, i) =>
      dateTickCount === 1
        ? 0
        : Math.round((i * (days.length - 1)) / (dateTickCount - 1)),
    ),
  );
  const rankedRepositories = activity
    ? [...repositories].sort(
        (a, b) =>
          b.total.repository_scan +
            b.total.commit_scan -
            (a.total.repository_scan + a.total.commit_scan) ||
          a.name.localeCompare(b.name),
      )
    : repositories;
  const topRepositories = rankedRepositories.slice(0, 5);
  const repositoryValue = (day: UsageDay, key: string) =>
    (activity ? day.repositoryScans : day.repositoryCosts).get(key) ?? 0;
  const segments: Array<{
    label: string;
    color: string;
    value: (day: UsageDay) => number;
  }> =
    view === "repository"
      ? topRepositories.map(({ key, name }, i) => ({
          label: name,
          color: `repo-${i}`,
          value: (day: UsageDay) => repositoryValue(day, key),
        }))
      : view === "coverage"
        ? fields
            .filter((field) => field !== "recorded_cost_usd")
            .map((field) => ({
              label: intl.formatMessage(labels[field]),
              color: field,
              value: (day: UsageDay) => day[field],
            }))
        : (["repository", "commit"] as const).map((kind) => ({
            label: intl.formatMessage(labels[`${kind}_scan`]),
            color: kind,
            value: (day: UsageDay) =>
              activity ? day[`${kind}_scan`] : day[`${kind}_cost`],
          }));
  if (view === "repository" && repositories.length > topRepositories.length) {
    segments.push({
      label: intl.formatMessage({
        id: "codexSecurity.usage.otherRepositories",
        defaultMessage: "Other repositories",
        description:
          "Combined cost outside the five highest-cost repositories.",
      }),
      color: "other",
      value: (day) =>
        Math.max(
          0,
          dailyValue(day) -
            topRepositories.reduce(
              (sum, { key }) => sum + repositoryValue(day, key),
              0,
            ),
        ),
    });
  }
  const detail = selected ? (
    <div>
      <div className="df-usage-tooltip-total">
        <strong>{date(selected.date)}</strong>
        <strong>{formatDay(selected)}</strong>
      </div>
      <dl>
        {segments.map((segment) => (
          <div key={segment.color}>
            <dt>
              <i data-color={segment.color} aria-hidden="true" />
              {segment.label}
            </dt>
            <dd>{formatDay(selected, segment.value(selected))}</dd>
          </div>
        ))}
      </dl>
    </div>
  ) : null;
  return (
    <section className="df-usage-chart">
      <div className="df-usage-chart-heading">
        <h2>
          {activity ? (
            <FormattedMessage
              id="codexSecurity.usage.activityOverTime"
              defaultMessage="Scans over time"
              description="Daily personal scan activity chart heading."
            />
          ) : (
            <FormattedMessage
              id="codexSecurity.usage.overTime"
              defaultMessage="Scan cost over time"
              description="Daily recorded cost chart heading."
            />
          )}
        </h2>
        <div className="df-usage-filter">
          <span>{intl.formatMessage(labels.breakdown)}</span>
          <WorkbenchRadioSelect
            value={view}
            label={intl.formatMessage(labels.breakdown)}
            onChange={onViewChange}
            options={[
              {
                value: "all",
                label: intl.formatMessage(labels.scanType),
              },
              {
                value: "repository",
                label: intl.formatMessage({
                  id: "codexSecurity.usage.groupByRepository",
                  defaultMessage: "By repository",
                  description: "Show all scan costs grouped by repository.",
                }),
              },
              ...(!activity
                ? [
                    {
                      value: "coverage",
                      label: intl.formatMessage(labels.coverage),
                    },
                  ]
                : []),
            ]}
          />
        </div>
      </div>
      <div role="status" className="sr-only">
        {detail}
      </div>
      <div className="df-usage-plot">
        <div
          className="df-usage-axis"
          aria-hidden="true"
          style={{
            minWidth: `${Math.max(...axisValues.map((value) => format(value).length))}ch`,
          }}
        >
          {axisValues.map((value, i) => (
            <span key={i} style={{ top: `${(1 - value / max) * 100}%` }}>
              {format(value)}
            </span>
          ))}
        </div>
        <div
          className="df-usage-chart-scroll"
          tabIndex={0}
          role="group"
          aria-label={intl.formatMessage(
            activity
              ? {
                  id: "codexSecurity.usage.activityChartKeyboard",
                  defaultMessage:
                    "Daily scans. Use left and right arrow keys to inspect a day.",
                  description:
                    "Keyboard help and accessible name for the personal activity chart.",
                }
              : {
                  id: "codexSecurity.usage.chartKeyboard",
                  defaultMessage:
                    "Daily scan costs. Use left and right arrow keys to inspect a day.",
                  description:
                    "Keyboard help and accessible name for the cost chart.",
                },
          )}
          onFocus={() => {
            if (focused == null) setFocused(days.length - 1);
          }}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget))
              setFocused(null);
          }}
          onPointerLeave={() => setFocused(null)}
          onKeyDown={(event) => {
            const current = index ?? days.length - 1;
            if (event.key === "ArrowLeft") setFocused(Math.max(0, current - 1));
            else if (event.key === "ArrowRight")
              setFocused(Math.min(days.length - 1, current + 1));
            else if (event.key === "Home") setFocused(0);
            else if (event.key === "End") setFocused(days.length - 1);
            else if (event.key === "Escape") setFocused(null);
            else return;
            event.preventDefault();
          }}
        >
          <div
            className="df-usage-bars"
            style={{
              minWidth: Math.max(440, days.length * 3),
              gap: days.length > 60 ? 1 : 6,
            }}
          >
            {days.map((day, i) => {
              const bar = (
                <button
                  type="button"
                  tabIndex={-1}
                  data-selected={index === i}
                  onPointerEnter={() => setFocused(i)}
                  onClick={() => setFocused(i)}
                  aria-label={`${date(day.date)}: ${formatDay(day)}`}
                >
                  {segments.map((segment) => (
                    <span
                      key={segment.color}
                      data-color={segment.color}
                      style={{ height: `${(segment.value(day) / max) * 100}%` }}
                    />
                  ))}
                  {day.pending > 0 ? (
                    <span className="df-usage-pending-mark" />
                  ) : null}
                </button>
              );
              return (
                <div className="df-usage-day" key={day.date}>
                  {index === i ? (
                    <Tooltip.Root
                      open
                      onOpenChange={(open) => {
                        if (!open) setFocused(null);
                      }}
                    >
                      <Tooltip.Trigger asChild>{bar}</Tooltip.Trigger>
                      <Tooltip.Content className="df-usage-chart-tooltip">
                        {detail}
                      </Tooltip.Content>
                    </Tooltip.Root>
                  ) : (
                    bar
                  )}
                  <span className="df-usage-date" aria-hidden="true">
                    {dateTicks.has(i) ? date(day.date) : "\u00a0"}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <div className="df-usage-legend">
        {segments.map((segment) => (
          <span key={segment.color}>
            <i data-color={segment.color} />
            {segment.label}
          </span>
        ))}
      </div>
    </section>
  );
}
