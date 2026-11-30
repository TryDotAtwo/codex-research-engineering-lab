import type { DefenseFactoryResponse } from "../contract";
import type { CodeEvidence } from "./repository-evidence";

type Location = NonNullable<
  DefenseFactoryResponse<"findings_get">["locations"]
>[number];

type Range = { startLine?: number; endLine?: number };
export type Citation = Range & { report?: CodeEvidence; role?: string };
export type EvidenceFile = {
  path?: string;
  citations: Citation[];
  windows: CodeEvidence[];
};

export function numberedLines(item: CodeEvidence): string[] | undefined {
  const lines = item.code.split(/\r?\n/);
  if (
    item.startLine == null ||
    !Number.isSafeInteger(item.startLine) ||
    item.startLine < 1
  )
    return;
  return lines.length === (item.endLine ?? item.startLine) - item.startLine + 1
    ? lines
    : undefined;
}

export function includesLine(range: Range, number: number): boolean {
  return (
    range.startLine != null &&
    number >= range.startLine &&
    number <= (range.endLine ?? range.startLine)
  );
}

// Merge only pinned windows whose overlapping lines agree verbatim. A shortened
// or inconsistent capture must never fill a gap with guessed file content.
function mergeWindows(captures: CodeEvidence[]): CodeEvidence[] {
  const windows: CodeEvidence[] = [];
  for (const next of captures.sort(
    (a, b) => (a.startLine ?? 0) - (b.startLine ?? 0),
  )) {
    const last = windows.at(-1);
    const left = last && numberedLines(last);
    const right = numberedLines(next);
    if (
      last &&
      left &&
      right &&
      last.sourceRevision === next.sourceRevision &&
      next.startLine! <= last.endLine!
    ) {
      const offset = next.startLine! - last.startLine!;
      const overlap = Math.min(left.length - offset, right.length);
      if (
        right
          .slice(0, overlap)
          .every((line, index) => line === left[offset + index])
      ) {
        windows[windows.length - 1] = {
          ...last,
          code: [...left, ...right.slice(overlap)].join("\n"),
          endLine: Math.max(last.endLine!, next.endLine!),
          truncated: last.truncated || next.truncated,
        };
        continue;
      }
    }
    windows.push(next);
  }
  return windows;
}

function coversNumberedRange(source: CodeEvidence, citation: Range): boolean {
  return (
    !!numberedLines(source) &&
    citation.startLine != null &&
    includesLine(source, citation.startLine) &&
    includesLine(source, citation.endLine ?? citation.startLine)
  );
}

export function capturesCitation(
  source: CodeEvidence,
  citation: Range,
): boolean {
  return !!source.sourceRevision && coversNumberedRange(source, citation);
}

export function sourceEvidenceTargetId(
  panelId: string,
  files: EvidenceFile[],
  file: EvidenceFile,
  citation?: Citation,
): string {
  const fileId = `${panelId}-file-${files.indexOf(file)}`;
  if (!citation) return fileId;

  // A report citation has its own excerpt if no capture covers it. A bare
  // location can also jump into a larger reported excerpt with reliable lines.
  const windowIndex = file.windows.findIndex((item) =>
    citation.report
      ? item === citation.report || capturesCitation(item, citation)
      : coversNumberedRange(item, citation),
  );
  if (windowIndex >= 0) return `${fileId}-window-${windowIndex}`;
  if (citation.startLine != null)
    return `${fileId}-citation-${file.citations.indexOf(citation)}`;
  return fileId;
}

export function evidenceFiles(
  evidence: CodeEvidence[],
  locations: Location[],
  reportLocations: unknown,
): EvidenceFile[] {
  const files = new Map<string | undefined, EvidenceFile>();
  function fileFor(path: string | undefined) {
    let file = files.get(path);
    if (!file) {
      file = { path, citations: [], windows: [] };
      files.set(path, file);
    }
    return file;
  }
  for (const report of evidence) {
    if (!report.sourceRevision) {
      fileFor(report.path).citations.push({
        startLine: report.startLine,
        endLine: report.endLine,
        report,
        role: report.role,
      });
    }
  }
  for (const location of locations) {
    if (!location.path.trim()) continue;
    const file = fileFor(location.path);
    const startLine =
      location.start_line != null &&
      Number.isSafeInteger(location.start_line) &&
      location.start_line > 0
        ? location.start_line
        : undefined;
    const endLine =
      startLine != null &&
      location.end_line != null &&
      Number.isSafeInteger(location.end_line) &&
      location.end_line >= startLine
        ? location.end_line
        : startLine;
    const existing = file.citations.find(
      (citation) =>
        citation.startLine === startLine &&
        (citation.endLine ?? citation.startLine) === endLine,
    );
    const recorded =
      Array.isArray(reportLocations) &&
      reportLocations.find(
        (item) =>
          item?.path === location.path &&
          item.startLine === startLine &&
          (item.endLine ?? item.startLine) === endLine,
      );
    const role = typeof recorded?.role === "string" ? recorded.role : undefined;
    if (existing) existing.role ??= role;
    else file.citations.push({ startLine, endLine, role });
  }
  for (const source of evidence) {
    if (source.sourceRevision) fileFor(source.path).windows.push(source);
  }
  for (const file of files.values()) {
    const sources = mergeWindows(file.windows);
    file.windows = [...sources];
    for (const citation of file.citations) {
      const { report } = citation;
      if (report && !sources.some((source) => capturesCitation(source, report)))
        file.windows.push(report);
    }
  }
  return [...files.values()];
}
