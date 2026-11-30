import { Badge } from "@oai/ds/ui/badge";
import { LoadingIndicator } from "@oai/ds/ui/indicator";
import {
  focusManager,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useEffect, useState, useSyncExternalStore } from "react";
import { FormattedMessage, useIntl } from "react-intl";

import { useCloud } from "./app-context";
import {
  canStartConversation,
  draftProposedFixChange,
  getShareUrl,
  openLink,
  securityClient,
} from "./client";
import type { FindingFixCard } from "./contract";
import { fixDetailUrl } from "./published-finding";
import {
  getFindingFixReviewSelection,
  subscribeFindingFixReview,
  type FixCardSelection,
} from "./finding-fix-review-surface";
import { prepareFindingFix } from "./workbench/bulk-finding-fixes";
import { WorkbenchButton, WorkbenchLink } from "./workbench/controls";
import {
  fixDetailProgress,
  fixReviewTitle,
  FIX_POLL_MS,
  fixStatuses,
  fixSummaryHeadline,
} from "./workbench/fix-progress";
import { canPublishFix, createFixPr } from "./workbench/fix-publication";
import { WorkbenchIcon } from "./workbench/icons";
import { fixActionLabels } from "./workbench/messages";

const REVISION_POLL_MS = 10_000;

function CardState({ loading = false }: { loading?: boolean }) {
  return (
    <p className="p-4 text-sm text-secondary" role="status">
      {loading ? (
        <FormattedMessage
          id="defenseFactory.findingChat.card.loading"
          defaultMessage="Loading fix…"
          description="Waiting for the saved fix."
        />
      ) : (
        <FormattedMessage
          id="defenseFactory.findingChat.card.unavailable"
          defaultMessage="This fix is unavailable in this workspace."
          description="The proposed fix could not be loaded."
        />
      )}
    </p>
  );
}

export function FindingFixChatSurface() {
  const selection = useSyncExternalStore(
    subscribeFindingFixReview,
    getFindingFixReviewSelection,
  );
  if (!selection || selection === "unavailable")
    return <CardState loading={!selection} />;
  return (
    <ProposedFixCard key={JSON.stringify(selection)} selection={selection} />
  );
}

export function ProposedFixCard({
  selection,
}: {
  selection: FixCardSelection;
}) {
  const cloud = useCloud();
  const intl = useIntl();
  const queryClient = useQueryClient();
  const { findingId, workspaceId } = selection;
  const [intersects, setIntersects] = useState(false);
  const focused = useSyncExternalStore(focusManager.subscribe, () =>
    focusManager.isFocused(),
  );
  const visible = intersects && focused;
  useEffect(() => {
    // Each chat card runs in its own iframe. Pause polling when it scrolls away.
    if (typeof IntersectionObserver === "undefined") {
      setIntersects(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) =>
      setIntersects(entry?.isIntersecting === true),
    );
    observer.observe(document.documentElement);
    return () => observer.disconnect();
  }, []);
  const allowed =
    cloud.access === "allowed" &&
    cloud.identity?.workflowsEnabled === true &&
    cloud.identity.workspaceId === workspaceId &&
    cloud.findingChatEnabled === true &&
    cloud.canonicalFindingsEnabled === true &&
    cloud.remediationEnabled === true;
  const queryKey = [
    "finding-fix-card",
    cloud.accountId,
    cloud.identity?.userId,
    workspaceId,
    findingId,
  ];
  const query = useQuery({
    queryKey,
    enabled: allowed && visible,
    queryFn: async ({ client, queryKey }) => {
      const previous = client.getQueryData<FindingFixCard>(queryKey);
      const data = await securityClient.request({
        operation: "finding_fix_card_get",
        parameters: {
          path: { finding_id: findingId },
          query: {
            workspace_id: workspaceId,
            ...(previous && { known_version: previous.version }),
          },
        },
      });
      if (data.canonical_finding_id !== findingId)
        throw new Error("This fix is unavailable.");
      if ("unchanged" in data) {
        if (previous && data.version === previous.version) return previous;
        throw new Error("This fix is unavailable.");
      }
      return data;
    },
    retry: false,
    staleTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    refetchInterval: ({ state: { data, error } }) => {
      if (error || !data?.latest_patch) return false;
      // Revisions can be requested from the composer while the card stays in view.
      return fixDetailProgress(data).status.activity ? FIX_POLL_MS : REVISION_POLL_MS;
    },
  });
  const patch = query.data?.latest_patch;
  const regenerate = useMutation({
    // Chat and the card share one regeneration per failed revision.
    mutationFn: (patchId: string) =>
      prepareFindingFix(findingId, `csc-chat-regenerate.${patchId}`, patchId),
    onSettled: () => queryClient.invalidateQueries({ queryKey, exact: true }),
  });
  const publishKey = [...queryKey, "create-pr"];
  const publish = useMutation({
    mutationKey: publishKey,
    mutationFn: (patchId: string) =>
      createFixPr(findingId, patchId, workspaceId),
    onSettled: () => queryClient.invalidateQueries({ queryKey, exact: true }),
  });
  const { status: progressStatus, markedStatus, generationStatus, hasChanges } =
    fixDetailProgress(query.data, {
      requestingPr: publish.isPending && publish.variables === patch?.id,
    });
  const review = useMutation({
    mutationFn: async () => {
      const url = await getShareUrl(
        `${fixDetailUrl(findingId)}/review`,
        cloud.webOrigin,
      );
      await openLink(url);
    },
  });
  const requestChanges = useMutation({
    mutationFn: async () => {
      if (!patch) return;
      return draftProposedFixChange(
        { findingId, workspaceId, patchId: patch.id },
        `${intl.formatMessage({
          id: "defenseFactory.findingChat.proposed.reviseDraftPrefix",
          defaultMessage: "Please revise fix to",
          description: "Prefix for an editable request. A space follows for the user's instructions.",
        })} `,
      );
    },
  });
  if (!allowed || query.isError) return <CardState />;
  if (!query.isFetchedAfterMount || !query.data) return <CardState loading />;
  if (!patch) return <CardState />;
  const queuedRevision =
    patch.id !== selection.patchId && progressStatus === fixStatuses.queued;
  const status = queuedRevision ? fixStatuses.preparing : progressStatus;
  const failed = !markedStatus && status === fixStatuses.failed;
  const created =
    !markedStatus &&
    (status === fixStatuses.proposed ||
      status === fixStatuses.creatingPr ||
      status === fixStatuses.prCreated);
  const canPublish =
    query.data.enabled === true &&
    hasChanges &&
    generationStatus === "ready" &&
    !status.activity &&
    canPublishFix(patch);
  const checks = patch.static_check_summary;
  const revision = created ? patch.revision_number : null;
  const fileCount =
    created || (patch.file_count ?? 0) > 0 ? patch.file_count : null;
  const summary =
    fixSummaryHeadline(patch.summary) ||
    (generationStatus === "running"
      ? intl.formatMessage({
          id: "defenseFactory.findingChat.proposed.preparingSummary",
          defaultMessage:
            "Codex is using the finding and repository code to draft a fix.",
          description: "Summary shown while Codex prepares a fix.",
        })
      : queuedRevision
        ? intl.formatMessage({
            id: "defenseFactory.findingChat.proposed.queuedRevision",
            defaultMessage: "Your requested changes are queued for preparation.",
            description: "The revised fix has been accepted and is waiting to run.",
          })
        : null);
  return (
    <article className="rounded-xl border border-default bg-surface p-4 text-[14px] leading-5 text-primary">
      <header className="flex items-baseline justify-between gap-3">
        <h2 className={`m-0 min-w-0 break-words font-bold ${created ? "text-[16px]" : "text-[14px]"}`}>
          {created ? (
            <FormattedMessage
              id="defenseFactory.findingChat.card.created"
              defaultMessage="Fix Created"
              description="Heading for a saved fix ready for review."
            />
          ) : (
            fixReviewTitle(intl, query.data.title)
          )}
        </h2>
        <div
          role="status"
          className="inline-flex shrink-0 items-center gap-1.5 text-end text-[13px] text-secondary"
        >
          {status.activity && <LoadingIndicator aria-hidden="true" />}
          {created ? (
            <Badge color={status.color} variant="soft" pill>
              {intl.formatMessage(status.message)}
            </Badge>
          ) : (
            <span>
              {intl.formatMessage(
                markedStatus ? fixStatuses[markedStatus].message : status.message,
              )}
              {markedStatus && status.activity && (
                <> · {intl.formatMessage(status.message)}</>
              )}
            </span>
          )}
        </div>
      </header>
      {summary && <p className="mt-2 break-words">{summary}</p>}
      {created && (
        <p className="mt-2">
          {checks && checks.total > 0 ? (
            <FormattedMessage
              id="defenseFactory.findingChat.card.staticChecks"
              defaultMessage="Static checks: {passed, number} passed{failed, plural, =0 {} other { · # failed}}{inconclusive, plural, =0 {} other { · # inconclusive}}"
              description="Recorded static check results for this fix revision."
              values={checks}
            />
          ) : (
            <FormattedMessage
              id="defenseFactory.findingChat.card.noStaticChecks"
              defaultMessage="No static checks recorded"
              description="No static check results were saved for this fix revision."
            />
          )}
        </p>
      )}
      {(revision != null || fileCount != null) && (
        <p className="mt-3 text-[13px] text-secondary">
          {revision != null && (
            <FormattedMessage
              id="defenseFactory.findingChat.card.revision"
              defaultMessage="Revision {revision, number}"
              description="Saved fix revision number."
              values={{ revision }}
            />
          )}
          {revision != null && fileCount != null && " · "}
          {fileCount != null && (
            <FormattedMessage
              id="defenseFactory.findingChat.proposed.files"
              defaultMessage="{count, plural, one {# changed file} other {# changed files}}"
              description="Number of files in the saved diff."
              values={{ count: fileCount }}
            />
          )}
        </p>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        {failed ? (
          <WorkbenchButton
            color="outlineSurface"
            radius="full"
            disabled={!query.data.enabled || regenerate.isPending}
            onClick={() => regenerate.mutate(patch.id)}
          >
            <WorkbenchIcon name="refresh" />
            <FormattedMessage {...fixActionLabels.regenerate} />
          </WorkbenchButton>
        ) : patch.pull_request_url ? (
          <WorkbenchLink href={patch.pull_request_url} data-pill>
            <WorkbenchIcon name="externalLink" />
            <FormattedMessage
              id="codex.security.fix.view_pr"
              defaultMessage="View PR"
              description="Open the pull request created from this fix."
            />
          </WorkbenchLink>
        ) : (
          <WorkbenchButton
            color="primary"
            radius="full"
            disabled={!canPublish || publish.isPending}
            onClick={() => {
              if (!queryClient.isMutating({ mutationKey: publishKey }))
                publish.mutate(patch.id);
            }}
          >
            <WorkbenchIcon name="createPr" />
            <FormattedMessage
              id="codex.security.fix.draft"
              defaultMessage="Create PR"
              description="Publish this saved patch as a draft pull request."
            />
          </WorkbenchButton>
        )}
        <WorkbenchButton
          color="outlineSurface"
          radius="full"
          disabled={review.isPending}
          onClick={() => review.mutate()}
        >
          {failed ? (
            <FormattedMessage
              id="codex.security.fix.view"
              defaultMessage="View fix"
              description="Open the saved fix."
            />
          ) : (
            <FormattedMessage
              id="defenseFactory.findingChat.proposed.review"
              defaultMessage="Review changes"
              description="Open the fix details page to review the changes."
            />
          )}
        </WorkbenchButton>
        <WorkbenchButton
          color="outlineSurface"
          radius="full"
          disabled={requestChanges.isPending || !canStartConversation()}
          onClick={() => requestChanges.mutate()}
        >
          <FormattedMessage
            id="defenseFactory.findingChat.requestChanges"
            defaultMessage="Request changes"
            description="Ask for changes to the proposed fix in the current conversation."
          />
        </WorkbenchButton>
      </div>
      {failed && regenerate.isError && regenerate.variables === patch.id && (
        <p role="alert" className="mt-2 text-sm text-secondary">
          <FormattedMessage
            id="defenseFactory.findingChat.card.regenerateError"
            defaultMessage="Couldn’t confirm regeneration. Try again."
            description="The request to regenerate a failed fix could not be confirmed."
          />
        </p>
      )}
      {publish.isError && publish.variables === patch.id && canPublish && (
        <p role="alert" className="mt-2 text-sm text-secondary">
          <FormattedMessage
            id="defenseFactory.findingChat.card.createPrError"
            defaultMessage="Couldn’t create the draft PR. Try again."
            description="The request to publish this saved fix failed."
          />
        </p>
      )}
      {review.isError && (
        <p role="alert" className="mt-2 text-sm text-secondary">
          <FormattedMessage
            id="defenseFactory.findingChat.proposed.reviewError"
            defaultMessage="Couldn’t open the fix details. Try again."
            description="The host could not open the fix details page."
          />
        </p>
      )}
      {requestChanges.isError && (
        <p role="alert" className="mt-2 text-sm text-secondary">
          <FormattedMessage
            id="defenseFactory.findingChat.proposed.draftError"
            defaultMessage="Couldn’t open the change request. Try again."
            description="The host could not prepare the editable request."
          />
        </p>
      )}
    </article>
  );
}
