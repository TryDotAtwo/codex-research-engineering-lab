import { scanDetailSearch } from "./scan-navigation";
import { Commit as CommitIcon } from "@oai/ds/icons/commit";
import { Info } from "@oai/ds/icons/info";
import { Popover } from "@oai/ds/ui/popover";
import { Tooltip } from "@oai/ds/ui/tooltip";
import clsx from "clsx";
import { useEffect, useState, type ReactNode } from "react";
import { FormattedMessage, FormattedNumber, useIntl } from "react-intl";
import { useLocation, useParams } from "react-router";

import { useMediaQuery } from "../hooks/use-media-query";
import { RefreshError } from "../ui";
import { AppLink } from "../link";
import { WorkbenchIcon } from "./icons";
import { WorkbenchPagination } from "./pagination";
import {
  WorkbenchStatusBadge,
  WorkbenchSkeleton,
  WorkbenchState,
  WorkbenchTableContainer,
  WorkbenchTableFooter,
} from "./layout";
import {
  WorkbenchResponsiveTable,
  WorkbenchTableSortMenu,
} from "./responsive-table";
import { scanScopeLabels } from "./scan-types";
import { ScanPathCounter } from "./scan-path-counter";
import { WorkbenchInitiatorBadge } from "./initiator-badge";
import { findingProviderLabels } from "./finding-source-types";
import { ScannerSource } from "./scanner-source";
import { scanMessages as messages } from "./scans-messages";
import {
  WorkbenchScanCommitBadge,
  WorkbenchScanDurationBadge,
  WorkbenchScanInitiatorBadge,
  ScanHistoryStart,
  WorkbenchScanTimestamp,
  WorkbenchScanStatusBadge,
} from "./scans-metadata";
import {
  formatShortRunId,
  getScanBranch,
  type ScanSortField,
  isImportScan,
  importStatusLabels,
  type ScanHistoryRow,
} from "./scans-model";
import { workbenchStyles } from "./styles";
import Table from "./table";

const cellClassName = workbenchStyles.tableCell;

const wideTableWidth = 1024;

const scanFields = [
  {
    id: "started",
    label: messages.started,
    sort: "started",
    sortLabel: messages.sortStarted,
    headerClassName: "px-4 py-3",
    cellClassName,
  },
  {
    id: "scan",
    label: messages.scan,
    sort: "source",
    sortLabel: messages.sortScan,
    headerClassName: "px-4 py-3",
    cellClassName: `${cellClassName} w-full`,
    stackedFullWidth: true,
  },
  {
    id: "source",
    showStackedLabel: true,
    label: messages.source,
    sort: null,
    headerClassName: "px-4 py-3",
    cellClassName,
  },
  {
    id: "initiatedBy",
    showStackedLabel: true,
    columnClassName: "min-w-40",
    label: messages.initiatedBy,
    sort: null,
    headerClassName: "px-4 py-3",
    cellClassName,
  },
  {
    id: "status",
    label: messages.status,
    sort: null,
    headerClassName: "px-4 py-3",
    cellClassName,
  },
  {
    id: "findings",
    showStackedLabel: true,
    label: messages.findings,
    sort: null,
    headerClassName: "px-4 py-3",
    cellClassName,
  },
  {
    id: "duration",
    label: messages.duration,
    sort: null,
    headerClassName: "px-4 py-3",
    cellClassName,
  },
] as const;

type ScansSortProps = {
  sort: { field: ScanSortField; descending: boolean };
  onSort: (field: ScanSortField) => void;
};

export function WorkbenchScansSortMenu({ sort, onSort }: ScansSortProps) {
  return (
    <WorkbenchTableSortMenu
      fields={scanFields}
      activeSortField={sort.field}
      sortDirection={sort.descending ? "desc" : "asc"}
      onSort={onSort}
    />
  );
}

export function WorkbenchScansTable({
  scans,
  privateRepositoryName,
  emptyState,
  sort,
  onSort,
  mobileHeader = true,
  retryAction,
  partialError,
  pagination,
}: ScansSortProps & {
  scans: readonly ScanHistoryRow[];
  privateRepositoryName?: string | null;
  emptyState: "loading" | "unavailable" | "filtered" | "unfiltered" | null;
  mobileHeader?: boolean;
  retryAction?: ReactNode;
  partialError?: { retry: () => unknown; retrying: boolean };
  pagination: {
    busy: boolean;
    canGoPrevious: boolean;
    canGoNext: boolean;
    onPrevious: () => void;
    onNext: () => void;
  };
}) {
  const intl = useIntl();
  const location = useLocation();
  const { repositoryId } = useParams();
  const wide = useMediaQuery(`(min-width: ${wideTableWidth}px)`);
  const [now, setNow] = useState(Date.now);
  const showRelativeTimes = !wide && scans.length > 0;
  useEffect(() => {
    if (!showRelativeTimes) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, [showRelativeTimes]);

  const importCount = scans.filter(isImportScan).length;
  const unavailableCount = (
    <>
      <span aria-hidden="true">—</span>
      <span className="sr-only">
        <FormattedMessage
          id="defenseFactory.scans.findingsUnavailable"
          defaultMessage="Findings count unavailable"
        />
      </span>
    </>
  );
  return (
    <WorkbenchTableContainer className="df-source-table [&_[data-field=scan]>dd]:w-full [&_[data-field=status]]:order-first">
      {emptyState === "loading" ? (
        <span role="status" className="sr-only">
          <FormattedMessage
            id="codexSecurity.workbench.scans.loading"
            defaultMessage="Loading scan history…"
            description="Loading message inside the Security scan-history table."
          />
        </span>
      ) : null}
      <WorkbenchResponsiveTable
        mobileCards
        mobileHeader={mobileHeader}
        minWidth={wideTableWidth}
        primaryField="scan"
        fields={
          importCount > 0 && importCount === scans.length
            ? scanFields.filter((field) => field.id !== "duration")
            : scanFields
        }
        activeSortField={sort.field}
        sortDirection={sort.descending ? "desc" : "asc"}
        onSort={onSort}
      >
        {({ columnCount, renderCells }) => (
          <>
            {emptyState === "loading" ? (
              Array.from({ length: 5 }, (_, index) => (
                <Table.Row key={index}>
                  {renderCells({
                    started: <WorkbenchSkeleton className="h-4 w-24" />,
                    scan: <WorkbenchSkeleton className="h-4 w-3/4" />,
                    source: <WorkbenchSkeleton className="h-5 w-24" />,
                    findings: <WorkbenchSkeleton className="h-4 w-8" />,
                    initiatedBy: <WorkbenchSkeleton className="h-4 w-20" />,
                    duration: <WorkbenchSkeleton className="h-4 w-12" />,
                    status: (
                      <WorkbenchSkeleton className="h-5 w-20 rounded-full" />
                    ),
                  })}
                </Table.Row>
              ))
            ) : emptyState === "unavailable" ? (
              <Table.Row>
                <Table.Cell colSpan={columnCount} divClassName="w-full">
                  <WorkbenchState variant="table" action={retryAction}>
                    <FormattedMessage
                      id="codexSecurity.workbench.scans.error"
                      defaultMessage="Scan history could not be loaded."
                      description="Sanitized error shown when authorized scan history cannot be retrieved."
                    />
                  </WorkbenchState>
                </Table.Cell>
              </Table.Row>
            ) : scans.length === 0 ? (
              <Table.Row>
                <Table.Cell colSpan={columnCount} divClassName="w-full">
                  <WorkbenchState variant="table">
                    {emptyState === "filtered" ? (
                      <FormattedMessage
                        id="codexSecurity.workbench.scans.empty.filtered"
                        defaultMessage="No scans to show. Try changing your search or filters."
                        description="Empty state when scan search results have no rows matching the selected scan type and status filters."
                      />
                    ) : (
                      <FormattedMessage
                        id="codexSecurity.workbench.scans.empty.noCompletedScans"
                        defaultMessage="No scans have completed yet."
                        description="Empty-state message in the Defense Factory scan-history table when no scans have completed yet and no filters are applied."
                      />
                    )}
                  </WorkbenchState>
                </Table.Cell>
              </Table.Row>
            ) : (
              scans.map((scan) => {
                if (isImportScan(scan)) {
                  const importLinkProps = {
                    to: `/imports/activity/${encodeURIComponent(scan.import_id)}`,
                    state: { scansReturnSearch: location.search },
                  };
                  return (
                    <Table.Row
                      key={scan.import_id}
                      className={clsx(
                        workbenchStyles.tableRow,
                        "df-scan-import-row",
                      )}
                    >
                      {renderCells({
                        scan: (
                          <div className="flex min-w-0 flex-col gap-1">
                            <Table.RowLink
                              {...importLinkProps}
                              aria-label={intl.formatMessage(
                                {
                                  id: "defenseFactory.scans.openProviderReport",
                                  defaultMessage: "Findings import from {provider}",
                                  description: "Accessible name for a private report's Activity link.",
                                },
                                { provider: findingProviderLabels[scan.provider] },
                              )}
                              className="font-medium text-token-text-primary underline-offset-2 hover:underline"
                            >
                              <FormattedMessage
                                id="defenseFactory.scans.reportImport"
                                defaultMessage="Findings import"
                                description="Name of an imported report run in the Scans table."
                              />
                            </Table.RowLink>
                            <span className="text-xs text-token-text-secondary">
                              {privateRepositoryName || (
                                <FormattedMessage
                                  id="defenseFactory.scans.privateReport"
                                  defaultMessage="Private report"
                                  description="The import run can only be opened by its creator."
                                />
                              )}
                            </span>
                          </div>
                        ),
                        source: (
                          <Table.RowTextLink
                            {...importLinkProps}
                            className="inline-flex min-w-0 max-w-full"
                          >
                            <ScannerSource source={scan.provider} />
                          </Table.RowTextLink>
                        ),
                        findings: scan.published_source_report_count == null ? (
                          unavailableCount
                        ) : (
                          <FormattedNumber value={scan.published_source_report_count} />
                        ),
                        started: (
                          <WorkbenchScanTimestamp value={scan.created_at} />
                        ),
                        initiatedBy: (
                          <WorkbenchInitiatorBadge
                            name={intl.formatMessage({
                              id: "defenseFactory.scans.importInitiatedByYou",
                              defaultMessage: "You",
                              description:
                                "The private import history only includes the current user’s own admissions.",
                            })}
                          />
                        ),
                        duration: "—",
                        status: (
                          <WorkbenchStatusBadge
                            variant={
                              scan.status === "failed" ? "danger" : "neutral"
                            }
                          >
                            <FormattedMessage
                              {...importStatusLabels[scan.status]}
                            />
                          </WorkbenchStatusBadge>
                        ),
                      })}
                    </Table.Row>
                  );
                }
                const recordedStart = scan.workflow
                  ? scan.workflow.running_at
                  : scan.commitScan.started_at;
                const awaitingStart =
                  scan.workflow?.status === "queued" && recordedStart == null;
                const detailPath = `/runs/${encodeURIComponent(scan.id)}`;
                const scanLinkProps = {
                  to: {
                    pathname: detailPath,
                    search: scanDetailSearch(scan, location.search),
                  },
                };
                return (
                  <Table.Row
                    key={scan.id}
                    className={`group/scan ${workbenchStyles.tableRow} text-[14px] leading-5 transition-colors`}
                  >
                    {renderCells({
                      source: (
                        <Table.RowTextLink
                          {...scanLinkProps}
                          className="inline-flex min-w-0 max-w-full"
                        >
                          <ScannerSource source="codex_cloud" />
                        </Table.RowTextLink>
                      ),
                      findings: unavailableCount,
                      scan: (
                        <div
                          className={clsx(
                            "flex min-w-0 flex-col gap-1",
                            scan.workflow?.scope && "w-full",
                          )}
                        >
                          <Table.RowLink
                            {...scanLinkProps}
                            className="wrap-anywhere font-medium text-token-text-primary underline-offset-2 hover:underline max-sm:text-[15px] max-sm:leading-5"
                            title={scan.id}
                            aria-label={intl.formatMessage(
                              {
                                id: "codexSecurity.workbench.scans.row.open",
                                defaultMessage: "Open scan {id}",
                                description:
                                  "Accessible label for an interactive Security scan-history row.",
                              },
                              { id: formatShortRunId(scan.id) },
                            )}
                          >
                            <span>{scan.repositoryName}</span>
                          </Table.RowLink>
                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12px] leading-[18px] wrap-anywhere text-token-text-secondary">
                            {getScanBranch(scan) ? (
                              <span className={workbenchStyles.scanValue}>
                                <WorkbenchIcon name="branch" />
                                {getScanBranch(scan)}
                              </span>
                            ) : null}
                            {scan.environmentLabel ? (
                              <span className={workbenchStyles.scanValue}>
                                <WorkbenchIcon name="cloud" />
                                {scan.environmentLabel}
                              </span>
                            ) : null}
                            {scan.scanType === "repository_scan" ? (
                              <ScanPathCounter
                                paths={scan.workflow?.scope?.paths ?? []}
                              />
                            ) : (
                              <Table.RowTextLink
                                {...scanLinkProps}
                                className={workbenchStyles.scanValue}
                              >
                                <CommitIcon className="icon-sm" aria-hidden />
                                {intl.formatMessage(
                                  scanScopeLabels[scan.scanType],
                                )}
                              </Table.RowTextLink>
                            )}
                            <WorkbenchScanCommitBadge
                              scan={scan}
                              rowLinkProps={scanLinkProps}
                            />
                          </div>
                        </div>
                      ),
                      status: scan.commitScan?.status === "timeout" ? (
                        <Tooltip
                          contentClassName="z-20"
                          content={intl.formatMessage(messages.timeoutTooltip)}
                        >
                          <AppLink
                            {...scanLinkProps}
                            className="df-table-row-text-link"
                          >
                            <WorkbenchScanStatusBadge scan={scan} />
                          </AppLink>
                        </Tooltip>
                      ) : (
                        <Table.RowTextLink {...scanLinkProps}>
                          <WorkbenchScanStatusBadge scan={scan} />
                        </Table.RowTextLink>
                      ),
                      started: (
                        <ScanHistoryStart
                          value={recordedStart}
                          awaitingStart={awaitingStart}
                          relativeTo={wide ? undefined : now}
                          rowLinkProps={scanLinkProps}
                        />
                      ),
                      duration: (
                        <Table.RowTextLink {...scanLinkProps}>
                          {awaitingStart ? (
                            "—"
                          ) : (
                            <WorkbenchScanDurationBadge scan={scan} />
                          )}
                        </Table.RowTextLink>
                      ),
                      initiatedBy: (
                        <Table.RowTextLink {...scanLinkProps}>
                          <WorkbenchScanInitiatorBadge scan={scan} />
                        </Table.RowTextLink>
                      ),
                    })}
                  </Table.Row>
                );
              })
            )}
          </>
        )}
      </WorkbenchResponsiveTable>
      <WorkbenchTableFooter
        summary={
          <span aria-live="polite">
            {partialError ? (
              <RefreshError {...partialError}>
                <FormattedMessage
                  id="codexSecurity.workbench.scans.partial.retry"
                  defaultMessage="Incomplete results · Retry"
                  description="Recovery action in the scan table footer when one scan source failed. Visible rows are only the successfully loaded sources."
                />
              </RefreshError>
            ) : importCount > 0 ? (
              <span className="inline-flex items-center gap-1">
                <FormattedMessage
                  id="defenseFactory.scans.scanAndImportCounts"
                  defaultMessage="{scans, plural, =0 {} one {# scan · } other {# scans · }}{imports, plural, one {# import} other {# imports}}"
                  values={{
                    scans: scans.length - importCount,
                    imports: importCount,
                  }}
                />
                <Popover>
                  <Popover.Trigger>
                    <button
                      type="button"
                      className="inline-flex size-6 items-center justify-center rounded-full hover:bg-token-surface-secondary"
                      aria-label={intl.formatMessage({
                        id: "defenseFactory.scans.aboutImportCounts",
                        defaultMessage: "About import finding counts",
                      })}
                    >
                      <Info className="icon-sm" aria-hidden />
                    </button>
                  </Popover.Trigger>
                  <Popover.Content align="start" width={256}>
                    <p className="p-3 text-sm">
                      <FormattedMessage
                        id="defenseFactory.scans.importCountExplanation"
                        defaultMessage="For imports, Findings counts the published source reports you can see. A dash means the count is unavailable."
                      />
                    </p>
                  </Popover.Content>
                </Popover>
              </span>
            ) : scans.length > 0 ||
              emptyState === "filtered" ||
              emptyState === "unfiltered" ? (
              <FormattedMessage
                id="codexSecurity.workbench.scans.resultCount"
                defaultMessage="{count, plural, one {# scan} other {# scans}}"
                description="Count of scan rows visible on the current authorized history page."
                values={{ count: scans.length }}
              />
            ) : null}
          </span>
        }
      >
        <WorkbenchPagination
          {...pagination}
          previousLabel={intl.formatMessage(messages.previous)}
          nextLabel={intl.formatMessage(messages.next)}
        />
      </WorkbenchTableFooter>
    </WorkbenchTableContainer>
  );
}
