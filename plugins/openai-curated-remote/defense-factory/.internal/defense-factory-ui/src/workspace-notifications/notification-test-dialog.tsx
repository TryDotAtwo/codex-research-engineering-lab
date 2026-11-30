import { Modal } from "@oai/ds/ui/modal";
import { useRef, useState } from "react";
import { FormattedMessage } from "react-intl";
import { securityClient } from "../client";
import type { DefenseFactoryResponse } from "../contract";
import { WorkbenchButton as Button } from "../workbench/controls";
import type { NotificationDestination } from "./notification-data";
import { NotificationError } from "./notification-error";

export function NotificationTestDialog({
  destination,
  onClose,
}: {
  destination: NotificationDestination;
  onClose: () => void;
}) {
  const submitting = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [result, setResult] =
    useState<DefenseFactoryResponse<"workspace_notifications_test"> | null>(
      null,
    );
  async function send() {
    if (submitting.current) return;
    submitting.current = true;
    setPending(true);
    setError(null);
    setResult(null);
    try {
      setResult(
        await securityClient.request({
          operation: "workspace_notifications_test",
          parameters: {
            path: { destination_id: destination.id },
            query: { version: destination.version ?? 0 },
          },
        }),
      );
    } catch (cause) {
      setError(cause);
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }
  return (
    <Modal
      open
      onOpenChange={(open) => {
        if (!open && !pending) onClose();
      }}
    >
      <Modal.Content
        portalClassName="df-modal-portal"
        maxWidth={520}
        backdrop="fade"
      >
        <Modal.Body>
          <Modal.Title>
            <FormattedMessage
              id="codexSecurity.notifications.test.title"
              defaultMessage="Send test notification"
              description="Title for sending a synthetic notification to a webhook."
            />
          </Modal.Title>
          <p className="text-secondary text-sm">
            <FormattedMessage
              id="codexSecurity.notifications.test.description"
              defaultMessage="Send a sample Scan finished event to this endpoint. The payload will be marked as a test."
              description="Explains the explicit test request and its synthetic payload."
            />
          </p>
          <p className="mt-3 break-all text-sm" data-dd-privacy="mask">
            {destination.channel.url}
          </p>
          {error != null && <NotificationError error={error} />}
          {pending && (
            <p role="status" className="mt-3 text-sm">
              <FormattedMessage
                id="codexSecurity.notifications.test.pending"
                defaultMessage="Sending test notification…"
                description="Status while a test request is in progress."
              />
            </p>
          )}
          {result && (
            <div
              role={result.result.outcome === "success" ? "status" : "alert"}
              className="mt-3 space-y-2 text-sm"
            >
              <p>
                {result.result.outcome === "success" ? (
                  <FormattedMessage
                    id="codexSecurity.notifications.test.success"
                    defaultMessage="Test notification delivered."
                    description="The receiver accepted the test notification."
                  />
                ) : (
                  <FormattedMessage
                    id="codexSecurity.notifications.test.failed"
                    defaultMessage="Test notification was not accepted. Check the endpoint and try again."
                    description="A test notification failed or the receiver returned an unsuccessful status."
                  />
                )}
              </p>
              {result.result.status_code != null && (
                <p>
                  <FormattedMessage
                    id="codexSecurity.notifications.test.httpStatus"
                    defaultMessage="Endpoint response: HTTP {status}"
                    description="HTTP status code returned by the customer's endpoint."
                    values={{ status: result.result.status_code }}
                  />
                </p>
              )}
              <p className="break-all text-secondary">
                <FormattedMessage
                  id="codexSecurity.notifications.test.deliveryId"
                  defaultMessage="Delivery ID: {id}"
                  description="Delivery identifier for correlating a test with receiver logs."
                  values={{ id: result.delivery_id }}
                />
              </p>
            </div>
          )}
        </Modal.Body>
        <Modal.Footer>
          <Button color="outlineSurface" disabled={pending} onClick={onClose}>
            <FormattedMessage
              id="codexSecurity.notifications.test.close"
              defaultMessage="Close"
              description="Close the test notification dialog."
            />
          </Button>
          <Button disabled={pending} onClick={() => void send()}>
            <FormattedMessage
              id="codexSecurity.notifications.test.send"
              defaultMessage="Send test"
              description="Send one test notification to the displayed endpoint."
            />
          </Button>
        </Modal.Footer>
      </Modal.Content>
    </Modal>
  );
}
