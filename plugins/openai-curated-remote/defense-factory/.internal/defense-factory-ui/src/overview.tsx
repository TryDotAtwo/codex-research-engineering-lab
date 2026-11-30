import { useRepositoryScope } from "./use-repository-selection";
import { useQuery } from "@tanstack/react-query";
import {
  canonicalFindingsKeys,
  getCanonicalFindingsSummaryQuery,
  type CanonicalFindingsQuery,
} from "./workbench/canonical-findings-query";
import { useCanonicalFindingsScope } from "./workbench/canonical-findings-scope";
import {
  canonicalOpenFindings,
  type OverviewRepositoryMetadata,
} from "./workbench/overview-canonical";
import { FormattedMessage } from "react-intl";
import { useLocation, useNavigate } from "react-router";
import { useContext, useEffect, useRef, useState, type ReactNode } from "react";

import { usePageView } from "./use-page-view";
import { useMediaQuery } from "./hooks/use-media-query";
import { WelcomeContext, useCloud } from "./app-context";
import { useSaveOnboarding } from "./save-onboarding";
import { ContinueSetup } from "./onboarding";
import { WorkspaceWelcome } from "./workspace-welcome";
import { securityClient } from "./client";
import { getOpenFindingsSummary } from "./workbench/findings-summary";
import { useOverviewRepositoryCoverage } from "./overview-repository-coverage";
import { RepositoryCoverage } from "./workbench/repository-coverage";
import { requireOverviewActivitySeries } from "./overview-activity-data";
import { RefreshError } from "./ui";
import { getOverviewApiRange, getOverviewPresetRange } from "./overview-dates";
import {
  OverviewUnavailable,
  overviewRecovery,
} from "./workbench/overview-components";
import {
  getPipelineDateRange,
  getPipelineSearch,
  getOverviewRepositoryScopeSearch,
} from "./workbench/overview-filters";
import { OverviewFindingsCharts } from "./workbench/overview-findings-charts";
import { OverviewFindingPipeline } from "./workbench/overview-finding-pipeline";
import { OverviewAttention } from "./workbench/overview-attention";
import { OverviewProposedFixes } from "./workbench/overview-proposed-fixes";
import { useProposedFixesQuery } from "./workbench/proposed-fixes-query";
import { OPEN_FINDING_STATUSES } from "./workbench/findings-utils";
import { useFindingStatusCounts } from "./workbench/finding-status-counts";
import { workbenchStyles } from "./workbench/styles";
import { WorkbenchNavigation } from "./workbench/navigation";
import { WorkbenchRefreshControls } from "./workbench/refresh-controls";
import { WorkbenchState } from "./workbench/layout";
import "./workbench/overview-layout.css";

export function Overview({
  focusHeading,
  showContinueSetup,
}: {
  focusHeading?: boolean;
  showContinueSetup?: boolean;
}) {
  const cloud = useCloud();
  const welcome = useContext(WelcomeContext);
  const saveOnboarding = useSaveOnboarding();
  const [dismissed, setDismissed] = useState(false);
  const location = useLocation();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (focusHeading) heading.current?.focus({ preventScroll: true });
  }, [focusHeading, location.key]);
  const Dashboard =
    cloud.canonicalFindingsEnabled === true ? CanonicalOverview : LegacyOverview;
  const banner = showContinueSetup ? (
    <ContinueSetup />
  ) : welcome?.kind === "workspace" && !dismissed ? (
    <WorkspaceWelcome
      hasScans={welcome.hasScans}
      hasEnabledReviews={welcome.hasEnabledReviews}
      onDismiss={() => {
        setDismissed(true);
        saveOnboarding("dismissed");
        heading.current?.focus({ preventScroll: true });
      }}
    />
  ) : null;
  return (
    <>
      <h1 className="sr-only" ref={heading} tabIndex={-1}>
        <FormattedMessage
          id="codexSecurity.overview.title"
          defaultMessage="Overview"
          description="Page heading for the existing Codex Security Cloud overview dashboard."
        />
      </h1>
      <Dashboard banner={banner} />
    </>
  );
}

type OverviewBannerProps = { banner: ReactNode };

function LegacyOverview({ banner }: OverviewBannerProps) {
  const scope = useRepositoryScope("url");
  if (!scope.values || scope.error)
    return (
      <div className={workbenchStyles.collectionPage}>
        <WorkbenchNavigation />
        {banner}
        {scope.isPending ? (
          <WorkbenchState loading />
        ) : (
          <OverviewUnavailable
            recovery={{ retry: scope.refetch, retrying: scope.isFetching }}
          />
        )}
      </div>
    );
  return <LegacyOverviewContent repositories={scope.values} banner={banner} />;
}

function LegacyOverviewContent({
  repositories,
  banner,
}: { repositories: string[] } & OverviewBannerProps) {
  const cloud = useCloud();
  const isPhone = useMediaQuery("(max-width: 639px)");
  const coverageEnabled = cloud.repositoryCoverageEnabled === true;
  const idScope = useRepositoryScope("id");
  const proposedFixesQuery = useProposedFixesQuery(
    idScope.values ?? [],
    !idScope.error && !idScope.isPending,
  );
  const location = useLocation();
  const coverageScope = useCanonicalFindingsScope(
    getOverviewRepositoryScopeSearch(location.search),
  );
  const coverageQuery = useOverviewRepositoryCoverage(
    coverageScope.query
      ? (coverageScope.query.repo_id?.split(",") ?? [])
      : undefined,
  );
  const navigate = useNavigate();
  const dateRange = getOverviewPresetRange(7);
  const { startDate, endDate } = dateRange;
  usePageView(
    {
      page: "overview",
      allRepositoriesSelected: repositories.length === 0,
      selectedRepositoryCount: repositories.length,
    },
    "overview",
  );
  const repo = repositories.join(",");
  const pipelineDateRange = getPipelineDateRange(location.search);
  const pipelineCountsQuery = useFindingStatusCounts({
    repo,
    dateRange: pipelineDateRange,
  });
  const currentScope = {
    accountId: cloud.accountId,
    userId: cloud.identity?.userId,
    repo,
  };
  const periodScope = { ...currentScope, startDate, endDate };

  // Current backlog spans all finding sources and dates, like Priority findings.
  const openFindingFilters = {
    api_version: "v2" as const,
    repo: repo || undefined,
    status: OPEN_FINDING_STATUSES.join(","),
  };
  const currentFindingsQuery = useQuery({
    queryKey: [
      "findings",
      "summary",
      cloud.accountId,
      cloud.identity?.userId,
      openFindingFilters,
    ],
    queryFn: () =>
      securityClient.request({
        operation: "findings_summary",
        parameters: { query: openFindingFilters },
      }),
    select: getOpenFindingsSummary,
    staleTime: 60_000,
  });
  const attentionQuery = useQuery({
    queryKey: [
      "findings",
      cloud.accountId,
      cloud.identity?.userId,
      "overview-attention",
      currentScope,
    ],
    queryFn: () =>
      securityClient.request({
        operation: "findings_list",
        parameters: {
          query: {
            api_version: "v2",
            repo: repo || undefined,
            status: OPEN_FINDING_STATUSES.join(","),
            sort: "sev_desc,date_desc",
            limit: 5,
          },
        },
      }),
    staleTime: 60_000,
  });
  const activityQuery = useQuery({
    queryKey: ["overview", "activity", periodScope],
    queryFn: async () => {
      const activity = await securityClient.request({
        operation: "dashboard_activity",
        parameters: {
          query: { ...getOverviewApiRange(dateRange), repo: repo || undefined },
        },
      });
      return requireOverviewActivitySeries(activity);
    },
    staleTime: 60_000,
  });
  const refreshableQueries = [
    currentFindingsQuery,
    activityQuery,
    ...(cloud.remediationEnabled === true ? [proposedFixesQuery] : []),
    pipelineCountsQuery,
    attentionQuery,
    ...(coverageEnabled && coverageScope.query ? [coverageQuery] : []),
  ];
  const isRefreshing = refreshableQueries.some((query) => query.isFetching);
  const hasData = refreshableQueries.some((query) => query.data != null);
  const isInitiallyLoading = refreshableQueries.some(
    (query) => query.isPending && query.data === undefined,
  );
  const activityDaily = activityQuery.data?.findings.daily ?? undefined;

  function refreshDashboard() {
    for (const query of refreshableQueries) {
      void query.refetch({ cancelRefetch: false });
    }
  }

  return (
    <div className={`${workbenchStyles.collectionPage} df-overview-page`}>
      <WorkbenchNavigation
        actions={
          isPhone ? undefined : (
            <WorkbenchRefreshControls
              showRefresh={hasData}
              isRefreshing={isRefreshing}
              onRefresh={refreshDashboard}
            />
          )
        }
      />
      {banner}

      {isInitiallyLoading ? (
        <span role="status" className="sr-only">
          <FormattedMessage
            id="codexSecurity.overview.loading"
            defaultMessage="Loading overview…"
            description="Loading status while an independently loaded Security overview section is being fetched."
          />
        </span>
      ) : null}

      {cloud.remediationEnabled === true ? (
        <OverviewProposedFixes
          key={idScope.values?.join(",")}
          query={proposedFixesQuery}
          resolvingScope={idScope.isPending}
          scopeRecovery={
            idScope.error
              ? { retry: idScope.refetch, retrying: idScope.isFetching }
              : undefined
          }
        />
      ) : null}

      <section
        aria-labelledby="codex-security-overview-activity-heading"
        className="flex min-w-0 flex-col gap-4"
      >
        <h2 id="codex-security-overview-activity-heading" className="sr-only">
          <FormattedMessage
            id="codexSecurity.overview.activity.title"
            defaultMessage="Activity"
            description="Section heading grouping current severity and selected-period discovery charts."
          />
        </h2>
        <OverviewFindingsCharts
          findings={currentFindingsQuery.data}
          daily={activityDaily}
          repositories={repositories}
          findingsError={overviewRecovery(currentFindingsQuery)}
          trendError={overviewRecovery(activityQuery)}
        />
      </section>

      <OverviewFindingPipeline
        counts={pipelineCountsQuery.data}
        repositories={repositories}
        dateRange={pipelineDateRange}
        onDateRangeChange={(range) =>
          navigate({
            pathname: location.pathname,
            search: getPipelineSearch(location.search, range),
          })
        }
        error={
          pipelineCountsQuery.error &&
          pipelineCountsQuery.data === undefined ? (
            <OverviewUnavailable
              recovery={overviewRecovery(pipelineCountsQuery)}
            />
          ) : undefined
        }
        refreshError={
          pipelineCountsQuery.error &&
          pipelineCountsQuery.data !== undefined ? (
            <RefreshError
              retry={pipelineCountsQuery.refetch}
              retrying={pipelineCountsQuery.isFetching}
            />
          ) : undefined
        }
      />

      <OverviewAttention
        repositories={repositories}
        scanRepositoryIds={idScope.error ? undefined : idScope.values}
        findingsQuery={attentionQuery}
        openFindings={currentFindingsQuery.isSuccess ? currentFindingsQuery.data : undefined}
      />
      {coverageEnabled && (
        <RepositoryCoverage
          coverage={
            coverageScope.query && !coverageQuery.error
              ? coverageQuery.data
              : undefined
          }
          unavailable={
            coverageScope.error
              ? {
                  retry: coverageScope.refetch,
                  retrying: coverageScope.isPending,
                }
              : overviewRecovery(coverageQuery)
          }
        />
      )}
    </div>
  );
}

function CanonicalOverview({ banner }: OverviewBannerProps) {
  const location = useLocation();
  const scopeSearch = new URLSearchParams();
  const selected = new URLSearchParams(location.search);
  scopeSearch.set("status", "");
  for (const key of ["repo_ids", "repo_scope", "repo", "repo_id"]) {
    if (selected.has(key)) scopeSearch.set(key, selected.get(key)!);
  }
  const scope = useCanonicalFindingsScope(scopeSearch.toString());
  if (!scope.query)
    return (
      <div className={workbenchStyles.collectionPage}>
        <WorkbenchNavigation />
        {banner}
        {scope.isPending ? (
          <WorkbenchState variant="panel" loading>
            <FormattedMessage
              id="codexSecurity.overview.loading"
              defaultMessage="Loading overview…"
              description="Loading status while an independently loaded Security overview section is being fetched."
            />
          </WorkbenchState>
        ) : (
          <OverviewUnavailable
            recovery={
              scope.error
                ? { retry: scope.refetch, retrying: scope.isPending }
                : undefined
            }
          />
        )}
      </div>
    );
  return (
    <CanonicalOverviewContent
      banner={banner}
      query={scope.query}
      repositoryMetadata={scope.repositories}
    />
  );
}

function CanonicalOverviewContent({
  query,
  repositoryMetadata,
  banner,
}: {
  query: CanonicalFindingsQuery;
  repositoryMetadata: readonly OverviewRepositoryMetadata[];
} & OverviewBannerProps) {
  const cloud = useCloud();
  const isPhone = useMediaQuery("(max-width: 639px)");
  const coverageEnabled = cloud.repositoryCoverageEnabled === true;
  const proposedFixesQuery = useProposedFixesQuery(
    query.repo_id?.split(",").filter(Boolean) ?? [],
  );
  const location = useLocation();
  const navigate = useNavigate();
  const dateRange = getOverviewPresetRange(7);
  const { startDate, endDate } = dateRange;
  const repositories = query.repo_id?.split(",").filter(Boolean) ?? [];
  usePageView(
    {
      page: "overview",
      allRepositoriesSelected: repositories.length === 0,
      selectedRepositoryCount: repositories.length,
    },
    "overview",
  );
  const repo = repositories.join(",");
  const coverageQuery = useOverviewRepositoryCoverage(repositories);
  const summaryQuery = getCanonicalFindingsSummaryQuery(query);
  const pipelineDateRange = getPipelineDateRange(location.search);
  const pipelineCountsQuery = useFindingStatusCounts({
    canonical: {
      ...summaryQuery,
      ...(pipelineDateRange ? getOverviewApiRange(pipelineDateRange) : {}),
    },
  });
  const currentScope = {
    accountId: cloud.accountId,
    userId: cloud.identity?.userId,
    repo,
  };
  const periodScope = { ...currentScope, startDate, endDate };
  const currentFindingsQuery = useQuery({
    queryKey: canonicalFindingsKeys.summary({
      accountId: cloud.accountId,
      userId: cloud.identity?.userId,
      query: summaryQuery,
    }),
    queryFn: () =>
      securityClient.request({
        operation: "canonical_findings_summary",
        parameters: { query: summaryQuery },
      }),
    select: canonicalOpenFindings,
    staleTime: 60_000,
  });
  const attentionQueryParameters: CanonicalFindingsQuery = {
    ...query,
    status: OPEN_FINDING_STATUSES.join(","),
    sort: "sev_desc",
    cursor: undefined,
    limit: 5,
  };
  const attentionQuery = useQuery({
    queryKey: canonicalFindingsKeys.list({
      accountId: cloud.accountId,
      userId: cloud.identity?.userId,
      query: attentionQueryParameters,
    }),
    queryFn: () =>
      securityClient.request({
        operation: "canonical_findings_list",
        parameters: { query: attentionQueryParameters },
      }),
    staleTime: 60_000,
  });
  const activityQuery = useQuery({
    queryKey: [
      "canonical-findings",
      cloud.accountId,
      cloud.identity?.userId,
      "overview-activity",
      periodScope,
    ],
    queryFn: async () => {
      const activity = await securityClient.request({
        operation: "dashboard_activity",
        parameters: {
          query: { ...getOverviewApiRange(dateRange), repo: repo || undefined },
        },
      });
      return requireOverviewActivitySeries(activity);
    },
    staleTime: 60_000,
  });
  const fixedActivityQuery = useQuery({
    queryKey: [
      "canonical-findings",
      cloud.accountId,
      cloud.identity?.userId,
      "overview-fixed-activity",
      periodScope,
    ],
    enabled: cloud.showFixedFindingsInOverview === true,
    queryFn: () =>
      securityClient.request({
        operation: "dashboard_fixed_activity",
        parameters: {
          query: { ...getOverviewApiRange(dateRange), repo: repo || undefined },
        },
      }),
    staleTime: 60_000,
  });
  const refreshableQueries = [
    ...(cloud.showFixedFindingsInOverview === true ? [fixedActivityQuery] : []),
    currentFindingsQuery,
    activityQuery,
    ...(cloud.remediationEnabled === true ? [proposedFixesQuery] : []),
    ...(pipelineDateRange ? [pipelineCountsQuery] : []),
    attentionQuery,
    ...(coverageEnabled ? [coverageQuery] : []),
  ];
  const isRefreshing = refreshableQueries.some((value) => value.isFetching);
  const hasData = refreshableQueries.some((value) => value.data != null);
  const isInitiallyLoading = refreshableQueries.some(
    (query) => query.isPending && query.data === undefined,
  );
  const activityDaily = activityQuery.data?.findings.daily ?? undefined;
  function refreshDashboard() {
    for (const query of refreshableQueries) {
      void query.refetch({ cancelRefetch: false });
    }
  }

  return (
    <div className={`${workbenchStyles.collectionPage} df-overview-page`}>
      <WorkbenchNavigation
        actions={
          isPhone ? undefined : (
            <WorkbenchRefreshControls
              showRefresh={hasData}
              isRefreshing={isRefreshing}
              onRefresh={refreshDashboard}
            />
          )
        }
      />
      {banner}

      {isInitiallyLoading ? (
        <span role="status" className="sr-only">
          <FormattedMessage
            id="codexSecurity.overview.loading"
            defaultMessage="Loading overview…"
            description="Loading status while an independently loaded Security overview section is being fetched."
          />
        </span>
      ) : null}

      {cloud.remediationEnabled === true ? (
        <OverviewProposedFixes
          key={repo}
          repo={repo}
          query={proposedFixesQuery}
          findings={
            attentionQuery.isSuccess ? attentionQuery.data.items : undefined
          }
        />
      ) : null}

      <section
        aria-labelledby="codex-security-overview-activity-heading"
        className="flex min-w-0 flex-col gap-4"
      >
        <h2 id="codex-security-overview-activity-heading" className="sr-only">
          <FormattedMessage
            id="codexSecurity.overview.activity.title"
            defaultMessage="Activity"
            description="Section heading grouping current severity and selected-period discovery charts."
          />
        </h2>
        <OverviewFindingsCharts
          canonical
          findings={currentFindingsQuery.data?.findings}
          daily={activityDaily}
          repositories={repositories}
          findingsError={overviewRecovery(currentFindingsQuery)}
          trendError={overviewRecovery(activityQuery)}
          fixedActivity={
            cloud.showFixedFindingsInOverview === true
              ? {
                  daily: fixedActivityQuery.data?.daily,
                  unavailable: overviewRecovery(fixedActivityQuery),
                }
              : undefined
          }
        />
      </section>

      <OverviewFindingPipeline
        canonical
        counts={pipelineCountsQuery.data}
        repositories={repositories}
        dateRange={pipelineDateRange}
        onDateRangeChange={(range) =>
          navigate({
            pathname: location.pathname,
            search: getPipelineSearch(location.search, range),
          })
        }
        error={
          pipelineCountsQuery.error &&
          pipelineCountsQuery.data === undefined ? (
            <OverviewUnavailable
              recovery={overviewRecovery(pipelineCountsQuery)}
            />
          ) : undefined
        }
        refreshError={
          pipelineCountsQuery.error &&
          pipelineCountsQuery.data !== undefined ? (
            <RefreshError
              retry={pipelineCountsQuery.refetch}
              retrying={pipelineCountsQuery.isFetching}
            />
          ) : undefined
        }
      />

      <OverviewAttention
        canonical
        repositoryMetadata={repositoryMetadata}
        repositories={repositories}
        scanRepositoryIds={repositories}
        findingsQuery={attentionQuery}
        openFindings={
          currentFindingsQuery.isSuccess
            ? currentFindingsQuery.data.findings
            : undefined
        }
      />
      {coverageEnabled && (
        <RepositoryCoverage
          coverage={coverageQuery.error ? undefined : coverageQuery.data}
          unavailable={overviewRecovery(coverageQuery)}
        />
      )}
    </div>
  );
}
