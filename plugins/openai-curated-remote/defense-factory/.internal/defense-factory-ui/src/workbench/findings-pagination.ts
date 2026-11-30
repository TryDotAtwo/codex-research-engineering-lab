// Findings v2 binds cursors to a different API scope than earlier saved links.
export const FINDINGS_CURSOR_VERSION = "2";
export const ALLOWED_PAGE_SIZES = new Set([10, 20, 50, 100]);
export const DEFAULT_PAGE_SIZE = 50;

export function pageSize(search: string): number {
  const requested = Number(new URLSearchParams(search).get("limit"));
  return ALLOWED_PAGE_SIZES.has(requested) ? requested : DEFAULT_PAGE_SIZE;
}
