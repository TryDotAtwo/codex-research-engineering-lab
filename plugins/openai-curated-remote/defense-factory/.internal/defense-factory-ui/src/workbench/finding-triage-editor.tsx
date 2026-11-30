import { Button } from "@oai/ds/ui/button";
import { ChevronDown } from "@oai/ds/icons/chevron-down";
import { Menu } from "@oai/ds/ui/menu";
import { Modal } from "@oai/ds/ui/modal";
import { X } from "@oai/ds/icons/x";
import { Popover } from "@oai/ds/ui/popover";
import { Select } from "@oai/ds/ui/select";
import { Textarea } from "@oai/ds/ui/textarea";
import { useId, useRef, useState, type ReactNode } from "react";
import { FormattedMessage, useIntl } from "react-intl";
import { SaveError } from "../ui";
import { findingTriageChange } from "./finding-triage-change";

export function FindingTriageEditor<Value extends string>({
  value,
  reason,
  disabled,
  onSave,
  label,
  fieldLabel,
  options,
  children,
  reasonValue,
  reasonRequired = false,
  requiredReasonValue,
  reasonHint,
  reasonHintValue,
  onOpenChange,
  errorContent,
  onSelect,
  presentation = "badge",
  designMode,
  renderMenuLabel,
}: {
  value: Value;
  reason: string | null;
  disabled: boolean;
  onSave: (value: Value, reason: string | null) => Promise<unknown>;
  label: string;
  fieldLabel: string;
  options: { value: Value; label: string }[];
  children: ReactNode;
  reasonValue?: Value | readonly Value[];
  reasonRequired?: boolean;
  requiredReasonValue?: Value;
  reasonHint?: ReactNode;
  reasonHintValue?: Value;
  onOpenChange?: (open: boolean) => void;
  errorContent?: ReactNode;
  onSelect?: (value: Value, trigger: HTMLButtonElement | null) => boolean;
  presentation?: "badge" | "menu";
  designMode?: "severity" | "status";
  renderMenuLabel?: (value: Value, label: string) => ReactNode;
}) {
  const intl = useIntl();
  const closeLabel = intl.formatMessage({
    id: "defenseFactory.canonical.closeFalsePositive",
    defaultMessage: "Close",
    description: "Close false positive reason dialog.",
  });
  const hintId = useId();
  const openingReason = useRef(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [draftValue, setDraftValue] = useState(value);
  const [draftReason, setDraftReason] = useState(reason ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const busy = disabled || saving;
  const showReason =
    reasonValue === undefined ||
    (typeof reasonValue === "string"
      ? draftValue === reasonValue
      : reasonValue.includes(draftValue));
  const required =
    reasonRequired &&
    (requiredReasonValue === undefined || draftValue === requiredReasonValue);
  const hint =
    reasonHintValue === undefined || draftValue === reasonHintValue
      ? reasonHint
      : undefined;
  const change = findingTriageChange({
    value,
    reason,
    draftValue,
    draftReason,
    showReason,
    reasonRequired: required,
  });
  function changeOpen(nextOpen: boolean) {
    setOpen(nextOpen);
    onOpenChange?.(nextOpen);
  }
  async function save(nextValue: Value, nextReason: string | null) {
    setSaving(true);
    setError(null);
    try {
      await onSave(nextValue, nextReason);
      changeOpen(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause : new Error(String(cause)));
    } finally {
      setSaving(false);
    }
  }
  function resetDraft() {
    setDraftValue(value);
    setDraftReason(reason ?? "");
    setError(null);
  }
  const form = (
    <form
      className={
        designMode ? "flex flex-col gap-5 px-6 pb-6" : "df-finding-field-editor"
      }
      aria-label={label}
      onSubmit={(event) => {
        event.preventDefault();
        if (!busy && change) void save(change.value, change.reason);
      }}
    >
      {designMode !== "status" && (
        <div className="flex flex-col gap-2">
          <span>{fieldLabel}</span>
          <Select
            value={draftValue}
            options={options}
            onChange={({ value }) => {
              if (onSelect?.(value, trigger.current)) changeOpen(false);
              else setDraftValue(value);
            }}
            disabled={busy}
            aria-label={fieldLabel}
            size="lg"
            variant="outline"
            block
            dropdownIconType="chevronDown"
          />
        </div>
      )}
      {showReason && (
        <>
          <label className="flex flex-col gap-2">
            {required ? (
              <FormattedMessage
                id="codex.security.findings.detail.triage_editor.reason.required"
                defaultMessage="Reason (required)"
                description="Label for the required reason when marking a false positive."
              />
            ) : (
              <FormattedMessage
                id="codex.security.findings.detail.triage_editor.reason.label"
                defaultMessage="Reason (optional)"
                description="Label for the optional reason saved when changing finding severity or marking a false positive."
              />
            )}
            <Textarea
              value={draftReason}
              required={required}
              aria-describedby={hint ? hintId : undefined}
              disabled={busy}
              onChange={(event) => setDraftReason(event.target.value)}
              rows={3}
            />
          </label>
          {hint && (
            <p id={hintId} className="text-token-text-secondary text-xs">
              {hint}
            </p>
          )}
        </>
      )}
      {error ? (errorContent ?? <SaveError />) : null}
      <div
        className={
          designMode ? "flex justify-end gap-3" : "flex justify-end gap-2"
        }
      >
        <Button
          color={designMode ? "primary" : "secondary"}
          variant={designMode ? "outline" : "ghost"}
          pill={Boolean(designMode)}
          size={designMode ? "2xl" : "lg"}
          type="button"
          disabled={saving}
          onClick={() => changeOpen(false)}
        >
          <FormattedMessage
            id="codex.security.findings.detail.triage_editor.cancel"
            defaultMessage="Cancel"
            description="Discard the unsaved finding changes and close the editor."
          />
        </Button>
        <Button
          type="submit"
          pill={Boolean(designMode)}
          color="primary"
          size={designMode ? "2xl" : "lg"}
          disabled={busy || !change}
          loading={saving}
        >
          <FormattedMessage
            id="defenseFactory.plugin.save"
            defaultMessage="Save"
            description="Save changes"
          />
        </Button>
      </div>
    </form>
  );
  if (designMode) {
    const button = (
      <Button
        ref={trigger}
        aria-label={label}
        disabled={busy}
        loading={saving}
        color={designMode === "status" ? "primary" : "secondary"}
        variant={designMode === "status" ? "outline" : "ghost"}
        size="md"
        pill={designMode === "status"}
        className={
          designMode === "status"
            ? "df-finding-property-select"
            : "df-finding-edit-value df-finding-edit-badge"
        }
        onClick={
          designMode === "severity"
            ? () => {
                resetDraft();
                changeOpen(true);
              }
            : undefined
        }
      >
        {children}
        {designMode === "status" && <ChevronDown />}
      </Button>
    );
    return (
      <>
        {designMode === "severity" ? (
          button
        ) : (
          <Menu
            onOpen={() => {
              openingReason.current = false;
              resetDraft();
              onOpenChange?.(true);
            }}
            onClose={() => {
              if (!openingReason.current) onOpenChange?.(false);
            }}
          >
            <Menu.Trigger>{button}</Menu.Trigger>
            <Menu.Content
              align="start"
              minWidth={163}
              className="df-finding-design-menu"
            >
              <Menu.RadioGroup
                value={value}
                onChange={(nextValue) => {
                  if (onSelect?.(nextValue, trigger.current)) return;
                  const needsReason =
                    typeof reasonValue === "string"
                      ? reasonValue === nextValue
                      : reasonValue?.includes(nextValue);
                  if (needsReason) {
                    openingReason.current = true;
                    setDraftValue(nextValue);
                    setDraftReason("");
                    setOpen(true);
                  } else {
                    void save(nextValue, null);
                  }
                }}
              >
                {options.map((option) => (
                  <Menu.RadioItem
                    key={option.value}
                    value={option.value}
                    indicatorVariant="checkmark"
                  >
                    {renderMenuLabel?.(option.value, option.label) ??
                      option.label}
                  </Menu.RadioItem>
                ))}
              </Menu.RadioGroup>
            </Menu.Content>
          </Menu>
        )}
        <Modal
          open={open}
          onOpenChange={(next) => {
            if (!saving) changeOpen(next);
          }}
        >
          <Modal.Content
            maxWidth={512}
            className="df-finding-design-dialog"
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              trigger.current?.focus();
            }}
          >
            <div className="flex items-center justify-between gap-4 px-6 py-5">
              <Modal.Title className="mb-0!">
                {designMode === "status"
                  ? options.find((option) => option.value === draftValue)?.label
                  : label}
              </Modal.Title>
              <Button
                type="button"
                color="secondary"
                variant="ghost"
                size="xl"
                uniform
                pill
                aria-label={closeLabel}
                disabled={saving}
                onClick={() => changeOpen(false)}
              >
                <X />
              </Button>
            </div>
            {form}
          </Modal.Content>
        </Modal>
      </>
    );
  }
  return (
    <Popover
      open={open}
      onOpenChange={(nextOpen) => {
        if (saving || (disabled && nextOpen)) return;
        if (nextOpen) {
          resetDraft();
        }
        changeOpen(nextOpen);
      }}
    >
      <Popover.Trigger>
        <Button
          ref={trigger}
          color={presentation === "menu" ? "primary" : "secondary"}
          variant={presentation === "menu" ? "outline" : "ghost"}
          size="md"
          pill={presentation === "menu"}
          className={
            presentation === "menu"
              ? "df-finding-property-select"
              : "df-finding-edit-value df-finding-edit-badge"
          }
          disabled={busy}
          aria-label={label}
        >
          {children}
          {presentation === "menu" && <ChevronDown />}
        </Button>
      </Popover.Trigger>
      <Popover.Content align="start" minWidth={260} width={320}>
        {form}
      </Popover.Content>
    </Popover>
  );
}
