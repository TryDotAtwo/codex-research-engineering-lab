import { Button } from "@oai/ds/ui/button";
import { ChevronDown } from "@oai/ds/icons/chevron-down";
import { Textarea } from "@oai/ds/ui/textarea";
import { Popover } from "@oai/ds/ui/popover";
import { useState, type ReactNode } from "react";
import { FormattedMessage } from "react-intl";
import { SaveError } from "../ui";

import { WorkbenchInput as Input } from "./controls";

export function FindingTextEditor({
  label,
  value,
  children,
  disabled,
  type = "text",
  onSave,
  multiline = false,
  onOpenChange,
  errorContent,
  presentation = "text",
  renderOptions,
  placeholder,
}: {
  label: string;
  value: string;
  children: ReactNode;
  disabled: boolean;
  type?: "text" | "email";
  onSave: (value: string) => Promise<unknown>;
  multiline?: boolean;
  onOpenChange?: (open: boolean) => void;
  errorContent?: ReactNode;
  presentation?: "text" | "menu";
  placeholder?: string;
  renderOptions?: (input: {
    value: string;
    disabled: boolean;
    isSaving: boolean;
    onSelect: (value: string) => Promise<void>;
  }) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const busy = disabled || saving;
  const saveValue = multiline ? draft : draft.trim();
  const canSave =
    !busy && saveValue !== value && (!renderOptions || saveValue !== "");
  function changeOpen(nextOpen: boolean) {
    setOpen(nextOpen);
    onOpenChange?.(nextOpen);
  }

  async function save(nextValue: string, closeIfUnchanged = false) {
    if (busy) return;
    const normalized = multiline ? nextValue : nextValue.trim();
    if (normalized === value) {
      if (closeIfUnchanged) changeOpen(false);
      return;
    }
    setDraft(nextValue);
    setSaving(true);
    setError(null);
    try {
      await onSave(normalized);
      changeOpen(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause : new Error(String(cause)));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Popover
      open={open}
      onOpenChange={(nextOpen) => {
        if (saving || (disabled && nextOpen)) return;
        if (nextOpen) {
          setDraft(renderOptions ? "" : value);
          setError(null);
        }
        changeOpen(nextOpen);
      }}
    >
      <Popover.Trigger>
        <Button
          color={presentation === "menu" ? "primary" : "secondary"}
          variant={presentation === "menu" ? "outline" : "ghost"}
          size="md"
          pill={presentation === "menu"}
          className={
            presentation === "menu"
              ? "df-finding-property-select"
              : "df-finding-edit-value"
          }
          disabled={busy}
          aria-label={label}
        >
          <span className="min-w-0">{children}</span>
          {presentation === "menu" && <ChevronDown />}
        </Button>
      </Popover.Trigger>
      <Popover.Content align="start" minWidth={260} width={300}>
        <form
          className="df-finding-field-editor"
          aria-label={label}
          onSubmit={(event) => {
            event.preventDefault();
            if (canSave) void save(saveValue);
          }}
        >
          <label className="flex flex-col gap-2">
            <span>{label}</span>
            {multiline ? (
              <Textarea
                rows={3}
                value={draft}
                disabled={busy}
                onChange={(event) => setDraft(event.target.value)}
              />
            ) : (
              <Input
                type={type}
                placeholder={placeholder}
                autoComplete={renderOptions ? "off" : undefined}
                value={draft}
                disabled={busy}
                onChange={(event) => setDraft(event.target.value)}
              />
            )}
          </label>
          {renderOptions?.({
            value: draft,
            disabled: busy,
            isSaving: saving,
            onSelect: (value) => save(value, true),
          })}
          {error ? (errorContent ?? <SaveError />) : null}
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              color="secondary"
              variant="ghost"
              size="lg"
              disabled={saving}
              onClick={() => changeOpen(false)}
            >
              <FormattedMessage
                id="codex.security.findings.detail.edit.cancel"
                defaultMessage="Cancel"
                description="Discard an unsaved text edit on a finding."
              />
            </Button>
            <Button
              type="submit"
              color="primary"
              size="lg"
              disabled={!canSave}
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
      </Popover.Content>
    </Popover>
  );
}
