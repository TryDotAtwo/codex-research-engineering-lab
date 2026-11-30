import { useQuery } from "@tanstack/react-query";
import { defineMessage, FormattedMessage, useIntl } from "react-intl";
import { useLocation, useSearchParams } from "react-router";

import { useCloud } from "../app-context";
import { securityClient } from "../client";
import { ExternalLink } from "../link";
import { scanListData, scanQueryIdentityKey } from "../scan-list-queries";
import { DateTime, RequestState } from "../ui";
import { WorkbenchState, WorkbenchStatusBadge, WorkbenchTableFooter } from "./layout";
import { WorkbenchPagination } from "./pagination";
import { WorkbenchResponsiveTable } from "./responsive-table";
import { workbenchStyles } from "./styles";
import Table from "./table";
import { appendPreviousPage, hasPreviousPage, restorePreviousPage } from "./table-pagination";

const startedLabel = defineMessage({
  id: "codexSecurity.repository.securityReview.column.started",
  defaultMessage: "Started",
  description: "When the Security Review run started.",
});

const completedLabel = defineMessage({
  id: "codexSecurity.repository.securityReview.column.completed",
  defaultMessage: "Completed",
  description: "When the Security Review run finished, if available.",
});

const reviewFields = [
  {
    id: "pullRequest",
    label: defineMessage({
      id: "codexSecurity.repository.securityReview.column.pullRequest",
      defaultMessage: "Pull request",
      description: "Pull request associated with a Security Review run.",
    }),
    sort: null,
    headerClassName: "px-4 py-3",
    cellClassName: "min-h-12 items-center py-3",
  },
  {
    id: "status",
    label: defineMessage({
      id: "codexSecurity.repository.securityReview.column.status",
      defaultMessage: "Status",
      description: "Security Review run status column.",
    }),
    sort: null,
    headerClassName: "px-4 py-3",
    cellClassName: "min-h-12 items-center py-3",
  },
  {
    id: "commit",
    label: defineMessage({
      id: "codexSecurity.repository.securityReview.column.commit",
      defaultMessage: "Commit",
      description: "Commit reviewed by Security Review.",
    }),
    sort: null,
    headerClassName: "px-4 py-3",
    cellClassName: "min-h-12 items-center py-3",
  },
  {
    id: "started",
    stackedFullWidth: true,
    label: startedLabel,
    sort: null,
    headerClassName: "px-4 py-3",
    cellClassName: "min-h-12 items-center py-3",
  },
  {
    id: "completed",
    stackedFullWidth: true,
    label: completedLabel,
    sort: null,
    headerClassName: "px-4 py-3",
    cellClassName: "min-h-12 items-center py-3",
  },
] as const;

export function RepositorySecurityReviews({
  repoId,
  repoConnectorId,
}: {
  repoId: string;
  repoConnectorId?: string;
}) {
  const cloud = useCloud();
  const intl = useIntl();
  const [search, setSearch] = useSearchParams();
  const location = useLocation();
  const cursor = search.get("cursor") ?? undefined;
  const query = useQuery({
    queryKey: [
      "repository-security-review-runs",
      ...scanQueryIdentityKey(cloud),
      repoId,
      repoConnectorId,
      cursor,
    ],
    queryFn: () =>
      securityClient.request({
        operation: "security_review_runs",
        parameters: { query: { repo_id: repoId, limit: 25, cursor } },
      }),
    enabled: cloud.securityReviewRolloutEnabled === true,
    staleTime: 15_000,
    refetchInterval: (state) =>
      state.state.data?.items.some((run) => run.status === "running") ? 15_000 : false,
  });
  if (cloud.securityReviewRolloutEnabled !== true) return null;
  const page = scanListData(query);
  return (
    <section
      className={workbenchStyles.table}
      aria-label={intl.formatMessage({
        id: "codexSecurity.repository.securityReview.history",
        defaultMessage: "Security review history",
        description: "Security Review runs visible to the current caller for this repository.",
      })}
    >
      <WorkbenchResponsiveTable fields={reviewFields} minWidth={900}>
        {({ columnCount, renderCells }) =>
          !page ? (
            <Table.Row>
              <Table.Cell colSpan={columnCount} divClassName="w-full">
                <WorkbenchState variant="table">
                  <RequestState error={query.error} retry={() => query.refetch()}>
                    <FormattedMessage
                      id="codexSecurity.repository.securityReview.historyError"
                      defaultMessage="Couldn’t load security reviews."
                      description="Security Review history failed to load."
                    />
                  </RequestState>
                </WorkbenchState>
              </Table.Cell>
            </Table.Row>
          ) : page.items.length === 0 ? (
            <Table.Row>
              <Table.Cell colSpan={columnCount} divClassName="w-full">
                <WorkbenchState variant="table">
                  <FormattedMessage
                    id="codexSecurity.repository.securityReview.activityEmpty"
                    defaultMessage="No security reviews to show yet."
                    description="No recorded Security Review runs are visible for this repository."
                  />
                </WorkbenchState>
              </Table.Cell>
            </Table.Row>
          ) : (
            page.items.map((run) => (
              <Table.Row key={run.review_run_id}>
                {renderCells({
                  pullRequest: (
                    <ExternalLink
                      href={`${run.repo_url.replace(/\/$/, "")}/pull/${run.pull_request_number}`}
                      className="text-token-text-primary font-medium hover:underline"
                    >
                      <FormattedMessage
                        id="codexSecurity.repository.securityReview.pullRequest"
                        defaultMessage="PR #{number}"
                        description="Link to the pull request reviewed by Security Review."
                        values={{ number: String(run.pull_request_number) }}
                      />
                    </ExternalLink>
                  ),
                  status: (
                    <WorkbenchStatusBadge
                      variant={
                        run.status === "completed"
                          ? "success"
                          : run.status === "failed"
                            ? "danger"
                            : "info"
                      }
                    >
                      <FormattedMessage
                        id="codexSecurity.repository.securityReview.runStatus"
                        defaultMessage="{status, select, completed {Completed} failed {Failed} other {Running}}"
                        description="Whether a Security Review run completed, failed, or is running."
                        values={{ status: run.status }}
                      />
                    </WorkbenchStatusBadge>
                  ),
                  commit: run.head_commit_sha ? (
                    <code title={run.head_commit_sha}>{run.head_commit_sha.slice(0, 7)}</code>
                  ) : (
                    "—"
                  ),
                  started: (
                    <span className="inline-flex flex-wrap gap-x-2">
                      <span className="text-token-text-tertiary min-[900px]:hidden">
                        <FormattedMessage {...startedLabel} />
                      </span>
                      <DateTime value={run.started_at} />
                    </span>
                  ),
                  completed: (
                    <span className="inline-flex flex-wrap gap-x-2">
                      <span className="text-token-text-tertiary min-[900px]:hidden">
                        <FormattedMessage {...completedLabel} />
                      </span>
                      {run.completed_at ? <DateTime value={run.completed_at} /> : "—"}
                    </span>
                  ),
                })}
              </Table.Row>
            ))
          )
        }
      </WorkbenchResponsiveTable>
      <WorkbenchTableFooter
        summary={
          page ? (
            <span aria-live="polite">
              <FormattedMessage
                id="codexSecurity.repository.securityReview.resultCount"
                defaultMessage="{count, plural, one {# review} other {# reviews}}"
                description="Number of Security Review runs on this page, not the total history size."
                values={{ count: page.items.length }}
              />
            </span>
          ) : null
        }
      >
        <WorkbenchPagination
          busy={query.isFetching}
          canGoPrevious={hasPreviousPage(search)}
          canGoNext={Boolean(page?.next_cursor)}
          previousLabel={intl.formatMessage({
            id: "codexSecurity.repository.securityReview.previous",
            defaultMessage: "Previous",
            description: "Previous page of Security Reviews.",
          })}
          nextLabel={intl.formatMessage({
            id: "codexSecurity.repository.securityReview.next",
            defaultMessage: "Next",
            description: "Next page of Security Reviews.",
          })}
          onPrevious={() => {
            const parameters = new URLSearchParams(search);
            if (restorePreviousPage(parameters)) setSearch(parameters, { state: location.state });
          }}
          onNext={() => {
            if (!page?.next_cursor) return;
            const parameters = new URLSearchParams(search);
            appendPreviousPage(parameters);
            parameters.set("cursor", page.next_cursor);
            setSearch(parameters, { state: location.state });
          }}
        />
      </WorkbenchTableFooter>
    </section>
  );
}
