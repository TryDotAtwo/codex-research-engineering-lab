import { CodexNew } from "@oai/ds/icons/codex-new";
import { Button } from "@oai/ds/ui/button";
import { Menu } from "@oai/ds/ui/menu";
import { useMutation } from "@tanstack/react-query";
import { useRef } from "react";
import { FormattedMessage, useIntl } from "react-intl";

import { ActionError } from "../action-error";
import { startConversation } from "../client";
import type { DefenseFactoryRequest } from "../contract";
import { ExternalLink } from "../link";
import { WorkbenchLink } from "./controls";
import { reviewStatusLabels } from "./fix-progress";
import { WorkbenchIcon } from "./icons";
import { fixActionLabels } from "./messages";

export { reviewStatusLabels };

type ReviewAction =
  DefenseFactoryRequest<"finding_patches_set_status">["requestBody"]["status"];

type ReviewStatus = keyof typeof reviewStatusLabels;
type ReviewTarget = { findingId: string; patchId: string };

function FixStatusItems({
  value,
  onChange,
}: {
  value: "" | ReviewStatus;
  onChange?: (action: ReviewAction) => void;
}) {
  return (
    <>
      <Menu.RadioGroup
        value={value}
        onChange={(next) => {
          if (next && next !== value) onChange?.(next);
        }}
      >
        {(["wontfix", "closed"] as const).map((status) => (
          <Menu.RadioItem
            key={status}
            value={status}
            disabled={!onChange}
            indicatorVariant="checkmark"
          >
            <FormattedMessage {...reviewStatusLabels[status]} />
          </Menu.RadioItem>
        ))}
      </Menu.RadioGroup>
      <Menu.Separator />
      <Menu.Item
        disabled={!value || !onChange}
        onSelect={() => onChange?.("reopen")}
      >
        <FormattedMessage
          id="codex.security.fix.reopen"
          defaultMessage="Reopen"
          description="Clear the review decision and show the fix’s current state."
        />
      </Menu.Item>
    </>
  );
}

export function FixToolbar({
  compact,
  markedStatus,
  pullRequestUrl,
  publishing,
  onMarkAs,
  onPrepare,
  onCreatePr,
  reviewTarget,
}: {
  compact: boolean;
  markedStatus?: ReviewStatus | null;
  pullRequestUrl?: string | null;
  publishing?: boolean;
  onMarkAs?: (action: ReviewAction) => void;
  onPrepare?: () => void;
  onCreatePr?: () => void;
  reviewTarget?: ReviewTarget;
}) {
  const intl = useIntl();
  const regenerationSelected = useRef(false);
  const review = useMutation({
    mutationFn: ({ findingId, patchId }: ReviewTarget) =>
      startConversation(
        intl.formatMessage(
          {
            id: "codex.security.fix.review.prompt",
            defaultMessage:
              "Review the changes in saved fix {patchId} for finding {findingId}. Explain what the patch does and flag any concerns.",
            description:
              "Message sent to Codex from the fix page. The patchId identifies the saved patch and findingId identifies the associated security finding.",
          },
          { findingId, patchId },
        ),
        "active",
      ),
  });
  const reviewButton = reviewTarget && (
    <ActionError
      error={
        review.variables?.patchId === reviewTarget.patchId ? review.error : null
      }
      message={
        <FormattedMessage
          id="codex.security.fix.review.error"
          defaultMessage="Couldn’t start the review in Codex. Try again."
          description="Error shown beside the Review button when the fix page cannot send the review request to Codex."
        />
      }
    >
      <Button
        className="df-fix-review"
        size="sm"
        color="primary"
        variant="outline"
        pill
        loading={review.isPending}
        disabled={review.isPending}
        onClick={() => review.mutate(reviewTarget)}
      >
        <CodexNew />
        <FormattedMessage
          id="codex.security.fix.review.label"
          defaultMessage="Review"
          description="Short button label on the security fix page. Starts a Codex chat review of the saved patch so the user can discuss or request changes."
        />
      </Button>
    </ActionError>
  );
  const statusItems = (
    <FixStatusItems value={markedStatus ?? ""} onChange={onMarkAs} />
  );
  const prAction = pullRequestUrl ? (
    <>
      <WorkbenchIcon name="externalLink" />
      <FormattedMessage
        id="codex.security.fix.view_pr"
        defaultMessage="View PR"
        description="Open the pull request created from this fix."
      />
    </>
  ) : (
    <>
      <WorkbenchIcon name="createPr" />
      <FormattedMessage
        id="codex.security.fix.draft"
        defaultMessage="Create PR"
        description="Publish this saved patch as a draft pull request."
      />
    </>
  );
  const regenerateItem = (
    <Menu.Item
      disabled={!onPrepare}
      onSelect={() => {
        // One selection per menu opening, including a double-click as it closes.
        if (regenerationSelected.current) return;
        regenerationSelected.current = true;
        onPrepare?.();
      }}
    >
      <WorkbenchIcon name="refresh" />
      <FormattedMessage {...fixActionLabels.regenerate} />
    </Menu.Item>
  );
  const resetSelection = () => {
    regenerationSelected.current = false;
  };

  if (compact) {
    const compactActions = (
      <Menu onOpen={resetSelection}>
        <Menu.Trigger
          disabled={!(onMarkAs || onPrepare || onCreatePr || pullRequestUrl)}
        >
          <Button
            className="df-fix-compact"
            size="sm"
            color="primary"
            pill
            aria-busy={publishing || undefined}
          >
            <FormattedMessage
              id="codex.security.fix.compact_actions"
              defaultMessage="Fix"
              description="Open the available actions for this fix in a narrow pane."
            />
          </Button>
        </Menu.Trigger>
        <Menu.Content align="end">
          {pullRequestUrl ? (
            <Menu.Link as={ExternalLink} href={pullRequestUrl}>
              {prAction}
            </Menu.Link>
          ) : (
            <Menu.Item
              disabled={!onCreatePr || publishing}
              onSelect={() => onCreatePr?.()}
            >
              {prAction}
            </Menu.Item>
          )}
          {regenerateItem}
          <Menu.Separator />
          {statusItems}
        </Menu.Content>
      </Menu>
    );
    return (
      <div className="df-suggested-fix-actions">
        {reviewButton}
        {compactActions}
      </div>
    );
  }

  return (
    <div className="df-suggested-fix-actions">
      <Menu>
        <Menu.Trigger disabled={!onMarkAs}>
          <Button
            className="df-fix-mark-as"
            size="md"
            color="primary"
            variant="outline"
            pill
          >
            <FormattedMessage
              id="codex.security.fix.mark_as"
              defaultMessage="Mark as"
              description="Change the status of this patch."
            />
            <WorkbenchIcon name="chevronDown" />
          </Button>
        </Menu.Trigger>
        <Menu.Content align="start">{statusItems}</Menu.Content>
      </Menu>
      {reviewButton}
      <div className="df-fix-split">
        {pullRequestUrl ? (
          <WorkbenchLink
            href={pullRequestUrl}
            className="df-fix-primary"
            size="compact"
            color="primary"
          >
            {prAction}
          </WorkbenchLink>
        ) : (
          <Button
            className="df-fix-primary"
            size="sm"
            color="primary"
            pill
            disabled={!onCreatePr}
            loading={publishing}
            aria-busy={publishing || undefined}
            onClick={onCreatePr}
          >
            {prAction}
          </Button>
        )}
        <Menu onOpen={resetSelection}>
          <Menu.Trigger disabled={!onPrepare}>
            <Button
              className="df-fix-more"
              color="primary"
              size="sm"
              pill
              aria-label={intl.formatMessage({
                id: "codex.security.fix.more_actions",
                defaultMessage: "More fix actions",
                description: "Show available actions for the saved fix.",
              })}
            >
              <WorkbenchIcon name="chevronDownMd" />
            </Button>
          </Menu.Trigger>
          <Menu.Content align="end">{regenerateItem}</Menu.Content>
        </Menu>
      </div>
    </div>
  );
}
