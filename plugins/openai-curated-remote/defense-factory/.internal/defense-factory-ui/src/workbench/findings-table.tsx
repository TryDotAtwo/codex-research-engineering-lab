import { repositorySelectionSearch } from "./collection-navigation";
import { fixDetailUrl } from "../fix-detail";
import { CanonicalTableOwner, TableOwner } from "./finding-table-owner";
import { useFindingDetailUrls } from "../use-finding-detail-urls";
import { findingDetailSearch } from "./finding-navigation";
import { findingFilterMetadata } from "../analytics";
import { clearPagination } from "./table-pagination";
import { WorkbenchPageSizeSelect, WorkbenchPagination } from "./pagination";
import { findingsTableMessages } from "./messages";
import { WorkbenchButton as Button, WorkbenchLink } from "./controls";
import { RefreshError, RequestRetry } from "../ui";
import {
  FormattedMessage,
  FormattedRelativeTime,
  useIntl,
  type MessageDescriptor,
} from "react-intl";
import type { ComponentProps, ReactNode } from "react";
import { useLocation, useNavigate } from "react-router";
import type { Finding, FindingStatus } from "./types";
import { FindingSeverityBadge, FindingStatusBadge } from "./finding-badges";
import {
  OPEN_FINDING_STATUSES,
  parseDateString,
  getRelativeTimeParts,
  getCodexSecurityFindingsClearSearch,
  getCodexSecurityFindingsFilterState,
  getCodexSecurityFindingsStatusSearch,
} from "./findings-utils";
import Table from "./table";
import {
  WorkbenchSkeleton,
  WorkbenchState,
  WorkbenchTableContainer,
  WorkbenchTableFooter,
} from "./layout";
import { workbenchStyles } from "./styles";
import {
  findingProviderLabels,
  type FindingProvider,
  importedFindingKindLabels,
  findingSourceLabels,
} from "./finding-source-types";
import { getFindingsSort, type FindingsSort } from "./findings-sort";
import { FindingSource } from "./finding-source";
import { ScannerSource, ScannerSourceStack } from "./scanner-source";
import {
  FindingsResultsTable,
  type FindingsColumnId,
} from "./findings-results-table";
import { DateTime, repositoryLabel } from "../ui";
import "./findings-presentation.css";

import { pageSize } from "./findings-pagination";

export { pageSize } from "./findings-pagination";
export type FindingTableRow = {
  id: string;
  repo_id: string;
  repo_url: string | null;
  repository_full_name?: string;
  title: string | null;
  hasFixContext?: boolean;
  assignment?: Finding["assignment"];
  criticality: string | null;
  status: FindingStatus;
  created_at: string | null;
  commit_hash: string | null;
  scanType: Finding["source"]["kind"] | null;
  visibleSources?: readonly ("codex_cloud" | FindingProvider)[] | null;
  publishedProvider?: FindingProvider | null;
  importedSource?: Extract<Finding["source"], { kind: "imported" }>;
  environmentSource: {
    kind: "environment" | "workflow_run" | "finding";
    id: string;
  };
};

function findingSources(finding: FindingTableRow): readonly ("codex_cloud" | FindingProvider)[] {
  if (finding.importedSource) return [finding.importedSource.provider];
  if (finding.visibleSources != null) return [...new Set(finding.visibleSources)];
  if (finding.publishedProvider) return [finding.publishedProvider];
  return finding.scanType && finding.scanType !== "imported" ? ["codex_cloud"] : [];
}

function TableSources({
  finding,
  linkProps,
}: {
  finding: FindingTableRow;
  linkProps: ComponentProps<typeof Table.RowTextLink>;
}) {
  const sources = findingSources(finding);
  if (sources.length > 1) {
    return <ScannerSourceStack sources={sources} linkProps={linkProps} />;
  }
  const [source] = sources;
  return (
    <Table.RowTextLink {...linkProps} className="inline-flex min-w-0 max-w-full">
      {source ? (
        <ScannerSource source={source} />
      ) : (
        <span className="text-secondary">—</span>
      )}
    </Table.RowTextLink>
  );
}

export type FindingTableQuery = {
  data?: { items: FindingTableRow[]; total: number };
  isLoading: boolean;
  isFetching: boolean;
  error: unknown;
  refetch: () => unknown;
};
export type FindingsTableSelection<
  Row extends { id: string } = FindingTableRow,
> = {
  selectedFindingIds: ReadonlySet<string>;
  renderCheckbox: (row: Row, title: string) => ReactNode;
};
export function FindingsTableView({
  detailBasePath = "/findings",
  findingHref,
  dateLabel,
  findingsQuery,
  pendingPage,
  cursor,
  hasPrevious,
  hasNext,
  previousIsFirst = false,
  onPageChange,
  search: controlledSearch,
  onSearchChange,
  emptyMessage,
  hasLinkedFilters = false,
  compact = false,
  canonical = false,
  loadingStyle = "spinner",
  selection,
  pageSort,
}: {
  detailBasePath?: string;
  findingHref?: (finding: FindingTableRow) => string;
  dateLabel?: MessageDescriptor;
  findingsQuery: FindingTableQuery;
  pendingPage?: { offset: number; total: number };
  cursor: number;
  hasPrevious?: boolean;
  hasNext?: boolean;
  previousIsFirst?: boolean;
  onPageChange?: (offset: number) => void;
  search?: string;
  onSearchChange?: (search: string) => void;
  emptyMessage?: ReactNode;
  hasLinkedFilters?: boolean;
  compact?: boolean;
  canonical?: boolean;
  loadingStyle?: "spinner" | "skeleton";
  selection?: FindingsTableSelection;
  pageSort?: FindingsSort;
}) {
  "use forget";
  const { findingUrl } = useFindingDetailUrls();
  const intl = useIntl();
  const location = useLocation();
  const navigate = useNavigate();
  const search = controlledSearch ?? location.search;
  const searchParams = new URLSearchParams(search);
  const limit = pageSize(search);
  const findings = findingsQuery.data?.items ?? [];
  const loadingPage =
    findingsQuery.isLoading && !findingsQuery.data ? pendingPage : undefined;
  const totalFindings =
    findingsQuery.data?.total ?? loadingPage?.total ?? findings.length;
  const pendingRowCount = loadingPage
    ? Math.min(limit, Math.max(0, loadingPage.total - loadingPage.offset))
    : 5;
  const filterState = getCodexSecurityFindingsFilterState(search);
  const { statusView } = filterState;
  const hasNarrowingFilters =
    filterState.hasNarrowingFilters || hasLinkedFilters;
  const isEmptyLaterPage = cursor > 0;
  const scansParams = new URLSearchParams(repositorySelectionSearch(search));
  const workflowPreview = searchParams.get("workflow_runs_preview");
  if (workflowPreview) scansParams.set("workflow_runs_preview", workflowPreview);
  const scansSearch = scansParams.toString();
  const scansPath = `${detailBasePath.replace(/\/findings$/, "/scans")}${
    scansSearch ? `?${scansSearch}` : ""
  }`;
  const sort = pageSort ?? getFindingsSort(search, updateSearch);

  function updateSearch(parameters: URLSearchParams | string) {
    const nextSearch = parameters.toString();
    if (onSearchChange) {
      onSearchChange(nextSearch);
      return;
    }
    navigate(
      { search: nextSearch ? `?${nextSearch}` : "", hash: location.hash },
      { state: location.state },
    );
  }

  function updateCursor(nextCursor: number) {
    if (onPageChange) {
      onPageChange(nextCursor);
      return;
    }
    const nextSearchParams = new URLSearchParams(search);
    nextSearchParams.set("cursor", String(Math.max(0, nextCursor)));
    updateSearch(nextSearchParams);
  }

  return (
    <WorkbenchTableContainer
      className="df-findings-table df-source-table"
      fullWidth={!compact}
      aria-busy={findingsQuery.isLoading}
    >
      {loadingStyle === "skeleton" &&
      findingsQuery.isLoading &&
      findings.length === 0 ? (
        <span role="status" className="sr-only">
          <FormattedMessage
            id="codexSecurity.workbench.findings.table.loading"
            defaultMessage="Loading findings…"
            description="Progress message shown with a spinner inside the Codex Security findings table while the first page of authorized vulnerability reports is loading."
          />
        </span>
      ) : null}
      <FindingsResultsTable
        columns={
          compact ? ["severity", "finding", "status", "detected"] : undefined
        }
        selectable={Boolean(selection)}
        showFix={Boolean(selection)}
        compact={compact}
        dateLabel={dateLabel}
        mobileHeader={!pageSort}
        activeSortField={sort.field}
        sortDirection={sort.direction}
        onSort={sort.toggle}
      >
        {({ columnCount, renderCells }) => (
          <>
            {findingsQuery.isLoading &&
            findings.length === 0 &&
            loadingStyle === "skeleton" ? (
              Array.from({ length: pendingRowCount || 5 }, (_, index) => (
                <Table.Row key={index}>
                  {renderCells({
                    selection: null,
                    owner: <WorkbenchSkeleton className="h-5 w-20" />,
                    sources: <WorkbenchSkeleton className="h-5 w-24" />,
                    fix: null,
                    finding: (
                      <div className="flex w-full flex-col gap-2 py-1">
                        <WorkbenchSkeleton className="h-4 w-3/4" />
                        <WorkbenchSkeleton className="h-3 w-1/2" />
                      </div>
                    ),
                    severity: (
                      <WorkbenchSkeleton className="h-5 w-16 rounded-full" />
                    ),
                    status: (
                      <WorkbenchSkeleton className="h-5 w-20 rounded-full" />
                    ),
                    detected: <WorkbenchSkeleton className="h-4 w-24" />,
                  })}
                </Table.Row>
              ))
            ) : findingsQuery.isLoading && findings.length === 0 ? (
              <Table.Row>
                <Table.Cell colSpan={columnCount} divClassName="w-full">
                  <WorkbenchState variant="table" loading>
                    <FormattedMessage
                      id="codexSecurity.workbench.findings.table.loading"
                      defaultMessage="Loading findings…"
                      description="Progress message shown with a spinner inside the Codex Security findings table while the first page of authorized vulnerability reports is loading."
                    />
                  </WorkbenchState>
                </Table.Cell>
              </Table.Row>
            ) : findingsQuery.error && !findingsQuery.data ? (
              <Table.Row>
                <Table.Cell colSpan={columnCount} divClassName="w-full">
                  <WorkbenchState
                    variant="table"
                    action={
                      <RequestRetry
                        loadingStyle={loadingStyle}
                        retrying={findingsQuery.isFetching}
                        retry={() => findingsQuery.refetch()}
                      />
                    }
                  >
                    <FormattedMessage {...findingsTableMessages.loadError} />
                  </WorkbenchState>
                </Table.Cell>
              </Table.Row>
            ) : findings.length === 0 ? (
              <Table.Row>
                <Table.Cell colSpan={columnCount} divClassName="w-full">
                  <WorkbenchState
                    variant="table"
                    action={
                      emptyMessage ? null : !isEmptyLaterPage &&
                        !hasNarrowingFilters &&
                        statusView === "all" ? (
                        <WorkbenchLink to={scansPath} color="outlineSurface">
                          <FormattedMessage
                            id="codex.security.workbench.findings.empty.view_scans.button.label"
                            defaultMessage="View scans"
                            description="Recovery link in an empty Codex Security Findings table when no finding filters are active. Opens the existing Scans page, preserving a single selected repository when possible, so engineers can inspect available scan history. An empty findings list does not establish whether a scan has run."
                          />
                        </WorkbenchLink>
                      ) : (
                        <Button
                          type="button"
                          color="secondary"
                          onClick={() => {
                            const nextSearch = isEmptyLaterPage
                              ? search
                              : hasNarrowingFilters
                                ? getCodexSecurityFindingsClearSearch(search)
                                : getCodexSecurityFindingsStatusSearch(
                                    search,
                                    "all",
                                  );
                            const params = new URLSearchParams(nextSearch);
                            clearPagination(params);
                            updateSearch(params);
                          }}
                        >
                          <FormattedMessage
                            id="codex.security.workbench.findings.empty.clear.button.label"
                            defaultMessage="{view, select, page {First page} filtered {Clear filters} other {View all findings}}"
                            description="Recovery button in an empty Codex Security Findings table. The enum {view} is page for an empty later page, filtered for a narrowed search, or all for a plain Open or Closed status view. It returns to the first page, clears finding filters, or shows all statuses respectively, while preserving repository scope."
                            values={{
                              view: isEmptyLaterPage
                                ? "page"
                                : hasNarrowingFilters
                                  ? "filtered"
                                  : "all",
                            }}
                          />
                        </Button>
                      )
                    }
                  >
                    {emptyMessage ??
                      (isEmptyLaterPage ? (
                        <FormattedMessage
                          id="codex.security.workbench.findings.empty.page.message"
                          defaultMessage="No findings on this page."
                          description="Empty-state sentence inside the Codex Security Findings table when a requested later page is empty. The accompanying First page button keeps the current filters; an empty offset page does not prove the full filtered result is empty."
                        />
                      ) : hasNarrowingFilters ? (
                        <FormattedMessage
                          id="codexSecurity.workbench.findings.table.empty"
                          defaultMessage="No findings match your current filters."
                          description="Neutral empty-state sentence shown inside the Codex Security operations findings table when no authorized vulnerability findings match the current search or filters."
                        />
                      ) : (
                        <FormattedMessage
                          id="codex.security.workbench.findings.empty.status.message"
                          defaultMessage="{status, select, open {{repositoryCount, plural, =0 {No open findings.} one {No open findings in the selected repository.} other {No open findings in the selected repositories.}}} closed {{repositoryCount, plural, =0 {No closed findings.} one {No closed findings in the selected repository.} other {No closed findings in the selected repositories.}}} other {{repositoryCount, plural, =0 {No findings available.} one {No findings in the selected repository.} other {No findings in the selected repositories.}}}}"
                          description="Empty-state sentence in the Codex Security Findings table when no filters narrow the selected repository scope beyond the status view. The enum {status} is open, closed, or all; {repositoryCount} is the number of explicitly selected repositories, with zero meaning the global authorized list. Do not imply that a scan succeeded or that a repository has never been scanned."
                          values={{
                            status: statusView,
                            repositoryCount:
                              findingFilterMetadata(search).selectedRepositoryCount,
                          }}
                        />
                      ))}
                  </WorkbenchState>
                </Table.Cell>
              </Table.Row>
            ) : (
              findings.map((finding) => {
                const findingLinkProps = {
                  to: {
                    pathname: findingHref
                      ? findingHref(finding)
                      : findingUrl(finding.id),
                    search: findingDetailSearch(search, Boolean(findingHref)),
                  },
                  state: {
                    ...location.state,
                    findingSourcePage: /\/(runs|scans)\/[^/]+\/*$/.test(
                      location.pathname,
                    )
                      ? "scan_findings"
                      : location.pathname.startsWith("/repositories/")
                        ? "repository"
                        : location.pathname.startsWith("/findings")
                          ? "findings"
                          : "overview",
                  },
                };
                const title =
                  finding.title ??
                  intl.formatMessage({
                    id: "codexSecurity.workbench.findings.table.untitled",
                    defaultMessage: "Untitled finding",
                    description:
                      "Fallback title for a finding whose canonical snapshot has no title.",
                  });
                const severity = finding.criticality;
                const detectedDate = parseDateString(finding.created_at);
                const detectedRelativeTime = getRelativeTimeParts(detectedDate);
                const sourceUpdated =
                  finding.importedSource?.source_updated_at == null
                    ? null
                    : new Date(finding.importedSource.source_updated_at * 1000);
                const severityLabel = (
                  <Table.RowTextLink {...findingLinkProps}>
                    <FindingSeverityBadge severity={severity} />
                  </Table.RowTextLink>
                );
                const statusBadge = (
                  <Table.RowTextLink {...findingLinkProps}>
                    <FindingStatusBadge status={finding.status} />
                  </Table.RowTextLink>
                );
                const detectedLabel = (
                  <Table.RowTextLink {...findingLinkProps}>
                    <span
                      className={workbenchStyles.tableSecondaryValue}
                      title={
                        detectedDate
                          ? intl.formatDate(detectedDate, {
                              year: "numeric",
                              month: "long",
                              day: "numeric",
                              hour: "numeric",
                              minute: "2-digit",
                            })
                          : undefined
                      }
                    >
                      {detectedDate && !compact ? (
                        <time dateTime={finding.created_at ?? undefined}>
                          {intl.formatDate(detectedDate, {
                            month: "short",
                            day: "numeric",
                          })}
                        </time>
                      ) : detectedRelativeTime ? (
                        <FormattedRelativeTime
                          value={detectedRelativeTime.value}
                          unit={detectedRelativeTime.unit}
                          numeric="auto"
                        />
                      ) : (
                        <FormattedMessage
                          id="aardvark.placeholder.missing"
                          defaultMessage="—"
                          description="Dash placeholder indicating missing value"
                        />
                      )}
                    </span>
                  </Table.RowTextLink>
                );
                const repositoryName =
                  finding.repository_full_name ??
                  (finding.repo_url
                    ? repositoryLabel(finding.repo_url)
                    : undefined);
                const scanLabel = finding.importedSource
                  ? finding.importedSource.published_after_assessment
                    ? intl.formatMessage({
                        id: "codexSecurity.findings.external.assessed.label",
                        defaultMessage: "Assessed",
                        description:
                          "Label on a finding published after a Codex assessment.",
                      })
                    : intl.formatMessage({
                        id: "codexSecurity.findings.external.assessment.label",
                        defaultMessage: "Not assessed",
                        description:
                          "Label on a Security Cloud finding imported from an external scanner. Codex has not assessed the scanner's report.",
                      })
                  : finding.scanType
                    ? intl.formatMessage(findingSourceLabels[finding.scanType])
                    : null;
                const fieldValues: Record<FindingsColumnId, ReactNode> = {
                  selection: selection?.renderCheckbox(finding, title),
                  finding: (
                    <div className="df-findings-title-cell">
                      <Table.RowLink
                        {...findingLinkProps}
                        className={`${workbenchStyles.tableLink} df-findings-title font-medium`}
                        aria-label={intl.formatMessage(
                          {
                            id: "codexSecurity.workbench.findings.table.row.open",
                            defaultMessage: "Open finding: {title}",
                            description:
                              "Accessible label for an interactive row in the Codex Security operations findings table. Placeholder {title} is the vulnerability finding's human-readable title.",
                          },
                          { title },
                        )}
                      >
                        <span>{title}</span>
                      </Table.RowLink>
                      {!compact ? (
                        <div className="df-findings-row-source">
                          {repositoryName ? (
                            <Table.RowTextLink
                              {...findingLinkProps}
                              className="truncate"
                              title={finding.repo_url ?? repositoryName}
                            >
                              {repositoryName}
                            </Table.RowTextLink>
                          ) : null}
                          {finding.importedSource ? (
                            <Table.RowTextLink {...findingLinkProps}>
                              {
                                findingProviderLabels[
                                  finding.importedSource.provider
                                ]
                              }
                              {finding.importedSource.finding_kind ? (
                                <>
                                  {" "}
                                  ·{" "}
                                  {intl.formatMessage(
                                    importedFindingKindLabels[
                                      finding.importedSource.finding_kind
                                    ],
                                  )}
                                </>
                              ) : null}
                            </Table.RowTextLink>
                          ) : finding.repo_url ? (
                            <FindingSource
                              finding={{
                                ...finding,
                                repo_url: finding.repo_url,
                              }}
                              repositoryName={repositoryName}
                              rowLinkProps={findingLinkProps}
                            />
                          ) : null}
                          {scanLabel ? (
                            <Table.RowTextLink {...findingLinkProps}>
                              {scanLabel}
                            </Table.RowTextLink>
                          ) : null}
                        </div>
                      ) : null}
                      {sourceUpdated &&
                      Number.isFinite(sourceUpdated.getTime()) ? (
                        <span className="text-xs text-secondary">
                          <FormattedMessage
                            id="codexSecurity.findings.external.source.updated"
                            defaultMessage="Source updated {date}"
                            description="The external scanner's last change time shown beneath an imported finding in the Security Cloud table. This is separate from upload time."
                            values={{
                              date: (
                                <DateTime value={sourceUpdated.toISOString()} />
                              ),
                            }}
                          />
                        </span>
                      ) : null}
                    </div>
                  ),
                  owner: canonical ? (
                    <CanonicalTableOwner id={finding.id} />
                  ) : (
                    <TableOwner assignment={finding.assignment} />
                  ),
                  sources: (
                    <TableSources finding={finding} linkProps={findingLinkProps} />
                  ),
                  fix: selection &&
                    finding.hasFixContext &&
                    OPEN_FINDING_STATUSES.includes(finding.status) ? (
                    <WorkbenchLink
                      to={fixDetailUrl(finding.id)}
                      size="compact"
                      color="outlineSurface"
                      data-pill
                      aria-label={intl.formatMessage(
                        {
                          id: "codexSecurity.workbench.findings.table.fix",
                          defaultMessage: "Fix {title}",
                          description: "Open the fix workflow for this finding.",
                        },
                        { title },
                      )}
                    >
                      <FormattedMessage
                        id="codexSecurity.workbench.findings.table.column.fix"
                        defaultMessage="Fix"
                        description="Action to open the fix for a finding."
                      />
                    </WorkbenchLink>
                  ) : null,
                  severity: severityLabel,
                  status: statusBadge,
                  detected: detectedLabel,
                };

                return (
                  <Table.Row
                    key={finding.id}
                    className={
                      selection?.selectedFindingIds.has(finding.id)
                        ? "group df-findings-row df-findings-row-selected"
                        : "group df-findings-row"
                    }
                  >
                    {renderCells(fieldValues)}
                  </Table.Row>
                );
              })
            )}
          </>
        )}
      </FindingsResultsTable>

      <WorkbenchTableFooter
        hidden={!!(compact && emptyMessage && findingsQuery.data?.total === 0)}
        summary={
          findingsQuery.error && findingsQuery.data ? (
            <RefreshError
              loadingStyle={loadingStyle}
              retry={findingsQuery.refetch}
              retrying={findingsQuery.isFetching}
            />
          ) : findingsQuery.data || (loadingPage && pendingRowCount > 0) ? (
            <FormattedMessage
              id="codexSecurity.workbench.findings.table.pagination.range"
              defaultMessage="{from, number}–{to, number} of {total, number} {total, plural, one {finding} other {findings}}"
              description="Pagination summary below the Codex Security operations findings table. Placeholders {from} and {to} are the first and last one-based row numbers shown, and {total} is the total number of authorized findings matching the current filters. All numbers use the viewer's locale."
              values={{
                from: findings.length > 0 || loadingPage ? cursor + 1 : 0,
                to: Math.min(
                  cursor + (loadingPage ? pendingRowCount : findings.length),
                  totalFindings,
                ),
                total: totalFindings,
              }}
            />
          ) : null
        }
      >
        <div className="flex flex-wrap items-center gap-2">
          <WorkbenchPageSizeSelect
            limit={limit}
            onChange={(value) => {
              const nextSearchParams = new URLSearchParams(search);
              nextSearchParams.set("limit", value);
              clearPagination(nextSearchParams);
              updateSearch(nextSearchParams);
            }}
          />
          <WorkbenchPagination
            busy={
              findingsQuery.isLoading ||
              (findingsQuery.isFetching && !findingsQuery.data)
            }
            canGoPrevious={hasPrevious ?? cursor > 0}
            canGoNext={hasNext ?? cursor + findings.length < totalFindings}
            onPrevious={() => updateCursor(cursor - limit)}
            onNext={() => updateCursor(cursor + limit)}
            previousLabel={intl.formatMessage(
              previousIsFirst
                ? findingsTableMessages.firstPage
                : {
                    id: "codexSecurity.workbench.findings.table.pagination.previous",
                    defaultMessage: "Previous",
                    description: "Load the preceding findings page.",
                  },
            )}
            nextLabel={intl.formatMessage({
              id: "codexSecurity.workbench.findings.table.pagination.next",
              defaultMessage: "Next",
              description: "Load the next findings page.",
            })}
          />
        </div>
      </WorkbenchTableFooter>
    </WorkbenchTableContainer>
  );
}
