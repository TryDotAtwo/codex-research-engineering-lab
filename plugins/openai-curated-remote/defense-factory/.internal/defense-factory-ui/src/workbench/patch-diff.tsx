import { Button } from "@oai/ds/ui/button";
import { CodeBlock } from "@oai/ds/ui/code-block";
import { Tooltip } from "@oai/ds/ui/tooltip";
import { parsePatchFiles, type FileDiffMetadata } from "@pierre/diffs";
import { FileDiff } from "@pierre/diffs/react";
import { useId, useMemo, useState } from "react";
import { defineMessages, useIntl } from "react-intl";

import { WorkbenchIcon } from "./icons";
import { expandPatchFile } from "./patch-diff-context";
import { patchCodeCSS, patchTheme } from "./patch-diff-theme";
import "./patch-diff.css";

const messages = defineMessages({
  fallback: {
    id: "codex.security.fix.diff.fallback",
    defaultMessage:
      "This fix is shown as text because a formatted preview is unavailable.",
    description:
      "Explain the fallback when a fix cannot be parsed for display.",
  },
  changedFiles: {
    id: "codex.security.fix.diff.files",
    defaultMessage: "Changed files",
    description: "File list in a proposed fix.",
  },
  hideFiles: {
    id: "codex.security.fix.diff.hide_files",
    defaultMessage: "Hide changed files",
    description: "Collapse the proposed fix's file list.",
  },
  showFiles: {
    id: "codex.security.fix.diff.show_files",
    defaultMessage: "Show changed files",
    description: "Expand the proposed fix's file list.",
  },
  expand: {
    id: "codex.security.fix.diff.expand_hidden",
    defaultMessage: "Expand all hidden lines",
    description:
      "Show the unchanged code omitted from the selected file's diff.",
  },
  collapse: {
    id: "codex.security.fix.diff.collapse_unchanged",
    defaultMessage: "Collapse unchanged lines",
    description: "Return to the patch hunks and their nearby context.",
  },
  loadingContext: {
    id: "codex.security.fix.diff.loading_context",
    defaultMessage: "Loading unchanged lines…",
    description:
      "Progress while loading the selected file at the fix's base commit.",
  },
  contextError: {
    id: "codex.security.fix.diff.context_error",
    defaultMessage: "Couldn’t load unchanged lines. Try expanding again.",
    description:
      "The saved patch is visible and the user can retry expanding it.",
  },
  allVisible: {
    id: "codex.security.fix.diff.all_visible",
    defaultMessage: "All lines are already visible.",
    description: "The saved patch already shows every line of this file.",
  },
  split: {
    id: "codex.security.fix.diff.split",
    defaultMessage: "Split view",
    description: "Show the old and new code side by side.",
  },
  count: {
    id: "codex.security.fix.diff.file_count",
    defaultMessage: "{count, plural, one {# file} other {# files}} ·",
    description: "File count before the total added and removed lines.",
  },
  preview: {
    id: "codex.security.fix.diff.preview",
    defaultMessage: "Proposed changes",
    description: "Accessible name of the proposed patch preview on a finding.",
  },
  previewFiles: {
    id: "codex.security.fix.diff.preview_files",
    defaultMessage:
      "{count, plural, one {# file changed} other {# files changed}}",
    description: "Number of files changed by the proposed patch.",
  },
  metadataChange: {
    id: "codex.security.fix.diff.metadata_change",
    defaultMessage:
      "{kind, select, new {File added} deleted {File deleted} binary {Binary file} mode {Mode changed} other {File changed}}",
    description:
      "Kind of saved file change when there are no text hunks to show.",
  },
  previewCounts: {
    id: "codex.security.fix.diff.preview_counts",
    defaultMessage:
      "{added, plural, one {# line added} other {# lines added}}, {removed, plural, one {# line removed} other {# lines removed}}",
    description:
      "Screen reader description of the added and removed line counts.",
  },
  addedLine: {
    id: "codex.security.fix.diff.added_line",
    defaultMessage: "Added line",
    description:
      "Screen reader prefix before a line added by a proposed patch.",
  },
  removedLine: {
    id: "codex.security.fix.diff.removed_line",
    defaultMessage: "Removed line",
    description:
      "Screen reader prefix before a line removed by a proposed patch.",
  },
  noTextChanges: {
    id: "codex.security.fix.diff.no_text_changes",
    defaultMessage: "No text changes to preview.",
    description: "A file change has no text hunks, for example a rename.",
  },
  original: {
    id: "codex.security.fix.diff.original",
    defaultMessage: "View original patch",
    description: "Expand the exact saved patch for a file without text hunks.",
  },
});

function countChanges(file: FileDiffMetadata) {
  let added = 0;
  let removed = 0;
  for (const hunk of file.hunks) {
    added += hunk.additionLines;
    removed += hunk.deletionLines;
  }
  return { added, removed };
}

function LineCounts({ added, removed }: { added: number; removed: number }) {
  const intl = useIntl();
  return (
    <>
      <span className="df-patch-added">+{intl.formatNumber(added)}</span>
      <span className="df-patch-removed">−{intl.formatNumber(removed)}</span>
    </>
  );
}

function compactChangeLines(file: FileDiffMetadata) {
  if (file.hunks.length !== 1 || file.prevName) return [];
  const changes = file.hunks[0]!.hunkContent.filter(
    (block) => block.type === "change",
  );
  const change = changes[0];
  if (
    !change ||
    changes.length !== 1 ||
    change.additions + change.deletions > 3
  )
    return [];

  return [
    ...file.deletionLines
      .slice(
        change.deletionLineIndex,
        change.deletionLineIndex + change.deletions,
      )
      .map((text) => ({ added: false, text })),
    ...file.additionLines
      .slice(
        change.additionLineIndex,
        change.additionLineIndex + change.additions,
      )
      .map((text) => ({ added: true, text })),
  ];
}

function compactPatchFiles(diff: string) {
  const files = filesInFixDiff(diff);
  if (
    files.every(({ file, added, removed }) => file.name && (added || removed))
  )
    return files;
  // The parser also accepts bare Git file headers. Only summarize a file
  // when its own text hunks or metadata record a change. Binary markers
  // are the only supported kind of change missing from the parsed model.
  const sections = diff.split(/^diff --git /m).slice(1);
  const complete = files.every(({ file, added, removed }, index) => {
    if (!file.name) return false;
    if (added || removed || file.type !== "change") return true;
    if (file.mode && file.prevMode && file.mode !== file.prevMode) return true;
    return (
      sections.length === files.length &&
      /^(?:Binary files .+ differ|GIT binary patch)\r?$/m.test(sections[index]!)
    );
  });
  return complete ? files : [];
}

function changedFilePath(file: FileDiffMetadata) {
  return file.prevName ? `${file.prevName} → ${file.name}` : file.name;
}

function CompactPatchStats({
  file,
  added,
  removed,
}: {
  file?: FileDiffMetadata;
  added: number;
  removed: number;
}) {
  const intl = useIntl();
  if (added || removed) {
    return (
      <>
        <span className="df-patch-counts" aria-hidden>
          <LineCounts added={added} removed={removed} />
        </span>
        <span className="sr-only">
          {intl.formatMessage(messages.previewCounts, { added, removed })}
        </span>
      </>
    );
  }
  if (!file || file.prevName) return null;
  const kind =
    file.type !== "change" ? file.type : file.prevMode ? "mode" : "binary";
  return (
    <span className="df-compact-patch-kind">
      {intl.formatMessage(messages.metadataChange, { kind })}
    </span>
  );
}

export function CompactPatchDiff({ diff }: { diff: string }) {
  const intl = useIntl();
  const files = useMemo(() => compactPatchFiles(diff), [diff]);
  if (!files.length) return null;

  const file = files.length === 1 ? files[0]!.file : undefined;
  const lines = file ? compactChangeLines(file) : [];
  const added = files.reduce((sum, item) => sum + item.added, 0);
  const removed = files.reduce((sum, item) => sum + item.removed, 0);
  const label = file
    ? changedFilePath(file)
    : intl.formatMessage(messages.previewFiles, { count: files.length });
  return (
    <section
      className="df-compact-patch"
      aria-label={intl.formatMessage(messages.preview)}
    >
      <div className="df-compact-patch-header">
        <span className="df-patch-file-icon" aria-hidden />
        {file ? (
          <code className="df-compact-patch-path">{label}</code>
        ) : (
          <span>{label}</span>
        )}
        <CompactPatchStats file={file} added={added} removed={removed} />
      </div>
      {files.length > 1 && (
        <ul
          className="df-compact-patch-files"
          aria-label={intl.formatMessage(messages.changedFiles)}
        >
          {files.map(({ file, added, removed }, index) => (
            <li key={`${index}:${file.name}`}>
              <code className="df-compact-patch-path">
                {changedFilePath(file)}
              </code>
              <CompactPatchStats file={file} added={added} removed={removed} />
            </li>
          ))}
        </ul>
      )}
      {lines.map((line, index) => (
        <div
          key={index}
          className="df-compact-patch-line"
          data-change={line.added ? "addition" : "deletion"}
        >
          <span aria-hidden>{line.added ? "+" : "−"}</span>
          <span className="sr-only">
            {intl.formatMessage(
              line.added ? messages.addedLine : messages.removedLine,
            )}{" "}
          </span>
          <code>{line.text.replace(/\r?\n$/, "")}</code>
        </div>
      ))}
    </section>
  );
}

type FileContext = { file: FileDiffMetadata } & (
  | { state: "loading" | "error" }
  | { state: "expanded" | "collapsed"; fullFile: FileDiffMetadata }
);

export function filesInFixDiff(diff: string) {
  try {
    return parsePatchFiles(diff, undefined, true)
      .flatMap((patch) => patch.files)
      .map((file) => ({ file, ...countChanges(file) }));
  } catch {
    // Keep the saved diff available even for unsupported patch formats.
    return [];
  }
}

export function PatchDiff({
  diff,
  heading,
  loadBaseFile,
}: {
  diff: string;
  heading: string;
  loadBaseFile?: (path: string) => Promise<string>;
}) {
  const intl = useIntl();
  const listId = useId();
  const [showFiles, setShowFiles] = useState(true);
  const codeId = useId();
  const [context, setContext] = useState<FileContext>();
  const [split, setSplit] = useState(false);
  const [selection, setSelection] = useState<FileDiffMetadata>();
  const files = useMemo(() => filesInFixDiff(diff), [diff]);
  const selected = files.find(({ file }) => file === selection) ?? files[0];
  const file = selected?.file;
  const pathLabel = file && changedFilePath(file);
  const fileToggle = intl.formatMessage(
    showFiles ? messages.hideFiles : messages.showFiles,
  );
  const current = context?.file === file ? context : undefined;
  const fullFile =
    current && "fullFile" in current ? current.fullFile : undefined;
  const allVisible =
    fullFile !== undefined &&
    fullFile.deletionLines.length === file?.deletionLines.length;
  const expanded = current?.state === "expanded" && !allVisible;
  const contextAction = intl.formatMessage(
    expanded ? messages.collapse : messages.expand,
  );
  const contextStatus = allVisible
    ? messages.allVisible
    : current?.state === "loading"
      ? messages.loadingContext
      : current?.state === "error"
        ? messages.contextError
        : undefined;
  const canExpand =
    loadBaseFile !== undefined &&
    file !== undefined &&
    file.hunks.length > 0 &&
    (file.type === "change" || file.type === "rename-changed");
  const splitLabel = intl.formatMessage(messages.split);

  async function toggleContext() {
    if (!file || !loadBaseFile || current?.state === "loading" || allVisible)
      return;
    if (fullFile) {
      setContext({
        file,
        fullFile,
        state: expanded ? "collapsed" : "expanded",
      });
      return;
    }
    const request = { file, state: "loading" } as const;
    setContext(request);
    try {
      const contents = await loadBaseFile(file.prevName ?? file.name);
      const hydrated = expandPatchFile(file, contents);
      setContext((active) =>
        active === request
          ? { file, fullFile: hydrated, state: "expanded" }
          : active,
      );
    } catch {
      setContext((active) =>
        active === request ? { file, state: "error" } : active,
      );
    }
  }

  return (
    <section className="df-patch-browser" aria-label={heading}>
      <header className="df-patch-toolbar">
        <div className="df-patch-title">
          {file && (
            <Button
              variant="ghost"
              color="secondary"
              size="xs"
              uniform
              aria-label={fileToggle}
              title={fileToggle}
              selected={false}
              aria-controls={listId}
              aria-expanded={showFiles}
              onClick={() => setShowFiles(!showFiles)}
            >
              <WorkbenchIcon name="sidebar" />
            </Button>
          )}
          <h3>{heading}</h3>
        </div>
        {file && (
          <div className="df-patch-tools">
            <div className="df-patch-counts df-patch-total">
              <span>
                {intl.formatMessage(messages.count, { count: files.length })}
              </span>
              <LineCounts
                added={files.reduce((sum, item) => sum + item.added, 0)}
                removed={files.reduce((sum, item) => sum + item.removed, 0)}
              />
            </div>
            {canExpand && (
              <Tooltip
                content={
                  allVisible
                    ? intl.formatMessage(messages.allVisible)
                    : contextAction
                }
              >
                <Button
                  variant="ghost"
                  color="secondary"
                  size="xs"
                  uniform
                  aria-label={contextAction}
                  aria-expanded={expanded}
                  aria-controls={codeId}
                  aria-disabled={current?.state === "loading" || allVisible}
                  onClick={toggleContext}
                >
                  <span className="df-patch-context-icon" aria-hidden="true" />
                </Button>
              </Tooltip>
            )}
            <Button
              variant="ghost"
              color="secondary"
              size="xs"
              uniform
              pill
              aria-label={splitLabel}
              title={splitLabel}
              aria-pressed={split}
              onClick={() => setSplit(!split)}
            >
              <WorkbenchIcon name="splitView" />
            </Button>
          </div>
        )}
      </header>
      {file ? (
        <div className="df-patch-body">
          <section
            id={listId}
            hidden={!showFiles}
            className="df-patch-files"
            aria-label={intl.formatMessage(messages.changedFiles)}
          >
            {files.map((item, index) => {
              const path = item.file.name;
              const parts = path.split("/");
              const name = parts.pop();
              const countsId = `${listId}-counts-${index}`;
              return (
                <button
                  key={`${index}:${path}`}
                  className="df-patch-file"
                  type="button"
                  title={path}
                  aria-label={path}
                  aria-describedby={countsId}
                  aria-pressed={item === selected}
                  onClick={() => {
                    if (file !== item.file) setContext(undefined);
                    setSelection(item.file);
                  }}
                >
                  <span className="df-patch-file-icon" aria-hidden />
                  <span className="df-patch-file-label">
                    <span className="df-patch-file-row">
                      <span className="df-patch-filename">{name}</span>
                      <span id={countsId} className="df-patch-counts">
                        <LineCounts {...item} />
                      </span>
                    </span>
                    <span className="df-patch-directory">
                      {parts.join("/")}
                    </span>
                  </span>
                </button>
              );
            })}
          </section>
          <div className="df-patch-selected">
            <h4 className="df-patch-path">
              <span className="df-patch-file-icon" aria-hidden />
              <span title={pathLabel}>{pathLabel}</span>
            </h4>
            <div
              key={files.indexOf(selected)}
              className="df-patch-code"
              id={codeId}
            >
              {contextStatus && (
                <p role="status" className="df-patch-text">
                  {intl.formatMessage(contextStatus)}
                </p>
              )}
              {file.hunks.length ? (
                <FileDiff
                  fileDiff={expanded && fullFile ? fullFile : file}
                  options={{
                    expandUnchanged: expanded,
                    diffStyle: split ? "split" : "unified",
                    diffIndicators: "none",
                    hunkSeparators: "line-info",
                    lineDiffType: "word-alt",
                    overflow: "scroll",
                    disableFileHeader: true,
                    themeType: "system",
                    theme: patchTheme,
                    unsafeCSS: patchCodeCSS,
                  }}
                />
              ) : (
                <div className="df-patch-text">
                  <p>{intl.formatMessage(messages.noTextChanges)}</p>
                  <details>
                    <summary>{intl.formatMessage(messages.original)}</summary>
                    <CodeBlock language="diff">{diff}</CodeBlock>
                  </details>
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="df-patch-text">
          <p>{intl.formatMessage(messages.fallback)}</p>
          <CodeBlock className="df-fix-diff-raw" language="diff">
            {diff}
          </CodeBlock>
        </div>
      )}
    </section>
  );
}
