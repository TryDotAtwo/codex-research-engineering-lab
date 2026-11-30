import { WorkbenchButton as Button } from "../workbench/controls";
import { DotsHorizontal } from "@oai/ds/icons/dots-horizontal";
import { Menu } from "@oai/ds/ui/menu";
import { FormattedMessage, useIntl } from "react-intl";
import type {
  NotificationAction,
  NotificationDestination,
} from "./notification-data";

export function NotificationActions({
  destination,
  onAction,
}: {
  destination: NotificationDestination;
  onAction: (action: NotificationAction) => void;
}) {
  const intl = useIntl();
  return (
    <Menu>
      <Menu.Trigger>
        <Button
          type="button"
          color="ghost"
          size="compact"
          uniform
          aria-label={intl.formatMessage(
            {
              id: "codexSecurity.notifications.action.more",
              defaultMessage: "More actions for {name}",
              description:
                "Accessible label for a notification row's action menu. Name is the notification's display name.",
            },
            { name: destination.name },
          )}
        >
          <DotsHorizontal className="icon-sm" aria-hidden />
        </Button>
      </Menu.Trigger>
      <Menu.Content align="end" minWidth={180}>
        <Menu.Item onSelect={() => onAction({ kind: "edit", destination })}>
          <FormattedMessage
            id="codexSecurity.notifications.action.edit"
            defaultMessage="Edit"
            description="Menu item opening the name, URL and enabled-state editor for the containing Codex Security notification destination."
          />
        </Menu.Item>
        <Menu.Item onSelect={() => onAction({ kind: "rotate", destination })}>
          <FormattedMessage
            id="codexSecurity.notifications.action.rotate"
            defaultMessage="Rotate secret"
            description="Menu item opening signing secret rotation for the containing Codex Security webhook destination."
          />
        </Menu.Item>
        <Menu.Item onSelect={() => onAction({ kind: "test", destination })}>
          <FormattedMessage
            id="codexSecurity.notifications.action.test"
            defaultMessage="Send test notification"
            description="Menu item opening an explicit test delivery for this notification."
          />
        </Menu.Item>
        <Menu.Separator />
        <Menu.Item
          color="danger"
          onSelect={() => onAction({ kind: "delete", destination })}
        >
          <FormattedMessage
            id="codexSecurity.notifications.action.delete"
            defaultMessage="Delete"
            description="Menu item opening deletion confirmation for the containing Codex Security notification destination."
          />
        </Menu.Item>
      </Menu.Content>
    </Menu>
  );
}
