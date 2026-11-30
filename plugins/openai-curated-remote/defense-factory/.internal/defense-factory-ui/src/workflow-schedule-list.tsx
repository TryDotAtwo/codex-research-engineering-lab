import type { WorkflowSchedule } from "./workflow-schedules";
import { LoadingIndicator } from "@oai/ds/ui/indicator";
import { WorkbenchButton as Button } from "./workbench/controls";
import type { ReactNode } from "react";
import { defineMessages, FormattedMessage } from "react-intl";
import { getScheduleState } from "./workflow-monitoring-state";
import {
  ScheduleSyncStatus,
  WorkflowMonitoringStatus,
} from "./workflow-monitoring-status";
import {
  RepositoryScopeLabel,
  scheduleRepositoryPaths,
} from "./repository-path";

const errors = defineMessages({
  sync_unavailable: {
    id: "codexSecurity.monitoring.schedule.error.sync",
    defaultMessage:
      "The scheduler is unavailable or its status could not be confirmed. Your saved settings are preserved.",
    description:
      "Error below a recurring scan schedule in a repository's monitoring panel or settings when synchronization is unavailable. Explain a scheduling problem without claiming the schedule was deleted or that a scan is executing.",
  },
  target_unavailable: {
    id: "codexSecurity.monitoring.schedule.error.target",
    defaultMessage:
      "The repository or environment is unavailable. Restore access before resuming.",
    description:
      "Error below a recurring repository scan schedule when the selected repository or execution environment cannot currently be used. This does not disclose another user's settings.",
  },
  workflow_unavailable: {
    id: "codexSecurity.monitoring.schedule.error.workflow",
    defaultMessage:
      "This scan workflow is unavailable. The schedule cannot start new scans.",
    description:
      "Error below a recurring repository scan schedule in monitoring settings when the approved workflow is no longer available. It concerns future scans, not existing run results.",
  },
});

export function WorkflowScheduleError({
  error,
}: {
  error: WorkflowSchedule["error"];
}) {
  return error ? (
    <p className="text-token-text-status-error text-sm">
      <FormattedMessage {...errors[error]} />
    </p>
  ) : null;
}

export const WorkflowScheduleSummary = ({
  schedule,
  children,
}: {
  schedule: WorkflowSchedule;
  children?: ReactNode;
}) => {
  const paths = scheduleRepositoryPaths(schedule.configuration);
  const state = getScheduleState(schedule);
  return (
    <div className="border-token-border-light space-y-3 rounded-lg border p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <code>{schedule.configuration.cadence.cron_expression}</code>
        <span className="inline-flex items-center gap-2">
          {state && <WorkflowMonitoringStatus state={state} />}
          {schedule.sync_status === "pending" && !schedule.error && (
            <>
              <LoadingIndicator size={16} aria-hidden />
              <ScheduleSyncStatus />
            </>
          )}
        </span>
      </div>
      <div className="text-token-text-secondary text-sm">
        <FormattedMessage
          id="codexSecurity.monitoring.schedule.timezone.label"
          defaultMessage="Time zone: {timezone}"
          description="Metadata for a recurring scan schedule in repository monitoring or settings. The timezone placeholder is its IANA identifier, such as America/Los_Angeles or UTC; do not translate the identifier."
          values={{
            timezone: schedule.configuration.cadence.timezone ?? "UTC",
          }}
        />
      </div>
      <div className="text-token-text-secondary text-sm break-all">
        <FormattedMessage
          id="codexSecurity.monitoring.schedule.workflow.label"
          defaultMessage="Workflow: {workflow} · Environment: {environment}"
          description="Identifies a recurring repository scan schedule in monitoring and settings. The workflow and environment placeholders are saved technical identifiers, kept untranslated so multiple schedules using different workflows or environments can be distinguished."
          values={{
            workflow: schedule.configuration.workflow_id,
            environment: schedule.configuration.environment_id,
          }}
        />
      </div>
      {paths === null || paths.length > 0 ? (
        <div className="text-token-text-secondary text-sm break-all">
          <RepositoryScopeLabel paths={paths} />
        </div>
      ) : null}
      <WorkflowScheduleError error={schedule.error} />
      {children}
    </div>
  );
};

export const WorkflowScheduleList = ({
  schedules,
  isLoading,
  unavailable,
  onRetry,
  renderSchedule,
}: {
  schedules: WorkflowSchedule[];
  isLoading: boolean;
  unavailable: boolean;
  onRetry?: () => void;
  renderSchedule?: (schedule: WorkflowSchedule) => ReactNode;
}) => {
  return (
    <section className="space-y-3">
      <h3 className="text-base font-semibold">
        <FormattedMessage
          id="codexSecurity.monitoring.schedules.heading"
          defaultMessage="Your scheduled scans"
          description="Heading in repository details and monitoring settings above all recurring scan schedules owned by the signed-in user in this workspace. Distinguishes these personal schedules from shared continuous monitoring."
        />
        <span className="ms-2 whitespace-nowrap text-[12px] font-normal text-token-text-tertiary">
          <FormattedMessage
            id="codexSecurity.monitoring.schedules.internalPreview"
            defaultMessage="Internal preview"
            description="Small label beside Your scheduled scans in repository details and monitoring settings indicating that recurring scan scheduling is in internal preview."
          />
        </span>
      </h3>
      <p className="text-token-text-secondary text-sm">
        <FormattedMessage
          id="codexSecurity.monitoring.schedules.scope.description"
          defaultMessage="Scheduled scans run against the current default branch. Only your schedules in this workspace are shown; continuous monitoring is configured separately."
          description="Explanatory paragraph above recurring schedules on repository details and monitoring settings. Sets the owner and workspace visibility boundary and explains that cron scans coexist with separately configured commit-triggered scans."
        />
      </p>
      {unavailable || isLoading || schedules.length === 0 ? (
        <WorkflowScheduleListState
          isLoading={isLoading}
          unavailable={unavailable}
          onRetry={onRetry}
        />
      ) : (
        schedules.map((schedule) => (
          <div key={schedule.schedule_id}>
            {renderSchedule ? (
              renderSchedule(schedule)
            ) : (
              <WorkflowScheduleSummary schedule={schedule} />
            )}
          </div>
        ))
      )}
    </section>
  );
};

export function WorkflowScheduleListState({
  isLoading,
  unavailable,
  onRetry,
}: {
  isLoading: boolean;
  unavailable: boolean;
  onRetry?: () => void;
}) {
  return unavailable ? (
    <div role="alert" className="space-y-2">
      <FormattedMessage
        id="codexSecurity.monitoring.schedules.load.error"
        defaultMessage="Scheduled scans could not be loaded. Continuous monitoring is unchanged."
        description="Error in repository monitoring when listing recurring schedules fails. Do not imply an empty list, deleted schedules, or that continuous monitoring has been disabled."
      />
      {onRetry ? (
        <Button
          type="button"
          color="outlineSurface"
          size="compact"
          onClick={onRetry}
        >
          <FormattedMessage
            id="codexSecurity.monitoring.schedules.retry.button"
            defaultMessage="Retry"
            description="Button in repository monitoring that retries loading the current user's recurring scan schedules after a request failure; it does not start scans or change settings."
          />
        </Button>
      ) : null}
    </div>
  ) : isLoading ? (
    <p role="status">
      <FormattedMessage
        id="codexSecurity.monitoring.schedules.loading.label"
        defaultMessage="Loading scheduled scans…"
        description="Loading message in repository monitoring and settings while reading all pages of the current user's recurring scan schedules."
      />
    </p>
  ) : (
    <p className="text-token-text-secondary text-sm">
      <FormattedMessage
        id="codexSecurity.monitoring.schedules.empty.label"
        defaultMessage="You have no scheduled scans for this repository."
        description="Empty state after all recurring schedule pages have loaded successfully for the current owner and workspace. Other users may have schedules; this does not imply that continuous monitoring is disabled."
      />
    </p>
  );
}
