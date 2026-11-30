import { Tooltip } from "@oai/ds/ui/tooltip";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Navigate } from "react-router";
import {
  defineMessages,
  FormattedDate,
  FormattedMessage,
  useIntl,
} from "react-intl";

import { useCloud } from "../app-context";
import { DefenseFactoryRequestError, securityClient } from "../client";
import type { components as RedComponents } from "../red-assessment-contract";
import { RequestRetry } from "../ui";
import { WorkbenchButton } from "../workbench/controls";
import { WorkbenchIcon } from "../workbench/icons";
import { WorkbenchInitiatorBadge } from "../workbench/initiator-badge";
import {
  WorkbenchState,
  WorkbenchStatusBadge,
  WorkbenchTableFooter,
  WorkbenchToolbar,
} from "../workbench/layout";
import { WorkbenchPagination } from "../workbench/pagination";
import { WorkbenchResponsiveTable } from "../workbench/responsive-table";
import { workbenchStyles } from "../workbench/styles";
import { formatElapsedDuration } from "../workbench/scans-model";
import Table from "../workbench/table";

import { AssessmentUsage } from "./assessment-usage";

type PhaseResource = RedComponents["schemas"]["PhaseResource"];

const messages = defineMessages({
  tokens: {
    id: "defenseFactory.assessments.tokens",
    defaultMessage: "Tokens used",
    description: "Recorded assessment token consumption column heading.",
  },
  duration: {
    id: "defenseFactory.assessments.duration",
    defaultMessage: "Duration",
    description:
      "Campaign elapsed duration including pauses, available after completion.",
  },
  campaign: {
    id: "defenseFactory.assessments.campaign",
    defaultMessage: "Name",
    description: "Assessment name column heading.",
  },
  phase: {
    id: "defenseFactory.assessments.phase",
    defaultMessage: "Status",
    description: "Persisted assessment phase column heading.",
  },
  cancellationRequested: {
    id: "defenseFactory.assessments.cancellationRequested",
    defaultMessage: "Cancellation requested",
    description:
      "Cancellation is pending; the assessment has not reached a terminal phase.",
  },
  created: {
    id: "defenseFactory.assessments.created",
    defaultMessage: "Created",
    description: "Assessment creation time column heading.",
  },
  initiator: {
    id: "defenseFactory.assessments.initiator",
    defaultMessage: "Initiated by",
    description: "Assessment creator column heading.",
  },
  draft: {
    id: "defenseFactory.assessments.phase.draft",
    defaultMessage: "Draft",
    description: "Assessment phase.",
  },
  provisioning: {
    id: "defenseFactory.assessments.phase.provisioning",
    defaultMessage: "Provisioning",
    description: "Assessment phase.",
  },
  waiting_for_relay: {
    id: "defenseFactory.assessments.phase.waitingForRelay",
    defaultMessage: "Waiting for relay",
    description: "Assessment phase.",
  },
  running: {
    id: "defenseFactory.assessments.phase.running",
    defaultMessage: "Running",
    description: "Assessment phase.",
  },
  exporting: {
    id: "defenseFactory.assessments.phase.exporting",
    defaultMessage: "Exporting",
    description: "Assessment phase.",
  },
  finalizing: {
    id: "defenseFactory.assessments.phase.finalizing",
    defaultMessage: "Finalizing",
    description: "Assessment is ending; cleanup is not yet confirmed.",
  },
  completed: {
    id: "defenseFactory.assessments.phase.completed",
    defaultMessage: "Completed",
    description: "Assessment phase.",
  },
  cancelled: {
    id: "defenseFactory.assessments.phase.cancelled",
    defaultMessage: "Cancelled",
    description: "Assessment phase.",
  },
  failed: {
    id: "defenseFactory.assessments.phase.failed",
    defaultMessage: "Failed",
    description: "Assessment phase.",
  },
});
const fields = (
  ["created", "campaign", "initiator", "duration", "tokens", "phase"] as const
).map((id) => ({
  id,
  label: messages[id],
  sort: null,
  headerClassName: "px-4 py-3",
  cellClassName: "flex min-w-0 items-center py-3",
}));
function phaseVariant(phase: PhaseResource) {
  switch (phase) {
    case "draft":
      return "neutral";
    case "completed":
      return "success";
    case "failed":
      return "danger";
    case "cancelled":
      return "muted";
    default:
      return "info";
  }
}

function AssessmentDuration({
  item,
}: {
  item: RedComponents["schemas"]["AssessmentListItem"];
}) {
  const intl = useIntl();
  const timing = item.campaign_timing;
  const started = timing ? Date.parse(timing.started_at) : NaN;
  const ended = timing ? Date.parse(timing.ended_at) : NaN;
  const valid =
    Number.isFinite(started) && Number.isFinite(ended) && ended >= started;
  return (
    <span
      className="whitespace-nowrap tabular-nums"
      title={intl.formatMessage({
        id: "defenseFactory.assessments.duration.help",
        defaultMessage:
          "Campaign elapsed time, including pauses. Available after completion.",
        description:
          "Explains that duration comes from the completed campaign, excluding cloud orchestration.",
      })}
    >
      {valid && timing
        ? formatElapsedDuration(intl, timing.started_at, timing.ended_at, false)
        : "—"}
    </span>
  );
}

function AssessmentStatus({
  phase,
  cancelRequested,
}: {
  phase: PhaseResource;
  cancelRequested: boolean;
}) {
  // A cancellation request is not evidence of cancellation. The persisted
  // terminal outcome wins, including completion/failure racing with the request.
  const cancellationPending =
    cancelRequested &&
    phase !== "completed" &&
    phase !== "cancelled" &&
    phase !== "failed";
  return (
    <WorkbenchStatusBadge
      variant={cancellationPending ? "warning" : phaseVariant(phase)}
    >
      <FormattedMessage
        {...messages[cancellationPending ? "cancellationRequested" : phase]}
      />
    </WorkbenchStatusBadge>
  );
}

export function Assessments() {
  const cloud = useCloud();
  if (cloud.assessmentsEnabled !== true)
    return <Navigate replace to="/scans" />;
  // Reset pagination along with the host identity. Workspace/user identifiers
  // distinguish local cache entries; they are never sent as listing arguments.
  const scope = JSON.stringify([
    cloud.accountId,
    cloud.identity?.workspaceId,
    cloud.identity?.userId,
  ]);
  // Red lists only assessments created by the authenticated viewer.
  return (
    <AssessmentsCollection
      key={scope}
      scope={scope}
      initiatorName={cloud.identity?.userName}
    />
  );
}

function AssessmentsCollection({
  scope,
  initiatorName,
}: {
  scope: string;
  initiatorName?: string | null;
}) {
  const intl = useIntl();
  const refreshLabel = intl.formatMessage({
    id: "defenseFactory.plugin.refresh",
    defaultMessage: "Refresh",
    description: "Refresh the current view.",
  });
  const [cursors, setCursors] = useState<Array<string | undefined>>([
    undefined,
  ]);
  const cursor = cursors.at(-1);
  const query = useQuery({
    queryKey: ["assessments", scope, cursor],
    queryFn: () =>
      securityClient.request({
        operation: "assessments_list",
        parameters: { query: { limit: 50, cursor } },
      }),
    retry: false,
    gcTime: 0,
    refetchInterval: (query) =>
      query.state.status !== "error" &&
      query.state.data?.assessments.some(
        (item) =>
          !["draft", "completed", "cancelled", "failed"].includes(item.phase),
      )
        ? 5_000
        : false,
  });
  // A failed reauthorization must hide previously fetched metadata as well.
  const data = query.isError ? undefined : query.data;
  const status =
    query.error instanceof DefenseFactoryRequestError
      ? query.error.status
      : undefined;
  const restart = status === 400 && cursor !== undefined;
  const retry = () =>
    restart ? setCursors([undefined]) : void query.refetch();
  const date = (value: string) => (
    <time dateTime={value}>
      <FormattedDate
        value={value}
        year="numeric"
        month="short"
        day="numeric"
        hour="numeric"
        minute="2-digit"
      />
    </time>
  );
  return (
    <section
      className={workbenchStyles.collectionPage}
      aria-label={intl.formatMessage({
        id: "defenseFactory.redAssessments.title",
        defaultMessage: "Red Team",
        description:
          "Title of the current member’s assessment list in Security Cloud.",
      })}
    >
      <WorkbenchToolbar>
        <div className="min-w-0 flex-1">
          <p className={workbenchStyles.description}>
            <FormattedMessage
              id="defenseFactory.redScanning.scope"
              defaultMessage="Campaigns you created in this workspace. Status reflects the last saved update."
              description="Explains creator-only assessment visibility and persisted status."
            />
          </p>
        </div>
        <Tooltip content={refreshLabel}>
          <WorkbenchButton
            color="outlineSurface"
            uniform
            loading={query.isFetching}
            aria-busy={query.isFetching}
            aria-label={refreshLabel}
            onClick={() => void query.refetch()}
          >
            <WorkbenchIcon name="refresh" />
          </WorkbenchButton>
        </Tooltip>
      </WorkbenchToolbar>
      <div className={workbenchStyles.table} aria-busy={query.isFetching}>
        <WorkbenchResponsiveTable fields={fields} primaryField="campaign">
          {({ columnCount, renderCells }) =>
            data?.assessments.length ? (
              data.assessments.map((item) => (
                <Table.Row key={item.id} className={workbenchStyles.tableRow}>
                  {renderCells({
                    campaign: (
                      <span className={workbenchStyles.tableSecondaryValue}>
                        {item.name ?? (
                          <FormattedMessage
                            id="defenseFactory.assessments.campaignNameUnavailable"
                            defaultMessage="Name unavailable"
                            description="The assessment list response does not provide a campaign name."
                          />
                        )}
                      </span>
                    ),
                    tokens: <AssessmentUsage usage={item.resource_usage} />,
                    duration: <AssessmentDuration item={item} />,
                    phase: (
                      <AssessmentStatus
                        phase={item.phase}
                        cancelRequested={item.cancel_requested}
                      />
                    ),
                    created: (
                      <span className={workbenchStyles.tableSecondaryValue}>
                        {date(item.created_at)}
                      </span>
                    ),
                    initiator: (
                      <WorkbenchInitiatorBadge
                        name={
                          initiatorName?.trim() ||
                          intl.formatMessage({
                            id: "defenseFactory.assessments.initiatorUnavailable",
                            defaultMessage: "Name unavailable",
                            description:
                              "Assessment creator display name is unavailable.",
                          })
                        }
                      />
                    ),
                  })}
                </Table.Row>
              ))
            ) : (
              <Table.Row>
                <Table.Cell colSpan={columnCount} divClassName="w-full">
                  <WorkbenchState
                    loading={query.isPending}
                    variant="table"
                    action={
                      query.isError ? (
                        restart ? (
                          <WorkbenchButton
                            color="secondary"
                            disabled={query.isFetching}
                            onClick={retry}
                          >
                            <FormattedMessage
                              id="defenseFactory.assessments.restart"
                              defaultMessage="Start over"
                              description="Restart expired or invalid assessment pagination."
                            />
                          </WorkbenchButton>
                        ) : (
                          <RequestRetry
                            retrying={query.isFetching}
                            retry={retry}
                          />
                        )
                      ) : undefined
                    }
                  >
                    {query.isPending ? (
                      <FormattedMessage
                        id="defenseFactory.assessments.loading"
                        defaultMessage="Loading assessments…"
                        description="Assessment list loading status."
                      />
                    ) : query.isError ? (
                      status === 401 || status === 403 ? (
                        <FormattedMessage
                          id="defenseFactory.assessments.denied"
                          defaultMessage="You don’t have access to assessments in this workspace. Check that you’re signed in to the correct workspace."
                          description="Assessment authentication or permission failure."
                        />
                      ) : restart ? (
                        <FormattedMessage
                          id="defenseFactory.assessments.cursorExpired"
                          defaultMessage="This page is no longer available. Start over to reload your assessments."
                          description="Invalid or expired assessment continuation recovery guidance."
                        />
                      ) : (
                        <FormattedMessage
                          id="defenseFactory.assessments.error"
                          defaultMessage="Assessments couldn’t be loaded. Try again."
                          description="Assessment read failure."
                        />
                      )
                    ) : (
                      <FormattedMessage
                        id="defenseFactory.assessments.empty"
                        defaultMessage="No assessments on this page."
                        description="An assessment page is empty; pagination may still continue."
                      />
                    )}
                  </WorkbenchState>
                </Table.Cell>
              </Table.Row>
            )
          }
        </WorkbenchResponsiveTable>
        <WorkbenchTableFooter
          summary={
            data ? (
              <FormattedMessage
                id="defenseFactory.assessments.pageCount"
                defaultMessage="{count, plural, one {# assessment on this page} other {# assessments on this page}}"
                description="Count of assessments on the current page, not a workspace total."
                values={{ count: data.assessments.length }}
              />
            ) : null
          }
        >
          <WorkbenchPagination
            busy={query.isFetching}
            canGoPrevious={cursors.length > 1}
            canGoNext={Boolean(data?.next_cursor)}
            previousLabel={intl.formatMessage({
              id: "defenseFactory.assessments.previous",
              defaultMessage: "Previous",
              description: "Previous assessment page.",
            })}
            nextLabel={intl.formatMessage({
              id: "defenseFactory.assessments.next",
              defaultMessage: "Next",
              description: "Next assessment page.",
            })}
            onPrevious={() => setCursors((history) => history.slice(0, -1))}
            onNext={() => {
              const nextCursor = data?.next_cursor;
              if (nextCursor) setCursors((history) => [...history, nextCursor]);
            }}
          />
        </WorkbenchTableFooter>
      </div>
    </section>
  );
}
