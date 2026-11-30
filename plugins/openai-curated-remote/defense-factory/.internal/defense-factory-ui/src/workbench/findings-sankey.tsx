import { useId, type ReactNode } from "react";
import { FormattedMessage, FormattedNumber, useIntl } from "react-intl";

import { STATUS_MESSAGES } from "./messages";
import { overviewSeverityMessages } from "./overview-breakdown-data";
import { getFindingsSankeyLayout } from "./findings-sankey-layout";
import Table from "./table";
import type { FindingDistribution } from "./findings-summary";
import { RefreshError } from "../ui";
import { WorkbenchSkeleton } from "./layout";
import "./findings-sankey.css";

/** Suggests the diagram's structure without showing placeholder values. */
function FindingsSankeySkeleton({ height }: { height: number }) {
  return (
    <div
      className="df-findings-sankey-chart relative"
      style={{ height }}
      aria-hidden="true"
    >
      <svg
        className="pointer-events-none absolute inset-0 h-full w-full text-token-text-tertiary opacity-[0.12] motion-safe:animate-pulse"
        viewBox="0 0 1000 360"
        preserveAspectRatio="none"
      >
        <g fill="currentColor">
          <path d="M0 148 C250 148 250 56 500 56 L500 76 C250 76 250 168 0 168 Z" />
          <path d="M0 170 C250 170 250 170 500 170 L500 190 C250 190 250 190 0 190 Z" />
          <path d="M0 192 C250 192 250 284 500 284 L500 304 C250 304 250 212 0 212 Z" />
          <path d="M500 56 C750 56 750 74 1000 74 L1000 94 C750 94 750 76 500 76 Z" />
          <path d="M500 170 C750 170 750 170 1000 170 L1000 190 C750 190 750 190 500 190 Z" />
          <path d="M500 284 C750 284 750 266 1000 266 L1000 286 C750 286 750 304 500 304 Z" />
        </g>
      </svg>
      {[
        { x: "0%", y: 180 },
        { x: "50%", y: 66 },
        { x: "50%", y: 180 },
        { x: "50%", y: 294 },
        { x: "100%", y: 84 },
        { x: "100%", y: 180 },
        { x: "100%", y: 276 },
      ].map(({ x, y }) => (
        <div
          key={`${x}-${y}`}
          className="absolute flex w-[104px] max-w-[50%] -translate-y-1/2 items-center gap-2"
          style={{ left: x, top: y }}
        >
          <WorkbenchSkeleton className="h-7 w-[3px] shrink-0" />
          <span className="flex min-w-0 flex-1 flex-col gap-2">
            <WorkbenchSkeleton className="h-3 w-[68px]" />
            <WorkbenchSkeleton className="h-3 w-[36px]" />
          </span>
        </div>
      ))}
    </div>
  );
}

export function FindingsSankey({
  distribution,
  recovery,
  state,
  loading = false,
}: {
  distribution?: FindingDistribution;
  recovery?: { retry: () => unknown; retrying: boolean };
  state?: ReactNode;
  loading?: boolean;
}) {
  const intl = useIntl();
  const headingId = useId();
  const { groups, statuses, height, root, severityNodes, statusNodes, bands } =
    getFindingsSankeyLayout(distribution ?? [], {
      root: intl.formatMessage({
        id: "codexSecurity.findings.sankey.root",
        defaultMessage: "Findings",
        description:
          "Root count of all matching findings in the severity and status diagram.",
      }),
      severities: Object.entries(overviewSeverityMessages).map(
        ([key, message]) => ({ key, label: intl.formatMessage(message) }),
      ),
      status: (status) => intl.formatMessage(STATUS_MESSAGES[status]),
    });

  const showLoading = loading && !distribution;
  return (
    <>
      <span className="sr-only" role="status">
        {showLoading ? (
          <FormattedMessage
            id="codexSecurity.findings.sankey.loading"
            defaultMessage="Loading chart…"
            description="Loading the distribution of all matching findings."
          />
        ) : null}
      </span>
      <section
        className="df-findings-sankey min-w-0 pb-4"
        aria-labelledby={headingId}
        aria-busy={loading}
      >
        <h2 id={headingId} className="sr-only">
          <FormattedMessage
            id="codexSecurity.findings.sankey.title"
            defaultMessage="Severity and status"
            description="Title of the distribution diagram for all matching findings."
          />
        </h2>
        {recovery ? (
          <p className="m-0 flex min-h-6 items-center justify-end py-2 text-[12px] leading-[18px] text-token-text-secondary [@media(max-width:640px)]:justify-start">
            <RefreshError {...recovery} />
          </p>
        ) : null}
        <div
          className="df-findings-sankey-transition"
          data-loading={showLoading}
        >
          <div className="df-findings-sankey-skeleton" aria-hidden="true" inert>
            <FindingsSankeySkeleton height={height} />
          </div>
          <div className="df-findings-sankey-content">
            {showLoading ? null : state ? (
              <div
                className="flex items-center justify-center"
                style={{ height }}
              >
                {state}
              </div>
            ) : (
              <div
                className="overflow-x-auto overflow-y-hidden focus-visible:rounded-[4px] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--color-ring)]"
                style={{ height }}
                tabIndex={0}
                role="region"
                aria-labelledby={headingId}
              >
                <div
                  className="df-findings-sankey-chart relative"
                  style={{ height }}
                  aria-hidden
                >
                  {bands.map(({ key, clipPath, fromColor, toColor }) => (
                    <div
                      key={key}
                      className="df-findings-sankey-band pointer-events-none absolute inset-0"
                      style={{
                        clipPath,
                        background: `linear-gradient(to right, ${fromColor}, ${toColor})`,
                      }}
                    />
                  ))}
                  {[root, ...severityNodes, ...statusNodes].map((node) => (
                    <div
                      key={node.key}
                      className="absolute flex -translate-y-1/2 items-center gap-2"
                      style={{
                        left: `${node.x}%`,
                        top: node.y + node.height / 2,
                        width:
                          node.x === 100
                            ? "var(--df-findings-sankey-label-width)"
                            : "50%",
                      }}
                    >
                      <span
                        className="w-[3px] flex-none rounded-[2px]"
                        style={{
                          height: Math.max(28, node.height),
                          background: node.color,
                        }}
                      />
                      <span className="df-findings-sankey-label flex min-w-0 flex-col leading-5 break-words text-token-text-secondary">
                        <span>{node.label}</span>
                        <strong className="font-medium text-token-text-primary tabular-nums">
                          <FormattedNumber value={node.count} />
                        </strong>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
        {/* Keep exact chart values accessible without a duplicate visual table. */}
        {distribution && !state ? (
          <Table.Root className="sr-only">
            <caption className="sr-only">
              <FormattedMessage
                id="codexSecurity.findings.sankey.table"
                defaultMessage="All matching findings by severity and current status"
                description="Caption of the diagram's exact-count data table."
              />
            </caption>
            <Table.Header>
              <Table.HeaderCell>
                <FormattedMessage
                  id="codexSecurity.findings.sankey.severity"
                  defaultMessage="Severity"
                  description="Severity column in the diagram data table."
                />
              </Table.HeaderCell>
              {statusNodes.map((node) => (
                <Table.HeaderCell key={node.key}>{node.label}</Table.HeaderCell>
              ))}
            </Table.Header>
            <Table.Body>
              {groups.map(({ key, counts }, index) => (
                <Table.Row key={key}>
                  <Table.RowHeaderCell>
                    {severityNodes[index].label}
                  </Table.RowHeaderCell>
                  {statuses.map(({ key: status }) => (
                    <Table.Cell key={status}>
                      <FormattedNumber
                        value={counts.reduce(
                          (total, item) =>
                            total + (item.status === status ? item.count : 0),
                          0,
                        )}
                      />
                    </Table.Cell>
                  ))}
                </Table.Row>
              ))}
            </Table.Body>
          </Table.Root>
        ) : null}
      </section>
    </>
  );
}
