export function canonicalFindingUrl(id: string) {
  return `/canonical-findings/${encodeURIComponent(id)}`;
}
export function rawFindingUrl(id: string) {
  return `/finding-sources/${encodeURIComponent(id)}`;
}
export const canonicalFindingKeys = {
  all: ["canonical-findings"] as const,
  detail: (accountId: string, userId: string | undefined, id: string) =>
    ["canonical-findings", accountId, userId, "detail", id] as const,
  assignment: (accountId: string, userId: string | undefined, id: string) =>
    [
      "canonical-findings",
      accountId,
      userId,
      "detail",
      id,
      "assignment",
    ] as const,
  sources: (accountId: string, userId: string | undefined, id: string) =>
    ["canonical-findings", accountId, userId, "sources", id] as const,
};
