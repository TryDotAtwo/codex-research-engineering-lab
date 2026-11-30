import type { QueryClient } from "@tanstack/react-query";

import { canonicalAccessLost } from "../canonical-access";
import { canonicalFindingKeys } from "../canonical-findings";
import { DefenseFactoryRequestError, securityClient } from "../client";
import type { DefenseFactoryBootstrap } from "../contract";
import { scanQueryIdentityKey } from "../scan-list-queries";
import { isCanonicalFindingId } from "../published-finding";

export type BulkFindingFixOutcome =
  | "requested"
  | "existing"
  | "unavailable"
  | "failed";

export function initialFindingFixKey(canonicalId: string) {
  return `initial-fix.${canonicalId}`;
}

export function prepareFindingFix(
  canonicalId: string,
  key: string,
  previousPatchId?: string | null,
  regenerateAfterUnconfirmedRequest = false,
) {
  return securityClient.request({
    operation: "finding_patches_prepare",
    parameters: { path: { finding_id: canonicalId } },
    requestBody: {
      idempotency_key: key,
      ...(previousPatchId ? { expected_patch_id: previousPatchId } : {}),
      ...(regenerateAfterUnconfirmedRequest
        ? { regenerate_after_unconfirmed_request: true }
        : {}),
    },
  });
}

function errorOutcome(error: unknown): BulkFindingFixOutcome {
  return canonicalAccessLost(error) ||
    (error instanceof DefenseFactoryRequestError && error.status === 422)
    ? "unavailable"
    : "failed";
}

export async function generateBulkFindingFixes({
  ids,
  cloud,
  cache,
  retryIds,
  signal,
}: {
  ids: readonly string[];
  cloud: DefenseFactoryBootstrap;
  cache: QueryClient;
  retryIds?: ReadonlySet<string>;
  signal?: AbortSignal;
}): Promise<Map<string, BulkFindingFixOutcome>> {
  const results = new Map<string, BulkFindingFixOutcome>(
    ids.map((id) => [id, "unavailable"]),
  );
  if (
    !cloud.canonicalFindingsEnabled ||
    !cloud.remediationEnabled ||
    signal?.aborted
  )
    return results;

  let attemptedWrite = false;
  async function requestFix(
    canonicalId: string,
    retry: boolean,
  ): Promise<BulkFindingFixOutcome> {
    if (signal?.aborted) return "unavailable";
    try {
      const current = await securityClient.request({
        operation: "finding_patches_get",
        parameters: { path: { finding_id: canonicalId } },
      });
      if (signal?.aborted) return "unavailable";
      const patch = current.latest_patch;
      // Dispatch can fail after the first revision was saved as queued.
      // Retrying the same key resumes its workflow without starting a revision.
      const retryQueued =
        retry && patch?.status === "queued" && patch.revision_number === 1;
      if (patch && !retryQueued) return "existing";
      if (!current.enabled) return "unavailable";
      attemptedWrite = true;
      await prepareFindingFix(canonicalId, initialFindingFixKey(canonicalId));
      return "requested";
    } catch (error) {
      return errorOutcome(error);
    }
  }

  const canonicalIds = [...results.keys()].filter(isCanonicalFindingId);
  for (let start = 0; start < canonicalIds.length; start += 4) {
    await Promise.all(
      canonicalIds.slice(start, start + 4).map(async (id) => {
        let outcome = await requestFix(id, retryIds?.has(id) ?? false);
        if (outcome === "failed" && !signal?.aborted) {
          outcome = await requestFix(id, true);
        }
        results.set(id, outcome);
      }),
    );
  }

  if (attemptedWrite) {
    // Even a failed response may have saved the request and moved the finding
    // to In progress. Refresh the review, Fixes and Findings views once.
    const scope = [cloud.accountId, cloud.identity?.userId];
    await Promise.all([
      cache.invalidateQueries({ queryKey: ["finding-remediation", ...scope] }),
      cache.invalidateQueries({
        queryKey: ["fixes", ...scanQueryIdentityKey(cloud)],
      }),
      cache.invalidateQueries({
        queryKey: [...canonicalFindingKeys.all, ...scope],
      }),
    ]);
  }
  return results;
}
