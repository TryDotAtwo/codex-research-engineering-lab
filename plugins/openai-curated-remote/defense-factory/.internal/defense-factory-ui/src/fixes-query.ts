import { queryOptions, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

import type {
  DefenseFactoryApi,
  DefenseFactoryBootstrap,
  DefenseFactoryClient,
  DefenseFactoryResponse,
} from "./contract";
import { scanListData, scanQueryIdentityKey } from "./scan-list-queries";
import { DEFAULT_PAGE_SIZE } from "./workbench/findings-pagination";
import type { FixesSortOrder } from "./workbench/fixes-filters";

export const FIXES_REFRESH_INTERVAL_MS = 60_000;

export function fixesListQuery(
  client: DefenseFactoryClient,
  cloud: DefenseFactoryBootstrap,
  repoIds: readonly string[] = [],
  page: Omit<
    NonNullable<DefenseFactoryApi["patches_list"]["parameters"]["query"]>,
    "repo_ids" | "include_total"
  > = {},
) {
  const selectedIds = [...new Set(repoIds)].sort();
  const { sort, ...pageFilters } = page;
  const dateSort =
    sort === "date_asc" || sort === "date_desc" ? sort : undefined;
  const query = {
    ...(cloud.fixesServerPaginationEnabled === true
      ? { limit: DEFAULT_PAGE_SIZE, ...pageFilters, include_total: true }
      : { limit: page.limit ?? DEFAULT_PAGE_SIZE, cursor: page.cursor }),
    ...(dateSort ? { sort: dateSort } : {}),
    ...(selectedIds.length && { repo_ids: selectedIds }),
  };
  return queryOptions({
    queryKey: ["fixes", ...scanQueryIdentityKey(cloud), query],
    queryFn: () =>
      client.request({ operation: "patches_list", parameters: { query } }),
    staleTime: 4_000,
  });
}

export function legacyFixesForCountQuery(
  client: DefenseFactoryClient,
  cloud: DefenseFactoryBootstrap,
  repoIds: readonly string[] | undefined,
  limit: number,
  sort?: Exclude<FixesSortOrder, "sev_desc">,
) {
  const selectedIds = [...new Set(repoIds)].sort();
  const sortQuery = sort ? { sort } : {};
  return queryOptions({
    queryKey: [
      "fixes",
      ...scanQueryIdentityKey(cloud),
      { view: "count", repoIds: selectedIds, ...sortQuery },
    ],
    queryFn: async ({ signal, client: cache }) => {
      // The endpoint can skip unreadable revisions even on nonterminal pages.
      // Count the listed fixes, using its largest supported batch for extra reads.
      const fixes = new Map<
        string,
        DefenseFactoryResponse<"patches_list">["items"][number]
      >();
      const cursors = new Set<string>();
      let page = await cache.fetchQuery(
        fixesListQuery(client, cloud, selectedIds, { limit, ...sortQuery }),
      );
      for (;;) {
        signal.throwIfAborted();
        for (const fix of page.items) fixes.set(fix.canonical_finding_id, fix);
        const next = page.next_cursor;
        if (!next) return Array.from(fixes.values());
        if (cursors.has(next))
          throw new Error("Fixes pagination cursor did not advance");
        cursors.add(next);
        page = await client.request({
          operation: "patches_list",
          parameters: {
            query: {
              limit: 500,
              cursor: next,
              ...(selectedIds.length ? { repo_ids: selectedIds } : {}),
              ...sortQuery,
            },
          },
        });
      }
    },
    staleTime: FIXES_REFRESH_INTERVAL_MS,
    // Changes on another page can affect the total even if the visible rows stay the same.
    refetchInterval: ({ state }) =>
      state.error ? false : FIXES_REFRESH_INTERVAL_MS,
  });
}

function readSeenFixes(storageKey: string | null): string[] {
  if (!storageKey) return [];
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
    return Array.isArray(saved)
      ? saved.filter((id) => typeof id === "string")
      : [];
  } catch {
    return [];
  }
}

export function useFixesSidebarBadge(
  client: DefenseFactoryClient,
  cloud: DefenseFactoryBootstrap,
  enabled: boolean,
  viewingFixes: boolean,
  repoIds: readonly string[] = [],
) {
  const cache = useQueryClient();
  const query = useQuery({
    ...fixesListQuery(client, cloud, repoIds),
    enabled,
  });
  // The badge and table share the selected repositories' first unfiltered page.
  const data = enabled || viewingFixes ? scanListData(query) : undefined;
  const countQuery = useQuery({
    ...legacyFixesForCountQuery(client, cloud, repoIds, DEFAULT_PAGE_SIZE),
    enabled:
      cloud.fixesServerPaginationEnabled !== true &&
      enabled &&
      Boolean(data?.next_cursor),
    // The Fixes table owns periodic refreshes of this shared count.
    refetchInterval: false,
    select: (fixes) => fixes.length,
  });
  const count =
    cloud.fixesServerPaginationEnabled === true
      ? data?.total
      : data?.next_cursor
        ? scanListData(countQuery)
        : data?.items.length;
  // An empty nonterminal page has no visible revisions to mark as seen.
  const unreadPage = data?.next_cursor && !data.items.length ? undefined : data;
  const storageKey =
    cloud.identity?.accountId === cloud.accountId
      ? `defense-factory:seen-fixes:${JSON.stringify(
          scanQueryIdentityKey(cloud),
        )}`
      : null;
  const { data: seen } = useQuery({
    queryKey: ["seen-fixes", storageKey],
    queryFn: () => readSeenFixes(storageKey),
    enabled: storageKey != null && unreadPage != null && !viewingFixes,
    staleTime: Infinity,
  });

  useEffect(() => {
    if (!enabled || !storageKey) return;
    const onStorage = ({ key }: StorageEvent) => {
      if (key === storageKey || key === null) {
        void cache.invalidateQueries({
          queryKey: ["seen-fixes", storageKey],
          exact: true,
        });
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [cache, enabled, storageKey]);

  useEffect(() => {
    if (!viewingFixes || !unreadPage || !storageKey) return;
    const ids = [
      ...new Set([
        ...readSeenFixes(storageKey),
        ...(cache.getQueryData<string[]>(["seen-fixes", storageKey]) ?? []),
        ...unreadPage.items.map((fix) => fix.patch_id),
      ]),
    ];
    cache.setQueryData(["seen-fixes", storageKey], ids);
    try {
      localStorage.setItem(storageKey, JSON.stringify(ids));
    } catch {
      // The current session still remembers the visit when storage is unavailable.
    }
  }, [cache, unreadPage, storageKey, viewingFixes]);

  if (
    !enabled ||
    count == null ||
    (unreadPage && storageKey && !viewingFixes && !seen)
  )
    return undefined;
  return {
    count,
    unread:
      !viewingFixes &&
      seen &&
      unreadPage?.items.some((fix) => !seen.includes(fix.patch_id))
        ? true
        : undefined,
  };
}
