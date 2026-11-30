import { skipToken, useQuery } from "@tanstack/react-query";
import { useEffect, type ReactNode } from "react";
import { defineMessage, FormattedMessage, useIntl } from "react-intl";
import { useSearchParams } from "react-router";

import { useCloud } from "./app-context";
import { DefenseFactoryRequestError, securityClient } from "./client";
import type { DefenseFactoryResponse } from "./contract";
import { fixDetailUrl } from "./fix-detail";
import {
  FIXES_REFRESH_INTERVAL_MS,
  legacyFixesForCountQuery,
  fixesListQuery,
} from "./fixes-query";
import { scanListData } from "./scan-list-queries";
import { useMediaQuery } from "./hooks/use-media-query";
import { RefreshError, RequestRetry } from "./ui";
import { useDebouncedValue } from "./use-debounced-value";
import { useRepositoryScope } from "./use-repository-selection";
import {
  WorkbenchButton,
  WorkbenchSearchInput,
} from "./workbench/controls";
import { FindingSeverityBadge } from "./workbench/finding-badges";
import { pageSize } from "./workbench/findings-pagination";
import {
  FixesFilterMenu,
  getFixesFilters,
  getFixesSort,
  hasFixesFilters,
  matchesFixesFilters,
  type FixesFilters,
  type FixesSortOrder,
} from "./workbench/fixes-filters";
import {
  WorkbenchState,
  WorkbenchTableContainer,
  WorkbenchTableFooter,
  WorkbenchToolbar,
} from "./workbench/layout";
import { WorkbenchNavigation } from "./workbench/navigation";
import {
  WorkbenchPageSizeSelect,
  WorkbenchPagination,
} from "./workbench/pagination";
import { WorkbenchRefreshControls } from "./workbench/refresh-controls";
import { WorkbenchResponsiveTable } from "./workbench/responsive-table";
import {
  FixStatusBadge,
  fixRefreshInterval,
  fixReviewStatus,
  fixSummaryHeadline,
} from "./workbench/suggested-fix";
import Table from "./workbench/table";
import {
  appendPreviousPage,
  clearPagination,
  hasPreviousPage,
  restorePreviousPage,
} from "./workbench/table-pagination";

import "./fixes.css";

type FixesPage = DefenseFactoryResponse<"patches_list">;
type Fix = FixesPage["items"][number];

const fixFields = [
  {
    id: "fix",
    label: defineMessage({
      id: "codex.security.fixes.column.fix",
      defaultMessage: "Fix",
      description:
        "Table column containing the finding title and saved fix summary.",
    }),
    sort: null,
    headerClassName: "",
    cellClassName:
      "min-h-[72px] flex-col items-start justify-center gap-0.5 py-3",
  },
  {
    id: "repository",
    label: defineMessage({
      id: "codex.security.fixes.column.repository",
      defaultMessage: "Repository",
      description: "Repository containing the generated fix.",
    }),
    sort: null,
    headerClassName: "",
    cellClassName:
      "min-h-[72px] flex-col items-start justify-center gap-0.5 py-3",
    stackedFullWidth: true,
  },
  {
    id: "findings",
    label: defineMessage({
      id: "codex.security.fixes.column.findings",
      defaultMessage: "Findings",
      description: "Number and severity of findings addressed by a fix.",
    }),
    sort: null,
    columnClassName: "df-fixes-column-compact",
    headerClassName: "",
    cellClassName: "min-h-[72px] items-center gap-2 py-3",
    stackedFullWidth: true,
  },
  {
    id: "status",
    label: defineMessage({
      id: "codex.security.fixes.column.status",
      defaultMessage: "Status",
      description: "Current stage or outcome of the latest fix.",
    }),
    sort: null,
    columnClassName: "df-fixes-column-compact",
    headerClassName: "",
    cellClassName: "min-h-[72px] items-center py-3",
  },
] as const;

type FixFieldId = (typeof fixFields)[number]["id"];

export function Fixes() {
  const cloud = useCloud();
  const isPhone = useMediaQuery("(max-width: 639px)");
  const intl = useIntl();
  const scope = useRepositoryScope("id");
  const [search, setSearch] = useSearchParams();
  const filters = getFixesFilters(search);
  const sort = getFixesSort(search);
  const dateSort = sort === "sev_desc" ? undefined : sort;
  const serverPagination = cloud.fixesServerPaginationEnabled === true;
  const q = filters.query.trim();
  const debounced = useDebouncedValue(q, 300);
  const cursor = search.get("cursor") ?? undefined;
  const limit = pageSize(search.toString());
  const options = fixesListQuery(securityClient, cloud, scope.values, {
    cursor,
    limit,
    ...(filters.statuses.length && { statuses: filters.statuses }),
    ...(filters.severity !== "all" && { severity: filters.severity }),
    ...(q && { q }),
    ...(dateSort ? { sort: dateSort } : {}),
  });
  const query = useQuery({
    ...options,
    queryFn:
      scope.error || scope.isPending || (serverPagination && debounced !== q)
        ? skipToken
        : options.queryFn,
    refetchInterval: ({ state }) =>
      state.data && !state.error
        ? fixRefreshInterval(state.data.items) || FIXES_REFRESH_INTERVAL_MS
        : false,
  });
  const data = scanListData(query);
  const sortAvailable =
    data?.sort === "sev_desc" ||
    data?.sort === "date_desc" ||
    data?.sort === "date_asc";
  const previous = hasPreviousPage(search);
  const next = data?.next_cursor;
  const needsCount = !serverPagination && Boolean(cursor || next);
  const countQuery = useQuery({
    ...legacyFixesForCountQuery(
      securityClient,
      cloud,
      scope.values,
      limit,
      dateSort,
    ),
    enabled: Boolean(data && !scope.error && !scope.isPending && needsCount),
  });
  const countAccessDenied =
    needsCount &&
    countQuery.error instanceof DefenseFactoryRequestError &&
    (countQuery.error.status === 401 || countQuery.error.status === 403);
  const listError = query.error || scope.error || countAccessDenied;
  // Legacy filters apply to the current API page. Keep its original
  // cursor and polling state so hidden or later fixes remain reachable.
  const items = serverPagination
    ? data?.items
    : data?.items.filter((fix) => matchesFixesFilters(fix, filters));
  const range = serverPagination
    ? serverFixPageRange(data)
    : data &&
      items &&
      legacyFixPageRange(
        data,
        items.length,
        !cursor,
        filters,
        scanListData(countQuery),
      );
  // Page and count requests can observe different ordering during a change.
  const rangeChanged = Boolean(
    needsCount && data && countQuery.isSuccess && !range,
  );
  const refetchPage = query.refetch;
  const refetchCount = countQuery.refetch;
  useEffect(() => {
    if (rangeChanged) {
      void refetchPage();
      void refetchCount({ cancelRefetch: false });
    }
  }, [rangeChanged, refetchPage, refetchCount]);
  const filtered = hasFixesFilters(filters);
  const searchLabel = intl.formatMessage({
    id: "codex.security.fixes.search",
    defaultMessage: "Search fixes",
    description: "Search fixes by finding title, summary, or repository.",
  });

  function updateFilter(
    key: "fix_status" | "fix_severity" | "fix_q",
    value: string,
  ) {
    setSearch(
      (current) => {
        const params = new URLSearchParams(current);
        if (value && (key === "fix_q" || value !== "all"))
          params.set(key, value);
        else params.delete(key);
        clearPagination(params);
        return params;
      },
      { replace: key === "fix_q" },
    );
  }

  function clearFilters() {
    setSearch((current) => {
      const params = new URLSearchParams(current);
      for (const key of ["fix_status", "fix_severity", "fix_q"])
        params.delete(key);
      clearPagination(params);
      return params;
    });
  }

  function updateSort(order: FixesSortOrder) {
    setSearch((current) => {
      const params = new URLSearchParams(current);
      if (order === "sev_desc") params.delete("fix_sort");
      else params.set("fix_sort", order);
      clearPagination(params);
      return params;
    });
  }

  async function refresh() {
    const result = await query.refetch();
    if (
      !serverPagination &&
      result.isSuccess &&
      (cursor || result.data.next_cursor)
    )
      await countQuery.refetch();
  }

  return (
    <section className="df-fixes-page flex min-w-0 flex-col gap-4">
      <h1 className="sr-only">
        <FormattedMessage
          id="codex.security.fixes.title"
          defaultMessage="Fixes"
          description="Workspace collection of generated security fixes."
        />
      </h1>
      <WorkbenchNavigation
        actions={
          isPhone ? undefined : (
            <div className="ml-auto flex items-center gap-2 text-[14px] text-token-text-secondary">
              {data && query.dataUpdatedAt ? (
                <FormattedMessage
                  id="codex.security.fixes.updated"
                  defaultMessage="Updated {date}, {time}"
                  description="Time when the fixes list was last refreshed."
                  values={{
                    date: intl.formatDate(query.dataUpdatedAt, {
                      month: "short",
                      day: "numeric",
                    }),
                    time: intl.formatTime(query.dataUpdatedAt, {
                      hour: "numeric",
                      minute: "2-digit",
                    }),
                  }}
                />
              ) : null}
              <WorkbenchRefreshControls
                className="hidden sm:inline-flex"
                showRefresh
                isRefreshing={query.isFetching}
                onRefresh={refresh}
              />
            </div>
          )
        }
      />
      <WorkbenchToolbar compactOnMobile>
        <WorkbenchSearchInput
          id="fixes-search"
          label={searchLabel}
          placeholder={searchLabel}
          searchQuery={filters.query}
          onSearchQueryChange={(value) => updateFilter("fix_q", value)}
        />
        <FixesFilterMenu
          filters={filters}
          onStatusChange={(statuses) =>
            updateFilter("fix_status", statuses.join(","))
          }
          onSeverityChange={(value) => updateFilter("fix_severity", value)}
          onClearFilters={clearFilters}
          sort={sortAvailable ? { order: sort, select: updateSort } : undefined}
        />
      </WorkbenchToolbar>
      <WorkbenchTableContainer className="df-fixes-table">
        {listError ? (
          <WorkbenchState
            action={
              <div className="flex flex-wrap items-center justify-center gap-2">
                <RequestRetry
                  retry={() => Promise.all([refresh(), scope.refetch()])}
                />
                {dateSort ? (
                  <WorkbenchButton onClick={() => updateSort("sev_desc")}>
                    <FormattedMessage
                      id="codex.security.fixes.sort.reset"
                      defaultMessage="Reset sorting"
                      description="Return to the default Fixes order after a date-sorted request failed."
                    />
                  </WorkbenchButton>
                ) : null}
              </div>
            }
          >
            <FormattedMessage
              id="codex.security.fixes.error"
              defaultMessage="Fixes could not be loaded."
              description="Error loading generated fixes in this workspace."
            />
          </WorkbenchState>
        ) : query.isPending || scope.isPending ? (
          <WorkbenchState loading>
            <FormattedMessage
              id="codex.security.fixes.loading"
              defaultMessage="Loading fixes…"
              description="Generated fixes are loading."
            />
          </WorkbenchState>
        ) : items?.length ? (
          <WorkbenchResponsiveTable
            fields={fixFields}
            primaryField="fix"
            minWidth={900}
            mobileCards
          >
            {({ renderCells }) =>
              items.map((item) => (
                <FixRow
                  key={item.patch_id}
                  item={item}
                  renderCells={renderCells}
                />
              ))
            }
          </WorkbenchResponsiveTable>
        ) : (
          <WorkbenchState>
            {serverPagination && filtered && range?.total === 0 ? (
              <FormattedMessage
                id="codex.security.fixes.empty_filters"
                defaultMessage="No fixes match these filters."
                description="No accessible fixes match the active filters."
              />
            ) : filtered ? (
              <FormattedMessage
                id="codex.security.fixes.empty_filters_page"
                defaultMessage="No fixes match these filters on this page."
                description="The current API page has no matching fixes; later cursor pages may contain matches."
              />
            ) : scope.values?.length ? (
              <FormattedMessage
                id="codex.security.fixes.empty_scope_page"
                defaultMessage="No fixes for the selected repositories on this page."
                description="Empty fixes page after applying the repository selection; other cursor pages may contain matching fixes."
              />
            ) : previous || next ? (
              <FormattedMessage
                id="codex.security.fixes.empty_page"
                defaultMessage="No fixes on this page."
                description="This cursor page contains no fix revisions; other pages may contain fixes."
              />
            ) : (
              <FormattedMessage
                id="codex.security.fixes.empty"
                defaultMessage="No fixes yet. Prepare a fix from a finding to see it here."
                description="Empty fixes list when no fix has been requested."
              />
            )}
          </WorkbenchState>
        )}
        {!listError && !scope.isPending ? (
          <WorkbenchTableFooter
            summary={
              range ? (
                <FormattedMessage
                  id="codex.security.fixes.pagination.range"
                  defaultMessage="{from, number}–{to, number} of {total, number} {total, plural, one {fix} other {fixes}}"
                  description="Footer below the Fixes table. The first two numbers are the first and last visible row, or zero on an empty page. The total counts accessible fixes matching the current repository selection and filters across all pages."
                  values={range}
                />
              ) : needsCount && (countQuery.error || rangeChanged) ? (
                <RefreshError retry={refresh} retrying={countQuery.isFetching}>
                  <FormattedMessage
                    id="codex.security.fixes.pagination.countError"
                    defaultMessage="Couldn’t count all fixes. Retry"
                    description="Tooltip for the retry button below the Fixes table when the request to count fixes across all pages failed."
                  />
                </RefreshError>
              ) : !serverPagination && items ? (
                <FormattedMessage
                  id="codex.security.fixes.count"
                  defaultMessage="{count, plural, one {# fix} other {# fixes}} on this page"
                  description="Number of generated fixes visible on the current page, not a workspace total."
                  values={{ count: items.length }}
                />
              ) : null
            }
          >
            <WorkbenchPageSizeSelect
              limit={limit}
              onChange={(value) => {
                const params = new URLSearchParams(search);
                clearPagination(params);
                params.set("limit", value);
                setSearch(params);
              }}
            />
            <WorkbenchPagination
              busy={query.isPending}
              canGoPrevious={previous || Boolean(cursor)}
              canGoNext={Boolean(next)}
              previousLabel={intl.formatMessage(
                cursor && !previous
                  ? {
                      id: "codex.security.fixes.first",
                      defaultMessage: "First page",
                      description:
                        "Return to the first Fixes page when a saved link has no previous-page history.",
                    }
                  : {
                      id: "codex.security.fixes.previous",
                      defaultMessage: "Previous",
                      description: "Previous page of generated fixes.",
                    },
              )}
              nextLabel={intl.formatMessage({
                id: "codex.security.fixes.next",
                defaultMessage: "Next",
                description: "Next page of generated fixes.",
              })}
              onPrevious={() => {
                const params = new URLSearchParams(search);
                if (!restorePreviousPage(params)) clearPagination(params);
                setSearch(params);
              }}
              onNext={() => {
                if (!next) return;
                const params = new URLSearchParams(search);
                appendPreviousPage(params);
                params.set("cursor", next);
                setSearch(params);
              }}
            />
          </WorkbenchTableFooter>
        ) : null}
      </WorkbenchTableContainer>
    </section>
  );
}

function serverFixPageRange(page: FixesPage | undefined) {
  if (page?.total == null || page.offset == null) return undefined;
  const count = page.items.length;
  return {
    from: count ? page.offset + 1 : 0,
    to: count ? page.offset + count : 0,
    total: page.total,
  };
}

function legacyFixPageRange(
  page: FixesPage,
  count: number,
  firstPage: boolean,
  filters: FixesFilters,
  allFixes?: Fix[],
) {
  if (firstPage && !page.next_cursor)
    return { from: count ? 1 : 0, to: count, total: count };
  if (!allFixes) return undefined;
  const matches = (fix: Fix) => matchesFixesFilters(fix, filters);
  if (!page.items.length)
    return { from: 0, to: 0, total: allFixes.filter(matches).length };

  // Use the live page between its two boundaries. Polling can change which of
  // its fixes match, and opaque cursors can span short or even empty pages.
  const first = firstPage
    ? 0
    : allFixes.findIndex(
        (fix) =>
          fix.canonical_finding_id === page.items[0]!.canonical_finding_id,
      );
  const last = page.next_cursor
    ? allFixes.findIndex(
        (fix) =>
          fix.canonical_finding_id === page.items.at(-1)!.canonical_finding_id,
      )
    : allFixes.length - 1;
  if (first < 0 || last < first) return undefined;
  const before = allFixes.slice(0, first).filter(matches).length;
  const after = allFixes.slice(last + 1).filter(matches).length;
  return {
    from: count ? before + 1 : 0,
    to: count ? before + count : 0,
    total: before + count + after,
  };
}

function FixRow({
  item,
  renderCells,
}: {
  item: Fix;
  renderCells: (values: Record<FixFieldId, ReactNode>) => ReactNode;
}) {
  const status = fixReviewStatus(item);
  const summary =
    status.activity === "generating" ? null : fixSummaryHeadline(item.summary);
  return (
    <Table.Row>
      {renderCells({
        fix: (
          <>
            <Table.RowLink
              to={fixDetailUrl(item.canonical_finding_id)}
              className="max-w-full"
              title={item.finding_title || summary || undefined}
            >
              <span className="df-fixes-title line-clamp-1">
                {item.finding_title || summary || (
                  <FormattedMessage
                    id="codexSecurity.workbench.findings.table.untitled"
                    defaultMessage="Untitled finding"
                    description="Fallback title for a finding whose canonical snapshot has no title."
                  />
                )}
              </span>
            </Table.RowLink>
            {summary && item.finding_title ? (
              <p className="df-fixes-summary line-clamp-1 text-xs text-token-text-secondary">
                {summary}
              </p>
            ) : null}
          </>
        ),
        repository: (
          <span className="df-fixes-repository break-words font-mono">
            {item.repo_full_name ?? item.repo_id}
          </span>
        ),
        findings: (
          <div className="flex items-center gap-2">
            <span className="df-fixes-count max-sm:hidden">1</span>
            <span className="hidden max-sm:inline">
              <FormattedMessage
                id="codex.security.fixes.findingCount"
                defaultMessage="Fixes {count, plural, one {# finding} other {# findings}}"
                description="Number of findings addressed by this generated fix. Each listed fix belongs to one canonical finding."
                values={{ count: 1 }}
              />
            </span>
            <FindingSeverityBadge severity={item.severity} />
          </div>
        ),
        status: <FixStatusBadge status={status} />,
      })}
    </Table.Row>
  );
}
