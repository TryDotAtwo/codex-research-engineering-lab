import { useQuery } from "@tanstack/react-query";
import { FormattedDate, FormattedMessage, useIntl } from "react-intl";
import { useLocation } from "react-router";

import { AppLink } from "../link";
import { useCloud } from "../app-context";
import { NewScanLink } from "../billing-plan-access";
import { securityClient } from "../client";
import { statusLabel } from "../labels";
import { RefreshError, RequestRetry } from "../ui";
import { WorkbenchSkeleton, WorkbenchStatusBadge } from "./layout";
import { canonicalFindingsKeys } from "./canonical-findings-query";
import { canonicalOpenFindings } from "./overview-canonical";
import { getOpenFindingsSummary } from "./findings-summary";
import { OPEN_FINDING_STATUSES } from "./findings-utils";
import {
  getGithubConnectorIdFromRepositoryId,
  PUBLIC_GITHUB_CONNECTOR_ID,
} from "../repository-connector";

export function RepositoryScanActivity({
  loading = false,
  configurationId,
  configurationRecordIds = [],
  repoConnectorId,
  repoId,
  repoUrl,
}: {
  loading?: boolean;
  configurationId?: string;
  configurationRecordIds?: string[];
  repoConnectorId?: string | null;
  repoId: string;
  repoUrl?: string;
}) {
  const intl = useIntl();
  const cloud = useCloud();
  const location = useLocation();
  const queryScope = [
    cloud.accountId,
    cloud.identity?.userId ?? "none",
    repoConnectorId ?? "none",
    repoId,
  ];
  const workflowQuery = useQuery({
    queryKey: ["repository-workflow-activity", ...queryScope],
    queryFn: () =>
      securityClient.request({
        operation: "workflow_list",
        parameters: {
          query: { repo_id: repoId, limit: 10, include_ownership: true },
        },
      }),
    enabled: !loading && Boolean(repoUrl),
    staleTime: 15_000,
  });
  const commitQuery = useQuery({
    queryKey: ["repository-commit-activity", ...queryScope, configurationId],
    queryFn: () =>
      securityClient.request({
        operation: "monitoring_scans",
        parameters: {
          path: { id: configurationId ?? "" },
          query: { limit: 10 },
        },
      }),
    enabled: !loading && Boolean(configurationId) && Boolean(repoUrl),
    staleTime: 15_000,
  });

  // The plugin bridge does not expose an HTTP status with tool errors. Hide a
  // source's cached page after any failed refresh so revoked access cannot
  // leave repository or scan metadata visible.
  const workflowPage = workflowQuery.error ? undefined : workflowQuery.data;
  const commitPage = commitQuery.error ? undefined : commitQuery.data;
  const scanStartTimes: string[] = [];
  const historyQuery = new URLSearchParams({
    repo_id: repoId,
    ...(repoUrl ? { repo: repoUrl } : {}),
  });
  if (configurationId) {
    historyQuery.set("scan_configuration_id", configurationId);
  }
  for (const run of workflowPage?.items ?? []) {
    if (
      !/^wfr_[0-9a-f]{64}$/.test(run.run_id) ||
      run.repo_id !== repoId ||
      (repoConnectorId != null
        ? (run.repo_connector_id ?? null) !== repoConnectorId
        : run.repo_connector_id
        ? !repoId.startsWith(`github-${run.repo_connector_id}:`)
        : repoId.includes(":"))
    ) {
      continue;
    }
    scanStartTimes.push(run.created_at);
  }
  for (const scan of commitPage?.items ?? []) {
    if (
      !configurationId ||
      !configurationRecordIds.includes(scan.scan_configuration_id) ||
      scan.scan_input.repo_id !== repoId ||
      (scan.scan_input.repo_connector_id ?? null) !== (repoConnectorId ?? null)
    ) {
      continue;
    }
    scanStartTimes.push(scan.started_at);
  }
  scanStartTimes.sort((left, right) => Date.parse(right) - Date.parse(left));
  const isLoading =
    loading ||
    (!workflowQuery.data && workflowQuery.isPending) ||
    (Boolean(configurationId) && !commitQuery.data && commitQuery.isPending);
  const hasError =
    workflowQuery.isError || (Boolean(configurationId) && commitQuery.isError);
  const retry = () => {
    if (workflowQuery.isError) void workflowQuery.refetch();
    if (configurationId && commitQuery.isError) void commitQuery.refetch();
  };

  const latestStartedAt = scanStartTimes[0];
  const hasMore = Boolean(workflowPage?.next_cursor || commitPage?.next_cursor);
  // An empty visible count is not proof of no scans: a page can contain rows
  // excluded by identity checks, or another source can still be loading/failed.
  const emptyHistory =
    !loading &&
    workflowQuery.isSuccess &&
    workflowPage?.items.length === 0 &&
    (!configurationId ||
      (commitQuery.isSuccess && commitPage?.items.length === 0)) &&
    !hasMore;
  const setupConnectorId = getGithubConnectorIdFromRepositoryId(repoId);
  const setupScopeMatches =
    repoConnectorId == null ||
    (setupConnectorId
      ? setupConnectorId === repoConnectorId
      : repoConnectorId === PUBLIC_GITHUB_CONNECTOR_ID);
  const newScanSearch = new URLSearchParams({
    repo_id: repoId,
    ...(repoUrl ? { repo: repoUrl } : {}),
  });

  return (
    <section
      className="df-repository-activity"
      aria-label={intl.formatMessage({
        id: "codexSecurity.workbench.repositories.scanActivity.heading",
        defaultMessage: "Scan activity",
        description:
          "Section heading on a repository overview for the current user's visible repository and commit scans.",
      })}
    >
      <dl className="df-repository-summary border-token-border-light grid grid-cols-3 overflow-hidden rounded-[12px] border">
        <div
          className="df-repository-summary-cell flex min-h-20 min-w-0 flex-col items-center justify-center gap-1 p-3 text-center tabular-nums"
          aria-busy={isLoading && !hasError}
        >
          <dt className="text-token-text-tertiary order-1 text-[12px] leading-[18px]">
            <FormattedMessage
              id="codexSecurity.workbench.repositories.summary.lastScanUtc.label"
              defaultMessage="Last scan (UTC)"
              description="Short label below the repository overview's latest accessible scan start time, displayed in Coordinated Universal Time rather than the viewer's local time."
            />
          </dt>
          <dd className="text-token-text-primary max-w-full text-[18px] leading-7">
            {hasError ? (
              <RefreshError
                retry={retry}
                retrying={workflowQuery.isFetching || commitQuery.isFetching}
              >
                <FormattedMessage
                  id="codexSecurity.workbench.repositories.scanActivity.loadError"
                  defaultMessage="Scans couldn’t be loaded. Retry."
                  description="Tooltip and screen-reader message for the icon-only retry action replacing the last scan timestamp on a repository overview. Retrying reloads failed scan sources for both the timestamp and recent scan count."
                />
              </RefreshError>
            ) : isLoading ? (
              <WorkbenchSkeleton className="h-7 w-32" />
            ) : latestStartedAt ? (
              <time
                className="block text-[16px] leading-6 text-balance"
                dateTime={latestStartedAt}
              >
                <FormattedDate
                  value={latestStartedAt}
                  year="numeric"
                  month="short"
                  day="numeric"
                  hour="numeric"
                  minute="2-digit"
                  timeZone="UTC"
                />
              </time>
            ) : (
              <span className="text-token-text-secondary text-[14px] leading-5">
                <FormattedMessage
                  id="codexSecurity.workbench.repositories.summary.lastScan.empty"
                  defaultMessage="No scans yet"
                  description="Compact empty value replacing the last scan timestamp on a repository overview when no scans are visible to the current user."
                />
              </span>
            )}
          </dd>
        </div>
        <div
          aria-busy={isLoading && !hasError}
          className="df-repository-summary-cell flex min-h-20 min-w-0 flex-col items-center justify-center gap-1 p-3 text-center tabular-nums"
        >
          <dt className="text-token-text-tertiary order-1 text-[12px] leading-[18px]">
            <FormattedMessage
              id="codexSecurity.workbench.repositories.summary.recentScans.label"
              defaultMessage="Recent scans"
              description="Number of accessible scans in the loaded recent repository and commit scan pages, not an all-time total."
            />
          </dt>
          <dd className="text-token-text-primary max-w-full text-[18px] leading-7">
            {isLoading && !hasError ? (
              <WorkbenchSkeleton className="h-7 w-10" />
            ) : hasError ? (
              "—"
            ) : (
              <AppLink
                to={`/repositories/${encodeURIComponent(
                  repoId,
                )}/scans?${historyQuery}`}
                className="hover:underline"
              >
                {intl.formatNumber(scanStartTimes.length)}
                {hasMore ? "+" : ""}
              </AppLink>
            )}
          </dd>
        </div>
        <RepositoryFindingSummary
          loading={loading}
          repoId={repoId}
          repoUrl={repoUrl}
        />
      </dl>
      {emptyHistory && repoUrl && setupScopeMatches && cloud.githubConnected !== false && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-token-border-light p-4">
          <div className="min-w-0 flex-1 basis-48 space-y-1">
            <h3 className="text-base font-medium">
              <FormattedMessage
                id="codexSecurity.workbench.repositories.firstScan.title"
                defaultMessage="Start scanning this repository"
                description="Guidance on a repository overview after all relevant scan-history sources successfully return no scans."
              />
            </h3>
            <p className="text-sm text-secondary">
              <FormattedMessage
                id="codexSecurity.workbench.repositories.firstScan.description"
                defaultMessage="Create a scan to check this repository for security findings."
                description="Explains the next step for an unscanned repository without implying that an empty findings count proves it has never been scanned."
              />
            </p>
          </div>
          <NewScanLink
            to={`/scans/new?${newScanSearch}`}
            state={{ backgroundLocation: location }}
          >
            <FormattedMessage
              id="defenseFactory.navigation.newScan"
              defaultMessage="New Scan"
              description="Button label in Codex Security Cloud that opens the New Scan configuration drawer without starting a scan."
            />
          </NewScanLink>
        </div>
      )}
    </section>
  );
}

function RepositoryFindingSummary({
  loading,
  repoId,
  repoUrl,
}: {
  loading: boolean;
  repoId: string;
  repoUrl?: string;
}) {
  const cloud = useCloud();
  const intl = useIntl();
  const canonical = cloud.canonicalFindingsEnabled === true;
  const status = OPEN_FINDING_STATUSES.join(",");
  const canonicalQuery = { repo_id: repoId, status };
  const rawQuery = { api_version: "v2" as const, repo: repoUrl, status };
  const findingsQuery = useQuery({
    queryKey: canonical
      ? canonicalFindingsKeys.repositorySummary({
          accountId: cloud.accountId,
          userId: cloud.identity?.userId,
          query: canonicalQuery,
        })
      : [
          "findings",
          cloud.accountId,
          cloud.identity?.userId,
          "repository-summary",
          repoId,
          rawQuery,
        ],
    queryFn: async () => {
      if (canonical) {
        return canonicalOpenFindings(
          await securityClient.request({
            operation: "canonical_findings_summary",
            parameters: { query: canonicalQuery },
          }),
        );
      }
      const summary = await securityClient.request({
        operation: "findings_summary",
        parameters: { query: rawQuery },
      });
      return { findings: getOpenFindingsSummary(summary) };
    },
    enabled: !loading && (canonical ? Boolean(repoId) : Boolean(repoUrl)),
    staleTime: 15_000,
  });
  const findings = findingsQuery.error
    ? undefined
    : findingsQuery.data?.findings;
  return (
    <div
      aria-busy={findingsQuery.isPending}
      className="df-repository-summary-cell flex min-h-20 min-w-0 flex-col items-center justify-center gap-1 p-3 text-center tabular-nums"
    >
      <dt className="text-token-text-tertiary order-1 text-[12px] leading-[18px]">
        <FormattedMessage
          id="codexSecurity.workbench.repositories.summary.openFindings.label"
          defaultMessage="{count} open findings"
          description="Current open finding count for this repository. Count is a localized number or a dash when unavailable."
          values={{
            count: findings ? intl.formatNumber(findings.open_total) : "—",
          }}
        />
      </dt>
      <dd className="text-token-text-primary flex max-w-full flex-wrap items-center justify-center gap-3 text-[18px] leading-7">
        {findingsQuery.error ? (
          <RequestRetry
            retry={findingsQuery.refetch}
            retrying={findingsQuery.isFetching}
          />
        ) : findingsQuery.isPending ? (
          <WorkbenchSkeleton className="h-7 w-32" />
        ) : (
          (["critical", "high"] as const).map((severity) => (
            <span
              key={severity}
              className="inline-flex items-center gap-1.5 font-semibold"
            >
              {findings
                ? intl.formatNumber(
                    findings.by_severity.find((item) => item.key === severity)
                      ?.count ?? 0,
                  )
                : "—"}
              <WorkbenchStatusBadge variant={severity}>
                {statusLabel(intl, severity)}
              </WorkbenchStatusBadge>
            </span>
          ))
        )}
      </dd>
    </div>
  );
}
