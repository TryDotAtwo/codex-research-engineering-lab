import { Badge } from "@oai/ds/ui/badge";
import { FormattedMessage, useIntl } from "react-intl";

import { WorkbenchBadge } from "./controls";
import { CRITICALITY_MESSAGES, STATUS_MESSAGES } from "./messages";
import type { FindingCriticality, FindingStatus } from "./types";

import "./finding-badges.css";

export type FindingBadgeDensity = "default" | "compact";

export function findingBadgeClassName(density: FindingBadgeDensity) {
  return density === "compact"
    ? "df-finding-badge df-finding-badge-compact"
    : "df-finding-badge";
}

function isFindingCriticality(
  value: string | null | undefined,
): value is FindingCriticality {
  return (
    value === "critical" ||
    value === "high" ||
    value === "medium" ||
    value === "low" ||
    value === "informational"
  );
}

export function FindingSeverityBadge({
  severity,
  density = "default",
}: {
  severity: string | null | undefined;
  density?: FindingBadgeDensity;
}) {
  const intl = useIntl();
  if (!isFindingCriticality(severity)) {
    return (
      <span className="text-token-text-tertiary">
        <FormattedMessage
          id="aardvark.placeholder.missing"
          defaultMessage="—"
          description="Dash placeholder indicating missing value"
        />
      </span>
    );
  }

  return (
    <WorkbenchBadge
      variant={
        severity === "critical"
          ? "danger"
          : severity === "high"
          ? "warning"
          : severity === "medium"
          ? "reserve"
          : "default"
      }
      className={`${findingBadgeClassName(density)} df-finding-severity-${severity}`}
    >
      {intl.formatMessage(CRITICALITY_MESSAGES[severity])}
    </WorkbenchBadge>
  );
}

export function FindingStatusBadge({
  status,
  density = "default",
}: {
  status: FindingStatus;
  density?: FindingBadgeDensity;
}) {
  const intl = useIntl();
  return (
    <Badge
      color={
        status === "new"
          ? "discovery"
          : status === "fixed"
          ? "success"
          : status === "in_progress"
          ? "info"
          : "secondary"
      }
      className={`${findingBadgeClassName(density)} df-finding-status-${status}`}
    >
      {intl.formatMessage(STATUS_MESSAGES[status])}
    </Badge>
  );
}
