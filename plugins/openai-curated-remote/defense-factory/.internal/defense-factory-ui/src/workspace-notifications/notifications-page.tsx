import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Select } from "@oai/ds/ui/select";
import { FormattedMessage, useIntl } from "react-intl";
import { useCloud } from "../app-context";
import { securityClient } from "../client";
import { WorkbenchButton as Button } from "../workbench/controls";
import {
  canManageNotifications,
  type NotificationAction,
} from "./notification-data";
import { WorkbenchPagination } from "../workbench/pagination";
import {
  WorkbenchTableContainer,
  WorkbenchTableFooter,
} from "../workbench/layout";
import { WorkbenchRefreshControls } from "../workbench/refresh-controls";
import { ALLOWED_PAGE_SIZES, pageSize } from "../workbench/findings-pagination";
import { NotificationTable } from "./notification-table";
import { NotificationTestDialog } from "./notification-test-dialog";
import { NotificationDialog } from "./notification-dialog";
import { NotificationError } from "./notification-error";
import "../workbench/findings-presentation.css";

export function NotificationsPage() {
  const cloud = useCloud();
  if (!canManageNotifications(cloud))
    return (
      <p role="alert">
        <FormattedMessage
          id="codexSecurity.notifications.access.unavailable"
          defaultMessage="Notifications are unavailable. Check that notifications are enabled for your workspace."
          description="Workspace notification access unavailable."
        />
      </p>
    );
  return (
    <WorkspaceNotifications
      key={`${cloud.accountId}:${cloud.identity?.userId}`}
    />
  );
}

function WorkspaceNotifications() {
  const cloud = useCloud();
  const queryClient = useQueryClient();
  const intl = useIntl();
  const [limit, setLimit] = useState(() => pageSize(""));
  const [pages, setPages] = useState<
    Array<{ cursor: string | null; offset: number }>
  >([{ cursor: null, offset: 0 }]);
  const page = pages.at(-1)!;
  const [action, setAction] = useState<NotificationAction | null>(null);
  const scope = [
    "workspace-notifications",
    cloud.accountId,
    cloud.identity?.userId,
  ];
  const query = useQuery({
    queryKey: [...scope, limit, page.cursor],
    queryFn: () =>
      securityClient.request({
        operation: "workspace_notifications_list",
        parameters: {
          query: { limit, cursor: page.cursor ?? undefined },
        },
      }),
    retry: false,
  });
  function saved() {
    setPages([{ cursor: null, offset: 0 }]);
    void queryClient.invalidateQueries({ queryKey: scope });
  }
  return (
    <>
      <section className="isolate mx-auto flex w-full flex-col gap-6 py-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="heading-md">
            <FormattedMessage
              id="codexSecurity.notifications.title"
              defaultMessage="Notifications"
              description="Workspace notification settings heading."
            />
          </h2>
          <div className="flex items-center gap-2">
            <WorkbenchRefreshControls
              showRefresh
              isRefreshing={query.isFetching}
              onRefresh={() => void query.refetch()}
            />
            <Button onClick={() => setAction({ kind: "create" })}>
              <FormattedMessage
                id="codexSecurity.notifications.add"
                defaultMessage="Add"
                description="Create a workspace notification."
              />
            </Button>
          </div>
        </div>
        <p className="text-secondary text-sm">
          <FormattedMessage
            id="codexSecurity.notifications.description"
            defaultMessage="Set up notifications and event subscriptions to keep external systems in sync, alert users, and more."
            description="Explains what workspace notifications are used for."
          />
        </p>
        {(query.isPending || query.isFetching) && (
          <p role="status" className="sr-only">
            {query.isPending ? (
              <FormattedMessage
                id="codexSecurity.notifications.loading"
                defaultMessage="Loading notifications…"
                description="Loading notification destinations."
              />
            ) : (
              <FormattedMessage
                id="codexSecurity.notifications.refreshing"
                defaultMessage="Refreshing…"
                description="Reloading notification destinations."
              />
            )}
          </p>
        )}
        {query.error && query.data?.destinations.length ? (
          <NotificationError error={query.error} />
        ) : null}
        <WorkbenchTableContainer>
          <NotificationTable
            destinations={query.data?.destinations ?? []}
            loading={query.isPending}
            error={query.error}
            onAction={setAction}
          />
          <WorkbenchTableFooter
            summary={
              query.data ? (
                <FormattedMessage
                  id="codexSecurity.notifications.pagination.range"
                  defaultMessage="{from, number}–{to, number} notifications"
                  description="Range of notifications on this page. The cursor-based API does not return a total count."
                  values={{
                    from: query.data.destinations.length ? page.offset + 1 : 0,
                    to: query.data.destinations.length
                      ? page.offset + query.data.destinations.length
                      : 0,
                  }}
                />
              ) : null
            }
          >
            <label
              id="notification-page-size-label"
              htmlFor="notification-page-size"
              className="df-findings-page-size-label whitespace-nowrap"
            >
              <FormattedMessage
                id="codexSecurity.notifications.pagination.pageSize"
                defaultMessage="Rows per page"
                description="Number of notifications to load per page."
              />
            </label>
            <Select
              id="notification-page-size"
              aria-labelledby="notification-page-size-label"
              triggerClassName="df-control df-findings-page-size"
              listMinWidth={100}
              value={String(limit)}
              onChange={({ value }) => {
                setLimit(Number(value));
                setPages([{ cursor: null, offset: 0 }]);
              }}
              options={Array.from(ALLOWED_PAGE_SIZES, (size) => ({
                label: intl.formatNumber(size),
                value: String(size),
              }))}
            />
            <WorkbenchPagination
              busy={query.isFetching}
              canGoPrevious={pages.length > 1}
              canGoNext={Boolean(query.data?.next_cursor)}
              previousLabel={intl.formatMessage({
                id: "codexSecurity.notifications.previous",
                defaultMessage: "Previous",
                description: "Previous notification page.",
              })}
              nextLabel={intl.formatMessage({
                id: "codexSecurity.notifications.next",
                defaultMessage: "Next",
                description: "Next notification page.",
              })}
              onPrevious={() => setPages(pages.slice(0, -1))}
              onNext={() => {
                if (query.data?.next_cursor)
                  setPages([
                    ...pages,
                    {
                      cursor: query.data.next_cursor,
                      offset: page.offset + query.data.destinations.length,
                    },
                  ]);
              }}
            />
          </WorkbenchTableFooter>
        </WorkbenchTableContainer>
        {action?.kind === "test" ? (
          <NotificationTestDialog
            destination={action.destination}
            onClose={() => setAction(null)}
          />
        ) : (
          action && (
            <NotificationDialog
              action={action}
              onSaved={saved}
              onClose={() => setAction(null)}
            />
          )
        )}
      </section>
    </>
  );
}
