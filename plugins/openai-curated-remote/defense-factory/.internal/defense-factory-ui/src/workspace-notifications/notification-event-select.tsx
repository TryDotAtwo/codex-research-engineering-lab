import { Checkbox } from "@oai/ds/ui/checkbox";
import { defineMessages, FormattedMessage } from "react-intl";
import type { NotificationEventType } from "./notification-data";

const messages = defineMessages({
  scan: {
    id: "codexSecurity.notifications.events.scan",
    defaultMessage: "Scan",
    description: "Namespace heading for scan notification events.",
  },
  finished: {
    id: "codexSecurity.notifications.events.scanFinished",
    defaultMessage: "Scan finished",
    description:
      "Notification event emitted when a scan first reaches a terminal state.",
  },
  updated: {
    id: "codexSecurity.notifications.events.scanUpdated",
    defaultMessage: "Scan updated",
    description:
      "Notification event for later changes to a scan outcome or findings.",
  },
});

// Keep selectable events aligned with NotificationDestinationSettings in Aardvark.
const groups = [
  {
    label: messages.scan,
    events: [
      {
        type: "scan.finished" satisfies NotificationEventType,
        label: messages.finished,
      },
      {
        type: "scan.updated" satisfies NotificationEventType,
        label: messages.updated,
      },
    ],
  },
] as const;

export function NotificationEventSelect({
  value,
  onChange,
  disabled,
}: {
  value: NotificationEventType[];
  onChange: (value: NotificationEventType[]) => void;
  disabled: boolean;
}) {
  return (
    <fieldset className="space-y-3" disabled={disabled}>
      <legend className="text-sm font-medium">
        <FormattedMessage
          id="codexSecurity.notifications.events.title"
          defaultMessage="Event types"
          description="Label for the grouped notification event selector."
        />
      </legend>
      <div className="space-y-4">
        {groups.map((group) => (
          <div key={group.label.id} className="space-y-2">
            <h3 className="text-sm font-medium">
              <FormattedMessage {...group.label} />
            </h3>
            {group.events.map((event) => (
              <div key={event.type} className="space-y-1">
                <Checkbox
                  name={event.type}
                  checked={value.includes(event.type)}
                  disabled={disabled}
                  onCheckedChange={(checked) =>
                    onChange(
                      checked
                        ? [
                            ...value.filter((type) => type !== event.type),
                            event.type,
                          ]
                        : value.filter((type) => type !== event.type),
                    )
                  }
                  label={
                    <span className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                      <FormattedMessage {...event.label} />
                      <code className="text-secondary text-xs">
                        {event.type}
                      </code>
                    </span>
                  }
                />
              </div>
            ))}
          </div>
        ))}
      </div>
      {value.length === 0 && (
        <p className="text-secondary text-xs">
          <FormattedMessage
            id="codexSecurity.notifications.events.required"
            defaultMessage="Select at least one event type."
            description="Validation hint when no notification event is selected."
          />
        </p>
      )}
    </fieldset>
  );
}
