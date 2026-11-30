import { queryOptions } from "@tanstack/react-query";

import type {
  DefenseFactoryBootstrap,
  DefenseFactoryClient,
} from "../contract";
import { scanQueryIdentityKey } from "../scan-list-queries";
import {
  getCanonicalFindingsQuery,
  getCanonicalFindingsSummaryQuery,
} from "./canonical-findings-query";
import { readFindingsSearch } from "./findings-filter-state";

/** Total open findings in the selected repositories, independent of page filters. */
export function sidebarFindingsCountQuery(
  client: DefenseFactoryClient,
  cloud: DefenseFactoryBootstrap,
  repositories: readonly string[] = [],
) {
  const canonical = cloud.canonicalFindingsEnabled === true;
  const selected = [...new Set(repositories)].sort();
  const search = new URLSearchParams();
  if (selected.length)
    search.set(canonical ? "repo_id" : "repo", selected.join(","));
  return queryOptions({
    queryKey: [
      canonical ? "canonical-findings" : "findings",
      ...scanQueryIdentityKey(cloud),
      "sidebar-open-count",
      selected,
    ],
    queryFn: async () => {
      if (!canonical) {
        const result = await client.request({
          operation: "findings_list",
          parameters: {
            query: {
              ...readFindingsSearch(search.toString()).query,
              limit: 1,
            },
          },
        });
        return result.total;
      }
      const query = getCanonicalFindingsSummaryQuery(
        getCanonicalFindingsQuery({
          search: search.toString(),
        }),
      );
      const result = await client.request({
        operation: "canonical_findings_summary",
        parameters: { query },
      });
      return result.total;
    },
    staleTime: 60_000,
  });
}
