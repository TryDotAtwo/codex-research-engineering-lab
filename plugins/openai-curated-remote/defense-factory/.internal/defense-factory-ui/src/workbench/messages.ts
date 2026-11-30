import type { FindingCriticality, FindingStatus } from "./types";
import { defineMessage, defineMessages, type MessageDescriptor } from "react-intl";

export const OBSERVATION_PROVIDER = defineMessage({
  id: "defenseFactory.observations.providerName",
  defaultMessage: "Defense Factory",
  description: "Product name shown as the provider of a native finding observation.",
});

export const fixActionLabels = defineMessages({
  refreshStatus: {
    id: "codex.security.fix.refresh_status",
    defaultMessage: "Refresh status",
    description: "Reload the current fix status.",
  },
  regenerate: {
    id: "codex.security.fix.regenerate",
    defaultMessage: "Re-generate fix",
    description: "Generate a new fix revision for this finding.",
  },
  retry: {
    id: "codex.security.fix.retry",
    defaultMessage: "Retry",
    description: "Repeat the original fix request.",
  },
});

export const fixErrorMessages = defineMessages({
  general: {
    id: "codex.security.fix.general_error",
    defaultMessage: "Codex couldn’t complete the last step or load the latest details for this fix.",
    description: "Fix error shown with the available recovery action.",
  },
  permission: {
    id: "codex.security.fix.pull_request_permission",
    defaultMessage: "Codex needs permission to create pull requests in this repository.",
    description: "The repository denied permission to create a pull request.",
  },
  draftUnknown: {
    id: "codex.security.fix.draft_unknown",
    defaultMessage: "Check the repository to see if the draft pull request was created.",
    description: "A draft pull request may already exist.",
  },
});

export const findingsTableMessages = defineMessages({
  loadError: {
    id: "codexSecurity.workbench.findings.table.error",
    defaultMessage: "Findings could not be loaded.",
    description: "Error shown when authorized findings cannot be loaded, with an action to retry.",
  },
  firstPage: {
    id: "codexSecurity.workbench.findings.table.pagination.first",
    defaultMessage: "First page",
    description: "Return to the first page of findings using the current filters.",
  },
});

export const STATUS_MESSAGES: Record<FindingStatus, MessageDescriptor> = {
  new: {
    id: "aardvark.status.new",
    defaultMessage: "New",
    description: "New status",
  },
  triaged: {
    id: "aardvark.status.triaged",
    defaultMessage: "Triaged",
    description: "Triaged status",
  },
  in_progress: {
    id: "aardvark.status.inProgress",
    defaultMessage: "In Progress",
    description: "In progress status",
  },
  fixed: {
    id: "aardvark.status.fixed",
    defaultMessage: "Fixed",
    description: "Fixed status",
  },
  wontfix: {
    id: "aardvark.status.wontfix",
    defaultMessage: "Won't fix",
    description: "Won't fix status",
  },
  duplicate: {
    id: "aardvark.status.duplicate",
    defaultMessage: "Duplicate",
    description: "Duplicate status",
  },
  false_positive: {
    id: "aardvark.status.falsePositive",
    defaultMessage: "False positive",
    description: "False positive status",
  },
};

export const CRITICALITY_MESSAGES: Record<
  FindingCriticality,
  MessageDescriptor
> = {
  critical: {
    id: "aardvark.crit.critical",
    defaultMessage: "Critical",
    description: "Critical severity",
  },
  high: {
    id: "aardvark.crit.high",
    defaultMessage: "High",
    description: "High severity",
  },
  medium: {
    id: "aardvark.crit.medium",
    defaultMessage: "Medium",
    description: "Medium severity",
  },
  low: {
    id: "aardvark.crit.low",
    defaultMessage: "Low",
    description: "Low severity",
  },
  informational: {
    id: "aardvark.crit.informational",
    defaultMessage: "Informational",
    description: "Informational severity",
  },
};
