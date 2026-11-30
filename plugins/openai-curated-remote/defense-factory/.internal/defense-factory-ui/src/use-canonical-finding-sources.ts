import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useCloud } from "./app-context";
import { canonicalFindingKeys } from "./canonical-findings";
import { securityClient } from "./client";
import type { DefenseFactoryResponse } from "./contract";
import { isFindingPatchPending } from "./workbench/commit-finding-content";

export function useRepresentativeFinding(
  finding: DefenseFactoryResponse<"canonical_findings_get"> | undefined,
  {
    enabled,
    pollPendingPatch = false,
  }: { enabled: boolean; pollPendingPatch?: boolean },
) {
  const cloud = useCloud();
  const id = finding?.representative_finding_id;
  const query = useQuery({
    queryKey: ["finding", cloud.accountId, cloud.identity?.userId, id],
    queryFn: () =>
      securityClient.request({
        operation: "findings_get",
        parameters: {
          path: { finding_id: id! },
          query: { api_version: "v2", view: "report" },
        },
      }),
    enabled: Boolean(id && enabled),
    // Access confirmation enables this query after mount, even with a fresh raw-page cache.
    staleTime: 0,
    refetchOnMount: "always",
    refetchInterval: (query) => {
      const commit = query.state.data?.commit_detail;
      return pollPendingPatch && commit && isFindingPatchPending(commit)
        ? 4_000
        : false;
    },
  });
  const observation =
    finding &&
    query.isFetchedAfterMount &&
    !query.error &&
    query.data?.repo_id === finding.repo_id
      ? query.data
      : undefined;
  return { query, observation };
}

export function useCanonicalFindingSources(id: string, includeSummary = false) {
  const cloud = useCloud();
  return useInfiniteQuery({
    enabled: cloud.canonicalFindingsEnabled === true,
    queryKey: [
      ...canonicalFindingKeys.sources(
        cloud.accountId,
        cloud.identity?.userId,
        id,
      ),
      ...(includeSummary ? ["summary"] : []),
    ],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      securityClient.request({
        operation: "canonical_findings_sources",
        parameters: {
          path: { finding_id: id },
          query: {
            limit: 50,
            cursor: pageParam,
            ...(includeSummary ? { include_summary: true } : {}),
          },
        },
      }),
    getNextPageParam: (page) => page.next_cursor ?? undefined,
    refetchOnMount: "always",
  });
}
