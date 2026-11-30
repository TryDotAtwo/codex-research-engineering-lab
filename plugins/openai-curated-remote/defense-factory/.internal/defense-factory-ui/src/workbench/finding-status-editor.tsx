import { Badge, type BadgeProps } from "@oai/ds/ui/badge";
import { Select } from "@oai/ds/ui/select";
import { useMemo, type ReactNode } from "react";
import { useIntl } from "react-intl";

import { FindingStatusBadge } from "./finding-badges";
import { FindingTriageEditor } from "./finding-triage-editor";
import { CLOSED_FINDING_STATUSES } from "./findings-utils";
import { STATUS_MESSAGES } from "./messages";
import type { FindingStatus } from "./types";

type FindingStatusEditorProps = {
  status: FindingStatus;
  disabled: boolean;
  presentation?: "badge" | "menu";
  loading?: boolean;
  designMenu?: boolean;
  statuses?: readonly FindingStatus[];
} & (
  | { onChange: (status: FindingStatus) => void }
  | {
      reason: string | null;
      onSave: (
        status: FindingStatus,
        reason: string | null,
      ) => Promise<unknown>;
      onOpenChange?: (open: boolean) => void;
      errorContent?: ReactNode;
      reasonRequired?: boolean;
      reasonStatuses?: readonly FindingStatus[];
      showNotesHint?: boolean;
      onFalsePositive?: (trigger: HTMLButtonElement | null) => void;
    }
);

function StatusValue({ value }: { value: FindingStatus }) {
  return <FindingStatusBadge status={value} density="compact" />;
}

const statusMenuColors: Record<
  FindingStatus,
  NonNullable<BadgeProps["color"]>
> = {
  new: "discovery",
  triaged: "secondary",
  in_progress: "info",
  fixed: "success",
  wontfix: "secondary",
  duplicate: "secondary",
  false_positive: "warning",
};

function renderStatusMenuLabel(status: FindingStatus, label: string) {
  return (
    <Badge
      pill
      color={statusMenuColors[status]}
      variant={
        status === "duplicate" || status === "false_positive"
          ? "outline"
          : "soft"
      }
    >
      {label}
    </Badge>
  );
}

export function FindingStatusEditor(props: FindingStatusEditorProps) {
  const { status, disabled, presentation = "badge", loading = false } = props;
  const intl = useIntl();
  const options = useMemo(
    () =>
      (props.statuses ?? (Object.keys(STATUS_MESSAGES) as FindingStatus[])).map(
        (value) => ({
          value,
          label:
            value === "new" && CLOSED_FINDING_STATUSES.includes(status)
              ? intl.formatMessage({
                  id: "codex.security.findings.detail.reopen",
                  defaultMessage: "Reopen finding",
                  description:
                    "Return a closed finding to the open findings list.",
                })
              : intl.formatMessage(STATUS_MESSAGES[value]),
        }),
      ),
    [intl, props.statuses, status],
  );

  if ("onSave" in props) {
    return (
      <FindingTriageEditor
        value={status}
        reason={props.reason}
        disabled={disabled}
        onSave={props.onSave}
        label="Change status"
        presentation={presentation}
        designMode={props.designMenu ? "status" : undefined}
        renderMenuLabel={renderStatusMenuLabel}
        fieldLabel="Status"
        options={options}
        reasonValue={props.reasonStatuses ?? "false_positive"}
        reasonRequired={props.reasonRequired ?? true}
        requiredReasonValue="false_positive"
        reasonHint={
          props.showNotesHint === false
            ? undefined
            : "Help validate future findings."
        }
        reasonHintValue="false_positive"
        onOpenChange={props.onOpenChange}
        errorContent={props.errorContent}
        onSelect={(value, trigger) => {
          if (value !== "false_positive" || !props.onFalsePositive)
            return false;
          props.onFalsePositive(trigger);
          return true;
        }}
      >
        {presentation === "menu" ? (
          intl.formatMessage(STATUS_MESSAGES[status])
        ) : (
          <FindingStatusBadge status={status} density="compact" />
        )}
      </FindingTriageEditor>
    );
  }

  return (
    <Select
      value={status}
      options={options}
      TriggerView={presentation === "badge" ? StatusValue : undefined}
      variant={presentation === "menu" ? "outline" : "ghost"}
      size="sm"
      pill={presentation === "menu"}
      dropdownIconType={presentation === "menu" ? "chevronDown" : "none"}
      listMinWidth={presentation === "menu" ? 208 : undefined}
      triggerClassName={
        presentation === "badge"
          ? "df-finding-edit-select df-finding-edit-badge"
          : "df-finding-edit-select"
      }
      opticallyAlign={presentation === "badge" ? "start" : undefined}
      disabled={disabled}
      loading={loading}
      aria-label={intl.formatMessage({
        id: "codex.security.findings.detail.edit.status",
        defaultMessage: "Change status",
        description:
          "Dropdown on a finding's status badge. Selecting a status saves it immediately.",
      })}
      onChange={({ value }) => {
        if (value !== status) props.onChange(value);
      }}
    />
  );
}
