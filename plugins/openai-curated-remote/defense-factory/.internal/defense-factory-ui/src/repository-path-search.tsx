import { Document } from "@oai/ds/icons/document";
import { Folder } from "@oai/ds/icons/folder";
import { X } from "@oai/ds/icons/x";
import { Input } from "@oai/ds/ui/input";
import { useInfiniteQuery } from "@tanstack/react-query";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { parseRepositoryPaths } from "./repository-path";
import { RepositoryPathCheckbox } from "./repository-path-checkbox";
import type { ReadTree } from "./repository-path-tree";
import {
  repositorySourceAccessDenied,
  repositorySourceError,
} from "./repository-tree-data";
import { useDebouncedValue } from "./use-debounced-value";
import { WorkbenchButton as Button } from "./workbench/controls";

const rowHeight = 36;
const overscan = 4;

export function RepositoryPathSearch({
  sourceKey,
  read,
  paths,
  onToggle,
  disabled,
  onDenied,
  onClose,
}: {
  sourceKey: string;
  read: ReadTree;
  paths: readonly string[];
  onToggle: (path: string) => void;
  disabled: boolean;
  onDenied: () => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const [scrollTop, setScrollTop] = useState(0);
  const [viewportHeight, setViewportHeight] = useState(160);
  const input = useRef<HTMLInputElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const pendingFocus = useRef<number | undefined>(undefined);
  const debounced = useDebouncedValue(query, 250);
  const parsed = parseRepositoryPaths(debounced);
  const invalid =
    parsed === null || parsed.length > 1 || /[\r\n]/.test(debounced);
  const slash = debounced.lastIndexOf("/");
  const parent = slash < 0 ? "" : debounced.slice(0, slash);
  const folder = parseRepositoryPaths(parent)?.[0] ?? "";
  const name = debounced.slice(slash + 1);
  const denied = useRef(onDenied);
  denied.current = onDenied;
  const results = useInfiniteQuery({
    queryKey: ["repository-path-search", sourceKey, folder, name],
    queryFn: ({ pageParam }) =>
      read(folder, pageParam, false, name).catch((error: unknown) => {
        if (repositorySourceAccessDenied(error)) denied.current();
        throw error;
      }),
    initialPageParam: 0,
    getNextPageParam: (page) => page.next_offset ?? undefined,
    enabled: !disabled && !invalid && query === debounced,
    retry: false,
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: false,
  });
  // A cached match is not proof that this caller still has source access.
  // Keep verified pages visible only while appending the next page, not while
  // rechecking the current search or waiting for a different query to settle.
  const loading =
    query !== debounced ||
    results.isPending ||
    (!results.isFetchedAfterMount && !results.error) ||
    (results.isFetching && !results.isFetchingNextPage);
  const ready = !invalid && !loading && !results.error;
  const entries = useMemo(
    () =>
      ready
        ? results.data?.pages.flatMap((page) =>
            page.entries.filter(
              (entry) => entry.kind === "directory" || entry.kind === "file",
            ),
          ) ?? []
        : [],
    [ready, results.data],
  );

  useEffect(() => {
    input.current?.focus();
    const element = viewport.current;
    if (!element) return;
    const measure = () => setViewportHeight(element.clientHeight);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    setScrollTop(0);
    if (viewport.current) viewport.current.scrollTop = 0;
    pendingFocus.current = undefined;
  }, [sourceKey, folder, name]);

  useEffect(() => {
    if (pendingFocus.current === undefined) return;
    const row = viewport.current?.querySelector<HTMLLIElement>(
      `[data-search-index="${pendingFocus.current}"]`,
    );
    if (row) {
      (
        row.querySelector<HTMLElement>(
          "input:not(:disabled), button:not(:disabled)",
        ) ?? row
      ).focus();
      pendingFocus.current = undefined;
    }
  }, [scrollTop, entries]);

  const changeQuery = (value: string) => {
    setQuery(value);
    setScrollTop(0);
    if (viewport.current) viewport.current.scrollTop = 0;
    pendingFocus.current = undefined;
  };
  const start = Math.min(
    entries.length,
    Math.max(0, Math.floor(scrollTop / rowHeight) - overscan),
  );
  const end = Math.min(
    entries.length,
    Math.ceil((scrollTop + viewportHeight) / rowHeight) + overscan,
  );
  const navigateResults = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!entries.length || event.altKey || event.ctrlKey || event.metaKey)
      return;
    const element = viewport.current;
    if (!element) return;
    const row = (event.target as HTMLElement).closest<HTMLElement>(
      "[data-search-index]",
    );
    if (!row && event.target !== element) return;
    const current = row
      ? Number(row.dataset.searchIndex)
      : Math.floor(scrollTop / rowHeight);
    const pageSize = Math.max(1, Math.floor(viewportHeight / rowHeight));
    const next =
      event.key === "ArrowDown"
        ? current + 1
        : event.key === "ArrowUp"
        ? current - 1
        : event.key === "PageDown"
        ? current + pageSize
        : event.key === "PageUp"
        ? current - pageSize
        : event.key === "Home"
        ? 0
        : event.key === "End"
        ? entries.length - 1
        : undefined;
    if (next === undefined) return;
    event.preventDefault();
    const index = Math.max(0, Math.min(entries.length - 1, next));
    const top = index * rowHeight;
    const nextScrollTop =
      top < element.scrollTop
        ? top
        : top + rowHeight > element.scrollTop + element.clientHeight
        ? top + rowHeight - element.clientHeight
        : element.scrollTop;
    element.scrollTop = nextScrollTop;
    setScrollTop(nextScrollTop);
    const target = element.querySelector<HTMLLIElement>(
      `[data-search-index="${index}"]`,
    );
    if (target) {
      (
        target.querySelector<HTMLElement>(
          "input:not(:disabled), button:not(:disabled)",
        ) ?? target
      ).focus();
    } else pendingFocus.current = index;
  };

  return (
    <div
      className="flex max-h-[280px] min-h-0 min-w-0 flex-col gap-2 p-2"
      onKeyDownCapture={(event) => {
        // The scan drawer listens for Escape on document.body during bubbling.
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          onClose();
        }
      }}
    >
      <div className="flex shrink-0 items-center gap-2">
        <Input
          ref={input}
          aria-label="Find files or folders"
          placeholder="Find files or folders"
          className="min-w-0 flex-1"
          autoComplete="off"
          value={query}
          disabled={disabled}
          onChange={(event) => changeQuery(event.target.value)}
        />
        <Button
          type="button"
          color="ghost"
          size="compact"
          uniform
          aria-label="Close search"
          onClick={onClose}
        >
          <X className="size-4" aria-hidden="true" />
        </Button>
      </div>
      {folder && (
        <Button
          type="button"
          color="ghost"
          size="compact"
          className="shrink-0 self-start"
          disabled={disabled}
          onClick={() => {
            const slash = folder.lastIndexOf("/");
            changeQuery(slash < 0 ? "" : folder.slice(0, slash + 1));
          }}
        >
          Up one folder
        </Button>
      )}
      <div
        ref={viewport}
        className="min-h-0 flex-auto overflow-auto"
        tabIndex={entries.length ? 0 : -1}
        aria-label="Search results"
        aria-busy={loading || results.isFetchingNextPage}
        onScroll={(event) => setScrollTop(event.currentTarget.scrollTop)}
        onKeyDown={navigateResults}
      >
        {invalid ? (
          <p role="alert" className="text-sm">
            Use one path relative to the repository root.
          </p>
        ) : loading ? (
          <p role="status" className="text-sm text-secondary">
            Looking for files or folders…
          </p>
        ) : results.error ? (
          <div role="alert" className="space-y-2 text-sm">
            <p>{repositorySourceError(results.error)}</p>
            <Button
              type="button"
              color="ghost"
              size="compact"
              disabled={disabled}
              onClick={() => {
                void results.refetch();
              }}
            >
              Retry search
            </Button>
          </div>
        ) : entries.length === 0 ? (
          <p role="status" className="text-sm text-secondary">
            No matching files or folders here.
          </p>
        ) : (
          <ul
            aria-label="Matching files and folders"
            className="relative m-0 list-none p-0"
            style={{ height: entries.length * rowHeight }}
          >
            {entries.slice(start, end).map((entry, index) => (
              <li
                key={entry.path}
                aria-posinset={start + index + 1}
                aria-setsize={results.hasNextPage ? -1 : entries.length}
                data-search-index={start + index}
                tabIndex={-1}
                className="absolute inset-x-0 flex min-w-0 items-center gap-2 px-1 text-sm"
                style={{ top: (start + index) * rowHeight, height: rowHeight }}
              >
                <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
                  <RepositoryPathCheckbox
                    entry={entry}
                    paths={paths}
                    onToggle={onToggle}
                    disabled={disabled}
                  />
                  {entry.kind === "directory" ? (
                    <Folder
                      className="size-4 shrink-0 text-secondary"
                      aria-hidden="true"
                    />
                  ) : (
                    <Document
                      className="size-4 shrink-0 text-secondary"
                      aria-hidden="true"
                    />
                  )}
                  <span className="min-w-0 flex-1 truncate" title={entry.path}>
                    {entry.path.split("/").pop()}
                  </span>
                </label>
                {entry.kind === "directory" && (
                  <Button
                    type="button"
                    color="ghost"
                    size="compact"
                    className="shrink-0"
                    aria-label={`Browse ${entry.path}`}
                    disabled={disabled}
                    onClick={() => changeQuery(`${entry.path}/`)}
                  >
                    Browse
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
      {ready && results.hasNextPage && (
        <Button
          type="button"
          color="ghost"
          size="compact"
          className="shrink-0 self-start"
          disabled={disabled || results.isFetching}
          onClick={() => {
            void results.fetchNextPage();
          }}
        >
          {results.isFetchingNextPage
            ? "Loading files or folders…"
            : "More matching files and folders"}
        </Button>
      )}
    </div>
  );
}
