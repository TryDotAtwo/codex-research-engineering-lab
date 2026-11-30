import type { QueryClient } from "@tanstack/react-query";

import type { DefenseFactoryBootstrap } from "./contract";

type StoredDraft = { generation: object; value: unknown };
const drafts = new WeakMap<QueryClient, Map<string, StoredDraft>>();

/** Launch inputs only: collection filters and return destinations are not a draft. */
export function scanLaunchEntry(search: URLSearchParams): string {
  return JSON.stringify([
    search.get("repo_id") ?? "",
    search.get("repo") ?? "",
    search.get("repo_connector_id") ?? search.get("connector_id") ?? "",
    search.get("scope") === "diff" ||
    search.get("scan_type") === "continuous_scan"
      ? "diff"
      : "full-commit",
    search.getAll("path").filter(Boolean),
  ]);
}

export type ScanLaunchDraftSession<T> = {
  initial: T | undefined;
  activate: () => T | undefined;
  save: (value: T) => void;
  patch: (updates: Partial<T>) => void;
  clear: () => void;
  isCurrent: () => boolean;
};

/** In-memory selections only; API reads still validate the restored choices. */
export function openScanLaunchDraft<T extends object>(
  owner: QueryClient,
  cloud: Pick<DefenseFactoryBootstrap, "accountId" | "identity">,
  search: URLSearchParams,
): ScanLaunchDraftSession<T> | undefined {
  const identity = cloud.identity;
  // Older hosts without a resolved actor keep the existing local form behavior.
  if (
    !cloud.accountId ||
    !identity?.userId?.trim() ||
    identity.accountId !== cloud.accountId
  )
    return undefined;
  const key = JSON.stringify([
    cloud.accountId,
    identity.workspaceId,
    identity.userId,
    scanLaunchEntry(search),
  ]);
  const previous = drafts.get(owner)?.get(key);
  const generation = {};
  let active = false;
  let closed = false;
  let pendingHydration = false;
  const current = () =>
    active && !closed && drafts.get(owner)?.get(key)?.generation === generation;
  const save = (value: T) => {
    if (!current()) return;
    // A receipt can arrive while React prepares the reopened form. Its layout
    // effect hydrates that receipt before a later render saves current values.
    if (pendingHydration) {
      pendingHydration = false;
      return;
    }
    drafts.get(owner)!.set(key, { generation, value });
  };
  return {
    initial: previous?.value as T | undefined,
    activate: () => {
      if (closed) return undefined;
      let store = drafts.get(owner);
      if (!store) {
        store = new Map();
        drafts.set(owner, store);
      }
      const record = store.get(key);
      if (
        record &&
        record.generation !== generation &&
        record.generation !== previous?.generation
      )
        return undefined;
      if (!active) {
        pendingHydration =
          record?.value !== undefined && record.value !== previous?.value;
        store.set(key, { generation, value: record?.value });
        active = true;
      }
      return store.get(key)?.value as T | undefined;
    },
    isCurrent: current,
    save,
    patch: (updates) => {
      const value = drafts.get(owner)?.get(key)?.value;
      if (!current() || value === undefined) return;
      drafts
        .get(owner)!
        .set(key, { generation, value: { ...(value as T), ...updates } });
    },
    clear: () => {
      if (!current()) return;
      closed = true;
      drafts.get(owner)!.delete(key);
    },
  };
}
