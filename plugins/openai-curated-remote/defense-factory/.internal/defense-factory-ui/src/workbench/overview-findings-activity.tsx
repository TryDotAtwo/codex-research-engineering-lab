import { useId, useState } from "react";
import { FormattedMessage, FormattedNumber, useIntl } from "react-intl";

import type { DefenseFactoryResponse } from "../contract";
import { RefreshError, RequestRetry } from "../ui";
import { OverviewActivityPlot } from "./overview-activity-plot";
import {
  OverviewUnavailable,
  type OverviewRecovery,
} from "./overview-components";
import { OverviewActivitySkeleton } from "./overview-loading";
import { OverviewLoadingTransition } from "./overview-loading-transition";
import Table from "./table";

type DailyActivity =
  DefenseFactoryResponse<"dashboard_activity">["findings"]["daily"];

export function OverviewFindingsActivity({
  daily,
  unavailable,
  fixedActivity,
}: {
  unavailable?: OverviewRecovery;
  daily: DailyActivity;
  fixedActivity?: {
    daily:
      DefenseFactoryResponse<"dashboard_fixed_activity">["daily"] | undefined;
    unavailable?: OverviewRecovery;
  };
}) {
  const intl = useIntl();
  const headingId = useId();
  const [hasRevealedActivity, setHasRevealedActivity] = useState(false);
  const fixedCounts = new Map(
    fixedActivity?.daily?.map((day) => [
      day.date,
      day.by_severity.reduce((total, bucket) => total + bucket.count, 0),
    ]),
  );
  const hasFixedSeries = fixedActivity?.daily !== undefined;
  const emptyMessage =
    !fixedActivity || hasFixedSeries ? (
      <p className="m-0 grid h-full place-items-center px-3 text-center text-sm text-token-text-tertiary">
        <FormattedMessage
          id="codexSecurity.overview.dailyTrend.noActivity"
          defaultMessage="No activity in this period"
          description="Centered message when the Daily trend chart has zero activity in all its series."
        />
      </p>
    ) : null;

  return (
    <section
      aria-labelledby={headingId}
      aria-busy={daily === undefined && !unavailable}
      className="df-overview-chart df-overview-findings-activity"
    >
      <div className="df-overview-findings-activity-header">
        <div className="flex w-full items-center gap-1.5">
          <h3
            id={headingId}
            className="df-overview-findings-activity-heading m-0 flex-1"
          >
            <FormattedMessage
              id="codexSecurity.overview.dailyTrend.title"
              defaultMessage="Daily trend · Critical & High · last 7 days (UTC)"
              description="Heading identifying the severity filter and UTC period of the daily finding trend."
            />
          </h3>
          {unavailable && daily !== undefined ? (
            <RefreshError {...unavailable} />
          ) : null}
          {fixedActivity?.unavailable && hasFixedSeries ? (
            <RefreshError {...fixedActivity.unavailable} />
          ) : null}
        </div>
      </div>
      <div className="df-overview-findings-activity-body">
        <OverviewLoadingTransition
          className="df-overview-loading-transition--activity"
          loading={daily === undefined && !unavailable}
          skeleton={<OverviewActivitySkeleton />}
        >
          {unavailable && daily === undefined ? (
            <div className="df-overview-chart-state">
              <OverviewUnavailable recovery={unavailable} showLabel />
            </div>
          ) : daily === undefined ? null : daily.length === 0 ? (
            <div className="df-overview-activity-plot-frame">
              {[...fixedCounts.values()].every((count) => count === 0)
                ? emptyMessage
                : null}
            </div>
          ) : (
            <OverviewActivityPlot
              daily={daily}
              fixedDaily={fixedActivity?.daily}
              emptyMessage={emptyMessage}
              hasRevealed={hasRevealedActivity}
              onRevealed={setHasRevealedActivity}
            />
          )}
        </OverviewLoadingTransition>
        {daily !== undefined ? (
          <div className="df-overview-findings-activity-legend flex items-center gap-x-4 gap-y-1 text-[11px] leading-4 text-token-text-secondary">
            {hasFixedSeries ? (
              <span className="inline-flex items-center gap-1">
                <span
                  className="h-0.5 w-3 bg-[var(--df-fixed-color)]"
                  aria-hidden
                />
                <FormattedMessage
                  id="codexSecurity.overview.dailyTrend.fixedLegend"
                  defaultMessage="Fixed findings"
                  description="Legend for distinct findings marked fixed on each UTC date, across all severities."
                />
              </span>
            ) : null}
            <span className="inline-flex items-center gap-1">
              <span
                className="w-3 border-t-2 border-dotted border-[var(--df-discovery-color)]"
                aria-hidden
              />
              <FormattedMessage
                id="codexSecurity.overview.dailyTrend.newLegend"
                defaultMessage="New findings"
                description="Legend for the dotted red Critical and High new-findings series."
              />
            </span>
          </div>
        ) : null}
        {fixedActivity && !hasFixedSeries ? (
          <div
            className="mt-1 flex items-center gap-2 text-[11px] text-token-text-secondary"
            role="status"
          >
            {fixedActivity.unavailable ? (
              <>
                <FormattedMessage
                  id="codexSecurity.overview.dailyTrend.fixesUnavailable"
                  defaultMessage="Fixed findings unavailable"
                  description="The recorded-fixes series failed to load; the new-findings series is still usable."
                />
                <RequestRetry {...fixedActivity.unavailable} />
              </>
            ) : (
              <FormattedMessage
                id="codexSecurity.overview.dailyTrend.fixesLoading"
                defaultMessage="Loading fixed findings…"
                description="Loading status for the recorded-fixes series."
              />
            )}
          </div>
        ) : null}
      </div>
      {daily && daily.length > 0 ? (
        <div className="sr-only">
          <Table.Root>
            <caption>
              <FormattedMessage
                id={
                  hasFixedSeries
                    ? "codexSecurity.overview.dailyTrend.withFixes.table"
                    : "codexSecurity.overview.dailyTrend.table"
                }
                defaultMessage={
                  hasFixedSeries
                    ? "Daily new findings and recorded fixes by UTC date"
                    : "New Critical and High findings by UTC creation date"
                }
                description="Accessible daily trend table caption."
              />
            </caption>
            <Table.Header>
              <Table.HeaderCell>
                <FormattedMessage
                  id="codexSecurity.overview.activityTable.date"
                  defaultMessage="Date (UTC)"
                  description="Date column in daily finding activity."
                />
              </Table.HeaderCell>
              <Table.HeaderCell>
                <FormattedMessage
                  id="codexSecurity.overview.dailyTrend.critical"
                  defaultMessage="Critical"
                  description="Critical severity count column."
                />
              </Table.HeaderCell>
              <Table.HeaderCell>
                <FormattedMessage
                  id="codexSecurity.overview.dailyTrend.high"
                  defaultMessage="High"
                  description="High severity count column."
                />
              </Table.HeaderCell>
              <Table.HeaderCell>
                <FormattedMessage
                  id="codexSecurity.overview.activityTable.total"
                  defaultMessage="Total"
                  description="Total column in daily finding activity."
                />
              </Table.HeaderCell>
              {hasFixedSeries ? (
                <Table.HeaderCell>
                  <FormattedMessage
                    id="codexSecurity.overview.dailyTrend.fixedLegend"
                    defaultMessage="Fixed findings"
                    description="Legend for distinct findings marked fixed on each UTC date, across all severities."
                  />
                </Table.HeaderCell>
              ) : null}
            </Table.Header>
            <Table.Body>
              {daily.map((day) => {
                const critical =
                  day.by_severity.find(({ key }) => key === "critical")
                    ?.count ?? 0;
                const high =
                  day.by_severity.find(({ key }) => key === "high")?.count ?? 0;
                return (
                  <Table.Row key={day.date}>
                    <Table.Cell>
                      {intl.formatDate(`${day.date}T00:00:00Z`, {
                        year: "numeric",
                        month: "short",
                        day: "numeric",
                        timeZone: "UTC",
                      })}
                    </Table.Cell>
                    {[critical, high, critical + high].map((count, index) => (
                      <Table.Cell key={index}>
                        <FormattedNumber value={count} />
                      </Table.Cell>
                    ))}
                    {hasFixedSeries ? (
                      <Table.Cell>
                        {fixedCounts.has(day.date) ? (
                          <FormattedNumber value={fixedCounts.get(day.date)!} />
                        ) : (
                          "—"
                        )}
                      </Table.Cell>
                    ) : null}
                  </Table.Row>
                );
              })}
            </Table.Body>
          </Table.Root>
        </div>
      ) : null}
    </section>
  );
}
