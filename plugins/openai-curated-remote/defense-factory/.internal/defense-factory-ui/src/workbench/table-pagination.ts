const CURSOR_PARAMETERS = [
  "cursor",
  "commit_cursor",
  "workflow_exhausted",
  "commit_exhausted",
] as const;

export function clearPagination(parameters: URLSearchParams) {
  for (const key of CURSOR_PARAMETERS) parameters.delete(key);
  parameters.delete("page");
  parameters.delete("previous_page");
}

export function hasPreviousPage(parameters: URLSearchParams) {
  // An empty entry represents the first page, which has no cursors.
  return parameters.has("previous_page");
}

export function appendPreviousPage(parameters: URLSearchParams) {
  const previous = new URLSearchParams();
  for (const key of CURSOR_PARAMETERS) {
    const value = parameters.get(key);
    if (value !== null) previous.set(key, value);
  }
  // Store only this page's cursors, never filters or nested history. The trail
  // survives copied URLs and refreshes and grows linearly with visited pages.
  parameters.append("previous_page", previous.toString());
}

export function restorePreviousPage(parameters: URLSearchParams) {
  const history = parameters.getAll("previous_page");
  const previous = history.pop();
  if (previous === undefined) return false;
  clearPagination(parameters);
  const cursors = new URLSearchParams(previous);
  for (const key of CURSOR_PARAMETERS) {
    const value = cursors.get(key);
    if (value !== null) parameters.set(key, value);
  }
  for (const page of history) parameters.append("previous_page", page);
  return true;
}
