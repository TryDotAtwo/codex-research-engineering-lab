import type { Location } from "react-router";

export const repositoryCollections = [
  "overview",
  "findings",
  "fixes",
  "repositories",
  "scans",
  "usage",
];

/** Carry shared preview flags without a page's filters or repository identity. */
export function collectionSearch(search: string) {
  const current = new URLSearchParams(search);
  const next = new URLSearchParams();
  const preview = current.get("workflow_runs_preview");
  if (preview) next.set("workflow_runs_preview", preview);
  const value = next.toString();
  return value ? `?${value}` : "";
}

/** Repository selection belongs to the collection return, not the detail's identity. */
export function repositorySelectionSearch(search: string) {
  const params = new URLSearchParams(search);
  const result = new URLSearchParams();
  for (const key of [
    "repo_ids",
    "repo_scope",
    "repo",
    "repo_id",
    "usage_repo",
  ]) {
    const value = params.get(key);
    if (value !== null) result.set(key, value);
  }
  return result.toString();
}

type CollectionLocation = Pick<Location, "pathname" | "search" | "state">;

/** Detail URLs can identify a repository without selecting it for other pages. */
export function collectionRepositorySearch({
  pathname,
  search,
  state,
}: CollectionLocation) {
  if (
    repositoryCollections.some(
      (section) => pathname === `/${section}` || pathname === `/${section}/`,
    )
  )
    return repositorySelectionSearch(search);
  return typeof state?.repositoryReturnSearch === "string"
    ? state.repositoryReturnSearch
    : "";
}

/** Keep return scope on in-app detail links while leaving their shareable URLs clean. */
export function detailRepositorySearch(
  from: CollectionLocation,
  pathname: string,
) {
  return /^\/(?:repositories|findings|canonical-findings|finding-sources|runs|fixes)\/[^/]+/.test(
    pathname,
  )
    ? collectionRepositorySearch(from)
    : "";
}
