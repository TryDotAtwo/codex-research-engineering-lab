import { Copy } from "@oai/ds/icons/copy";
import { Checkbox } from "@oai/ds/ui/checkbox";
import { Modal } from "@oai/ds/ui/modal";
import { Select } from "@oai/ds/ui/select";
import { useId, useRef, useState, type FormEvent } from "react";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import { securityClient, copyText } from "../client";
import {
  WorkbenchButton as Button,
  WorkbenchInput as Input,
} from "../workbench/controls";
import type {
  NotificationAction,
  NotificationInput,
  NotificationEventType,
} from "./notification-data";
import { NotificationEventSelect } from "./notification-event-select";
import { NotificationError } from "./notification-error";

const messages = defineMessages({
  create: {
    id: "codexSecurity.notifications.dialog.create",
    defaultMessage: "Add notification",
    description:
      "Title for creating a workspace webhook notification destination in Codex Security.",
  },
  add: {
    id: "codexSecurity.notifications.add",
    defaultMessage: "Add",
    description: "Button to add a workspace notification.",
  },
  copy: {
    id: "codexSecurity.notifications.secret.copy",
    defaultMessage: "Copy secret",
    description: "Copy the signing secret to the clipboard.",
  },
  edit: {
    id: "codexSecurity.notifications.dialog.edit",
    defaultMessage: "Edit notification",
    description:
      "Title of the dialog editing a workspace notification's name, URL and enabled state in Codex Security.",
  },
  rotate: {
    id: "codexSecurity.notifications.dialog.rotate",
    defaultMessage: "Rotate signing secret",
    description:
      "Title and action to replace a webhook notification's signing secret in Codex Security.",
  },
  delete: {
    id: "codexSecurity.notifications.dialog.delete",
    defaultMessage: "Delete notification",
    description:
      "Title and destructive action to remove a workspace notification destination in Codex Security.",
  },
  secret: {
    id: "codexSecurity.notifications.dialog.secret",
    defaultMessage: "Save your signing secret",
    description:
      "Title shown after a Codex Security webhook signing secret is created or rotated. The secret can only be shown at this point.",
  },
  name: {
    id: "codexSecurity.notifications.form.name",
    defaultMessage: "Name",
    description:
      "Label for the administrator's display name for a Codex Security workspace notification destination.",
  },
  destinationType: {
    id: "codexSecurity.notifications.form.destinationType",
    defaultMessage: "Destination type",
    description: "Delivery channel for a workspace notification.",
  },
  webhook: {
    id: "codexSecurity.notifications.form.webhook",
    defaultMessage: "Webhook",
    description: "Webhook destination type in the notification form.",
  },
  url: {
    id: "codexSecurity.notifications.form.url",
    defaultMessage: "Endpoint URL",
    description:
      "Label for the public HTTPS URL receiving Codex Security webhook notifications.",
  },
  secretLabel: {
    id: "codexSecurity.notifications.form.secret",
    defaultMessage: "Signing secret",
    description:
      "Label for a read-only webhook signing secret that the workspace administrator must copy into their receiver.",
  },
});

export function NotificationDialog({
  action,
  onSaved,
  onClose,
}: {
  action: Exclude<NotificationAction, { kind: "test" }>;
  onSaved: () => void;
  onClose: () => void;
}) {
  const intl = useIntl();
  const close = onClose;
  const formId = useId();
  const destination = action.kind === "create" ? undefined : action.destination;
  const [name, setName] = useState(destination?.name ?? "");
  const [url, setUrl] = useState(destination?.channel.url ?? "");
  const [enabled, setEnabled] = useState(destination?.enabled ?? true);
  const [eventTypes, setEventTypes] = useState<NotificationEventType[]>(
    destination?.event_types ?? ["scan.finished", "scan.updated"],
  );
  const [overlap, setOverlap] = useState(false);
  const [pending, setPending] = useState(false);
  const submitting = useRef(false);
  const [error, setError] = useState<unknown>(null);
  // Keep plaintext out of query caches and discard it when the dialog unmounts.
  const [copyStatus, setCopyStatus] = useState<"idle" | "success" | "failure">(
    "idle",
  );
  const [secret, setSecret] = useState<string | null>(null);
  const isForm = action.kind === "create" || action.kind === "edit";

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (submitting.current || (isForm && eventTypes.length === 0)) return;
    submitting.current = true;
    setPending(true);
    setError(null);
    try {
      const requestBody = {
        name: name.trim(),
        channel: { type: "webhook", url: url.trim() },
        enabled,
        event_types: eventTypes,
      } satisfies NotificationInput;
      if (action.kind === "create") {
        const result = await securityClient.request({
          operation: "workspace_notifications_create",
          requestBody,
        });
        setSecret(result.signing_secret);
      } else {
        const parameters = {
          path: { destination_id: action.destination.id },
          query: { version: action.destination.version ?? 0 },
        };
        if (action.kind === "edit") {
          await securityClient.request({
            operation: "workspace_notifications_update",
            parameters,
            requestBody,
          });
        } else if (action.kind === "delete") {
          await securityClient.request({
            operation: "workspace_notifications_delete",
            parameters,
          });
        } else {
          const result = await securityClient.request({
            operation: "workspace_notifications_rotate",
            parameters,
            requestBody: { keep_old_secret_active_for_24_hours: overlap },
          });
          setSecret(result.signing_secret);
        }
      }
      onSaved();
      if (action.kind === "edit" || action.kind === "delete") close?.();
    } catch (cause) {
      setError(cause);
    }
    submitting.current = false;
    setPending(false);
  }

  return (
    <Modal
      open
      onOpenChange={(open) => {
        if (!open && !pending) close();
      }}
    >
      <Modal.Content
        portalClassName="df-modal-portal"
        maxWidth={520}
        backdrop="fade"
      >
        <Modal.Body>
          <Modal.Title>
            {intl.formatMessage(messages[secret ? "secret" : action.kind])}
          </Modal.Title>
          {!secret && action.kind === "create" && (
            <Modal.Description>
              <FormattedMessage
                id="codexSecurity.notifications.description"
                defaultMessage="Set up notifications and event subscriptions to keep external systems in sync, alert users, and more."
                description="Explains what workspace notifications are used for."
              />
            </Modal.Description>
          )}
          {secret ? (
            <div className="mt-5 space-y-4" data-dd-privacy="mask">
              <p className="text-secondary text-sm">
                <FormattedMessage
                  id="codexSecurity.notifications.secret.explanation"
                  defaultMessage="Use this signing secret to verify that webhook messages were sent by OpenAI. It won’t be displayed again after you close this dialog."
                  description="Instructions shown once after creating or rotating a Codex Security webhook signing secret."
                />
              </p>
              <div className="grid gap-2 text-sm">
                <label htmlFor={`${formId}-secret`}>
                  {intl.formatMessage(messages.secretLabel)}
                </label>
                <div className="flex items-center gap-2">
                  <Input
                    id={`${formId}-secret`}
                    className="min-w-0 flex-1"
                    name="signing_secret"
                    value={secret}
                    readOnly
                    autoComplete="off"
                  />
                  <Button
                    type="button"
                    color="ghost"
                    uniform
                    className="shrink-0"
                    aria-label={intl.formatMessage(messages.copy)}
                    title={intl.formatMessage(messages.copy)}
                    onClick={() => {
                      setCopyStatus("idle");
                      void copyText(secret)
                        .then(() => setCopyStatus("success"))
                        .catch(() => setCopyStatus("failure"));
                    }}
                  >
                    <Copy aria-hidden />
                  </Button>
                </div>
              </div>
              {copyStatus === "success" && (
                <p role="status">
                  <FormattedMessage
                    id="codexSecurity.notifications.secret.copied"
                    defaultMessage="Secret copied"
                    description="Clipboard confirmation."
                  />
                </p>
              )}
              {copyStatus === "failure" && (
                <p role="alert">
                  <FormattedMessage
                    id="codexSecurity.notifications.secret.copyFailed"
                    defaultMessage="Couldn’t copy the secret. Select and copy it manually."
                    description="Clipboard failure."
                  />
                </p>
              )}
            </div>
          ) : (
            <form id={formId} onSubmit={submit} className="mt-5 space-y-4">
              {isForm ? (
                <>
                  <label className="grid gap-2 text-sm">
                    <span>{intl.formatMessage(messages.name)}</span>
                    <Input
                      name="notification_name"
                      aria-label={intl.formatMessage(messages.name)}
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                      maxLength={256}
                      required
                      disabled={pending}
                    />
                  </label>
                  <div className="grid gap-2 text-sm">
                    <label id={`${formId}-destination-type-label`}>
                      {intl.formatMessage(messages.destinationType)}
                    </label>
                    <Select
                      aria-labelledby={`${formId}-destination-type-label`}
                      triggerClassName="df-control w-full"
                      value={destination?.channel.type ?? "webhook"}
                      options={[
                        {
                          value: "webhook",
                          label: intl.formatMessage(messages.webhook),
                        },
                      ]}
                      onChange={() => {}}
                      disabled
                    />
                  </div>
                  <label className="grid gap-2 text-sm">
                    <span>{intl.formatMessage(messages.url)}</span>
                    <Input
                      name="webhook_url"
                      aria-label={intl.formatMessage(messages.url)}
                      type="url"
                      pattern="https://.*"
                      value={url}
                      onChange={(event) => setUrl(event.target.value)}
                      maxLength={2048}
                      required
                      disabled={pending}
                      autoComplete="off"
                    />
                  </label>
                  <NotificationEventSelect
                    value={eventTypes}
                    onChange={setEventTypes}
                    disabled={pending}
                  />
                  {action.kind === "edit" && (
                    <label className="flex items-center justify-between gap-2 text-sm">
                      <FormattedMessage
                        id="codexSecurity.notifications.form.enabled"
                        defaultMessage="Enabled"
                        description="Toggle enabling a Codex Security workspace notification. Turning it off pauses delivery."
                      />
                      <span className="df-monitoring-toggle">
                        <input
                          type="checkbox"
                          role="switch"
                          name="notification_enabled"
                          checked={enabled}
                          onChange={(event) => setEnabled(event.target.checked)}
                          disabled={pending}
                        />
                      </span>
                    </label>
                  )}
                </>
              ) : action.kind === "rotate" ? (
                <>
                  <p className="text-sm">
                    <FormattedMessage
                      id="codexSecurity.notifications.rotate.explanation"
                      defaultMessage="Generate a new signing secret for {name}. The current secret expires immediately unless you keep it active below."
                      description="Confirmation before rotating a Codex Security webhook signing secret. Name is the administrator's destination name. Immediate expiration is the default."
                      values={{ name: destination?.name }}
                    />
                  </p>
                  <label className="flex items-start gap-2 text-sm">
                    <Checkbox
                      name="secret_overlap"
                      checked={overlap}
                      onCheckedChange={setOverlap}
                      disabled={pending}
                      label={
                        <FormattedMessage
                          id="codexSecurity.notifications.rotate.overlap"
                          defaultMessage="Keep the current secret active for 24 hours"
                          description="Optional checkbox allowing a 24-hour overlap when rotating a Codex Security webhook signing secret, to allow receiver reconfiguration."
                        />
                      }
                    />
                  </label>
                </>
              ) : (
                <p className="text-sm">
                  <FormattedMessage
                    id="codexSecurity.notifications.delete.explanation"
                    defaultMessage="Delete {name} and its signing secret? You can create a new notification later."
                    description="Confirmation of deleting a Codex Security workspace notification destination and its signing material. Name is the destination name."
                    values={{ name: destination?.name }}
                  />
                </p>
              )}
              {error != null && <NotificationError error={error} />}
            </form>
          )}
        </Modal.Body>
        <Modal.Footer>
          {!secret && (
            <Button
              type="button"
              color="outlineSurface"
              disabled={pending}
              onClick={close}
            >
              <FormattedMessage
                id="codexSecurity.notifications.dialog.cancel"
                defaultMessage="Cancel"
                description="Close notification settings without submitting."
              />
            </Button>
          )}
          {secret ? (
            <Button type="button" onClick={close}>
              <FormattedMessage
                id="codexSecurity.notifications.dialog.done"
                defaultMessage="Done"
                description="Dismiss the one-time secret."
              />
            </Button>
          ) : (
            <Button
              type="submit"
              form={formId}
              color={action.kind === "delete" ? "dangerSolid" : "primary"}
              loading={pending}
              disabled={isForm && eventTypes.length === 0}
            >
              {action.kind === "edit" ? (
                <FormattedMessage
                  id="codexSecurity.notifications.dialog.save"
                  defaultMessage="Save changes"
                  description="Save notification settings."
                />
              ) : (
                intl.formatMessage(
                  messages[action.kind === "create" ? "add" : action.kind],
                )
              )}
            </Button>
          )}
        </Modal.Footer>
      </Modal.Content>
    </Modal>
  );
}
