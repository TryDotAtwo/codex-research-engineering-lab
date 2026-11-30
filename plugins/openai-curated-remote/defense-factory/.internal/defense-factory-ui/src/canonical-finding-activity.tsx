import { useEffect, useId, useState } from "react";
import { ArrowRight } from "@oai/ds/icons/arrow-right";
import { CheckCircle } from "@oai/ds/icons/check-circle";
import { ChevronDown } from "@oai/ds/icons/chevron-down";
import { Clock } from "@oai/ds/icons/clock";
import { Pencil } from "@oai/ds/icons/pencil";
import { User } from "@oai/ds/icons/user";
import { WorkbenchButton } from "./workbench/controls";
import { FindingSupportingSection } from "./workbench/finding-detail-layout";
import { useInfiniteQuery } from "@tanstack/react-query";
import { FormattedMessage, useIntl, type IntlShape } from "react-intl";
import { useCloud } from "./app-context";
import { canonicalAccessLost } from "./canonical-access";
import { securityClient } from "./client";
import type { DefenseFactoryResponse } from "./contract";
import { canonicalFindingKeys } from "./canonical-findings";
import { statusLabel } from "./labels";
import { DateTime, RequestRetry } from "./ui";
import {
  getRelativeTimeParts,
  parseDateString,
} from "./workbench/findings-utils";

import "./canonical-finding-activity.css";

type Activity =
  DefenseFactoryResponse<"canonical_findings_activity">["items"][number];

const recentActivityLimit = 3;

function recordedValue(intl: IntlShape, field: string, value: unknown): string {
  const unset = intl.formatMessage({
    id: "defenseFactory.canonical.activity.unset",
    defaultMessage: "Not set",
    description: "An explicitly empty historical finding attribute value.",
  });
  if (field === "assignment") {
    const unassigned = intl.formatMessage({
      id: "defenseFactory.canonical.activity.unassigned",
      defaultMessage: "Unassigned",
      description:
        "A finding had no assignee at this point in its recorded history.",
    });
    if (value === null) return unassigned;
    if (typeof value === "object" && value !== null && "assignee_id" in value) {
      if (value.assignee_id === null) return unassigned;
      if (
        "assignee" in value &&
        typeof value.assignee === "object" &&
        value.assignee !== null
      ) {
        const person = value.assignee;
        if (
          "name" in person &&
          typeof person.name === "string" &&
          person.name
        ) {
          const email =
            "email" in person && typeof person.email === "string"
              ? person.email
              : "";
          return email ? `${person.name} (${email})` : person.name;
        }
        if (
          "email" in person &&
          typeof person.email === "string" &&
          person.email
        )
          return person.email;
      }
      if (typeof value.assignee_id === "string") return value.assignee_id;
    }
  }
  if (value === null) return unset;
  if (field === "status" && typeof value === "string")
    return statusLabel(intl, value);
  return typeof value === "string" ? value : JSON.stringify(value) ?? unset;
}

function ActivityRow({
  activity,
  actorId,
  now,
}: {
  activity: Activity;
  actorId?: string;
  now: number;
}) {
  const intl = useIntl();
  const actor = !activity.actor_user_id
    ? intl.formatMessage({
        id: "defenseFactory.canonical.activity.system",
        defaultMessage: "System",
        description:
          "Actor label for an automated finding activity without a human editor.",
      })
    : activity.actor_user_id === actorId
    ? intl.formatMessage({
        id: "defenseFactory.canonical.activity.you",
        defaultMessage: "You",
        description: "The recorded editor is the currently signed-in user.",
      })
    : activity.actor_user_id;
  const field =
    activity.changes.length === 1 ? activity.changes[0]?.field : undefined;
  const event = activity.origin === "edit" ? field : activity.origin;
  const fixed = activity.changes.some(
    (change) => change.field === "status" && change.new_value === "fixed",
  );
  const Marker = fixed
    ? CheckCircle
    : event === "assignment"
    ? User
    : event === "resync"
    ? Clock
    : Pencil;
  const date = parseDateString(activity.created_at);
  const relative = getRelativeTimeParts(date, now);
  return (
    <li className="df-activity-event">
      <span
        className="df-activity-marker"
        data-fixed={fixed || undefined}
        aria-hidden="true"
      >
        <Marker />
      </span>
      <div className="min-w-0 pb-4">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
          <p className="df-activity-headline min-w-0 text-token-text-primary [overflow-wrap:anywhere]">
            <FormattedMessage
              id="defenseFactory.canonical.activity.event"
              defaultMessage="{actor} {event, select, status {changed the status} assignment {changed the owner} resync {recorded a historical resync} duplicate_link {marked this finding as a duplicate} duplicate_undo {removed the duplicate link} other {updated the finding}}"
              description="Headline for one recorded finding activity. The actor is the editor or System. One event can include multiple changes."
              values={{
                actor: <strong className="font-semibold">{actor}</strong>,
                event: event ?? "other",
              }}
            />
          </p>
          <time
            className="shrink-0 text-xs text-token-text-secondary"
            dateTime={activity.created_at}
            title={
              date
                ? intl.formatDate(date, {
                    dateStyle: "full",
                    timeStyle: "long",
                  })
                : undefined
            }
          >
            {relative ? (
              intl.formatRelativeTime(relative.value, relative.unit, {
                numeric: "always",
                style: "narrow",
              })
            ) : (
              <DateTime value={activity.created_at} />
            )}
          </time>
        </div>
        {activity.changes.map((change) => (
          <p key={change.field} className="df-activity-change">
            {event !== "status" && event !== "assignment" && (
              <span className="font-medium">
                <FormattedMessage
                  id="defenseFactory.canonical.activity.changedField"
                  defaultMessage="{field, select, status {Status} assignment {Owner} other {{field}}}"
                  description="Name of the attribute in a finding activity."
                  values={{ field: change.field }}
                />
              </span>
            )}
            <FormattedMessage
              id="defenseFactory.canonical.activity.transition"
              defaultMessage="{before} {to} {after}"
              description="Previous and new recorded values. The to marker is an arrow, with a localized text equivalent for screen readers."
              values={{
                before: (
                  <span>
                    {recordedValue(intl, change.field, change.old_value)}
                  </span>
                ),
                to: (
                  <span className="inline-flex items-center">
                    <ArrowRight
                      aria-hidden="true"
                      className="size-3.5 rtl:rotate-180"
                    />
                    <span className="sr-only">
                      <FormattedMessage
                        id="defenseFactory.canonical.activity.to"
                        defaultMessage="to"
                        description="From the previous value to the new value."
                      />
                    </span>
                  </span>
                ),
                after: (
                  <span className="font-medium text-token-text-primary">
                    {recordedValue(intl, change.field, change.new_value)}
                  </span>
                ),
              }}
            />
          </p>
        ))}
      </div>
    </li>
  );
}

export function FindingActivityTimeline({
  items,
  previewRecent = false,
  failed = false,
  loading = false,
  loadingMore = false,
  hasMore = false,
  actorId,
  retry,
  loadMore,
}: {
  items: readonly Activity[] | undefined;
  previewRecent?: boolean;
  failed?: boolean;
  loading?: boolean;
  loadingMore?: boolean;
  hasMore?: boolean;
  actorId?: string;
  retry: () => void;
  loadMore: () => void;
}) {
  const [now, setNow] = useState(Date.now);
  const [expanded, setExpanded] = useState(false);
  const listId = useId();
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);
  const moreLoaded = (items?.length ?? 0) > recentActivityLimit;
  const visibleItems =
    previewRecent && !expanded ? items?.slice(0, recentActivityLimit) : items;
  return (
    <FindingSupportingSection
      busy={loading || loadingMore}
      title={
        <FormattedMessage
          id="defenseFactory.canonical.activity.title"
          defaultMessage="Activity"
          description="Heading for the chronological audit history of finding attribute changes."
        />
      }
    >
      <div>
        {items === undefined ? (
          !failed && (
            <p role="status" className="text-sm text-token-text-secondary">
              <FormattedMessage
                id="defenseFactory.canonical.activity.loading"
                defaultMessage="Loading finding activity…"
                description="Finding attribute history is being requested."
              />
            </p>
          )
        ) : items.length === 0 ? (
          <p className="text-sm text-token-text-secondary">
            <FormattedMessage
              id="defenseFactory.canonical.activity.empty"
              defaultMessage="No recorded changes yet"
              description="No captured activities are available; this does not imply the finding was never edited."
            />
          </p>
        ) : (
          <ol id={listId} role="list" className="df-activity-feed">
            {visibleItems?.map((activity) => (
              <ActivityRow
                key={activity.id}
                activity={activity}
                actorId={actorId}
                now={now}
              />
            ))}
          </ol>
        )}
        {failed && (
          <div
            role="status"
            className="space-y-2 text-sm text-token-text-secondary"
          >
            <p>
              <FormattedMessage
                id="defenseFactory.canonical.activity.error"
                defaultMessage="Finding activity could not be loaded."
                description="A failed history request must not be presented as no activity."
              />
            </p>
            <RequestRetry retry={retry} retrying={loading || loadingMore} />
          </div>
        )}
        {previewRecent && items && !failed && (moreLoaded || hasMore) && (
          <WorkbenchButton
            type="button"
            color="ghostSecondary"
            size="compact"
            className="ms-10"
            aria-expanded={expanded}
            aria-controls={items.length ? listId : undefined}
            onClick={() => {
              if (!expanded && !moreLoaded && hasMore && !loadingMore)
                loadMore();
              setExpanded(!expanded);
            }}
          >
            {expanded ? (
              <FormattedMessage
                id="defenseFactory.canonical.activity.showLess"
                defaultMessage="Show less activity"
                description="Return to the three most recent activity events."
              />
            ) : (
              <FormattedMessage
                id="defenseFactory.canonical.activity.showMore"
                defaultMessage="Show more activity"
                description="Reveal older recorded changes for this finding."
              />
            )}
            <ChevronDown
              aria-hidden="true"
              className={expanded ? "size-3.5 rotate-180" : "size-3.5"}
            />
          </WorkbenchButton>
        )}
        {hasMore && !failed && (!previewRecent || expanded) && (
          <button
            type="button"
            className="ms-10 block w-fit rounded-sm py-1.5 text-left text-sm text-token-text-secondary hover:text-token-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-default"
            disabled={loadingMore}
            onClick={loadMore}
          >
            {loadingMore ? (
              <FormattedMessage
                id="defenseFactory.canonical.activity.button.loadMore.loading"
                defaultMessage="Loading…"
                description="Disabled button while loading the next page of older finding activity entries."
              />
            ) : (
              <FormattedMessage
                id="defenseFactory.canonical.activity.button.loadMore.label"
                defaultMessage="Load more"
                description="Button beneath finding activity entries; appends the next page of older changes to the existing list."
              />
            )}
          </button>
        )}
      </div>
    </FindingSupportingSection>
  );
}

export function CanonicalFindingActivity({
  id,
  version,
  previewRecent,
}: {
  id: string;
  version?: number;
  previewRecent?: boolean;
}) {
  const cloud = useCloud();
  const history = useInfiniteQuery({
    queryKey: [
      ...canonicalFindingKeys.detail(
        cloud.accountId,
        cloud.identity?.userId,
        id,
      ),
      "activities",
      version,
    ],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      securityClient.request({
        operation: "canonical_findings_activity",
        parameters: {
          path: { finding_id: id },
          query: { limit: 25, cursor: pageParam },
        },
      }),
    getNextPageParam: (page) => page.next_cursor ?? undefined,
    refetchOnMount: "always",
  });
  const loading =
    history.isPending || (history.isFetching && !history.isFetchedAfterMount);
  const showHistory =
    !loading &&
    (!history.isError ||
      (history.isFetchNextPageError && !canonicalAccessLost(history.error)));
  return (
    <FindingActivityTimeline
      previewRecent={previewRecent}
      items={
        showHistory
          ? history.data?.pages.flatMap((page) => page.items)
          : undefined
      }
      actorId={cloud.identity?.userId}
      failed={history.isError}
      loading={loading}
      loadingMore={history.isFetchingNextPage}
      hasMore={history.hasNextPage}
      retry={() => {
        void (history.isFetchNextPageError
          ? history.fetchNextPage()
          : history.refetch());
      }}
      loadMore={() => {
        void history.fetchNextPage();
      }}
    />
  );
}
