import type { ComponentProps } from "react";
import { FormattedMessage } from "react-intl";

import { isAssessmentActive } from "./private-assessment-selection";
import { importRowDisposition, type ActivityRow } from "./report-row-decision";
import { WorkbenchStatusBadge } from "./workbench/layout";

// A visible row can establish ongoing work or a problem. Only a complete page can establish completion.
const phasePriority = [
  "assessing",
  "waiting",
  "enrolling",
  "needs_mapping",
  "attention",
  "assessed",
];
const attentionStates = new Set([
  "assessment_failed",
  "source_changed",
  "access_changed",
  "access_unavailable",
  "expired",
  "missing_severity",
  "permission_withdrawn",
  "source_committed",
]);
const badgeTone: Record<
  string,
  ComponentProps<typeof WorkbenchStatusBadge>["variant"]
> = {
  failed: "danger",
  needs_mapping: "warning",
  attention: "warning",
  assessed: "success",
  in_progress: "info",
  assessing: "info",
  waiting: "info",
  enrolling: "info",
};

export function hasPendingAssessment(row: ActivityRow) {
  return row.assessment
    ? isAssessmentActive(row.assessment.status)
    : !!row.assessment_reserved;
}

export function ImportRunStatus({
  status,
  rows,
  completePage,
  needsMapping,
  rejected,
}: {
  status: string;
  rows: ActivityRow[];
  completePage: boolean;
  needsMapping: boolean;
  rejected: boolean;
}) {
  let phase = status;
  if (status === "completed") {
    const phases = new Set<string>();
    for (const row of rows) {
      if (row.intake_status) phases.add(row.intake_status);
      else if (hasPendingAssessment(row)) phases.add("assessing");
      if (
        row.outcome === "error" ||
        row.assessment?.status === "failed" ||
        attentionStates.has(row.intake_status ?? "")
      )
        phases.add("attention");
    }
    if (needsMapping) phases.add("needs_mapping");
    if (rejected) phases.add("attention");
    if (completePage && rows.length && rows.every(importRowDisposition))
      phases.add("assessed");
    phase = phasePriority.find((candidate) => phases.has(candidate)) ?? status;
  }
  return (
    <WorkbenchStatusBadge variant={badgeTone[phase] ?? "neutral"}>
      <FormattedMessage
        id="defenseFactory.activity.runPhase"
        defaultMessage="{phase, select, queued {Queued} in_progress {Importing findings} assessing {Assessing findings} waiting {Assessment queued} enrolling {Preparing for deduplication} needs_mapping {Needs repository} attention {Needs attention} assessed {Assessment complete} completed {Report saved} cancelling {Cancelling import} cancelled {Import cancelled} failed {Import failed} other {Checking progress}}"
        values={{ phase }}
      />
    </WorkbenchStatusBadge>
  );
}
