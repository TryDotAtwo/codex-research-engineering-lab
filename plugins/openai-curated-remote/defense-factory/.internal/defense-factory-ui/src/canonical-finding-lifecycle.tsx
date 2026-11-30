import { canonicalAccessLost } from "./canonical-access";
import { useFindingDetailDesign } from "./app-context";
import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { FormattedMessage, useIntl } from "react-intl";
import { X } from "@oai/ds/icons/x";
import { Button } from "@oai/ds/ui/button";
import { Modal } from "@oai/ds/ui/modal";
import { Textarea } from "@oai/ds/ui/textarea";

import { useCloud } from "./app-context";
import { canonicalFindingKeys } from "./canonical-findings";
import { securityClient } from "./client";
import type { DefenseFactoryResponse } from "./contract";
import { RequestRetry } from "./ui";
import { FindingStatusEditor } from "./workbench/finding-status-editor";
import { FindingSeverityEditor } from "./workbench/finding-severity-editor";
import { FindingSeverityBadge } from "./workbench/finding-badges";
import { useProposedUI } from "./validation-preview/preview-context";
import { useContextQueryKey } from "./validation-preview/use-repository-context";

type Finding = DefenseFactoryResponse<"canonical_findings_get">;
type Update = DefenseFactoryResponse<"canonical_findings_update">;
type Refresh = () => Promise<{ data?: Finding; isError: boolean }>;
type Props = {
  finding: Finding;
  refresh: Refresh;
  disabled: boolean;
  onAccessLost: () => Promise<void>;
};
const statuses = [
  "new",
  "triaged",
  "in_progress",
  "fixed",
  "wontfix",
  "false_positive",
] as const;
const resolvedStatuses = ["fixed", "wontfix", "false_positive"] as const;

function useCanonicalChange(
  { finding, refresh, disabled, onAccessLost }: Props,
  initialVersion?: number,
) {
  const cloud = useCloud();
  const cache = useQueryClient();
  const notesKey = useContextQueryKey(finding.repo_id);
  const detailKey = canonicalFindingKeys.detail(
    cloud.accountId,
    cloud.identity?.userId,
    finding.id,
  );
  const version = useRef<number | undefined>(initialVersion);
  const [recovery, setRecovery] = useState<"ready" | "refresh" | "reviewed">(
    "ready",
  );
  const [refreshing, setRefreshing] = useState(false);
  const [open, setOpen] = useState(initialVersion !== undefined);

  function refreshFindingViews() {
    return Promise.all([
      cache.invalidateQueries({ queryKey: canonicalFindingKeys.all }),
      cache.invalidateQueries({ queryKey: [...notesKey, "notes"] }),
      cache.invalidateQueries({ queryKey: ["findings"] }),
      cache.invalidateQueries({ queryKey: ["overview"] }),
    ]);
  }

  async function refreshForReview() {
    setRefreshing(true);
    try {
      const result = await refresh();
      if (!result.isError && result.data) {
        version.current = result.data.version;
        setRecovery("reviewed");
      }
    } finally {
      setRefreshing(false);
    }
  }

  const errorContent = (
    <div role="alert" className="space-y-2 text-sm">
      {recovery === "reviewed" ? (
        <FormattedMessage
          id="defenseFactory.canonical.triageReviewed"
          defaultMessage="The finding has been refreshed. Review your change before saving."
          description="A conflict or uncertain save has been reconciled without discarding the draft."
        />
      ) : (
        <>
          <FormattedMessage
            id="defenseFactory.canonical.triageUnconfirmed"
            defaultMessage="The change couldn't be confirmed. Refresh the finding before trying again."
            description="Do not automatically repeat a rejected or uncertain finding change."
          />
          <RequestRetry retrying={refreshing} retry={refreshForReview} />
        </>
      )}
    </div>
  );
  return {
    open,
    disabled:
      disabled || !finding.version || recovery === "refresh" || refreshing,
    onOpenChange(nextOpen: boolean) {
      setOpen(nextOpen);
      if (nextOpen) {
        version.current = finding.version;
        setRecovery("ready");
      }
    },
    async save(update: (version: number) => Promise<Update>) {
      if (version.current === undefined)
        throw new Error("Refresh the finding before saving.");
      try {
        const result = await update(version.current);
        await cache.cancelQueries({ queryKey: detailKey, exact: true });
        cache.setQueryData<Finding>(detailKey, (current) =>
          current ? { ...current, ...result } : current,
        );
        // The write is confirmed. Background reads can finish after the editor closes.
        void refreshFindingViews();
      } catch (error) {
        if (canonicalAccessLost(error)) await onAccessLost();
        // The unlink may have committed, including its history and triage note.
        else if (finding.duplicate) await refreshFindingViews();
        setRecovery("refresh");
        throw error;
      }
    },
    errorContent,
    closedError: !open && recovery === "refresh" ? errorContent : null,
  };
}

export function CanonicalFindingLifecycle(
  props: Props & {
    onFalsePositive?: (trigger: HTMLButtonElement | null) => void;
  },
) {
  const { finding } = props;
  const design = useFindingDetailDesign();
  const proposed = useProposedUI();
  const change = useCanonicalChange(props);
  return (
    <>
      <FindingStatusEditor
        designMenu={design}
        presentation={design ? "menu" : "badge"}
        status={finding.status ?? "new"}
        reason={finding.resolution_reason ?? null}
        statuses={statuses}
        reasonStatuses={resolvedStatuses}
        reasonRequired={design || proposed}
        showNotesHint={proposed}
        onFalsePositive={proposed ? props.onFalsePositive : undefined}
        disabled={change.disabled}
        onOpenChange={change.onOpenChange}
        errorContent={change.errorContent}
        onSave={(status, reason) => {
          if (status === "duplicate")
            throw new Error("Use the duplicate action to link a finding.");
          return change.save((version) =>
            securityClient.request({
              operation: "canonical_findings_update",
              parameters: { path: { finding_id: finding.id } },
              requestBody: { version, status, resolution_reason: reason },
            }),
          );
        }}
      />
      {change.closedError}
    </>
  );
}

export function CanonicalFindingSeverity(props: Props) {
  const { finding } = props;
  const design = useFindingDetailDesign();
  const proposed = useProposedUI();
  const change = useCanonicalChange(props);
  if (!finding.can_update_severity && !change.open)
    return (
      <FindingSeverityBadge
        severity={finding.severity.level}
        density="compact"
      />
    );
  return (
    <>
      <FindingSeverityEditor
        dialog={design}
        severity={finding.severity.level}
        reason={null}
        showReason={proposed}
        disabled={change.disabled || !finding.can_update_severity}
        onOpenChange={change.onOpenChange}
        errorContent={change.errorContent}
        onSave={(severity, reason) =>
          change.save((version) =>
            securityClient.request({
              operation: "canonical_findings_severity_update",
              parameters: { path: { finding_id: finding.id } },
              requestBody: { version, severity, reason },
            }),
          )
        }
      />
      {!finding.can_update_severity && (
        <p role="status" className="text-sm text-secondary">
          <FormattedMessage
            id="defenseFactory.canonical.severityUnavailable"
            defaultMessage="Severity can no longer be changed. Your draft is still here."
            description="Keep an open severity draft when the finding becomes read-only."
          />
        </p>
      )}
      {change.closedError}
    </>
  );
}

export function CanonicalFalsePositiveDialog({
  initialVersion,
  initialReason,
  onClose,
  returnFocus,
  ...props
}: Props & {
  initialVersion: number;
  initialReason: string | null;
  onClose: () => void;
  returnFocus: () => void;
}) {
  const intl = useIntl();
  const design = useFindingDetailDesign();
  const change = useCanonicalChange(props, initialVersion);
  const [reason, setReason] = useState(initialReason ?? "");
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const busy = saving || change.disabled;
  async function save() {
    if (busy || !reason.trim()) return;
    setSaving(true);
    setFailed(false);
    try {
      await change.save((version) =>
        securityClient.request({
          operation: "canonical_findings_update",
          parameters: { path: { finding_id: props.finding.id } },
          requestBody: {
            version,
            status: "false_positive",
            resolution_reason: reason.trim(),
          },
        }),
      );
      onClose();
    } catch {
      setFailed(true);
    } finally {
      setSaving(false);
    }
  }
  return (
    <Modal
      open
      onOpenChange={(open) => {
        if (!open && !saving) onClose();
      }}
    >
      <Modal.Content
        maxWidth={512}
        className={
          design
            ? "df-finding-design-dialog df-finding-false-positive-dialog"
            : undefined
        }
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          returnFocus();
        }}
      >
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <div className="flex items-center justify-between gap-4 px-6 py-5">
            <Modal.Title className="mb-0!">
              {design ? (
                <FormattedMessage
                  id="defenseFactory.canonical.design.falsePositiveTitle"
                  defaultMessage="Why is this a false positive?"
                  description="Ask for the required false-positive reason."
                />
              ) : (
                <FormattedMessage
                  id="defenseFactory.canonical.falsePositiveTitle"
                  defaultMessage="Mark as false positive"
                  description="False positive reason dialog title and confirmation."
                />
              )}
            </Modal.Title>
            <Button
              type="button"
              color="secondary"
              variant="ghost"
              size={design ? "xl" : "sm"}
              uniform
              pill
              disabled={saving}
              onClick={onClose}
              aria-label={intl.formatMessage({
                id: "defenseFactory.canonical.closeFalsePositive",
                defaultMessage: "Close",
                description: "Close false positive reason dialog.",
              })}
            >
              <X />
            </Button>
          </div>
          <Modal.Body
            className={
              design
                ? "df-finding-design-reason-body px-6! py-0!"
                : "space-y-6 px-6! py-0!"
            }
          >
            <Modal.Description className="mb-0! text-sm text-secondary">
              {design ? (
                <FormattedMessage
                  id="defenseFactory.canonical.design.falsePositiveHint"
                  defaultMessage="Your reason guides validation in future scans."
                  description="Explain how saved false-positive reasons are used."
                />
              ) : (
                <FormattedMessage
                  id="defenseFactory.canonical.falsePositiveDescription"
                  defaultMessage="Add a reason before marking this finding as a false positive."
                  description="Explain the required false positive reason."
                />
              )}
            </Modal.Description>
            <label className="flex flex-col gap-2 text-sm">
              <span className={design ? "sr-only" : undefined}>
                <FormattedMessage
                  id="defenseFactory.canonical.falsePositiveReason"
                  defaultMessage="Reason (required)"
                  description="Required false positive reason field."
                />
              </span>
              <Textarea
                value={reason}
                required
                disabled={busy}
                rows={3}
                onChange={(event) => setReason(event.target.value)}
                placeholder={intl.formatMessage({
                  id: "defenseFactory.canonical.falsePositivePlaceholder",
                  defaultMessage: "Explain why this is a false positive.",
                  description: "Example input for a false positive reason.",
                })}
              />
            </label>
            {!design && (
              <p className="text-xs text-secondary">
                <FormattedMessage
                  id="defenseFactory.canonical.falsePositiveHint"
                  defaultMessage="Saved as a triage note to help validate findings in future scans."
                  description="False positive reasons inform future validation."
                />
              </p>
            )}
            {failed && change.errorContent}
          </Modal.Body>
          <Modal.Footer className="gap-3! px-6! py-6!">
            <Button
              type="button"
              color={design ? "primary" : "secondary"}
              variant="outline"
              size={design ? "2xl" : "lg"}
              pill
              disabled={saving}
              onClick={onClose}
            >
              <FormattedMessage
                id="defenseFactory.canonical.falsePositiveCancel"
                defaultMessage="Cancel"
                description="Discard the false positive reason draft."
              />
            </Button>
            <Button
              type="submit"
              color="primary"
              size={design ? "2xl" : "lg"}
              pill
              disabled={busy || !reason.trim()}
              loading={saving}
            >
              {design ? (
                <FormattedMessage
                  id="defenseFactory.canonical.design.confirmFalsePositive"
                  defaultMessage="Confirm"
                  description="Save the required reason and mark the finding false positive."
                />
              ) : (
                <FormattedMessage
                  id="defenseFactory.canonical.falsePositiveTitle"
                  defaultMessage="Mark as false positive"
                  description="False positive reason dialog title and confirmation."
                />
              )}
            </Button>
          </Modal.Footer>
        </form>
      </Modal.Content>
    </Modal>
  );
}
