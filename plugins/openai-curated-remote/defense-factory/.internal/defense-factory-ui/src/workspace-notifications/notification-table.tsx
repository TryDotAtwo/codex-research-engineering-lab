import { defineMessages, FormattedMessage } from "react-intl";
import {
  WorkbenchSkeleton,
  WorkbenchState,
  WorkbenchStatusBadge,
} from "../workbench/layout";
import { WorkbenchResponsiveTable } from "../workbench/responsive-table";
import { workbenchStyles } from "../workbench/styles";
import Table from "../workbench/table";
import { NotificationActions } from "./notification-actions";
import type {
  NotificationAction,
  NotificationDestination,
} from "./notification-data";
import { NotificationError } from "./notification-error";

const labels = defineMessages({
  name: {
    id: "codexSecurity.notifications.column.name",
    defaultMessage: "Name",
    description: "Notification name table column.",
  },
  channel: {
    id: "codexSecurity.notifications.column.channel",
    defaultMessage: "Channel",
    description: "Notification delivery channel table column.",
  },
  events: {
    id: "codexSecurity.notifications.column.events",
    defaultMessage: "Events",
    description: "Subscribed notification events table column.",
  },
  status: {
    id: "codexSecurity.notifications.column.status",
    defaultMessage: "Status",
    description: "Notification enabled status table column.",
  },
  actions: {
    id: "codexSecurity.notifications.column.actions",
    defaultMessage: "Actions",
    description: "Notification management actions table column.",
  },
});
const fields = (
  ["name", "channel", "events", "status", "actions"] as const
).map((id) => ({
  id,
  label: labels[id],
  sort: null,
  columnClassName: id === "actions" ? "w-12" : undefined,
  headerClassName: "px-4 py-3",
  cellClassName:
    id === "actions"
      ? `${workbenchStyles.tableCell} justify-end`
      : workbenchStyles.tableCell,
  hiddenLabel: id === "actions",
  alwaysVisible: id === "actions",
  stackedFullWidth: id === "actions",
}));

export function NotificationTable({
  destinations,
  loading,
  error,
  onAction,
}: {
  destinations: NotificationDestination[];
  loading: boolean;
  error: unknown;
  onAction: (action: NotificationAction) => void;
}) {
  return (
    <WorkbenchResponsiveTable fields={fields} mobileCards>
      {({ columnCount, renderCells }) =>
        loading ? (
          Array.from({ length: 5 }, (_, index) => (
            <Table.Row key={index}>
              {renderCells({
                name: <WorkbenchSkeleton className="h-4 w-40" />,
                channel: <WorkbenchSkeleton className="h-4 w-16" />,
                events: <WorkbenchSkeleton className="h-4 w-24" />,
                status: <WorkbenchSkeleton className="h-5 w-16" />,
                actions: <WorkbenchSkeleton className="h-6 w-6" />,
              })}
            </Table.Row>
          ))
        ) : destinations.length === 0 ? (
          <Table.Row>
            <Table.Cell colSpan={columnCount} divClassName="w-full">
              <WorkbenchState variant="table">
                {error ? (
                  <NotificationError error={error} />
                ) : (
                  <FormattedMessage
                    id="codexSecurity.notifications.empty"
                    defaultMessage="No notifications yet."
                    description="Empty workspace notification list."
                  />
                )}
              </WorkbenchState>
            </Table.Cell>
          </Table.Row>
        ) : (
          destinations.map((destination) => (
            <Table.Row key={destination.id}>
              {renderCells({
                name: (
                  <div className="min-w-0 space-y-1">
                    <div className="font-medium break-words">
                      {destination.name}
                    </div>
                    <div
                      className="text-secondary text-xs break-all"
                      data-dd-privacy="mask"
                    >
                      {destination.channel.url}
                    </div>
                  </div>
                ),
                channel: (
                  <FormattedMessage
                    id="codexSecurity.notifications.channel.webhook"
                    defaultMessage="Webhook"
                    description="Webhook notification delivery channel."
                  />
                ),
                events: (
                  <span className="text-secondary text-sm">
                    {destination.event_types?.join(", ") || "—"}
                  </span>
                ),
                status: (
                  <WorkbenchStatusBadge
                    variant={destination.enabled ? "success" : "muted"}
                  >
                    {destination.enabled ? (
                      <FormattedMessage
                        id="codexSecurity.notifications.state.enabled"
                        defaultMessage="Enabled"
                        description="Status badge for a Codex Security notification destination that is enabled."
                      />
                    ) : (
                      <FormattedMessage
                        id="codexSecurity.notifications.state.paused"
                        defaultMessage="Paused"
                        description="Status badge for a Codex Security notification destination that is disabled."
                      />
                    )}
                  </WorkbenchStatusBadge>
                ),
                actions: (
                  <NotificationActions
                    destination={destination}
                    onAction={onAction}
                  />
                ),
              })}
            </Table.Row>
          ))
        )
      }
    </WorkbenchResponsiveTable>
  );
}
