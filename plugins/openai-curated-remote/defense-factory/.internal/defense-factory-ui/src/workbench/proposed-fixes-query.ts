import { useEffect } from "react";
import { skipToken, useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useCloud } from "../app-context";
import { securityClient } from "../client";
import type { DefenseFactoryResponse } from "../contract";
import { fixesListQuery } from "../fixes-query";
import { scanListData, scanQueryIdentityKey } from "../scan-list-queries";
import {
  isReviewableFix,
  matchesFixStatuses,
  proposedFixStatuses,
} from "./suggested-fix";

type FixesPage = DefenseFactoryResponse<"patches_list">;
export type ProposedFix = FixesPage["items"][number];

export function getProposedFixes(pages: FixesPage[] | undefined) {
  return pages?.flatMap((page) => page.items.filter(isReviewableFix)) ?? [];
}

export function useProposedFixesQuery(
  repoIds: readonly string[],
  enabled = true,
) {
  const cloud = useCloud();
  const selectedIds = [...new Set(repoIds)].sort();
  const serverPagination = cloud.fixesServerPaginationEnabled === true;
  return useInfiniteQuery({
    queryKey: [
      "fixes",
      ...scanQueryIdentityKey(cloud),
      { view: "proposed", repoIds: selectedIds, serverPagination },
    ],
    queryFn:
      enabled && cloud.remediationEnabled === true
        ? ({ pageParam }) =>
            securityClient.request({
              operation: "patches_list",
              parameters: {
                query: {
                  ...(serverPagination
                    ? {
                        limit: 6,
                        include_total: pageParam == null,
                        statuses: [...proposedFixStatuses],
                      }
                    : { limit: 50 }),
                  cursor: pageParam,
                  ...(selectedIds.length ? { repo_ids: selectedIds } : {}),
                },
              },
            })
        : skipToken,
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.next_cursor ?? undefined,
    staleTime: 4_000,
  });
}

export function useProposedFixCountQuery(
  repoIds: readonly string[],
  enabled: boolean,
) {
  const cloud = useCloud();
  const serverPagination = cloud.fixesServerPaginationEnabled === true;
  const count = useQuery({
    ...fixesListQuery(securityClient, cloud, repoIds, {
      limit: 0,
      statuses: [...proposedFixStatuses],
    }),
    enabled: serverPagination && enabled && cloud.remediationEnabled === true,
    select: (page) => page.total,
  });
  const legacy = useProposedFixesQuery(repoIds, !serverPagination && enabled);
  const pages = scanListData(legacy)?.pages;
  const legacyCount =
    pages?.reduce(
      (total, page) =>
        total +
        page.items.filter((fix) => matchesFixStatuses(fix, proposedFixStatuses))
          .length,
      0,
    ) ?? 0;
  const { hasNextPage, isFetching, isError, fetchNextPage } = legacy;
  useEffect(() => {
    if (
      !serverPagination &&
      enabled &&
      legacyCount === 0 &&
      hasNextPage &&
      !isFetching &&
      !isError
    )
      void fetchNextPage({ cancelRefetch: false });
  }, [
    serverPagination,
    enabled,
    pages,
    legacyCount,
    hasNextPage,
    isFetching,
    isError,
    fetchNextPage,
  ]);

  return {
    count: serverPagination ? scanListData(count) : legacyCount,
    hasNextPage: !serverPagination && hasNextPage,
    isFetching: serverPagination ? count.isFetching : legacy.isFetching,
    refetch: serverPagination ? count.refetch : legacy.refetch,
  };
}
