import { Search } from "@oai/ds/icons/search";
import { Tooltip } from "@oai/ds/ui/tooltip";
import { Tabs } from "radix-ui";
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { securityClient } from "./client";
import { RepositoryPathField, parseRepositoryPaths } from "./repository-path";
import { RepositoryPathSearch } from "./repository-path-search";
import { RepositoryPathTree, type ReadTree } from "./repository-path-tree";
import { repositorySourceError } from "./repository-tree-data";
import type { RepositoryPathSource } from "./use-repository-path-source";
import { WorkbenchButton as Button } from "./workbench/controls";
import "./repository-path-picker.css";

type EntryMode = "browse" | "manual";

function SourceFeedback({
  source,
  hasPaths,
}: {
  source: RepositoryPathSource;
  hasPaths: boolean;
}) {
  return (
    <div id="scan-repository-source-error">
      {hasPaths ? (
        source.validation.error ? (
          <div role="alert">
            {repositorySourceError(source.validation.error)}
            <Button
              type="button"
              color="ghost"
              size="compact"
              onClick={() => {
                void source.validation.refetch();
              }}
            >
              Retry path check
            </Button>
          </div>
        ) : !source.checked ? (
          <p role="status" className="text-sm text-secondary">
            Checking selected paths…
          </p>
        ) : (
          source.validation.data?.problems.map((problem) => (
            <p key={problem.path} role="alert" className="text-sm">
              <code>{problem.path}</code>:{" "}
              {problem.reason === "missing"
                ? "not found at this revision. Check the path relative to the repository root."
                : problem.reason === "symlink"
                  ? "symbolic links cannot be selected."
                  : problem.reason === "submodule"
                    ? "submodules cannot be selected."
                    : "this entry cannot be scanned."}
            </p>
          ))
        )
      ) : null}
    </div>
  );
}

export function RepositoryPathPicker({
  source,
  value,
  onChange,
  disabled,
  serverInvalid,
}: {
  source: RepositoryPathSource;
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
  serverInvalid: boolean;
}) {
  const paths = parseRepositoryPaths(value);
  const sourceInvalid =
    source.checked && !!source.validation.data?.problems.length;
  const invalid = paths === null || serverInvalid || sourceInvalid;
  const [requestedMode, setMode] = useState<EntryMode>("browse");
  const mode = invalid ? "manual" : requestedMode;
  const [searching, setSearching] = useState(false);
  const searchButton = useRef<HTMLButtonElement>(null);
  const panels = useRef<HTMLDivElement>(null);
  const previousHeight = useRef<number | null>(null);
  const { repoId, connectorId } = source;
  const revision = source.source?.revision;
  const read = useCallback<ReadTree>(
    (path, offset, directoriesOnly = false, nameQuery = "") =>
      securityClient.request({
        operation: "repository_tree",
        parameters: {
          query: {
            repo_id: repoId,
            connector_id: connectorId,
            revision,
            path,
            offset,
            directories_only: directoriesOnly,
            name_query: nameQuery,
          },
        },
      }),
    [repoId, connectorId, revision],
  );

  function selectMode(next: string) {
    if (disabled || (next !== "browse" && next !== "manual") || next === mode)
      return;
    previousHeight.current =
      panels.current?.getBoundingClientRect().height ?? null;
    setMode(next);
  }

  useLayoutEffect(() => {
    const wrapper = panels.current;
    const panel = wrapper?.querySelector<HTMLElement>(
      '[role="tabpanel"][data-state="active"]',
    );
    const from = previousHeight.current;
    previousHeight.current = null;
    if (!wrapper || !panel || from === null || !wrapper.animate) return;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (reducedMotion.matches) return;
    const easing = "cubic-bezier(0.22, 1, 0.36, 1)";
    const resize = wrapper.animate(
      [
        { height: from + "px" },
        { height: panel.getBoundingClientRect().height + "px" },
      ],
      { duration: 220, easing },
    );
    const enter = panel.animate(
      [
        { opacity: 0, transform: "translateY(6px)" },
        { opacity: 1, transform: "translateY(0)" },
      ],
      { duration: 180, easing },
    );
    wrapper.dataset.switching = "";
    resize.onfinish = () => {
      delete wrapper.dataset.switching;
    };
    function stop() {
      resize.cancel();
      enter.cancel();
      if (wrapper) delete wrapper.dataset.switching;
    }
    reducedMotion.addEventListener("change", stop);
    return () => {
      reducedMotion.removeEventListener("change", stop);
      stop();
    };
  }, [mode]);

  function toggle(path: string) {
    if (
      disabled ||
      !paths ||
      paths.some((parent) => path.startsWith(parent + "/"))
    )
      return;
    // A folder represents the entire subtree, including entries not yet fetched.
    const next = paths.filter(
      (selected) => selected !== path && !selected.startsWith(path + "/"),
    );
    if (!paths.includes(path)) next.push(path);
    onChange(next.join("\n"));
  }

  function denied() {
    void source.root.refetch();
  }

  return (
    <Tabs.Root
      value={mode}
      onValueChange={selectMode}
      className="df-path-picker"
    >
      <div className="df-path-toolbar">
        <Tabs.List aria-label="Choose paths" className="df-path-tabs">
          <Tabs.Trigger value="browse" disabled={disabled || invalid}>
            Browse
          </Tabs.Trigger>
          <Tabs.Trigger value="manual" disabled={disabled}>
            Enter paths
          </Tabs.Trigger>
        </Tabs.List>
        {mode === "browse" && source.source && (
          <Tooltip content="Search files and folders">
            <Button
              type="button"
              color="ghost"
              size="iconCircleSm"
              radius="small"
              aria-label="Search files and folders"
              aria-expanded={searching}
              disabled={disabled}
              ref={searchButton}
              onClick={() => setSearching(!searching)}
            >
              <Search aria-hidden className="size-4" />
            </Button>
          </Tooltip>
        )}
      </div>
      <div ref={panels} className="df-path-panels">
        <Tabs.Content value="browse" forceMount>
          <div className="df-path-surface">
            {!source.source ? (
              !source.root.error && (
                <p role="status" className="p-3 text-sm text-secondary">
                  Loading repository folders and files…
                </p>
              )
            ) : (
              <>
                <div hidden={searching}>
                  <RepositoryPathTree
                    key={source.key}
                    root={source.source}
                    read={read}
                    paths={paths ?? []}
                    onToggle={toggle}
                    disabled={disabled || invalid}
                    onDenied={denied}
                  />
                </div>
                {searching && (
                  <RepositoryPathSearch
                    key={source.key}
                    sourceKey={source.key}
                    read={read}
                    paths={paths ?? []}
                    onToggle={toggle}
                    disabled={disabled || invalid}
                    onDenied={denied}
                    onClose={() => {
                      setSearching(false);
                      searchButton.current?.focus();
                    }}
                  />
                )}
              </>
            )}
            <div className="df-path-footer">
              <span
                role="status"
                title={
                  source.source &&
                  `${source.source.branch} · ${source.source.revision.slice(0, 7)}`
                }
              >
                {paths?.length
                  ? `${paths.length} ${paths.length === 1 ? "path" : "paths"} selected`
                  : "No paths selected"}
              </span>
              {value && (
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => onChange("")}
                >
                  Clear
                </button>
              )}
            </div>
          </div>
        </Tabs.Content>
        <Tabs.Content value="manual" forceMount>
          <RepositoryPathField
            value={value}
            onChange={(next) => {
              setMode("manual");
              onChange(next);
            }}
            disabled={disabled}
            serverInvalid={serverInvalid}
            sourceInvalid={sourceInvalid}
          />
        </Tabs.Content>
      </div>
      {source.root.error ? (
        <div role="alert" className="mt-2 text-sm">
          {repositorySourceError(source.root.error)}
          <Button
            type="button"
            color="ghost"
            size="compact"
            disabled={disabled}
            onClick={denied}
          >
            Retry repository
          </Button>
        </div>
      ) : (
        <SourceFeedback source={source} hasPaths={!!paths?.length} />
      )}
    </Tabs.Root>
  );
}
