import { useId } from "react";
import { FormattedMessage, FormattedNumber, useIntl } from "react-intl";

import { WorkbenchIcon } from "./icons";
import { OPEN_FINDING_STATUSES } from "./findings-utils";
import { AppLink } from "../link";
import type { OpenFindingsSummary } from "./findings-summary";
import { RefreshError } from "../ui";
import { overviewSeverityMessages } from "./overview-breakdown-data";
import {
  OverviewUnavailable,
  type OverviewRecovery,
} from "./overview-components";
import { OverviewSeveritySkeleton } from "./overview-loading";
import { OverviewLoadingTransition } from "./overview-loading-transition";

export function OverviewSeverityChart({
  findings,
  canonical = false,
  repositories,
  unavailable,
}: {
  canonical?: boolean;
  unavailable?: OverviewRecovery;
  findings: OpenFindingsSummary | undefined;
  repositories: string[];
}) {
  const intl = useIntl();
  const headingId = useId();
  const counts = new Map(
    findings?.by_severity.map(({ key, count }) => [key, count]),
  );
  const severities = (["critical", "high", "medium"] as const).map((key) => ({
    key,
    label: intl.formatMessage(overviewSeverityMessages[key]),
    count: counts.get(key) ?? 0,
  }));
  const maximum = Math.max(0, ...severities.map(({ count }) => count));
  const displayedTotal = severities.reduce(
    (total, { count }) => total + count,
    0,
  );
  const isEmpty = findings?.open_total === 0;
  const title = (
    <span className="df-overview-severity-title">
      {findings !== undefined ? (
        <>
          <span
            className={`df-overview-severity-total ${isEmpty ? "text-token-text-tertiary" : ""}`}
          >
            <FormattedNumber value={findings.open_total} />
          </span>{" "}
        </>
      ) : null}
      <FormattedMessage
        id="codexSecurity.overview.openFindingsChart.title"
        defaultMessage="Open findings"
        description="Heading and link for the current open findings chart; the preceding number includes every severity."
      />
    </span>
  );
  const subtotal =
    displayedTotal === 0 ? (
      <span className="text-token-text-tertiary">
        <FormattedNumber value={displayedTotal} />
      </span>
    ) : (
      intl.formatNumber(displayedTotal)
    );

  const params = new URLSearchParams({
    status: OPEN_FINDING_STATUSES.join(","),
  });
  if (repositories.length)
    params.set(canonical ? "repo_id" : "repo", repositories.join(","));

  return (
    <section
      className="df-overview-severity-chart"
      aria-labelledby={headingId}
      aria-busy={findings === undefined && !unavailable}
    >
      <div className="df-overview-severity-header">
        <div className="w-full">
          <div className="flex w-full items-center gap-1.5">
            <h3
              id={headingId}
              className="df-overview-severity-heading m-0 flex-1 font-medium text-token-text-primary"
            >
              {isEmpty ? (
                title
              ) : (
                <AppLink
                  to={`/findings?${params}`}
                  className="flex items-center justify-between gap-3 hover:underline"
                >
                  {title}
                  <span className="inline-flex">
                    <WorkbenchIcon name="forward" />
                  </span>
                </AppLink>
              )}
            </h3>
            {unavailable && findings !== undefined ? (
              <RefreshError {...unavailable} />
            ) : null}
          </div>
          {findings !== undefined ? (
            <>
              <p className="df-overview-severity-subtitle m-0 text-token-text-secondary">
                <FormattedMessage
                  id="codexSecurity.overview.openFindingsChart.mediumOrHigher"
                  defaultMessage="{count} Medium or higher"
                  description="Subtotal of open Critical, High and Medium findings shown in the severity chart. The open-findings heading includes every severity."
                  values={{ count: subtotal }}
                />
              </p>
              <p className="df-overview-severity-subtitle-compact m-0 text-token-text-secondary">
                <FormattedMessage
                  id="codexSecurity.overview.openFindingsChart.mediumOrHigherCompact"
                  defaultMessage="{count} Medium or higher · Low/Info not shown"
                  description="Compact chart subtitle. The count includes only Critical, High and Medium findings shown in the chart. Low and Informational findings are included in the open-findings total but are not plotted."
                  values={{ count: subtotal }}
                />
              </p>
            </>
          ) : null}
        </div>
      </div>
      <div className="df-overview-severity-body">
        <OverviewLoadingTransition
          className="df-overview-loading-transition--severity"
          loading={findings === undefined && !unavailable}
          skeleton={<OverviewSeveritySkeleton />}
        >
          <div className="df-overview-severity-content">
            {unavailable && findings === undefined ? (
              <div className="df-overview-chart-state">
                <OverviewUnavailable recovery={unavailable} showLabel />
              </div>
            ) : findings === undefined ? null : (
              <>
                <div className="df-overview-severity-strip" aria-hidden="true">
                  {severities
                    .filter(({ count }) => count > 0)
                    .map(({ key, count }) => (
                      <div
                        key={key}
                        className={`df-chart-severity-${key}`}
                        style={{ width: `${(count / displayedTotal) * 100}%` }}
                      />
                    ))}
                </div>
                <ul className="df-overview-severity-list m-0 list-none p-0">
                  {severities.map(({ key, label, count }) => {
                    const countColor =
                      count === 0
                        ? "text-token-text-tertiary"
                        : "text-token-text-secondary";
                    const params = new URLSearchParams({
                      sev: key,
                      status: OPEN_FINDING_STATUSES.join(","),
                    });
                    if (repositories.length > 0) {
                      params.set(
                        canonical ? "repo_id" : "repo",
                        repositories.join(","),
                      );
                    }
                    return (
                      <li key={key} className="df-overview-severity-item">
                        <AppLink
                          to={`/findings?${params}`}
                          aria-labelledby={`${headingId}-${key}`}
                          className="df-overview-severity-row rounded-[2px] font-normal focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-[var(--color-ring)]"
                        >
                          <span
                            className={`df-overview-severity-swatch df-chart-severity-${key}`}
                            aria-hidden="true"
                          />
                          <span
                            className={`df-overview-severity-count-compact tabular-nums ${countColor}`}
                          >
                            <FormattedNumber value={count} />
                          </span>
                          <span
                            id={`${headingId}-${key}`}
                            className="df-overview-severity-label text-token-text-primary [overflow-wrap:anywhere]"
                          >
                            {label}
                          </span>
                          <div className="df-overview-severity-bar" aria-hidden>
                            {count > 0 ? (
                              <div
                                className={`df-chart-severity-${key} h-full`}
                                style={{ width: `${(count / maximum) * 100}%` }}
                              />
                            ) : null}
                          </div>
                          <span
                            className={`df-overview-severity-count text-right font-medium tabular-nums ${countColor}`}
                          >
                            <FormattedNumber value={count} />
                          </span>
                        </AppLink>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </div>
        </OverviewLoadingTransition>
      </div>
    </section>
  );
}
