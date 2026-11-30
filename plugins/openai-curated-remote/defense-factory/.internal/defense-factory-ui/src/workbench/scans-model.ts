import type { components } from "@oai/aardvark-client/components";
import type { IntlShape, MessageDescriptor } from "react-intl";

import type { DefenseFactoryResponse, ScanProgress } from "../contract";
import { findingProviderLabels } from "./finding-source-types";
import type {
  ScanProcessingStatus,
  ScanStatusReference,
} from "../scan-status-queries";
import type { WorkbenchStatusBadgeVariant } from "./layout";
import { scanTypeLabels, type ScanType } from "./scan-types";
import { scanMessages as messages } from "./scans-messages";

export type WorkflowRun =
  | components["schemas"]["WorkflowRunListItem"]
  | components["schemas"]["WorkflowRunResponse"];
export type CommitScanRun = components["schemas"]["AardvarkScanListItem"];

export type { ScanProgress };
export type ScanPhase = NonNullable<ScanProgress["phase"]>;
export type ScanExecutionStatus =
  WorkflowRun["status"] | CommitScanRun["status"];

/**
 * Combine execution and processing state for display, preferring processing evidence after
 * execution finishes.
 */
export function getScanDisplayStatus(
  status?: ScanExecutionStatus,
  progress?: ScanProgress,
  processing?: ScanProcessingStatus,
) {
  if ((status === "completed" || status === "finished") && processing) {
    return isProcessingInProgress(processing) ? "in_progress" : "finished";
  }
  // A finished scanner can still have findings being validated or deduplicated.
  if (status === "completed" || status === "finished")
    return progress?.phase === "deduplication" ||
      progress?.phase === "validating_findings"
      ? "in_progress"
      : "finished";
  return status;
}

type WorkbenchScanBase = {
  id: string;
  scanType: ScanType;
  repositoryId: string;
  repositoryName: string;
  repositoryUrl: string;
  environmentId?: string | null;
  environmentLabel?: string | null;
  canEditEnvironment?: boolean;
  isEnvironmentLoading?: boolean;
  isRepositoryLoading?: boolean;
  processing?: ScanProcessingStatus;
  progress?: ScanProgress;
  checkingCompletion?: boolean;
};

export type WorkbenchScan = WorkbenchScanBase &
  (
    | { workflow: WorkflowRun; commitScan?: never }
    | { workflow?: never; commitScan: CommitScanRun }
  );

export type PrivateImportScan = NonNullable<
  DefenseFactoryResponse<"scan_history">["private_imports"]
>[number];
export type ScanHistoryRow = WorkbenchScan | PrivateImportScan;

export function isImportScan(row: ScanHistoryRow): row is PrivateImportScan {
  return "kind" in row && row.kind === "private_import";
}

export const importStatusLabels = {
  queued: messages.queued,
  in_progress: {
    id: "defenseFactory.scans.importing",
    defaultMessage: "Importing",
    description: "The service is importing report rows.",
  },
  completed: {
    id: "defenseFactory.scans.imported",
    defaultMessage: "Report imported",
    description: "The service finished importing the report.",
  },
  cancelling: messages.cancelRequested,
  cancelled: messages.canceled,
  failed: messages.failed,
} satisfies Record<PrivateImportScan["status"], MessageDescriptor>;

export type ScanStatusFilter =
  "all" | "active" | "finished" | "failed" | "canceled" | "timeout";
export type ScanSortField = "source" | "started";
export type ScanTypeFilter = "all" | ScanType;

const STATUS_PRESENTATIONS = {
  timeout: { variant: "muted", message: messages.timedOut },
  created: { variant: "neutral", message: messages.queued },
  in_progress: { variant: "info", message: messages.inProgress },
  cancelled: { variant: "muted", message: messages.canceled },
  finished: { variant: "success", message: messages.completed },
  queued: { variant: "neutral", message: messages.queued },
  preparing: { variant: "info", message: messages.inProgress },
  running: { variant: "info", message: messages.inProgress },
  validating_output: { variant: "info", message: messages.inProgress },
  cancel_requested: {
    variant: "neutral",
    message: messages.cancelRequested,
  },
  completed: { variant: "muted", message: messages.scanningFinished },
  failed: { variant: "danger", message: messages.failed },
  canceled: { variant: "muted", message: messages.canceled },
} satisfies Record<
  WorkflowRun["status"] | CommitScanRun["status"],
  { variant: WorkbenchStatusBadgeVariant; message: MessageDescriptor }
>;

export function getScanStatus(scan: WorkbenchScan) {
  if (scan.workflow) return scan.workflow.status;
  return scan.commitScan.status === "finished" &&
    scan.commitScan.success === false
    ? "failed"
    : scan.commitScan.status;
}

/** The legacy repository phase includes findings that no matcher has claimed. */
export function hasPendingRepositoryFindings(scan: WorkbenchScan): boolean {
  return (
    scan.workflow?.status === "completed" &&
    !scan.processing &&
    scan.progress?.phase === "deduplication"
  );
}

function getScanSummaryStatus(scan: WorkbenchScan) {
  // Keep the saved execution status while the findings view waits for publication.
  if (hasPendingRepositoryFindings(scan)) return "completed";
  return getScanDisplayStatus(
    getScanStatus(scan),
    scan.progress,
    scan.processing,
  );
}

const PROCESSING_PRESENTATIONS = {
  unknown: { variant: "muted", message: messages.scanningFinished },
  validating: { variant: "purple", message: messages.validatingFindings },
  ingesting: { variant: "purple", message: messages.savingFindings },
  deduplicating: { variant: "purple", message: messages.groupingFindings },
  publishing: { variant: "info", message: messages.preparingResults },
  blocked: { variant: "warning", message: messages.processingBlocked },
  complete: { variant: "success", message: messages.resultsReady },
} satisfies Record<
  NonNullable<ScanProcessingStatus["processing_state"]>,
  {
    variant: WorkbenchStatusBadgeVariant;
    message: MessageDescriptor;
  }
>;

/**
 * Return the accessible processing state, defaulting missing or inaccessible evidence to
 * unknown.
 */
function processingState(processing?: ScanProcessingStatus) {
  return processing?.accessible === true
    ? (processing.processing_state ?? "unknown")
    : "unknown";
}

/**
 * Identify unfinished processing, treating blocked status as terminal only when its
 * refresh hint is explicitly null.
 */
function isProcessingInProgress(processing?: ScanProcessingStatus) {
  const state = processingState(processing);
  return (
    state !== "unknown" &&
    state !== "complete" &&
    // A null refresh hint makes a blocked result terminal. Omission does not.
    !(state === "blocked" && processing?.refresh_after_ms === null)
  );
}

export function isPreparingEnvironment(scan: WorkbenchScan) {
  return (
    (scan.workflow?.status === "queued" ||
      scan.workflow?.status === "preparing") &&
    scan.workflow.preparation_phase === "environment"
  );
}

/**
 * Choose a badge label and variant from environment preparation, execution outcome, and
 * available processing evidence.
 */
export function getScanStatusPresentation(scan: WorkbenchScan) {
  if (isPreparingEnvironment(scan)) {
    return { variant: "info", message: messages.preparingEnvironment } as const;
  }
  const executionStatus = getScanStatus(scan);
  if (
    (executionStatus === "completed" || executionStatus === "finished") &&
    scan.processing
  ) {
    return PROCESSING_PRESENTATIONS[processingState(scan.processing)];
  }
  const status = getScanSummaryStatus(scan)!;
  return STATUS_PRESENTATIONS[status] ?? STATUS_PRESENTATIONS.queued;
}

/**
 * Return the repository-run identity or commit-scan identity with its required
 * configuration scope.
 */
export function getScanStatusReference(
  scan: WorkbenchScan,
): ScanStatusReference {
  return scan.workflow
    ? { kind: "repository", scan_id: scan.id }
    : {
        kind: "commit",
        scan_id: scan.id,
        configuration_id: scan.commitScan.scan_configuration_id,
      };
}

export function getScanStartedAt(scan: WorkbenchScan): string {
  return scan.workflow
    ? (scan.workflow.running_at ?? scan.workflow.created_at)
    : scan.commitScan.started_at;
}

export function getScanUsage(scan: WorkbenchScan) {
  return scan.workflow ? scan.workflow.usage : scan.commitScan.usage;
}

/**
 * Return the persisted end time used for duration, or null when it is unproven.
 *
 * After successful execution, processing evidence controls completion and may lack
 * a timestamp. For a repository scan with only a legacy matching phase, use
 * the recorded execution finish. Other active processing keeps the timer open.
 */
export function getScanFinishedAt(scan: WorkbenchScan): string | null {
  const status = getScanStatus(scan);
  if ((status === "completed" || status === "finished") && scan.processing) {
    return processingState(scan.processing) === "complete"
      ? (scan.processing?.processing_completed_at ?? null)
      : null;
  }
  if (hasPendingRepositoryFindings(scan)) {
    return scan.workflow?.completed_at ?? null;
  }
  const displayStatus = getScanDisplayStatus(status, scan.progress);
  if (displayStatus === "in_progress") return null;
  const executionFinishedAt = scan.workflow
    ? (scan.workflow.completed_at ??
        scan.workflow.failed_at ??
        scan.workflow.canceled_at ??
        null)
    : (scan.commitScan.finished_at ?? null);
  const processedAt = scan.progress?.processing_finished_at;
  if (
    displayStatus === "finished" &&
    processedAt &&
    Date.parse(processedAt) >= Date.parse(executionFinishedAt ?? getScanStartedAt(scan))
  ) {
    return processedAt;
  }
  return executionFinishedAt;
}

export function getScanCommitHash(scan: WorkbenchScan): string | null {
  return scan.workflow
    ? scan.workflow.target_commit_sha
    : (scan.commitScan.scan_input.commit_hash ?? null);
}

export function getScanBranch(scan: WorkbenchScan): string | null {
  return scan.commitScan?.scan_input.branch_name ?? null;
}

export function getScanTriggerMessage(scan: WorkbenchScan) {
  if (scan.workflow) {
    return scan.workflow.trigger === "schedule"
      ? messages.scheduled
      : messages.onDemand;
  }
  return scan.commitScan.trigger === "new_commit"
    ? messages.newCommit
    : messages.onDemand;
}

export function formatDateTime(intl: IntlShape, value: string): string {
  const timestamp = new Date(value);
  return Number.isNaN(timestamp.getTime())
    ? value
    : intl.formatDate(timestamp, { dateStyle: "medium", timeStyle: "short" });
}

/**
 * Format the scan's persisted duration or its elapsed time while active.
 *
 * @param now Current time in milliseconds since the Unix epoch, used only for a live
 * duration.
 * @returns A localized duration, or an em dash for timeouts and unavailable timing.
 */
export function formatDuration(
  intl: IntlShape,
  scan: WorkbenchScan,
  now = Date.now(),
): string {
  if (scan.commitScan?.status === "timeout") return "—";
  const finishedAt = getScanFinishedAt(scan);
  const live = !finishedAt && isScanDurationLive(scan);
  return formatElapsedDuration(
    intl,
    getScanStartedAt(scan),
    finishedAt,
    live,
    now,
  );
}

export function formatElapsedDuration(
  intl: IntlShape,
  startedAt: string,
  finishedAt: string | null | undefined,
  live: boolean,
  now = Date.now(),
): string {
  if (!finishedAt && !live) return "—";
  const elapsedSeconds = Math.max(
    0,
    (live ? Math.floor : Math.round)(
      ((finishedAt ? new Date(finishedAt).getTime() : now) -
        new Date(startedAt).getTime()) /
        1000,
    ),
  );
  if (!Number.isFinite(elapsedSeconds)) return "—";
  if (live && elapsedSeconds >= 3_600) {
    return intl.formatMessage(
      {
        id: "codexSecurity.workbench.scans.duration.liveHoursMinutesSeconds",
        defaultMessage:
          "{hours, number}h {minutes, number}m {seconds, number}s",
        description:
          "Live elapsed duration of an active scan in the scan table and details page. Hours is the total elapsed hours, minutes and seconds are the remaining parts. Updates every second; keep unit abbreviations short.",
      },
      {
        hours: Math.floor(elapsedSeconds / 3_600),
        minutes: Math.floor((elapsedSeconds % 3_600) / 60),
        seconds: elapsedSeconds % 60,
      },
    );
  }
  if (live && elapsedSeconds >= 60) {
    return intl.formatMessage(
      {
        id: "codexSecurity.workbench.scans.duration.liveMinutesSeconds",
        defaultMessage: "{minutes, number}m {seconds, number}s",
        description:
          "Live elapsed duration of an active scan in the scan table and details page. Minutes and remaining seconds since the scan started. Updates every second; keep unit abbreviations short.",
      },
      {
        minutes: Math.floor(elapsedSeconds / 60),
        seconds: elapsedSeconds % 60,
      },
    );
  }
  if (elapsedSeconds < 60) {
    return intl.formatMessage(
      {
        id: "codexSecurity.workbench.scans.duration.seconds",
        defaultMessage: "{count, number}s",
        description: "Elapsed scan duration expressed in seconds.",
      },
      { count: elapsedSeconds },
    );
  }
  if (elapsedSeconds >= 86_400) {
    const roundedHours = Math.round(elapsedSeconds / 3_600);
    return intl.formatMessage(
      {
        id: "codexSecurity.workbench.scans.duration.daysHours",
        defaultMessage: "{days, number}d {hours, number}h",
        description: "Elapsed scan duration expressed in days and hours.",
      },
      { days: Math.floor(roundedHours / 24), hours: roundedHours % 24 },
    );
  }
  if (elapsedSeconds >= 3_600) {
    const roundedMinutes = Math.round(elapsedSeconds / 60);
    return intl.formatMessage(
      {
        id: "codexSecurity.workbench.scans.duration.hoursMinutes",
        defaultMessage: "{hours, number}h {minutes, number}m",
        description: "Elapsed scan duration expressed in hours and minutes.",
      },
      {
        hours: Math.floor(roundedMinutes / 60),
        minutes: roundedMinutes % 60,
      },
    );
  }
  return intl.formatMessage(
    {
      id: "codexSecurity.workbench.scans.duration.minutes",
      defaultMessage: "{count, number}m",
      description: "Elapsed scan duration expressed in minutes.",
    },
    { count: Math.round(elapsedSeconds / 60) },
  );
}

export function isScanInProgress(status?: string): boolean {
  return (
    status === "in_progress" ||
    status === "preparing" ||
    status === "running" ||
    status === "validating_output"
  );
}

/**
 * Return whether the execution lifecycle remains active, including pending cancellation.
 */
export function isScanActive(scan: WorkbenchScan): boolean {
  const status = getScanStatus(scan);
  return (
    status === "created" ||
    status === "queued" ||
    status === "cancel_requested" ||
    isScanInProgress(status)
  );
}

/**
 * Advance elapsed time during execution or processing, stopping it while processing is
 * blocked.
 */
export function isScanDurationLive(scan: WorkbenchScan): boolean {
  if (isScanActive(scan)) return true;
  // A blocked scan is waiting for recovery, not actively processing. Its
  // refresh hint controls polling independently so automatic recovery is seen.
  if (processingState(scan.processing) === "blocked") return false;
  return isScanInProgress(getScanSummaryStatus(scan));
}

/**
 * Match combined execution and processing state, keeping rows awaiting a completion check
 * in All only.
 */
function matchesStatus(scan: WorkbenchScan, filter: ScanStatusFilter): boolean {
  const status = getScanSummaryStatus(scan);
  if (filter === "all") return true;
  if (scan.checkingCompletion) return false;
  if (filter === "active") {
    return isScanActive(scan) || isScanInProgress(status);
  }
  if (filter === "finished") {
    return status === "finished" || status === "completed";
  }
  if (filter === "timeout") return status === "timeout";
  if (filter === "failed") return status === "failed";
  return status === "canceled" || status === "cancelled";
}

function compareStartTimes(left: string, right: string) {
  const milliseconds = Date.parse(left) - Date.parse(right);
  if (milliseconds) return milliseconds;
  // The API preserves microseconds, including when the two timestamps use different offsets.
  const fraction = (value: string) =>
    (value.match(/\.(\d+)/)?.[1] ?? "").padEnd(6, "0");
  return fraction(left).localeCompare(fraction(right));
}

export function filterAndSortWorkbenchScans({
  scans,
  searchQuery,
  statusFilter,
  scanTypeFilter,
  sortField,
  sortDescending,
  legacyHistoryPage = false,
  intl,
}: {
  scans: readonly ScanHistoryRow[];
  searchQuery: string;
  statusFilter: ScanStatusFilter;
  scanTypeFilter: ScanTypeFilter;
  sortField: ScanSortField;
  sortDescending: boolean;
  legacyHistoryPage?: boolean;
  intl: IntlShape;
}): ScanHistoryRow[] {
  const hasImports = scans.some(isImportScan);
  const historyTime = (row: ScanHistoryRow) =>
    isImportScan(row)
      ? row.created_at
      : legacyHistoryPage && row.workflow
        ? row.workflow.created_at
        : getScanStartedAt(row);
  const historyKind = (row: ScanHistoryRow) =>
    isImportScan(row) ? "private_import" : row.scanType;
  const normalizedSearch = searchQuery.trim().toLocaleLowerCase();
  return scans
    .filter((scan) => {
      if (isImportScan(scan)) {
        // Imports retain local search; repository and commit scans are filtered by the server.
        const category =
          scan.status === "completed"
            ? "finished"
            : scan.status === "cancelled"
              ? "canceled"
              : scan.status === "failed"
                ? "failed"
                : "active";
        return (
          scanTypeFilter === "all" &&
          (statusFilter === "all" || statusFilter === category) &&
          [
            scan.import_id,
            findingProviderLabels[scan.provider],
            intl.formatMessage(importStatusLabels[scan.status]),
          ].some((value) =>
            value.toLocaleLowerCase().includes(normalizedSearch),
          )
        );
      }
      return (
        matchesStatus(scan, statusFilter) &&
        (scanTypeFilter === "all" || scan.scanType === scanTypeFilter)
      );
    })
    .sort((first, second) => {
      if (hasImports && sortField === "started") {
        // Match the API order at page boundaries. Equal-time imports retain journal order.
        const comparison =
          compareStartTimes(historyTime(first), historyTime(second)) ||
          historyKind(first).localeCompare(historyKind(second)) ||
          (isImportScan(first) || isImportScan(second)
            ? 0
            : first.id.localeCompare(second.id));
        return sortDescending ? -comparison : comparison;
      }
      if (isImportScan(first) || isImportScan(second)) {
        const source = (row: ScanHistoryRow) =>
          isImportScan(row)
            ? findingProviderLabels[row.provider]
            : row.repositoryName;
        const comparison = source(first).localeCompare(source(second));
        return sortDescending ? -comparison : comparison;
      }
      const comparison =
        sortField === "source"
          ? first.repositoryName.localeCompare(second.repositoryName) ||
            (first.environmentLabel ?? "").localeCompare(
              second.environmentLabel ?? "",
            ) ||
            (getScanCommitHash(first) ?? "").localeCompare(
              getScanCommitHash(second) ?? "",
            )
          : compareStartTimes(
              getScanStartedAt(first),
              getScanStartedAt(second),
            );
      return sortDescending ? -comparison : comparison;
    });
}

export function formatShortRunId(id: string): string {
  return id.slice(-8);
}
