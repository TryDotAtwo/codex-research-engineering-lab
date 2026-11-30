import { useFindingDetailUrls } from "../use-finding-detail-urls";
import { findingDetailSearch } from "./finding-navigation";
import { useQuery } from "@tanstack/react-query";
import clsx from "clsx";
import { useId } from "react";
import { useLocation } from "react-router";
import { FormattedMessage, FormattedNumber, useIntl } from "react-intl";

import { useCloud } from "../app-context";
import { securityClient } from "../client";
import { AppLink } from "../link";
import { visibleScanRunQuery } from "../scan-list-queries";
import type { CanonicalFinding } from "./canonical-findings-query";
import type { OverviewRepositoryMetadata } from "./overview-canonical";
import type { DefenseFactoryResponse } from "../contract";
import { repositoryLabel, RequestRetry, RefreshError } from "../ui";
import { FindingSeverityBadge } from "./finding-badges";
import type { OpenFindingsSummary } from "./findings-summary";
import { OPEN_FINDING_STATUSES } from "./findings-utils";
import { WorkbenchLink } from "./controls";
import { WorkbenchIcon } from "./icons";
import { WorkbenchSkeleton, WorkbenchState } from "./layout";
import { OverviewEmptyCard } from "./overview-components";
import type { Finding } from "./types";
import "./table.css";

const attentionRowClassName =
  "flex min-h-20 items-center gap-3 border-t border-token-border-light p-5 first:border-t-0 max-sm:grid max-sm:grid-cols-[auto_minmax(0,1fr)] max-sm:items-start max-sm:p-4 [&>:first-child]:shrink-0";
const attentionHeaderActionClassName =
  "inline-flex min-h-8 items-center gap-2 px-2 text-[14px] text-token-text-secondary";

export function OverviewAttention({
  repositories,
  scanRepositoryIds,
  findingsQuery,
  openFindings,
  canonical = false,
  repositoryMetadata = [],
}: {
  repositories: string[];
  scanRepositoryIds: readonly string[] | undefined;
  openFindings?: OpenFindingsSummary;
  canonical?: boolean;
  repositoryMetadata?: readonly OverviewRepositoryMetadata[];
  findingsQuery: {
    data?:
      | DefenseFactoryResponse<"findings_list">
      | DefenseFactoryResponse<"canonical_findings_list">;
    isPending: boolean;
    isFetching: boolean;
    error: unknown;
    refetch: () => unknown;
  };
}) {
  const cloud = useCloud();
  const intl = useIntl();
  const headingId = useId();
  const search = new URLSearchParams({
    status: OPEN_FINDING_STATUSES.join(","),
    sort: "sev_desc,date_desc",
  });
  if (repositories.length > 0)
    search.set(canonical ? "repo_id" : "repo", repositories.join(","));
  const findings = findingsQuery.data?.items ?? [];
  const total = findingsQuery.data?.total;
  const isLoading = findingsQuery.isPending && findingsQuery.data === undefined;
  // A partial page can have holes from stale findings. Use the scoped summary
  // to confirm that such a page has no critical or high findings.
  const summaryHasPriority = openFindings?.by_severity.some(
    ({ key, count }) => count > 0 && (key === "critical" || key === "high"),
  );
  const isEmpty =
    findingsQuery.data !== undefined &&
    (findingsQuery.data.next_cursor == null || summaryHasPriority === false) &&
    !findings.some((finding) => {
      const severity =
        "severity" in finding ? finding.severity.level : finding.criticality;
      return severity === "critical" || severity === "high";
    });
  const history = useQuery({
    ...visibleScanRunQuery(securityClient, cloud, scanRepositoryIds),
    enabled: isEmpty && scanRepositoryIds !== undefined,
  });
  const beforeFirstScan =
    scanRepositoryIds !== undefined &&
    history.isSuccess &&
    !history.isFetching &&
    history.data === false;

  return (
    <section
      className={clsx("flex min-w-0 flex-col", isEmpty ? "gap-3" : "gap-5")}
      aria-labelledby={headingId}
    >
      <div
        className={clsx(
          "flex items-center justify-between gap-4",
          isEmpty ? "min-h-6" : "min-h-8",
        )}
      >
        <h2
          id={headingId}
          className={clsx(
            "m-0 text-[16px] leading-6",
            isEmpty ? "font-medium" : "font-semibold",
          )}
        >
          <FormattedMessage
            id="defenseFactory.overview.attention.priorityTitle"
            defaultMessage="Priority findings"
            description="Overview section heading for the highest-severity open findings in the selected repository scope."
          />
        </h2>
        {!isEmpty && total != null && total > 0 ? (
          <AppLink
            to={`/findings?${search}`}
            className={clsx(
              attentionHeaderActionClassName,
              "rounded-[8px] no-underline hover:bg-token-bg-secondary-surface hover:text-token-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current [&_svg]:text-token-text-primary",
            )}
            aria-label={intl.formatMessage(
              {
                id: "defenseFactory.overview.attention.viewCount",
                defaultMessage:
                  "View {count, plural, one {# priority finding} other {# priority findings}}",
                description:
                  "Accessible label for the count and arrow in the overview Priority findings header. Opens all open findings, sorted by severity, in the same repository scope. Count is the total matching findings, including those beyond the preview.",
              },
              { count: total },
            )}
          >
            <FormattedNumber value={total} />
            <WorkbenchIcon name="forward" />
          </AppLink>
        ) : isLoading ? (
          <span className={attentionHeaderActionClassName} aria-hidden>
            <WorkbenchSkeleton className="h-4 w-10" />
          </span>
        ) : null}
      </div>
      <div
        className={
          isEmpty
            ? undefined
            : "overflow-clip rounded-[12px] border border-token-border-light"
        }
        aria-busy={findingsQuery.isFetching}
      >
        <div className="relative grid min-w-0">
          <div
            className={clsx(
              "pointer-events-none inset-0 z-1 col-start-1 row-start-1 min-w-0",
              isLoading
                ? "visible static overflow-visible opacity-100"
                : "invisible absolute overflow-hidden opacity-0 motion-safe:[transition:opacity_240ms_ease-out,visibility_0s_linear_240ms] [&_*]:animate-none",
            )}
            aria-hidden
            inert
          >
            {Array.from({ length: 5 }, (_, index) => (
              <div key={index} className={attentionRowClassName}>
                <WorkbenchSkeleton className="h-5 w-16 shrink-0 rounded-md" />
                <WorkbenchSkeleton className="h-4 w-1/2 max-sm:w-full" />
                <WorkbenchSkeleton className="h-8 w-14 shrink-0 rounded-full max-sm:col-start-2 max-sm:justify-self-start sm:ms-auto" />
              </div>
            ))}
          </div>
          {!isLoading ? (
            <div className="col-start-1 row-start-1 min-w-0">
              {isEmpty ? (
                <OverviewEmptyCard
                  icon={<WorkbenchIcon name="findings" />}
                  title={
                    <FormattedMessage
                      id="defenseFactory.overview.attention.emptyTitle"
                      defaultMessage="No priority findings"
                      description="Overview card heading when the repository scope has no open critical or high findings."
                    />
                  }
                >
                  {beforeFirstScan ? (
                    <FormattedMessage
                      id="defenseFactory.overview.attention.firstScan"
                      defaultMessage="Run a scan to check for critical and high severity issues."
                      description="Overview guidance when the repository scope has no scan history."
                    />
                  ) : (
                    <FormattedMessage
                      id="defenseFactory.overview.attention.noPriorityFindings"
                      defaultMessage="No open critical or high findings."
                      description="Overview message when there are no open critical or high findings and scan history is present or unknown."
                    />
                  )}
                </OverviewEmptyCard>
              ) : findings.length === 0 ? (
                <WorkbenchState
                  variant="panel"
                  action={
                    findingsQuery.error && findingsQuery.data === undefined ? (
                      <RequestRetry
                        retry={findingsQuery.refetch}
                        retrying={findingsQuery.isFetching}
                      />
                    ) : undefined
                  }
                >
                  {findingsQuery.error && findingsQuery.data === undefined ? (
                    <FormattedMessage
                      id="codexSecurity.workbench.findings.table.error"
                      defaultMessage="Findings could not be loaded."
                      description="Privacy-preserving error when authorized findings cannot be retrieved."
                    />
                  ) : (
                    <FormattedMessage
                      id="defenseFactory.overview.attention.incomplete"
                      defaultMessage="No findings available in this preview."
                      description="Fallback when the first findings page has no visible rows but later pages may contain findings."
                    />
                  )}
                </WorkbenchState>
              ) : (
                <ul className="m-0 list-none p-0" aria-labelledby={headingId}>
                  {findings.map((finding) => (
                    <AttentionFindingRow
                      key={finding.id}
                      finding={finding}
                      repositoryMetadata={repositoryMetadata}
                      search={`?${search}`}
                    />
                  ))}
                </ul>
              )}
            </div>
          ) : null}
        </div>
      </div>
      {findingsQuery.error && findingsQuery.data !== undefined ? (
        <RefreshError
          retry={findingsQuery.refetch}
          retrying={findingsQuery.isFetching}
        />
      ) : null}
    </section>
  );
}

function AttentionFindingRow({
  finding,
  search,
  repositoryMetadata,
}: {
  finding: Finding | CanonicalFinding;
  repositoryMetadata: readonly OverviewRepositoryMetadata[];
  search: string;
}) {
  const { canonicalFindingUrl, findingUrl } = useFindingDetailUrls();
  const intl = useIntl();
  const location = useLocation();
  const canonical = "severity" in finding;
  const titleText =
    finding.title ??
    intl.formatMessage({
      id: "defenseFactory.overview.attention.untitled",
      defaultMessage: "Untitled finding",
      description: "Fallback when a canonical finding has no title.",
    });
  const repository = repositoryMetadata.find(
    (item) => item.repo_id === finding.repo_id,
  );
  const repoUrl =
    "repo_url" in finding ? finding.repo_url : repository?.repo_url;
  const repositoryName = repoUrl
    ? repositoryLabel(repoUrl)
    : (repository?.repository_full_name ?? finding.repo_id);

  return (
    <li
      className={clsx(
        attentionRowClassName,
        "df-table-row df-overview-reveal df-overview-reveal--attention",
      )}
    >
      <FindingSeverityBadge
        severity={canonical ? finding.severity.level : finding.criticality}
      />
      <span className="min-w-0 flex-1 text-[14px] leading-5 wrap-anywhere">
        <FormattedMessage
          id="defenseFactory.overview.attention.findingLabel"
          defaultMessage="{title} — {repository}"
          description="Priority finding row on the security overview. Title is the finding title; repository is the repository name. Both identify the finding next to its severity badge and View link."
          values={{ title: titleText, repository: repositoryName }}
        />
      </span>
      <WorkbenchLink
        color="outlineSurface"
        size="compact"
        className="df-table-row-link shrink-0 cursor-pointer rounded-full! max-sm:col-start-2 max-sm:justify-self-start"
        state={{
          ...location.state,
          findingSourcePage: "overview",
        }}
        to={{
          pathname: canonical
            ? canonicalFindingUrl(finding.id)
            : findingUrl(finding.id),
          search: findingDetailSearch(search, canonical),
        }}
        aria-label={intl.formatMessage(
          {
            id: "defenseFactory.overview.attention.viewFinding",
            defaultMessage: "View finding: {title}",
            description:
              "Accessible label for the View link in a Priority findings row on the overview. Opens the finding detail; title is the finding title.",
          },
          { title: titleText },
        )}
      >
        <FormattedMessage
          id="defenseFactory.overview.attention.view"
          defaultMessage="View"
          description="Short link label on each Priority findings row in the security overview. Opens that finding's details."
        />
      </WorkbenchLink>
    </li>
  );
}
