import { logFindingFilters } from "../analytics";
import { getCodexSecurityFindingsClearSearch } from "./findings-utils";
import { FINDINGS_CURSOR_VERSION } from "./findings-pagination";

import { useCallback } from "react";
import { useLocation, useNavigate } from "react-router";

import {
  readFindingsSearch,
  updateFindingsSearch,
  type FindingsFilters,
  type FindingsMode,
} from "./findings-filter-state";
import {
  appendPreviousPage,
  clearPagination,
  hasPreviousPage,
  restorePreviousPage,
} from "./table-pagination";

export function useFindingsFilters(
  mode: FindingsMode = "observations",
  repositorySearch?: string,
) {
  const location = useLocation();
  const navigate = useNavigate();
  const { search, filters, query } = readFindingsSearch(
    repositorySearch ?? location.search,
    mode,
  );
  const cursor = query.cursor ?? null;

  const onSearchChange = useCallback(
    (nextSearch: string) => {
      navigate(
        {
          search:
            nextSearch && !nextSearch.startsWith("?")
              ? `?${nextSearch}`
              : nextSearch,
          hash: location.hash,
        },
        { state: location.state },
      );
    },
    [location.hash, location.state, navigate],
  );
  const onFiltersChange = useCallback(
    (changes: Partial<FindingsFilters>, cleared = false) => {
      const nextSearch = updateFindingsSearch(search, changes, mode);
      logFindingFilters(search, nextSearch, cleared);
      onSearchChange(nextSearch);
    },
    [search, onSearchChange, mode],
  );
  const onKeywordChange = useCallback(
    (keyword: string) => onFiltersChange({ keyword }, !keyword),
    [onFiltersChange],
  );
  const onClearFilters = useCallback(() => {
    const nextSearch = getCodexSecurityFindingsClearSearch(search);
    logFindingFilters(search, nextSearch, true);
    onSearchChange(nextSearch);
  }, [search, onSearchChange]);
  function onPageChange(
    direction: "next" | "previous",
    nextCursor?: string | null,
  ) {
    const parameters = new URLSearchParams(search);
    if (direction === "next") {
      if (!nextCursor) return;
      appendPreviousPage(parameters);
      parameters.set("cursor", nextCursor);
      if (mode === "observations") {
        parameters.set("cursor_version", FINDINGS_CURSOR_VERSION);
      }
      parameters.delete("page");
    } else if (!restorePreviousPage(parameters)) {
      // Older links may contain a cursor without the trail needed to go back.
      clearPagination(parameters);
    }
    const nextSearch = parameters.toString();
    onSearchChange(nextSearch);
    return nextSearch;
  }

  return {
    ...filters,
    query,
    search,
    cursor,
    limit: query.limit,
    previousIsFirst:
      Boolean(cursor) && !hasPreviousPage(new URLSearchParams(search)),
    onFiltersChange,
    onKeywordChange,
    onClearFilters,
    onSearchChange,
    onPageChange,
  };
}
