import {
  createContext,
  useContext,
  useId,
  type ReactNode,
  type CSSProperties,
} from "react";
import { CodeBlockBase } from "@oai/ds/ui/code-block";
import { CopyButton } from "@oai/ds/ui/button";
import { FormattedMessage, useIntl } from "react-intl";

import type { DefenseFactoryResponse } from "../contract";
import { Report } from "../ui";
import {
  includesLine,
  numberedLines,
  sourceEvidenceTargetId,
  type Citation,
  type EvidenceFile,
} from "./repository-file-evidence";
import { ObservedFileLocation } from "./finding-detail-design";
import { WorkbenchIcon } from "./icons";
import { EvidenceRole, type CodeEvidence } from "./repository-evidence";
import "./repository-supporting-evidence.css";

type Finding = DefenseFactoryResponse<"findings_get">;
type Layout = "inline" | "split";

const LayoutContext = createContext<Layout>("split");

export function SupportingEvidenceLayoutProvider({
  layout,
  children,
}: {
  layout: Layout;
  children: ReactNode;
}) {
  return (
    <LayoutContext.Provider value={layout}>{children}</LayoutContext.Provider>
  );
}

function CopyCode({ code }: { code: string }) {
  const intl = useIntl();
  const label = intl.formatMessage({
    id: "codex.security.findings.evidence.copy_code",
    defaultMessage: "Copy code",
    description: "Copy the visible code excerpt from a finding.",
  });
  return (
    <CopyButton
      variant="ghost"
      color="secondary"
      uniform
      size="sm"
      copyValue={code}
      aria-label={label}
      tooltip={label}
    />
  );
}

function LineRange({
  startLine,
  endLine,
}: {
  startLine: number;
  endLine?: number;
}) {
  return startLine === (endLine ?? startLine) ? (
    <FormattedMessage
      id="codex.security.findings.evidence.single_line"
      defaultMessage="Line {start}"
      description="One repository source line cited by a finding."
      values={{ start: startLine }}
    />
  ) : (
    <FormattedMessage
      id="codex.security.findings.evidence.line_range"
      defaultMessage="Lines {start}–{end}"
      description="An inclusive repository source line range cited by a finding."
      values={{ start: startLine, end: endLine }}
    />
  );
}

function SourceWindow({
  item,
  citations,
  labelId,
  id,
}: {
  item: CodeEvidence;
  citations: Citation[];
  labelId: string;
  id: string;
}) {
  const descriptionId = useId();
  const lines = numberedLines(item);
  const spans: string[] = [];
  if (lines && item.startLine != null) {
    for (const citation of citations) {
      if (citation.startLine == null) continue;
      const start = Math.max(citation.startLine, item.startLine);
      const end = Math.min(
        citation.endLine ?? citation.startLine,
        item.endLine ?? item.startLine,
      );
      if (start <= end) {
        const text = start === end ? String(start) : `${start}–${end}`;
        if (!spans.includes(text)) spans.push(text);
      }
    }
  }
  const gutter = lines
    ? String(item.endLine ?? item.startLine).length + 2 + "ch"
    : "0px";
  return (
    <div
      id={id}
      className="df-evidence-source-scroll"
      role="region"
      aria-labelledby={labelId}
      aria-describedby={spans.length ? descriptionId : undefined}
      tabIndex={0}
    >
      {spans.length > 0 && (
        <span className="sr-only" id={descriptionId}>
          <FormattedMessage
            id="codex.security.findings.evidence.highlighted_ranges"
            defaultMessage="Cited lines highlighted in this excerpt: {ranges}."
            description="Screen reader description of the highlighted line numbers in a code excerpt."
            values={{ ranges: spans.join(", ") }}
          />
        </span>
      )}
      <div
        className="df-evidence-source-grid"
        style={{ "--df-evidence-gutter": gutter } as CSSProperties}
      >
        {lines && (
          <div className="df-evidence-line-markers" aria-hidden="true">
            {lines.map((_, i) => {
              const line = item.startLine! + i;
              const cited = citations.some((citation) =>
                includesLine(citation, line),
              );
              return (
                <div
                  key={line}
                  data-line-number={line}
                  data-cited={cited || undefined}
                >
                  <span>{line}</span>
                </div>
              );
            })}
          </div>
        )}
        <CodeBlockBase.Code
          className="df-evidence-source-code"
          language={item.language}
        >
          {item.code}
        </CodeBlockBase.Code>
      </div>
    </div>
  );
}

function FileEvidence({
  id,
  file,
  name,
  finding,
}: {
  id: string;
  file: EvidenceFile;
  name: string;
  finding: Finding;
}) {
  const headerId = useId();
  const { path, windows, citations } = file;
  const captured = windows.filter((item) => item.sourceRevision);
  const first = windows[0];
  const revision = captured[0]?.sourceRevision;
  return (
    <div
      id={id}
      role="group"
      aria-label={name}
      tabIndex={-1}
      className="df-file-evidence"
    >
      <header className="df-scan-output-header df-evidence-file-header">
        <h3 className="df-finding-report-subheading">
          <span id={headerId}>
            <WorkbenchIcon name="document" />
            {path ? (
              <ObservedFileLocation
                location={{
                  path,
                  start_line: first?.startLine,
                  end_line: first?.endLine,
                }}
                observation={finding}
              >
                {path}
              </ObservedFileLocation>
            ) : (
              name
            )}
          </span>
        </h3>
        {windows.length === 1 && first && <CopyCode code={first.code} />}
      </header>
      {windows.map((item, index) => (
        <div className="df-evidence-window" key={index}>
          {windows.length > 1 && (
            <div className="df-evidence-window-header">
              <span>
                {item.sourceRevision ? (
                  <FormattedMessage
                    id="codex.security.findings.evidence.captured_source"
                    defaultMessage="Captured source"
                    description="Code read from the repository at the finding’s observed revision."
                  />
                ) : (
                  <FormattedMessage
                    id="codex.security.findings.evidence.reported_excerpt"
                    defaultMessage="Reported excerpt"
                    description="A source excerpt saved in the original report."
                  />
                )}
                {item.startLine != null && (
                  <>
                    {" "}
                    ·{" "}
                    <LineRange
                      startLine={item.startLine}
                      endLine={item.endLine}
                    />
                  </>
                )}
              </span>
              <CopyCode code={item.code} />
            </div>
          )}
          <SourceWindow
            id={`${id}-window-${index}`}
            item={item}
            citations={item.sourceRevision ? citations : [item]}
            labelId={headerId}
          />
        </div>
      ))}
      <footer className="df-evidence-file-footer">
        {citations.map((citation, index) => {
          const { report, startLine, endLine } = citation;
          const role = citation.role;
          const label =
            report?.label !== report?.id ? report?.label : undefined;
          return (
            <div
              key={index}
              id={`${id}-citation-${index}`}
              tabIndex={-1}
              className="df-evidence-citation"
            >
              {(role || label || startLine != null) && (
                <div className="df-evidence-citation-title">
                  {(role || label) && (
                    <strong>
                      {role ? <EvidenceRole role={role} /> : label}
                    </strong>
                  )}
                  {path && startLine != null && (
                    <>
                      {(role || label) && <span aria-hidden="true"> · </span>}
                      <ObservedFileLocation
                        location={{
                          path,
                          start_line: startLine,
                          end_line: endLine,
                        }}
                        observation={finding}
                      >
                        <LineRange startLine={startLine} endLine={endLine} />
                      </ObservedFileLocation>
                    </>
                  )}
                </div>
              )}
              {report?.explanation && <Report>{report.explanation}</Report>}
            </div>
          );
        })}
        {revision ? (
          <p className="df-evidence-provenance">
            <FormattedMessage
              id="codex.security.findings.evidence.source_revision.label"
              defaultMessage="Source at {revision}"
              description="Short label below a source excerpt title on a Security Cloud finding. The excerpt was fetched from the repository, not saved in the scan report. {revision} is the abbreviated scanned Git commit."
              values={{ revision: revision.slice(0, 7) }}
            />
          </p>
        ) : (
          windows.length > 0 && (
            <p className="df-evidence-provenance">
              <FormattedMessage
                id="codex.security.findings.evidence.reported_excerpt"
                defaultMessage="Reported excerpt"
                description="A source excerpt saved in the original report."
              />
            </p>
          )
        )}
        {captured.some((item) => item.truncated) && (
          <p className="df-evidence-provenance">
            <FormattedMessage
              id="codex.security.findings.evidence.truncated.help_text"
              defaultMessage="Excerpt shortened. Open the source file to see the full context."
              description="Message below a shortened source excerpt on a Security Cloud finding. The pinned file link in the Evidence section opens the full source at the scanned commit."
            />
          </p>
        )}
      </footer>
    </div>
  );
}

export function RepositorySupportingEvidence({
  sourcePanelId,
  finding,
  files,
  selectedPath,
  onSelectPath,
}: {
  sourcePanelId: string;
  selectedPath?: string;
  onSelectPath: (path: string) => void;
  finding: Finding;
  files: EvidenceFile[];
}) {
  const layout = useContext(LayoutContext);
  const intl = useIntl();
  const previewId = useId();
  const unlocated = intl.formatMessage({
    id: "codex.security.findings.evidence.no_file",
    defaultMessage: "Evidence without a file",
    description: "Label for saved evidence with no repository file path.",
  });
  function renderFile(file: EvidenceFile) {
    return (
      <FileEvidence
        key={file.path ?? ""}
        id={sourceEvidenceTargetId(sourcePanelId, files, file)}
        file={file}
        name={file.path ?? unlocated}
        finding={finding}
      />
    );
  }
  const hasMultipleFiles = files.filter((file) => file.path).length > 1;
  if (!hasMultipleFiles || layout === "inline") {
    return <div className="df-file-evidence-list">{files.map(renderFile)}</div>;
  }

  const selected =
    files.find((file) => (file.path ?? "") === selectedPath) ?? files[0];
  if (!selected) return null;
  return (
    <div className="df-scan-outputs df-split-evidence">
      <nav
        className="df-scan-artifacts"
        aria-label={intl.formatMessage({
          id: "codex.security.findings.evidence.files",
          defaultMessage: "Evidence files",
          description: "File selector beside the supporting evidence preview.",
        })}
      >
        <ul className="space-y-1">
          {files.map((file) => (
            <li key={file.path ?? ""}>
              <button
                type="button"
                className="df-scan-artifact"
                aria-pressed={file === selected}
                aria-controls={previewId}
                onClick={() => onSelectPath(file.path ?? "")}
              >
                <WorkbenchIcon name="document" />
                <span>{file.path ?? unlocated}</span>
              </button>
            </li>
          ))}
        </ul>
      </nav>
      <div id={previewId} className="df-scan-output-preview">
        {renderFile(selected)}
      </div>
    </div>
  );
}
