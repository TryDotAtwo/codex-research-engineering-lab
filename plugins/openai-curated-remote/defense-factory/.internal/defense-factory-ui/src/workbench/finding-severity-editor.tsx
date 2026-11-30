import { useProposedUI } from "../validation-preview/preview-context";
import { useMemo, type ReactNode } from "react";
import { useIntl } from "react-intl";
import { FindingSeverityBadge } from "./finding-badges";
import { FindingTriageEditor } from "./finding-triage-editor";
import { CRITICALITY_MESSAGES } from "./messages";
import type { FindingCriticality } from "./types";

export function FindingSeverityEditor({
  severity,
  reason,
  disabled,
  onSave,
  onOpenChange,
  errorContent,
  showNotesHint = true,
  showReason = true,
  dialog = false,
}: {
  severity: FindingCriticality;
  reason: string | null;
  disabled: boolean;
  onSave: (
    severity: FindingCriticality,
    reason: string | null,
  ) => Promise<unknown>;
  onOpenChange?: (open: boolean) => void;
  errorContent?: ReactNode;
  showNotesHint?: boolean;
  showReason?: boolean;
  dialog?: boolean;
}) {
  const intl = useIntl();
  const proposed = useProposedUI();
  const label = intl.formatMessage({
    id: "codex.security.findings.detail.severity_editor.label",
    defaultMessage: "Change severity",
    description:
      "Button and form label for editing a finding's severity and optional explanation together before saving.",
  });
  const severityLabel = intl.formatMessage({
    id: "codex.security.findings.detail.severity_editor.severity.label",
    defaultMessage: "Severity",
    description:
      "Label for the new severity selected in the finding severity editor.",
  });
  const options = useMemo(
    () =>
      (Object.keys(CRITICALITY_MESSAGES) as FindingCriticality[]).map(
        (value) => ({
          value,
          label: intl.formatMessage(CRITICALITY_MESSAGES[value]),
        }),
      ),
    [intl],
  );

  return (
    <FindingTriageEditor
      designMode={dialog ? "severity" : undefined}
      value={severity}
      reason={reason}
      disabled={disabled}
      onSave={onSave}
      label={label}
      fieldLabel={severityLabel}
      options={options}
      reasonValue={showReason ? undefined : []}
      reasonHint={
        proposed && showNotesHint ? "Help validate future findings." : undefined
      }
      onOpenChange={onOpenChange}
      errorContent={errorContent}
    >
      <FindingSeverityBadge severity={severity} density="compact" />
    </FindingTriageEditor>
  );
}
