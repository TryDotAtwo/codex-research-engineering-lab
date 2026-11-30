import { z } from "zod";

import { isCanonicalFindingId } from "./published-finding";

export type FixCardSelection = {
  findingId: string;
  workspaceId: string;
  patchId: string;
};

const receipt = z.object({
  finding_id: z.string().refine(isCanonicalFindingId),
  workspace_id: z.string().min(1),
  patch: z.object({ id: z.string().regex(/^arp_[0-9a-f]{32}$/) }),
});

export function isFindingFixReviewSurface() {
  return (
    typeof document !== "undefined" &&
    !!document.querySelector(
      'meta[name="csc-view"][content="finding-fix-review"]',
    )
  );
}

// The tool result can arrive before React mounts, or be replayed from history.
let selection: FixCardSelection | "unavailable" | null = null;
const listeners = new Set<() => void>();
export const getFindingFixReviewSelection = () => selection;
export function subscribeFindingFixReview(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function receiveFindingFixReview(result: {
  isError?: boolean;
  structuredContent?: Record<string, unknown>;
}) {
  const data = receipt.safeParse(result.structuredContent?.data);
  selection =
    !result.isError && data.success
      ? {
          findingId: data.data.finding_id,
          workspaceId: data.data.workspace_id,
          patchId: data.data.patch.id,
        }
      : "unavailable";
  for (const listener of listeners) listener();
}

export function resetFindingFixReview(cancelled = false) {
  selection = cancelled ? "unavailable" : null;
  for (const listener of listeners) listener();
}
