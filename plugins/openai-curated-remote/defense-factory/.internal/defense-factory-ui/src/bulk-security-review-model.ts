import type { DefenseFactoryResponse } from "./contract";

export const SECURITY_REVIEW_BATCH_SIZE = 100;
export type ReviewRepository = { id: string; name: string };
export type ReviewStatus =
  | "ready"
  | "enabled"
  | "previously_enabled"
  | "forbidden"
  | "funding_required"
  | "conflict"
  | "unavailable"
  | "policy_blocked"
  | "unsupported";

/** Repository policy overrides workspace settings; personal opt-ins are excluded. */
export function automaticReviewEnabled(
  review: DefenseFactoryResponse<"security_review_get">["security_review"],
) {
  if (!review) return null;
  return review.global_review_preference === "review_everyone" ||
    (review.global_review_preference !== "never_review" && review.review_preference === "team");
}

export function supportsSecurityReview(id: string): boolean {
  return id.length <= 64 && /^github-[1-9][0-9]*$/.test(id);
}

/** Missing, duplicate or mismatched results must never become selectable. */
export function reviewStatuses(
  ids: string[],
  response: DefenseFactoryResponse<"security_review_query">,
): Record<string, ReviewStatus> {
  return Object.fromEntries(
    ids.map((id) => {
      const matches = response.results.filter(
        (result) => result.repository === id,
      );
      const result = matches.length === 1 ? matches[0] : undefined;
      if (!result) return [id, "unavailable"];
      if (result.status !== "ok") return [id, result.status];
      const security = result.setting?.security_review;
      if (result.setting?.repository !== id || !security)
        return [id, "unavailable"];
      if (security.review_preference === "never_review")
        return [id, "policy_blocked"];
      return [
        id,
        security.workspace_review_preference === "team" ||
        security.review_preference === "review_everyone"
          ? "enabled"
          : "ready",
      ];
    }),
  );
}

/** Revalidate the selection at submission; do not send hidden or ineligible IDs. */
export function reviewSelection(
  selected: Set<string>,
  repositories: ReviewRepository[],
  statuses: Record<string, ReviewStatus>,
): string[] {
  const ids = [...new Set(repositories.map((repo) => repo.id))].filter(
    (id) =>
      selected.has(id) &&
      supportsSecurityReview(id) &&
      statuses[id] === "ready",
  );
  return ids.length <= SECURITY_REVIEW_BATCH_SIZE ? ids : [];
}

export function matchingReviewSelection(
  page: ReviewRepository[],
  search: string,
  statuses: Record<string, ReviewStatus>,
  selection: string[],
) {
  const term = search.trim().toLowerCase();
  const matching = page.filter((repo) =>
    repo.name.toLowerCase().includes(term),
  );
  const eligible = matching.filter((repo) => statuses[repo.id] === "ready");
  const selected = new Set(selection);
  const count = eligible.filter((repo) => selected.has(repo.id)).length;
  const checked =
    count === 0
      ? false
      : count === eligible.length
        ? true
        : ("indeterminate" as const);
  return { matching, eligible, checked, hidden: selection.length - count };
}

export function toggleMatchingReviews(
  selected: Set<string>,
  eligible: ReviewRepository[],
  checked: boolean,
) {
  const next = new Set(selected);
  for (const { id } of eligible) {
    if (checked) next.add(id);
    else next.delete(id);
  }
  return next;
}
