import type { BadgeProps } from "@oai/ds/ui/badge";
import {
  defineMessages,
  type IntlShape,
  type MessageDescriptor,
} from "react-intl";
import type { DefenseFactoryResponse, FindingFixCard } from "../contract";

type FixDetailState =
  | DefenseFactoryResponse<"finding_patches_get">
  | FindingFixCard;

export const reviewStatusLabels = defineMessages({
  wontfix: {
    id: "codex.security.fix.status.wontfix",
    defaultMessage: "Won’t Fix",
    description: "A reviewer chose not to use this patch.",
  },
  closed: {
    id: "codex.security.fix.status.closed",
    defaultMessage: "Closed",
    description: "A reviewer closed this patch.",
  },
});

export const fixMessages = defineMessages({
  creatingPr: {
    id: "codex.security.fix.creating_pr",
    defaultMessage: "Creating PR",
    description: "A pull request is being created from this fix.",
  },
  prCreated: {
    id: "codex.security.fix.pr_created",
    defaultMessage: "PR created",
    description: "A pull request was created from this fix.",
  },
  notStarted: {
    id: "codex.security.fix.not_started",
    defaultMessage: "Not started",
    description: "No fix has been requested yet.",
  },
  title: {
    id: "codex.security.fix.detail_title",
    defaultMessage: "Fix details",
    description: "Heading for Cloud fix preparation.",
  },
  queued: {
    id: "codex.security.fix.queued",
    defaultMessage: "Queued",
    description: "Fix generation is waiting to start.",
  },
  running: {
    id: "codex.security.fix.running",
    defaultMessage: "Preparing",
    description: "Fix generation is running.",
  },
  verifying: {
    id: "codex.security.fix.verifying",
    defaultMessage: "Verifying",
    description: "Verification of the saved fix is in progress.",
  },
  proposed: {
    id: "codex.security.fix.proposed",
    defaultMessage: "Proposed",
    description: "A generated fix is ready for review.",
  },
  alreadyFixed: {
    id: "codex.security.fix.already_fixed",
    defaultMessage: "Already fixed",
    description: "The checked repository revision already fixes the finding.",
  },
  noFixCreated: {
    id: "codex.security.fix.no_fix_created",
    defaultMessage: "Unable to create fix",
    description: "Fix generation returned a result without producing a fix.",
  },
  cancelled: {
    id: "codex.security.fix.cancelled",
    defaultMessage: "Cancelled",
    description: "Fix generation was cancelled before returning a result.",
  },
  failed: {
    id: "codex.security.fix.failed",
    defaultMessage: "Preparation failed",
    description:
      "A system error prevented fix generation from returning a result.",
  },
});

export function fixReviewTitle(intl: IntlShape, title?: string | null) {
  const findingTitle = title
    ?.trim()
    .replace(/^(?:Fix:\s*)+/i, "")
    .trim();
  return findingTitle
    ? intl.formatMessage(
        {
          id: "codex.security.fix.page_title",
          defaultMessage: "Fix: {title}",
          description:
            "Fix detail page heading, including its associated finding title.",
        },
        { title: findingTitle },
      )
    : intl.formatMessage(fixMessages.title);
}

export function pending(status: string | null | undefined) {
  return status === "queued" || status === "running";
}

export function hasConfirmedVerification(data: FixDetailState | undefined) {
  return (
    data?.can_regenerate_after_unconfirmed_request === false &&
    // Publication can retain an older verification snapshot.
    data.latest_patch?.pull_request_status !== "running" &&
    pending(data.latest_patch?.latest_verification?.status)
  );
}

export type FixStatus = {
  message: MessageDescriptor;
  color: NonNullable<BadgeProps["color"]>;
  activity?: "generating" | "verifying" | "publishing";
};

export const fixStatuses = {
  notStarted: { message: fixMessages.notStarted, color: "secondary" },
  queued: {
    message: fixMessages.queued,
    color: "info",
    activity: "generating",
  },
  preparing: {
    message: fixMessages.running,
    color: "info",
    activity: "generating",
  },
  verifying: {
    message: fixMessages.verifying,
    color: "info",
    activity: "verifying",
  },
  proposed: { message: fixMessages.proposed, color: "discovery" },
  creatingPr: {
    message: fixMessages.creatingPr,
    color: "info",
    activity: "publishing",
  },
  prCreated: { message: fixMessages.prCreated, color: "discovery" },
  alreadyFixed: { message: fixMessages.alreadyFixed, color: "success" },
  noFixCreated: { message: fixMessages.noFixCreated, color: "warning" },
  failed: { message: fixMessages.failed, color: "danger" },
  cancelled: { message: fixMessages.cancelled, color: "secondary" },
  closed: { message: reviewStatusLabels.closed, color: "secondary" },
  wontfix: { message: reviewStatusLabels.wontfix, color: "secondary" },
} satisfies Record<string, FixStatus>;

export type FixProgress = Pick<
  DefenseFactoryResponse<"patches_list">["items"][number],
  | "status"
  | "generation_status"
  | "outcome"
  | "generation_completed"
  | "pull_request_status"
> & { pull_request_url?: string | null; has_pull_request?: boolean };

export const FIX_POLL_MS = 3_000;

// Fix tables use the bold first line of the patcher's Markdown summary.
export function fixSummaryHeadline(summary?: string | null) {
  return summary
    ?.trim()
    .split("\n", 1)[0]
    ?.replace(/^\*\*(.+)\*\*$/, "$1")
    .replace(/`([^`]+)`/g, "$1");
}

export function fixReviewStatus(
  patch: FixProgress | null | undefined,
  {
    requestingFix = false,
    requestingPr = false,
    verifying = false,
    preparationFailed = false,
    hasChanges,
  }: {
    requestingFix?: boolean;
    requestingPr?: boolean;
    verifying?: boolean;
    preparationFailed?: boolean;
    hasChanges?: boolean;
  } = {},
): FixStatus {
  // Fix list responses omit the default ready status.
  const status = patch?.status ?? "ready";
  if (requestingFix || status === "queued") return fixStatuses.queued;
  if (!patch)
    return preparationFailed ? fixStatuses.failed : fixStatuses.notStarted;
  if (status === "running") return fixStatuses.preparing;
  if (verifying) return fixStatuses.verifying;
  if (status === "closed" || status === "wontfix") return fixStatuses[status];
  if (patch.pull_request_url || patch.has_pull_request)
    return fixStatuses.prCreated;
  if (requestingPr || pending(patch.pull_request_status))
    return fixStatuses.creatingPr;
  // ready promises a saved artifact. An empty artifact without an accepted
  // result is a malformed response, not a completed non-code proposal.
  if (
    status === "ready" &&
    hasChanges === false &&
    patch.generation_completed !== true
  )
    return fixStatuses.failed;
  if (hasChanges || (status === "ready" && hasChanges !== false))
    return fixStatuses.proposed;
  // Older responses omit the completion signal. no_patch is only finalized
  // after a completed command; its null outcome represents a verified result.
  if (patch.generation_completed ?? status === "no_patch") {
    if (patch.outcome === "no_change") return fixStatuses.alreadyFixed;
    if (patch.outcome == null || patch.outcome === "verified")
      return fixStatuses.proposed;
    return fixStatuses.noFixCreated;
  }
  if (status === "cancelled") return fixStatuses.cancelled;
  if (status === "failed") return fixStatuses.failed;
  return fixStatuses.noFixCreated;
}

export function fixDetailProgress(
  data: FixDetailState | undefined,
  requests?: Parameters<typeof fixReviewStatus>[1],
) {
  const patch = data?.latest_patch;
  const hasChanges =
    patch && "has_changes" in patch
      ? patch.has_changes
      : Boolean(patch?.diff?.trim());
  const markedStatus =
    patch?.status === "closed" || patch?.status === "wontfix"
      ? patch.status
      : null;
  // Older reviewed revisions could only be marked after a proposed patch was ready.
  const generationStatus =
    patch?.generation_status ?? (markedStatus ? "ready" : patch?.status);
  const status = fixReviewStatus(
    patch && {
      ...patch,
      status: generationStatus,
      generation_completed: data?.generation_completed,
    },
    { ...requests, verifying: hasConfirmedVerification(data), hasChanges },
  );
  return { status, markedStatus, generationStatus, hasChanges };
}
