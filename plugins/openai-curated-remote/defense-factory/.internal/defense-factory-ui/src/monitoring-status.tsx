import { defineMessages, FormattedMessage } from "react-intl";

import {
  monitoringStatus,
  type MonitoringConfiguration,
} from "./monitoring-status-model";
import { DateTime } from "./ui";
import { WorkbenchStatusBadge } from "./workbench/layout";

const reasons = defineMessages({
  unsupported_plan: {
    id: "defenseFactory.monitoring.pause.unsupportedPlan",
    defaultMessage: "This workspace’s plan doesn’t support this scan.",
    description:
      "Continuous monitoring paused because the workspace plan is ineligible.",
  },
  legacy_grace_period_ended: {
    id: "defenseFactory.monitoring.pause.legacyGracePeriodEnded",
    defaultMessage:
      "The free period ended. Paid scanning has not been enabled.",
    description:
      "Continuous monitoring paused because legacy billing consent is missing.",
  },
  insufficient_credits: {
    id: "defenseFactory.monitoring.pause.insufficientCredits",
    defaultMessage: "No available credits.",
    description: "Reason continuous monitoring is paused.",
  },
  spending_restricted: {
    id: "defenseFactory.monitoring.pause.spendingRestricted",
    defaultMessage: "Workspace spending is restricted.",
    description: "Reason continuous monitoring is paused.",
  },
  usage_limit_reached: {
    id: "defenseFactory.monitoring.pause.usageLimit",
    defaultMessage: "A usage limit has been reached.",
    description: "Reason continuous monitoring is paused.",
  },
  check_unavailable: {
    id: "defenseFactory.monitoring.pause.checkUnavailable",
    defaultMessage: "Spending and funding could not be checked.",
    description:
      "Reason continuous monitoring is paused when billing is unavailable.",
  },
});

export function MonitoringStatus({
  configuration,
  showPauseDetails = true,
}: {
  configuration?: MonitoringConfiguration;
  showPauseDetails?: boolean;
}) {
  const status = monitoringStatus(configuration);
  const reason =
    status?.state === "paused" && status.reason
      ? reasons[status.reason]
      : undefined;
  return (
    <div className="space-y-1">
      <WorkbenchStatusBadge
        variant={
          status?.state === "paused"
            ? "warning"
            : status?.state === "active"
              ? "success"
              : "muted"
        }
      >
        {status?.state === "paused" ? (
          <FormattedMessage
            id="defenseFactory.monitoring.paused"
            defaultMessage="Paused"
            description="Continuous monitoring is paused by the service."
          />
        ) : status?.state === "active" ? (
          <FormattedMessage
            id="defenseFactory.monitoring.active"
            defaultMessage="Active"
            description="Continuous monitoring is enabled, including after service-confirmed restart."
          />
        ) : status?.state === "disabled" ? (
          <FormattedMessage
            id="defenseFactory.monitoring.disabled"
            defaultMessage="Disabled"
            description="Continuous monitoring has been disabled in settings."
          />
        ) : (
          <FormattedMessage
            id="defenseFactory.monitoring.unmonitored"
            defaultMessage="Not configured"
            description="No continuous monitoring is configured."
          />
        )}
      </WorkbenchStatusBadge>
      {showPauseDetails && status?.state === "paused" && (
        <div className="space-y-1 text-[12px] leading-4 text-secondary">
          {reason && (
            <p>
              <FormattedMessage {...reason} />
            </p>
          )}
          {status.updated_at && (
            <p>
              <FormattedMessage
                id="defenseFactory.monitoring.pausedSince"
                defaultMessage="Since {date}"
                description="Time continuous monitoring was paused."
                values={{ date: <DateTime value={status.updated_at} /> }}
              />
            </p>
          )}
        </div>
      )}
    </div>
  );
}
