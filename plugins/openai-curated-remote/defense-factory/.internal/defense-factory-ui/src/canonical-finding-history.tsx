import { useFindingDetailUrls } from "./use-finding-detail-urls";
import { useLocation } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { FormattedMessage } from "react-intl";
import { useCloud, useFindingDetailDesign } from "./app-context";
import { securityClient } from "./client";
import { AppLink } from "./link";
import { DateTime, RequestRetry } from "./ui";
import { WorkbenchState } from "./workbench/layout";

export function CanonicalFindingHistory({ id }: { id: string }) {
  const { canonicalFindingUrl } = useFindingDetailUrls();
  const cloud = useCloud();
  const design = useFindingDetailDesign();
  const location = useLocation();
  const history = useQuery({
    queryKey: [
      "canonical-findings",
      cloud.accountId,
      cloud.identity?.userId,
      "history",
      id,
    ],
    queryFn: () =>
      securityClient.request({
        operation: "canonical_findings_history",
        parameters: { path: { finding_id: id } },
      }),
    refetchOnMount: "always",
  });
  return (
    <section className="space-y-4" aria-labelledby="canonical-history-title">
      <h2 id="canonical-history-title">
        <FormattedMessage
          id="defenseFactory.canonical.history.title"
          defaultMessage="Deduplication history"
          description="Recorded grouping decisions, separate from current membership."
        />
      </h2>
      {history.isPending ||
      (history.isFetching && !history.isFetchedAfterMount) ? (
        <p>
          <FormattedMessage
            id="defenseFactory.canonical.history.loading"
            defaultMessage="Loading recorded history…"
            description="Deduplication history loading state."
          />
        </p>
      ) : history.error || !history.data ? (
        <WorkbenchState
          variant="panel"
          action={
            <RequestRetry
              retrying={history.isFetching}
              retry={() => history.refetch()}
            />
          }
        >
          <FormattedMessage
            id="defenseFactory.canonical.history.error"
            defaultMessage="Deduplication history could not be loaded."
            description="Read failure does not imply an empty history."
          />
        </WorkbenchState>
      ) : (
        <>
          {history.data.items.length ? (
            <ol className="space-y-3">
              {history.data.items.map((event, index) => (
                <li
                  key={index}
                  className="rounded-lg border border-default p-4 space-y-2"
                >
                  <p>
                    <FormattedMessage
                      id="defenseFactory.canonical.history.manualDuplicate"
                      defaultMessage="Marked as a duplicate"
                      description="An explicit recorded manual duplicate decision."
                    />
                  </p>
                  <p className="text-sm text-secondary">
                    <DateTime value={event.recorded_at} /> · {event.actor_email}
                  </p>
                  {event.target_canonical_id ? (
                    <AppLink
                      className="underline"
                      to={{
                        pathname: canonicalFindingUrl(
                          event.target_canonical_id,
                        ),
                        search: location.search,
                        hash: location.hash,
                      }}
                      state={location.state}
                    >
                      {design && event.undo ? (
                        <FormattedMessage
                          id="defenseFactory.canonical.history.formerTarget"
                          defaultMessage="View previously linked finding"
                          description="Open the target of a duplicate decision that was undone."
                        />
                      ) : (
                        <FormattedMessage
                          id="defenseFactory.canonical.history.target"
                          defaultMessage="View surviving canonical finding"
                          description="Navigate to the authorized target of a recorded duplicate decision."
                        />
                      )}
                    </AppLink>
                  ) : (
                    <p>
                      <FormattedMessage
                        id="defenseFactory.canonical.history.targetUnavailable"
                        defaultMessage="The referenced canonical finding is unavailable."
                        description="Privacy-preserving missing or inaccessible historical target."
                      />
                    </p>
                  )}
                  {design && event.undo && (
                    <div>
                      <p>
                        <FormattedMessage
                          id="defenseFactory.canonical.history.undoDuplicate"
                          defaultMessage="Duplicate association removed"
                          description="Recorded undo of a manual duplicate decision."
                        />
                      </p>
                      <p className="text-sm text-secondary">
                        <DateTime value={event.undo.recorded_at} /> ·{" "}
                        {event.undo.actor_email}
                      </p>
                    </div>
                  )}
                </li>
              ))}
            </ol>
          ) : (
            <p>
              <FormattedMessage
                id="defenseFactory.canonical.history.empty"
                defaultMessage="No recorded deduplication decisions are available."
                description="Explicit absence of persisted history, not an inference of no deduplication."
              />
            </p>
          )}
          {history.data.items.length > 0 &&
            history.data.missing_recordings.length > 0 && (
              <p className="text-sm text-secondary">
                <FormattedMessage
                  id="defenseFactory.canonical.history.partialLabel"
                  defaultMessage="Partial history"
                  description="Honest limitation of the currently persisted deduplication history."
                />
              </p>
            )}
        </>
      )}
    </section>
  );
}
