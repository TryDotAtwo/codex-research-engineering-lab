import type { DefenseFactoryResponse } from "./contract";

export type RepositoryTreePage = DefenseFactoryResponse<"repository_tree">;
export type RepositoryTreeEntry = RepositoryTreePage["entries"][number];

export function repositorySourceAccessDenied(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  return (
    ("code" in error && error.code === "github_auth_required") ||
    ("status" in error && (error.status === 401 || error.status === 403)) ||
    ("category" in error &&
      (error.category === "permission_denied" ||
        error.category === "unauthenticated"))
  );
}

const sourceErrors = new Set([
  "Your GitHub connection is missing or needs authorization.",
  "GitHub denied access to this repository. Check your connection and organization access.",
  "GitHub is rate limiting requests. Try again later.",
  "GitHub did not respond in time. Try again.",
  "This repository has no default branch to read.",
  "GitHub could not list this entire folder. Try again later.",
  "This folder is not present at the selected revision.",
]);

export function repositorySourceError(error: unknown) {
  return error instanceof Error && sourceErrors.has(error.message)
    ? error.message
    : "Could not read the repository. Try again.";
}
