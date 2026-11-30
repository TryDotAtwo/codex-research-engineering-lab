/** Keep detail selectors and legacy scope checks; omit list filters and cursors. */
export function findingDetailSearch(search: string, canonical: boolean) {
  const params = new URLSearchParams(search);
  const result = new URLSearchParams();
  for (const key of ["membership_id", "view"]) {
    const value = params.get(key);
    if (value !== null) result.set(key, value);
  }
  if (!canonical) {
    for (const key of ["repo", "repo_id"]) {
      const value = params.get(key);
      if (value?.split(",").filter((item) => item.trim()).length === 1)
        result.set(key, value);
    }
  }
  return result.toString();
}
