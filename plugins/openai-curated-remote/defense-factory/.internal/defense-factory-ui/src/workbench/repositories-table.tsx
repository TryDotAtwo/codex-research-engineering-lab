import { Book } from "@oai/ds/icons/book";
import { useState, type ReactNode } from "react";
import { LoadingIndicator } from "@oai/ds/ui/indicator";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  FormattedRelativeTime,
  useIntl,
} from "react-intl";
import { useLocation } from "react-router";

import { useCloud } from "../app-context";
import { NewScanLink } from "../billing-plan-access";
import type { DefenseFactoryResponse } from "../contract";
import {
  ScheduleSyncStatus,
  WorkflowMonitoringStatus,
} from "../workflow-monitoring-status";
import {
  getScheduleState,
  type MonitoringState,
} from "../workflow-monitoring-state";
import {
  WorkbenchLoading,
  WorkbenchSkeleton,
  WorkbenchStatusBadge,
} from "./layout";
import { MonitoringStatus } from "../monitoring-status";
import { monitoringStatus } from "../monitoring-status-model";
import { WorkbenchIcon } from "./icons";
import { RepositorySecurityReviewStatus } from "./repository-security-review";
import { WorkbenchResponsiveTable } from "./responsive-table";
import { workbenchStyles } from "./styles";
import Table from "./table";
import { getRelativeTimeParts, parseDateString } from "./findings-utils";
import { formatDateTime } from "./scans-model";
import { repositoryIdentityKey } from "../repository-connector";
import { schedulePreset } from "../scan-schedule";
import type { WorkflowSchedule } from "../workflow-schedules";

export type RepositoryTableRow = {
  id: string;
  connectorId?: string | null;
  name: string;
  url: string;
  configuration?: DefenseFactoryResponse<"monitoring_metadata">["items"][number];
  owner: string | null;
  monitoringState?: MonitoringState;
  defaultBranch?: string;
  lastCompletedAt?: string | null;
  schedules?: readonly WorkflowSchedule[];
};

const securityReviewLabel = defineMessage({
  id: "codexSecurity.workbench.repositories.prReviews",
  defaultMessage: "PR Reviews",
  description:
    "Whether automatic security reviews of pull requests are enabled for each repository.",
});

function RepositoryLinkContext({ name }: { name: string }) {
  return (
    <span className="sr-only">
      <FormattedMessage
        id="codexSecurity.workbench.repositories.metadataLink.context"
        defaultMessage="Open details for {repository}:"
        description="Screen reader context for repository metadata links that open the repository detail page."
        values={{ repository: name }}
      />{" "}
    </span>
  );
}

const repositoryFields = [
  {
    id: "repository",
    label: defineMessage({
      id: "defenseFactory.plugin.repository",
      defaultMessage: "Repository",
      description: "Source repository",
    }),
    sort: null,
    headerClassName: "px-4 py-3",
    cellClassName: workbenchStyles.tableCell,
  },
  {
    id: "securityReview",
    label: securityReviewLabel,
    sort: null,
    headerClassName: "w-32 whitespace-nowrap",
    cellClassName: "items-center py-3",
    stackedFullWidth: true,
  },
  {
    id: "monitoring",
    label: defineMessage({
      id: "defenseFactory.repositories.scheduledScans",
      defaultMessage: "Scheduled scans",
      description: "Recurring scan schedules belonging to the current user.",
    }),
    sort: null,
    headerClassName: "w-44 whitespace-nowrap px-4 py-3",
    cellClassName: workbenchStyles.tableCell,
  },
  {
    id: "lastScanned",
    label: defineMessage({
      id: "defenseFactory.repositories.lastScanned",
      defaultMessage: "Last scanned",
      description:
        "Latest completed scan across retained repository and commit scan history.",
    }),
    sort: "lastScanned",
    headerClassName: "w-40 whitespace-nowrap",
    cellClassName: "items-center py-3",
  },
  {
    id: "owner",
    label: defineMessage({
      id: "defenseFactory.plugin.owner",
      defaultMessage: "Owner",
      description: "Monitoring configuration owner",
    }),
    sort: null,
    headerClassName: "w-40 px-4 py-3 lg:w-60",
    cellClassName: workbenchStyles.tableCell,
  },
  {
    id: "actions",
    label: defineMessage({
      id: "codexSecurity.workbench.repositories.rowActions.label",
      defaultMessage: "Actions",
      description: "Accessible column heading for repository scan actions.",
    }),
    sort: null,
    hiddenLabel: true,
    alwaysVisible: true,
    columnClassName: "df-repository-row-actions",
    headerClassName: "px-4 py-3",
    cellClassName: `${workbenchStyles.tableCell} justify-end`,
  },
] as const;

export function RepositoriesTable({
  rows,
  emptyState,
  historyState = "ready",
  schedulesState = "unavailable",
}: {
  rows: RepositoryTableRow[];
  emptyState?: ReactNode;
  historyState?: "ready" | "loading" | "unavailable";
  schedulesState?: "ready" | "loading" | "unavailable";
}) {
  const intl = useIntl();
  const cloud = useCloud();
  const location = useLocation();
  const [scanSort, setScanSort] = useState<"asc" | "desc" | null>(null);
  const membershipEnabled = cloud.securityReviewRolloutEnabled === true;
  const sorted =
    membershipEnabled && scanSort && historyState === "ready"
      ? [...rows].sort((a, b) => {
          const left = parseDateString(a.lastCompletedAt)?.getTime();
          const right = parseDateString(b.lastCompletedAt)?.getTime();
          if (left === undefined || right === undefined)
            return left === right
              ? a.name.localeCompare(b.name)
              : left === undefined
                ? 1
                : -1;
          return (
            (scanSort === "desc" ? right - left : left - right) ||
            a.name.localeCompare(b.name)
          );
        })
      : rows;
  return (
    <WorkbenchResponsiveTable
      fields={
        membershipEnabled
          ? repositoryFields
          : repositoryFields
              .filter(
                (field) =>
                  field.id !== "securityReview" && field.id !== "lastScanned",
              )
              .map((field) =>
                field.id === "monitoring"
                  ? {
                      ...field,
                      label: defineMessage({
                        id: "defenseFactory.plugin.monitoring",
                        defaultMessage: "Monitoring",
                        description: "Continuous monitoring configuration",
                      }),
                    }
                  : field,
              )
      }
      minWidth={membershipEnabled ? 1040 : 640}
      activeSortField={scanSort ? "lastScanned" : undefined}
      sortDirection={scanSort ?? "desc"}
      onSort={() =>
        setScanSort((previous) => (previous === "desc" ? "asc" : "desc"))
      }
      mobileCards
      fixed
    >
      {({ columnCount, renderCells }) =>
        emptyState ? (
          <Table.Row>
            <Table.Cell colSpan={columnCount} divClassName="w-full">
              {emptyState}
            </Table.Cell>
          </Table.Row>
        ) : (
          sorted.map((row) => (
            <Table.Row
              key={repositoryIdentityKey(row.id, row.connectorId)}
              className={`${workbenchStyles.tableRow} text-[14px] leading-5 transition-colors`}
            >
              {renderCells({
                repository: (
                  <div className="df-repository-name w-full">
                    {row.id.startsWith("github-") ? (
                      <WorkbenchIcon name="github" />
                    ) : (
                      <Book aria-hidden focusable="false" />
                    )}
                    <div>
                      <Table.RowLink
                        className={`${workbenchStyles.tableLink} font-medium [overflow-wrap:anywhere]`}
                        to={`/repositories/${encodeURIComponent(row.id)}`}
                      >
                        <span>{row.name}</span>
                      </Table.RowLink>
                      {row.defaultBranch ? (
                        <Table.RowTextLink
                          to={`/repositories/${encodeURIComponent(row.id)}`}
                          className="flex items-center gap-1 text-[12px] text-secondary"
                        >
                          <RepositoryLinkContext name={row.name} />
                          <WorkbenchIcon name="branch" />
                          {row.defaultBranch}
                        </Table.RowTextLink>
                      ) : row.url ? (
                        <Table.RowTextLink
                          to={`/repositories/${encodeURIComponent(row.id)}`}
                          className="block"
                          title={row.url}
                        >
                          <RepositoryLinkContext name={row.name} />
                          <span className="df-repository-list-url">
                            {row.url}
                          </span>
                        </Table.RowTextLink>
                      ) : null}
                    </div>
                  </div>
                ),
                monitoring: (
                  <Table.RowTextLink
                    to={`/repositories/${encodeURIComponent(row.id)}`}
                    className="flex flex-col gap-1"
                  >
                    <RepositoryLinkContext name={row.name} />
                    {membershipEnabled ? (
                      <ScheduledScans
                        schedules={row.schedules}
                        availability={schedulesState}
                      />
                    ) : (
                      <>
                        {row.monitoringState ? (
                          (row.monitoringState !== "paused" ||
                            monitoringStatus(row.configuration)?.state !==
                              "paused") && (
                            <WorkflowMonitoringStatus
                              state={row.monitoringState}
                            />
                          )
                        ) : (
                          <MonitoringStatus configuration={row.configuration} />
                        )}
                        {row.monitoringState &&
                        monitoringStatus(row.configuration)?.state ===
                          "paused" ? (
                          <MonitoringStatus configuration={row.configuration} />
                        ) : null}
                      </>
                    )}
                  </Table.RowTextLink>
                ),
                securityReview: (
                  <div className="flex flex-col gap-1">
                    <span className="text-token-text-tertiary text-[12px] min-[1040px]:hidden">
                      <FormattedMessage {...securityReviewLabel} />
                    </span>
                    <RepositorySecurityReviewStatus repoId={row.id} lazy />
                  </div>
                ),
                lastScanned: (
                  <LastScanned
                    value={row.lastCompletedAt}
                    state={historyState}
                  />
                ),
                owner: (
                  <Table.RowTextLink
                    to={`/repositories/${encodeURIComponent(row.id)}`}
                  >
                    <RepositoryLinkContext name={row.name} />
                    <span className="text-token-text-secondary [overflow-wrap:anywhere]">
                      {row.owner ?? "—"}
                    </span>
                  </Table.RowTextLink>
                ),
                actions: row.url ? (
                  <NewScanLink
                    hideWhenSidebarAvailable
                    color="outlineSurface"
                    size="compact"
                    to={`/scans/new?${new URLSearchParams({
                      repo_id: row.id,
                      repo: row.url,
                    })}`}
                    state={{ backgroundLocation: location }}
                    aria-label={intl.formatMessage(
                      {
                        id: "codexSecurity.workbench.repositories.rowNewScan.label",
                        defaultMessage: "New scan for {repository}",
                        description:
                          "Accessible label for the repository row action that opens the New Scan configuration drawer without starting a scan. Repository is the repository name.",
                      },
                      { repository: row.name },
                    )}
                  >
                    <WorkbenchIcon name="play" />
                    <span className="sm:hidden">
                      <FormattedMessage
                        id="codexSecurity.workbench.repositories.scan.button.label"
                        defaultMessage="Scan"
                        description="Short action in the repository header that opens the new scan form for this repository."
                      />
                    </span>
                    <span className="hidden sm:inline">
                      <FormattedMessage
                        id="defenseFactory.navigation.newScan"
                        defaultMessage="New Scan"
                        description="Button label in Codex Security Cloud that opens the New Scan configuration drawer without starting a scan."
                      />
                    </span>
                  </NewScanLink>
                ) : null,
              })}
            </Table.Row>
          ))
        )
      }
    </WorkbenchResponsiveTable>
  );
}

const scheduleFrequencyLabels = defineMessages({
  daily: {
    id: "defenseFactory.repositories.schedule.daily",
    defaultMessage: "Daily",
    description: "Enabled daily scan schedule.",
  },
  weekdays: {
    id: "defenseFactory.repositories.schedule.weekdays",
    defaultMessage: "Weekdays",
    description: "Enabled weekday scan schedule.",
  },
  weekly: {
    id: "defenseFactory.repositories.schedule.weekly",
    defaultMessage: "Weekly",
    description: "Enabled weekly scan schedule.",
  },
  custom: {
    id: "defenseFactory.repositories.schedule.custom",
    defaultMessage: "Scheduled",
    description: "Enabled scan schedule with a custom cadence.",
  },
});

function ScheduledScans({
  schedules,
  availability,
}: {
  schedules: readonly WorkflowSchedule[] | undefined;
  availability: "ready" | "loading" | "unavailable";
}) {
  if (availability === "loading")
    return (
      <WorkbenchLoading
        label={
          <FormattedMessage
            id="defenseFactory.repositories.schedule.loading"
            defaultMessage="Loading schedules…"
            description="Recurring scan schedules are loading."
          />
        }
      >
        <WorkbenchSkeleton className="h-5 w-24" />
      </WorkbenchLoading>
    );
  if (availability !== "ready" || !schedules)
    return (
      <span className="text-[12px] text-secondary">
        <FormattedMessage
          id="defenseFactory.repositories.schedule.unavailable"
          defaultMessage="Schedule status unavailable"
          description="Recurring scan schedules cannot be read; do not infer that no schedules exist."
        />
      </span>
    );
  if (!schedules.length)
    return (
      <WorkbenchStatusBadge variant="muted">
        <FormattedMessage
          id="defenseFactory.repositories.schedule.noneForYou"
          defaultMessage="Not configured for you"
          description="No recurring scan schedule is configured for this repository in the current user's authorized schedule scope."
        />
      </WorkbenchStatusBadge>
    );
  // Surface problems even if another schedule is active, and show the cadence
  // of the schedule whose status is displayed, rather than an arbitrary first row.
  const schedule =
    schedules.find((item) => item.error) ??
    schedules.find((item) => item.sync_status === "pending") ??
    schedules.find((item) => getScheduleState(item) === "active") ??
    schedules[0];
  const state = getScheduleState(schedule);
  return (
    <>
      <span className="inline-flex items-center gap-2">
        {state === "active" ? (
          <WorkbenchStatusBadge variant="success">
            <FormattedMessage
              {...scheduleFrequencyLabels[
                schedulePreset(schedule.configuration.cadence.cron_expression)
                  .frequency
              ]}
            />
          </WorkbenchStatusBadge>
        ) : state ? (
          <WorkflowMonitoringStatus state={state} />
        ) : null}
        {schedule.sync_status === "pending" && !schedule.error && (
          <>
            <LoadingIndicator size={16} aria-hidden />
            <ScheduleSyncStatus />
          </>
        )}
      </span>
      <ScheduleCadence
        schedule={schedule}
        count={schedules.length}
        active={state === "active"}
      />
    </>
  );
}

function ScheduleCadence({
  schedule,
  count,
  active,
}: {
  schedule: WorkflowSchedule;
  count: number;
  active: boolean;
}) {
  const cadence = schedule.configuration.cadence;
  const preset = schedulePreset(cadence.cron_expression);
  return (
    <span className="text-[12px] text-secondary">
      {preset.frequency === "daily" && active ? (
        <>
          {preset.time} {cadence.timezone ?? "UTC"}
        </>
      ) : preset.frequency === "daily" ? (
        <FormattedMessage
          id="defenseFactory.repositories.dailyScan"
          defaultMessage="Daily at {time} {timezone}"
          description="Saved daily scan cadence in its configured time zone, using a 24-hour time."
          values={{ time: preset.time, timezone: cadence.timezone ?? "UTC" }}
        />
      ) : (
        <>
          {cadence.cron_expression} · {cadence.timezone ?? "UTC"}
        </>
      )}
      {count > 1 ? (
        <FormattedMessage
          id="defenseFactory.repositories.moreSchedules"
          defaultMessage=" · +{count}"
          description="Additional saved schedules on this repository."
          values={{ count: count - 1 }}
        />
      ) : null}
    </span>
  );
}

function LastScanned({
  value,
  state,
}: {
  value: string | null | undefined;
  state: "ready" | "loading" | "unavailable";
}) {
  const intl = useIntl();
  const relative = getRelativeTimeParts(parseDateString(value));
  return (
    <span className="text-[12px] text-secondary">
      {state === "loading" ? (
        <FormattedMessage
          id="defenseFactory.repositories.scanHistoryLoading"
          defaultMessage="Loading…"
          description="Scan completion history is loading."
        />
      ) : state === "unavailable" ||
        value === undefined ||
        (value !== null && !relative) ? (
        <FormattedMessage
          id="defenseFactory.repositories.scanHistoryUnavailable"
          defaultMessage="Unavailable"
          description="The last completed scan could not be determined."
        />
      ) : value && relative ? (
        <time dateTime={value} title={formatDateTime(intl, value)}>
          <FormattedRelativeTime {...relative} numeric="auto" />
        </time>
      ) : (
        <FormattedMessage
          id="defenseFactory.repositories.noRecordedCompletion"
          defaultMessage="Not recorded"
          description="No completed scan timestamp is recorded in the caller's retained history, including repositories that have never completed a scan."
        />
      )}
    </span>
  );
}
