import type {
  DefenseFactoryRequest,
  DefenseFactoryResponse,
} from "../contract";

type FindingsQuery = NonNullable<
  DefenseFactoryRequest<"findings_list">["parameters"]
>["query"];

export type FindingDistribution =
  DefenseFactoryResponse<"findings_summary">["distribution"];

// Chart counts follow the filters, never the table's page or ordering.
export function getFindingsSummaryQuery(query: FindingsQuery) {
  const filters = { ...query };
  delete filters.cursor;
  delete filters.limit;
  delete filters.sort;
  return filters;
}

/** Combine severity buckets across the open statuses returned by the summary API. */
export function getOpenFindingsSummary(
  summary: DefenseFactoryResponse<"findings_summary">,
) {
  const counts = new Map<string, number>();
  for (const { criticality, count } of summary.distribution) {
    counts.set(criticality, (counts.get(criticality) ?? 0) + count);
  }
  return {
    open_total: summary.total,
    by_severity: [...counts].map(([key, count]) => ({ key, count })),
  };
}

export type OpenFindingsSummary = ReturnType<typeof getOpenFindingsSummary>;
