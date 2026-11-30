import { DefenseFactoryRequestError } from "../client";
import { FormattedMessage } from "react-intl";

export function NotificationError({ error }: { error: unknown }) {
  const status =
    error instanceof DefenseFactoryRequestError ? error.status : undefined;
  const code =
    error instanceof DefenseFactoryRequestError ? error.code : undefined;
  return (
    <p role="alert" className="text-danger text-sm">
      {status === 409 ? (
        <FormattedMessage
          id="codexSecurity.notifications.error.conflict"
          defaultMessage="This notification changed. Close this dialog and refresh the list before trying again."
          description="Error in a Codex Security notification settings dialog after another administrator changes the same destination. Explains how to reload its current version without overwriting their changes."
        />
      ) : status === 403 && code === "notification_permission_denied" ? (
        <FormattedMessage
          id="codexSecurity.notifications.error.access"
          defaultMessage="You don’t have permission to manage notifications in this workspace."
          description="Shown only when the notification API confirms that the current user cannot manage workspace notifications."
        />
      ) : status === 403 && code === "notification_reauthorization_required" ? (
        <FormattedMessage
          id="codexSecurity.notifications.error.reauthorization"
          defaultMessage="This notification needs to be reauthorized by its creator."
          description="Shown when the notification API confirms that the saved creator authorization is missing or expired."
        />
      ) : status === 404 ? (
        <FormattedMessage
          id="codexSecurity.notifications.error.unavailable"
          defaultMessage="Notifications are unavailable, or this destination was deleted. Refresh the page to check again."
          description="Error on the Codex Security Notifications page when the feature is unavailable or a destination no longer exists. Does not disclose another workspace's destinations."
        />
      ) : status === 400 || status === 422 ? (
        <FormattedMessage
          id="codexSecurity.notifications.error.validation"
          defaultMessage="Check the name and URL. Webhooks require a public HTTPS endpoint on port 443."
          description="Validation error in the Codex Security notification form. The receiver URL must resolve publicly, use HTTPS, and use port 443. Do not translate HTTPS or the port number."
        />
      ) : (
        <FormattedMessage
          id="codexSecurity.notifications.error.request"
          defaultMessage="Couldn’t complete the request. Refresh the list before trying again. If this continues, contact support."
          description="Generic request failure on the Codex Security Notifications page. A write may have succeeded even if its response was lost, so the administrator should refresh before retrying."
        />
      )}
    </p>
  );
}
