import { queryOptions, useQueries, useQuery } from "@tanstack/react-query";

import { useCloud } from "./app-context";
import { DefenseFactoryRequestError, securityClient } from "./client";
import type { DefenseFactoryRequest, ScanProgress } from "./contract";
import { scanQueryIdentityKey } from "./scan-list-queries";
import type { ScanProcessingStatus } from "./scan-status-queries";
import {
  isScanInProgress,
  type CommitScanRun,
  type WorkflowRun,
  type WorkbenchScan,
} from "./workbench/scans-model";

function progressUnavailable(error: Error | null) {
  if (error instanceof DefenseFactoryRequestError) {
    return (
      [401, 403, 404, 501].includes(error.status ?? 0) ||
      [
        "invalid_argument",
        "unauthenticated",
        "permission_denied",
        "not_found",
        "unimplemented",
      ].includes(error.category ?? "")
    );
  }
  // An older host can reject the progress view as an unknown argument.
  return error != null && "code" in error && error.code === -32602;
}

type ProgressRequest = DefenseFactoryRequest<
  "monitoring_scan_progress" | "workflow_scan_progress"
>;
type ScanRecord = CommitScanRun | WorkflowRun;

/**
 * Build progress queries whose cache identity follows the current execution.
 *
 * History reads are limited to completed scans and share bounded concurrency.
 * An accessible processing status with an explicit null refresh hint stops progress
 * polling after execution completes; the initial read still refreshes cached data.
 */
function progressOptions(
  identityKey: ReturnType<typeof scanQueryIdentityKey>,
  request: ProgressRequest,
  scan?: ScanRecord,
  history = false,
  processing?: ScanProcessingStatus,
) {
  const status = scan?.status;
  const active =
    status === "queued" || status === "created" || isScanInProgress(status);
  const completed =
    status === "completed" ||
    (scan?.status === "finished" && scan.success === true);
  const enabled =
    !!scan &&
    (!("workflow_id" in scan) ||
      scan.workflow_id === "codex-security.security-scan") &&
    (history ? completed : active || completed);
  // A commit scan ID can be reused for a later execution. Moving to the
  // finished lifecycle also needs a fresh read for any postprocessing.
  const startedAt =
    scan && "scan_input" in scan ? scan.started_at : scan?.created_at;
  return queryOptions({
    queryKey: ["scan-progress", ...identityKey, request, startedAt, status],
    queryFn: async ({ signal }): Promise<ScanProgress | null> => {
      const read = async () => {
        signal.throwIfAborted();
        const result = await securityClient.request(request);
        // A host that strips view returns normal scan details. Only cache progress.
        return result && "phase" in result ? result : null;
      };
      return history ? scheduleHistoryRead(read) : read();
    },
    enabled,
    refetchOnMount: "always",
    staleTime: 0,
    retry: (failures, error) =>
      completed &&
      failures === 0 &&
      error instanceof DefenseFactoryRequestError &&
      !progressUnavailable(error) &&
      [500, 502, 503, 504].includes(error.status ?? 0),
    /**
     * Choose progress polling from execution, current processing hints, errors, and the
     * age of history rows.
     */
    refetchInterval: ({ state }) => {
      if (!enabled || state.data === null || progressUnavailable(state.error))
        return false;
      // Keep the initial read for cache invalidation, but a terminal processing
      // result also stops polling the older progress endpoint.
      if (
        completed &&
        processing?.accessible === true &&
        processing.refresh_after_ms === null
      )
        return false;
      // Findings can enter the dedupe queue after the scanner has finished.
      if (active || state.data?.phase) return 4_000;
      // Old history still rechecks on navigation, focus and manual refresh. Avoid
      // continually polling every historical result in a 50-row page.
      const ended =
        scan &&
        ("finished_at" in scan
          ? scan.finished_at
          : "completed_at" in scan
            ? scan.completed_at
            : null);
      if (history && ended && Date.now() - Date.parse(ended) > 3_600_000)
        return false;
      return 30_000;
    },
  });
}

/**
 * Return progress fetched since mount and whether the first completion check is still
 * pending.
 */
export function useScanProgress(
  request: ProgressRequest,
  scan: ScanRecord | undefined,
  processing?: ScanProcessingStatus,
) {
  const options = progressOptions(
    scanQueryIdentityKey(useCloud()),
    request,
    scan,
    false,
    processing,
  );
  const result = useQuery(options);
  return {
    progress:
      options.enabled && result.isFetchedAfterMount && !result.error
        ? (result.data ?? undefined)
        : undefined,
    checkingCompletion:
      options.enabled &&
      (scan?.status === "completed" || scan?.status === "finished") &&
      result.isFetching &&
      !result.isFetchedAfterMount,
  };
}

// Limit optional detail reads from a history page so navigation and other host
// requests stay responsive. Queued reads check their query's signal before I/O.
const historySlots: Promise<void>[] = Array.from({ length: 4 }, () =>
  Promise.resolve(),
);
function scheduleHistoryRead(read: () => Promise<ScanProgress | null>) {
  const slot = historySlots.shift()!;
  const result = slot.then(read);
  historySlots.push(
    result.then(
      () => {},
      () => {},
    ),
  );
  return result;
}

/**
 * Attach freshly read progress and completion-check state to eligible completed history
 * rows.
 */
export function useScanHistoryProgress(
  scans: WorkbenchScan[],
  includeDeleted: boolean,
) {
  const identity = scanQueryIdentityKey(useCloud());
  const options = scans.map((scan) =>
    progressOptions(
      identity,
      scan.workflow
        ? {
            operation: "workflow_scan_progress",
            parameters: { path: { run_id: scan.id } },
          }
        : {
            operation: "monitoring_scan_progress",
            parameters: {
              path: {
                id: scan.commitScan.scan_configuration_id,
                scan_id: scan.id,
              },
              query: { include_deleted: includeDeleted },
            },
          },
      scan.workflow ?? scan.commitScan,
      true,
      scan.processing,
    ),
  );
  const results = useQueries({ queries: options });
  return scans.map((scan, index) => {
    const result = results[index];
    if (!options[index].enabled) return scan;
    return {
      ...scan,
      checkingCompletion: result.isFetching && !result.isFetchedAfterMount,
      progress:
        result.isFetchedAfterMount && !result.error
          ? (result.data ?? undefined)
          : undefined,
    };
  });
}
