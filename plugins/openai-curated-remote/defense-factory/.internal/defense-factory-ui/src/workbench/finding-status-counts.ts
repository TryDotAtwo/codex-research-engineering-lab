import { useQuery } from "@tanstack/react-query";

import { useCloud } from "../app-context";
import { securityClient } from "../client";
import { getOverviewApiRange, type OverviewDateRange } from "../overview-dates";
import {
  canonicalFindingsKeys,
  type CanonicalFindingsSummaryQuery,
} from "./canonical-findings-query";
import { canonicalStatusCounts } from "./overview-canonical";

export function useFindingStatusCounts(
  scope:
    | { canonical: CanonicalFindingsSummaryQuery }
    | { repo: string; dateRange?: OverviewDateRange },
) {
  const { accountId, identity } = useCloud();
  const period =
    "repo" in scope && scope.dateRange
      ? getOverviewApiRange(scope.dateRange)
      : undefined;

  return useQuery({
    queryKey:
      "canonical" in scope
        ? canonicalFindingsKeys.summary({
            accountId,
            userId: identity?.userId,
            query: scope.canonical,
          })
        : [
            "findings",
            accountId,
            identity?.userId,
            "status-counts",
            {
              accountId,
              userId: identity?.userId,
              repo: scope.repo,
              ...period,
            },
          ],
    queryFn: () => {
      if ("canonical" in scope) {
        return securityClient.request({
          operation: "canonical_findings_summary",
          parameters: { query: scope.canonical },
        });
      }
      return securityClient.request({
        operation: "findings_summary",
        parameters: {
          query: {
            api_version: "v2",
            repo: scope.repo || undefined,
            ...period,
          },
        },
      });
    },
    select: canonicalStatusCounts,
    staleTime: 60_000,
    refetchOnMount: true,
  });
}
