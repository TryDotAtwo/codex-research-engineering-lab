import type {
  DefenseFactoryRequest,
  DefenseFactoryResponse,
  DefenseFactoryBootstrap,
} from "../contract";

export type NotificationDestination =
  DefenseFactoryResponse<"workspace_notifications_list">["destinations"][number];
export type NotificationInput =
  DefenseFactoryRequest<"workspace_notifications_create">["requestBody"];
export type NotificationEventType = NonNullable<
  NotificationInput["event_types"]
>[number];
export type NotificationAction =
  | { kind: "create" }
  | { kind: "test"; destination: NotificationDestination }
  | {
      kind: "edit" | "rotate" | "delete";
      destination: NotificationDestination;
    };

export function canManageNotifications(cloud: DefenseFactoryBootstrap) {
  return (
    cloud.access === "allowed" &&
    Boolean(cloud.identity?.workspaceId) &&
    cloud.workspaceNotificationsEnabled === true
  );
}
