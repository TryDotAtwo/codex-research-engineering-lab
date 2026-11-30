import { Document } from "@oai/ds/icons/document";
import { Folder } from "@oai/ds/icons/folder";
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import {
  pathSelection,
  RepositoryPathCheckbox,
} from "./repository-path-checkbox";
import {
  repositorySourceAccessDenied,
  repositorySourceError,
  type RepositoryTreeEntry,
  type RepositoryTreePage,
} from "./repository-tree-data";
import { WorkbenchIcon } from "./workbench/icons";
import "./repository-path-tree.css";

export type ReadTree = (
  path: string,
  offset: number,
  directoriesOnly?: boolean,
  nameQuery?: string,
) => Promise<RepositoryTreePage>;

type DirectoryState = {
  entries: RepositoryTreeEntry[];
  next: number | null;
  loading: boolean;
  error?: unknown;
};
type TreeRow = {
  key: string;
  parent: string;
  depth: number;
  position: number;
  size: number;
} & (
  | { kind: "entry"; entry: RepositoryTreeEntry }
  | { kind: "status"; directory: DirectoryState }
);

const ROW_HEIGHT = 32;
const OVERSCAN = 6;

function initialDirectories(root: RepositoryTreePage) {
  return new Map<string, DirectoryState>([
    ["", { entries: root.entries, next: root.next_offset, loading: false }],
  ]);
}

export function RepositoryPathTree({
  root,
  read,
  paths,
  onToggle,
  disabled,
  onDenied,
}: {
  root: RepositoryTreePage;
  read: ReadTree;
  paths: string[];
  onToggle: (path: string) => void;
  disabled: boolean;
  onDenied: () => void;
}) {
  const id = useId();
  const viewport = useRef<HTMLDivElement>(null);
  const generation = useRef(0);
  const denied = useRef(onDenied);
  denied.current = onDenied;
  const state = useRef(initialDirectories(root));
  const [directories, setDirectories] = useState(state.current);
  const [expanded, setExpanded] = useState(new Set<string>());
  const [scrollTop, setScrollTop] = useState(0);
  const [height, setHeight] = useState(0);
  const [rowHeight, setRowHeight] = useState(ROW_HEIGHT);
  const [focusedKey, setFocusedKey] = useState<string>();
  const focused = useRef(focusedKey);
  focused.current = focusedKey;
  const [announcement, setAnnouncement] = useState("");
  const pendingFocus = useRef(false);
  const rowElements = useRef(new Map<string, HTMLDivElement>());

  useEffect(() => {
    generation.current += 1;
    state.current = initialDirectories(root);
    setDirectories(state.current);
    setExpanded(new Set());
    setFocusedKey(undefined);
    setScrollTop(0);
    if (viewport.current) viewport.current.scrollTop = 0;
    return () => {
      generation.current += 1;
    };
  }, [root, read]);

  useEffect(() => {
    const element = viewport.current;
    if (!element) return;
    const measure = () => setHeight(element.clientHeight);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const coarse = window.matchMedia("(pointer: coarse)");
    const measure = () => setRowHeight(coarse.matches ? 44 : ROW_HEIGHT);
    measure();
    coarse.addEventListener("change", measure);
    return () => coarse.removeEventListener("change", measure);
  }, []);

  const load = useCallback(
    async (path: string) => {
      const previous = state.current.get(path);
      if (
        previous?.loading ||
        (previous?.next === null && previous.error == null)
      )
        return;
      const currentGeneration = generation.current;
      const offset = previous?.next ?? 0;
      const update = (directory: DirectoryState) => {
        state.current = new Map(state.current).set(path, directory);
        setDirectories(state.current);
      };
      update({ entries: previous?.entries ?? [], next: offset, loading: true });
      try {
        const page = await read(path, offset);
        if (generation.current !== currentGeneration) return;
        if (
          page.revision !== root.revision ||
          (page.next_offset !== null && page.next_offset <= offset)
        ) {
          throw new Error(
            "Repository tree page did not match the current source.",
          );
        }
        const entries = new Map(
          (previous?.entries ?? []).map((entry) => [entry.path, entry]),
        );
        const firstNewEntry = page.entries.find(
          (entry) => !entries.has(entry.path),
        );
        for (const entry of page.entries) entries.set(entry.path, entry);
        if (focused.current === `status:${path}` && firstNewEntry) {
          pendingFocus.current = true;
          setFocusedKey(`entry:${firstNewEntry.path}`);
        } else if (
          focused.current === `status:${path}` &&
          page.next_offset === null &&
          entries.size
        ) {
          pendingFocus.current = true;
          setFocusedKey(
            `entry:${path || [...entries.keys()][entries.size - 1]}`,
          );
        }
        update({
          entries: [...entries.values()],
          next: page.next_offset,
          loading: false,
        });
        setAnnouncement(
          `Loaded ${page.entries.length} entries in ${path || "the repository root"}.`,
        );
      } catch (error) {
        if (generation.current !== currentGeneration) return;
        update({
          entries: previous?.entries ?? [],
          next: offset,
          loading: false,
          error,
        });
        if (repositorySourceAccessDenied(error)) denied.current();
      }
    },
    [read, root.revision],
  );

  // Flatten only the loaded partitions of expanded directories. A selected
  // folder represents its entire scope without fetching or guessing descendants.
  const rows = useMemo(() => {
    const result: TreeRow[] = [];
    function append(parent: string, depth: number) {
      const directory = directories.get(parent);
      if (!directory) return;
      const hasStatus =
        directory.loading ||
        directory.error != null ||
        directory.next !== null ||
        !directory.entries.length;
      const size =
        directory.next !== null
          ? -1
          : directory.entries.length + Number(hasStatus);
      directory.entries.forEach((entry, index) => {
        result.push({
          kind: "entry",
          key: `entry:${entry.path}`,
          entry,
          parent,
          depth,
          position: index + 1,
          size,
        });
        if (entry.kind === "directory" && expanded.has(entry.path))
          append(entry.path, depth + 1);
      });
      if (hasStatus)
        result.push({
          kind: "status",
          key: `status:${parent}`,
          directory,
          parent,
          depth,
          position: directory.entries.length + 1,
          size,
        });
    }
    append("", 0);
    return result;
  }, [directories, expanded]);

  const first = Math.max(
    0,
    Math.min(rows.length - 1, Math.floor(scrollTop / rowHeight) - OVERSCAN),
  );
  const end = Math.min(
    rows.length,
    Math.ceil((scrollTop + height) / rowHeight) + OVERSCAN,
  );
  const rendered = new Set(
    Array.from(
      { length: Math.max(0, end - first) },
      (_, index) => first + index,
    ),
  );
  const focusedIndex = rows.findIndex((row) => row.key === focusedKey);
  // Keep the focused row mounted while wheel scrolling, so focus cannot fall
  // back to the document when that row leaves the rendered window.
  if (focusedIndex >= 0) rendered.add(focusedIndex);
  const tabKey = focusedIndex >= 0 ? focusedKey : rows[0]?.key;

  useLayoutEffect(() => {
    if (viewport.current && viewport.current.scrollTop !== scrollTop)
      setScrollTop(viewport.current.scrollTop);
    if (pendingFocus.current && focusedKey) {
      const element = rowElements.current.get(focusedKey);
      if (element) {
        element.focus({ preventScroll: true });
        pendingFocus.current = false;
      }
    }
  }, [rows, focusedKey, scrollTop]);

  useEffect(() => {
    if (disabled || height === 0) return;
    const firstVisible = Math.max(0, Math.floor(scrollTop / rowHeight) - 2);
    const lastVisible = Math.ceil((scrollTop + height) / rowHeight) + 4;
    rows.slice(firstVisible, lastVisible).forEach((row) => {
      if (
        row.kind === "status" &&
        !row.directory.loading &&
        row.directory.error == null &&
        row.directory.next !== null
      )
        void load(row.parent);
    });
  }, [rows, scrollTop, height, rowHeight, load, disabled]);

  function focus(index: number) {
    const row = rows[Math.max(0, Math.min(rows.length - 1, index))];
    const element = viewport.current;
    if (!row || !element) return;
    const top = rows.indexOf(row) * rowHeight;
    if (top < element.scrollTop) element.scrollTop = top;
    else if (top + rowHeight > element.scrollTop + element.clientHeight)
      element.scrollTop = top + rowHeight - element.clientHeight;
    // Mounted rows receive focus now. Leaving that request pending would take
    // focus back from search or another control on a later tree update.
    const target = rowElements.current.get(row.key);
    pendingFocus.current = !target;
    setScrollTop(element.scrollTop);
    setFocusedKey(row.key);
    target?.focus({ preventScroll: true });
  }

  function toggleExpanded(path: string) {
    if (disabled) return;
    setExpanded((previous) => {
      const next = new Set(previous);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
    if (!expanded.has(path)) void load(path);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>, index: number) {
    if (event.target !== event.currentTarget) return;
    const row = rows[index];
    if (event.key === "ArrowDown") focus(index + 1);
    else if (event.key === "ArrowUp") focus(index - 1);
    else if (event.key === "Home") focus(0);
    else if (event.key === "End") focus(rows.length - 1);
    else if (event.key === "ArrowLeft") {
      if (row.kind === "entry" && expanded.has(row.entry.path))
        toggleExpanded(row.entry.path);
      else if (row.parent)
        focus(rows.findIndex((item) => item.key === `entry:${row.parent}`));
    } else if (event.key === "ArrowRight") {
      if (row.kind === "entry" && row.entry.kind === "directory") {
        if (!expanded.has(row.entry.path)) {
          if (!disabled) toggleExpanded(row.entry.path);
        } else focus(index + 1);
      }
    } else if (event.key === " " || event.key === "Enter") {
      if (row.kind === "status") {
        if (
          !disabled &&
          !row.directory.loading &&
          (row.directory.error != null || row.directory.next !== null)
        )
          void load(row.parent);
      } else if (
        !disabled &&
        (row.entry.kind === "file" || row.entry.kind === "directory") &&
        !pathSelection(row.entry, paths).reason
      )
        onToggle(row.entry.path);
    } else return;
    event.preventDefault();
  }

  return (
    <>
      <div
        ref={viewport}
        role="tree"
        aria-label="Repository files"
        aria-multiselectable="true"
        data-repository-path-tree=""
        className="df-repository-path-tree"
        onScroll={(event) => setScrollTop(event.currentTarget.scrollTop)}
      >
        <div role="presentation" style={{ height: rows.length * rowHeight }}>
          {[...rendered]
            .sort((left, right) => left - right)
            .map((index) => {
              const row = rows[index];
              const entry = row.kind === "entry" ? row.entry : undefined;
              const { checked, mixed, reason } = entry
                ? pathSelection(entry, paths)
                : { checked: false, mixed: false, reason: undefined };
              const unsupported =
                entry && entry.kind !== "directory" && entry.kind !== "file";
              const description =
                reason ??
                (entry?.kind === "directory"
                  ? "Selecting this folder includes all its contents."
                  : undefined);
              const directory =
                row.kind === "status" ? row.directory : undefined;
              const status =
                directory &&
                (directory.error != null
                  ? repositorySourceError(directory.error)
                  : directory.loading
                    ? `Loading ${row.parent || "repository"}…`
                    : directory.next !== null
                      ? `More entries in ${row.parent || "repository root"}`
                      : row.parent
                        ? "This folder is empty."
                        : "No supported files or folders to select.");
              return (
                <div
                  key={row.key}
                  ref={(element) => {
                    if (element) rowElements.current.set(row.key, element);
                    else rowElements.current.delete(row.key);
                  }}
                  role="treeitem"
                  aria-label={entry?.path ?? status ?? undefined}
                  aria-level={row.depth + 1}
                  aria-posinset={row.position}
                  aria-setsize={row.size}
                  aria-expanded={
                    entry?.kind === "directory"
                      ? expanded.has(entry.path)
                      : undefined
                  }
                  aria-checked={entry ? (mixed ? "mixed" : checked) : undefined}
                  aria-disabled={
                    disabled ||
                    !!reason ||
                    !!directory?.loading ||
                    (directory?.next === null && directory.error == null) ||
                    undefined
                  }
                  aria-describedby={description ? `${id}-${index}` : undefined}
                  tabIndex={row.key === tabKey ? 0 : -1}
                  className="df-repository-path-tree-row"
                  data-repository-tree-path={entry?.path}
                  data-row-kind={row.kind}
                  style={{
                    top: index * rowHeight,
                    height: rowHeight,
                    paddingInlineStart: 8 + row.depth * 18,
                  }}
                  onFocus={() => setFocusedKey(row.key)}
                  onKeyDown={(event) => handleKeyDown(event, index)}
                  onClick={(event) => {
                    focus(index);
                    if (
                      entry &&
                      !disabled &&
                      !reason &&
                      !(event.target as Element).closest("input, button")
                    )
                      onToggle(entry.path);
                  }}
                >
                  {entry ? (
                    <>
                      {entry.kind === "directory" ? (
                        <button
                          type="button"
                          className="df-repository-path-tree-chevron"
                          tabIndex={-1}
                          disabled={disabled}
                          aria-label={`${expanded.has(entry.path) ? "Collapse" : "Expand"} ${entry.path}`}
                          aria-expanded={expanded.has(entry.path)}
                          onClick={(event) => {
                            event.stopPropagation();
                            focus(index);
                            toggleExpanded(entry.path);
                          }}
                        >
                          <WorkbenchIcon
                            name={
                              expanded.has(entry.path)
                                ? "chevronDown"
                                : "forward"
                            }
                          />
                        </button>
                      ) : (
                        <span className="df-repository-path-tree-chevron" />
                      )}
                      <RepositoryPathCheckbox
                        entry={entry}
                        paths={paths}
                        onToggle={onToggle}
                        disabled={disabled}
                        tabIndex={-1}
                      />
                      {entry.kind === "directory" ? (
                        <Folder aria-hidden="true" />
                      ) : (
                        <Document aria-hidden="true" />
                      )}
                      <span
                        className="df-repository-path-tree-name"
                        title={entry.path}
                      >
                        {entry.path.split("/").pop()}
                      </span>
                      {unsupported && (
                        <span className="df-repository-path-tree-kind">
                          {entry.kind}
                        </span>
                      )}
                      {description && (
                        <span
                          id={`${id}-${index}`}
                          className="df-repository-path-tree-sr"
                        >
                          {description}
                        </span>
                      )}
                    </>
                  ) : (
                    directory && (
                      <>
                        <span
                          className="df-repository-path-tree-status"
                          role={
                            directory.error != null
                              ? "alert"
                              : directory.loading
                                ? "status"
                                : undefined
                          }
                          title={status || undefined}
                        >
                          {status}
                        </span>
                        {!directory.loading &&
                          (directory.error != null ||
                            directory.next !== null) && (
                            <button
                              type="button"
                              tabIndex={-1}
                              className="df-repository-path-tree-more"
                              disabled={disabled}
                              aria-label={
                                directory.error != null
                                  ? "Try folder again"
                                  : `Load more in ${row.parent || "repository root"}`
                              }
                              onClick={() => void load(row.parent)}
                            >
                              {directory.error != null
                                ? "Try folder again"
                                : "Load more"}
                            </button>
                          )}
                      </>
                    )
                  )}
                </div>
              );
            })}
        </div>
      </div>
      <div role="status" className="df-repository-path-tree-sr">
        {announcement}
      </div>
    </>
  );
}
