import type { MonitoringState } from "./workflow-monitoring-state";
import {
  WorkbenchLoading,
  WorkbenchSkeleton,
  WorkbenchStatusBadge,
} from "./workbench/layout";
import { defineMessages, FormattedMessage } from "react-intl";

const messages = defineMessages({
  active: {
    id: "codexSecurity.monitoring.status.active.label",
    defaultMessage: "Monitoring",
    description:
      "Short badge on a repository row or detail header when continuous monitoring or at least one of the current user's recurring scan schedules is enabled. It indicates configuration, not that a scan is executing now.",
  },
  paused: {
    id: "codexSecurity.monitoring.status.paused.label",
    defaultMessage: "Paused",
    description:
      "Short repository monitoring badge when configured continuous monitoring and the current user's recurring schedules are all paused. Also used for an individual paused schedule.",
  },
  disabled: {
    id: "codexSecurity.monitoring.status.disabled.label",
    defaultMessage: "Disabled",
    description:
      "Repository monitoring badge when continuous monitoring is manually disabled and the current user has no recurring scan schedules.",
  },
  unmonitored: {
    id: "codexSecurity.monitoring.status.unmonitored.label",
    defaultMessage: "Not monitored",
    description:
      "Short repository monitoring badge when no continuous monitoring configuration or recurring scan schedule owned by the current user is available. Other users' personal schedules are not included.",
  },
  error: {
    id: "codexSecurity.monitoring.status.error.label",
    defaultMessage: "Needs attention",
    description:
      "Short badge in repository monitoring or an individual scan schedule when its API response reports an authorization, target, workflow, or scheduler synchronization problem. Details appear beside the schedule.",
  },
  loading: {
    id: "codexSecurity.monitoring.status.loading.label",
    defaultMessage: "Loading monitoring…",
    description:
      "Accessible loading status for the repository monitoring placeholder while the current user's recurring scan schedules are loading and no active continuous monitoring is known. This is not a claim that monitoring is disabled.",
  },
  unavailable: {
    id: "codexSecurity.monitoring.status.unavailable.label",
    defaultMessage: "Monitoring unavailable",
    description:
      "Repository status badge when recurring scan status could not be loaded and no active continuous monitoring is known. This does not mean schedules are missing, deleted, or paused.",
  },
});

export function ScheduleSyncStatus() {
  return (
    <span className="sr-only" role="status">
      <FormattedMessage
        id="codexSecurity.monitoring.schedule.syncPending"
        defaultMessage="Schedule change pending"
        description="Accessible status while the scheduler applies the requested scan schedule change."
      />
    </span>
  );
}

export const WorkflowMonitoringStatus = ({
  state,
}: {
  state: MonitoringState;
}) => {
  if (state === "loading") {
    return (
      <WorkbenchLoading label={<FormattedMessage {...messages.loading} />}>
        <WorkbenchSkeleton className="h-5 w-24" />
      </WorkbenchLoading>
    );
  }
  return (
    <WorkbenchStatusBadge
      variant={
        state === "active"
          ? "success"
          : state === "unmonitored" || state === "disabled"
            ? "muted"
            : "warning"
      }
    >
      <FormattedMessage {...messages[state]} />
    </WorkbenchStatusBadge>
  );
};
