import { queryOptions } from "@tanstack/react-query";

import type { DefenseFactoryClient, DefenseFactoryResponse } from "./contract";
import {
  scanQueryIdentityKey,
  type ScanListIdentity,
} from "./scan-list-queries";

export type ScanProcessingStatus =
  DefenseFactoryResponse<"scan_statuses">["items"][number];
export type ScanStatusReference = ScanProcessingStatus["reference"];
export type ScanStatusTarget = {
  reference: ScanStatusReference;
  startedAt: string;
  status: DefenseFactoryResponse<
    "monitoring_scan_get" | "workflow_get"
  >["status"];
};

const SCAN_STATUS_BATCH_SIZE = 4;

/**
 * Return a scan identity key from its kind, configuration, and scan ID within the current
 * caller scope.
 */
export function scanStatusKey(reference: ScanStatusReference) {
  return JSON.stringify([
    reference.kind,
    reference.configuration_id ?? null,
    reference.scan_id,
  ]);
}

/**
 * Choose the shortest polling hint, clamped to at least one second.
 *
 * Missing hints or data default to 30 seconds. Explicit null hints stop polling
 * for those rows; return false when every row supplies null.
 */
export function scanStatusRefreshInterval(
  values: readonly { refresh_after_ms?: number | null }[] | undefined,
): number | false {
  if (!values?.length) return 30_000;
  const intervals = values.flatMap((value) =>
    value.refresh_after_ms === null ? [] : [value.refresh_after_ms ?? 30_000],
  );
  return intervals.length ? Math.max(1_000, Math.min(...intervals)) : false;
}

/**
 * Build processing-status query options for the caller and current scan executions.
 *
 * @param client Client carrying the caller's authenticated host context.
 * @param identity Account and user identity used to isolate cached results.
 * @param references Scans with execution start times and lifecycle states; duplicate
 * identities use the last supplied target.
 * @returns Options that batch requests, validate response identities, and poll using
 * server hints. Execution changes invalidate otherwise terminal cached results.
 */
export function scanStatusQuery(
  client: DefenseFactoryClient,
  identity: ScanListIdentity,
  references: readonly ScanStatusTarget[],
) {
  const targets = [
    ...new Map(
      references.map((target) => [scanStatusKey(target.reference), target]),
    ).entries(),
  ]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([, target]) => target);
  const scans = targets.map(({ reference }) => reference);
  return queryOptions({
    // Commit scan IDs can be reused. A new execution or lifecycle transition
    // must read processing status again, even after the last result stopped polling.
    queryKey: ["scan-statuses", ...scanQueryIdentityKey(identity), targets],
    /**
     * Read batches of at most four references and return their validated status items.
     *
     * Check cancellation before each batch. Reject incomplete, duplicate, or unexpected
     * response identities so partial evidence cannot enter the shared query cache.
     */
    queryFn: async ({ signal }) => {
      const items: ScanProcessingStatus[] = [];
      // The backend admits two rows at a time. Small batches leave time for
      // both waves of reads within the tool's request deadline.
      for (let index = 0; index < scans.length; index += SCAN_STATUS_BATCH_SIZE) {
        signal.throwIfAborted();
        const batch = scans.slice(index, index + SCAN_STATUS_BATCH_SIZE);
        const response = await client.request({
          operation: "scan_statuses",
          requestBody: { scans: batch },
        });
        const expected = new Set(batch.map(scanStatusKey));
        if (
          response.items.length !== batch.length ||
          response.items.some(
            (item) => !expected.delete(scanStatusKey(item.reference)),
          )
        ) {
          throw new Error("Incomplete scan status response");
        }
        items.push(...response.items);
      }
      return { items };
    },
    staleTime: 4_000,
    refetchOnMount: "always" as const,
    /**
     * Retry query failures after 30 seconds; otherwise honor the combined server refresh
     * hints.
     */
    refetchInterval: ({ state }) =>
      state.error ? 30_000 : scanStatusRefreshInterval(state.data?.items),
  });
}
