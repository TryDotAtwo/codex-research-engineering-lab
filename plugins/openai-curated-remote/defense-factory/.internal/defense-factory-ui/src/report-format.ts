// Read logical CSV rows, including escaped quotes and embedded line breaks.
export function* csvRows(
  text: string,
  maxColumns = Infinity,
): Generator<string[], void> {
  const cell = /(?:"((?:[^"]|"")*)"|([^,"\r\n]*))(,|\r\n|[\r\n]|$)/gy;
  let row: string[] = [];
  while (cell.lastIndex < text.length) {
    const match = cell.exec(text);
    if (!match) throw new Error("Invalid CSV cell");
    if (row.length >= maxColumns) throw new Error("Too many CSV columns");
    row.push(match[1]?.replaceAll('""', '"') ?? match[2]!);
    if (match[3] === ",") {
      if (cell.lastIndex === text.length) row.push("");
    } else {
      // A quoted empty field is a one-column record. Only a blank line is skipped.
      if (row.length !== 1 || match[1] !== undefined || row[0] !== "")
        yield row;
      row = [];
    }
  }
  if (row.length) yield row;
}

const ENDOR = "endor.findings_json.v1";
const WIZ = "wiz.vulnerability_json.v1";
const SNYK = "snyk.issues_csv.v1";

export const detectableReportFormats = {
  [ENDOR]: "Endor findings JSON",
  [WIZ]: "Wiz Detailed JSON",
  [SNYK]: "Snyk Issues Detail CSV",
};

export type ReportFormatDetection =
  | { kind: "detected"; format: keyof typeof detectableReportFormats }
  | { kind: "ambiguous"; reason: "mixed" }
  | {
      kind: "unsupported";
      reason:
        | "unrecognized"
        | "incomplete"
        | "wiz-export"
        | "size"
        | "unreadable";
    };

const unknownFormat = { kind: "unsupported", reason: "unrecognized" } as const;
const incomplete = { kind: "unsupported", reason: "incomplete" } as const;
const mixed = { kind: "ambiguous", reason: "mixed" } as const;
const oversized = { kind: "unsupported", reason: "size" } as const;

function object(value: unknown): Record<string, unknown> | undefined {
  if (value !== null && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
}

function textField(value: unknown): boolean {
  return typeof value === "string" && value.trim().length > 0;
}

function isEndorFinding(value: unknown): boolean {
  const row = object(value);
  const spec = object(row?.spec);
  return (
    textField(row?.uuid) &&
    !!spec &&
    ((typeof spec.level === "string" &&
      spec.level.startsWith("FINDING_LEVEL_")) ||
      (Object.keys(spec).length === 0 &&
        textField(object(row?.tenant_meta)?.namespace)) ||
      "finding_metadata" in spec ||
      "target_dependency_name" in spec ||
      "target_dependency_package_name" in spec)
  );
}

function isWizFinding(value: unknown): boolean {
  const row = object(value);
  return (
    textField(row?.id) &&
    textField(row?.name) &&
    textField(row?.detailedName) &&
    textField(object(row?.vulnerableAsset)?.id) &&
    row?.detectionMethod !== "EXTERNAL_NETWORK_SCAN"
  );
}

function isUnsupportedWizExport(value: unknown): boolean {
  const row = object(value);
  const data = object(row?.data ?? row);
  return (
    !!row &&
    (("scannersRunStatuses" in row && "codeAnalyzerDetails" in row) ||
      (data != null && "sastFindings" in data))
  );
}

function isSnykProject(value: unknown): boolean {
  const project = object(value);
  return (
    typeof project?.ok === "boolean" &&
    textField(project.packageManager) &&
    Array.isArray(project.vulnerabilities) &&
    !project.error &&
    !project.docker &&
    !project.applications
  );
}

function isOtherScannerReport(value: unknown): boolean {
  const row = object(value);
  const endorRows = object(row?.list)?.objects;
  return (
    isSnykProject(value) ||
    (row?.format === "snyk-findings-export/v1" && row.provider === "snyk") ||
    (Array.isArray(endorRows) && endorRows.some(isEndorFinding))
  );
}

function detectJson(value: unknown): ReportFormatDetection {
  const root = object(value);
  const list = object(root?.list);
  const data = object(root?.data ?? root);
  const connection = object(data?.vulnerabilityFindings);
  const endorRows = list?.objects;
  const wizRows = connection?.nodes;
  const records = Array.isArray(value) ? value : [value];
  const groups = [records];
  if (Array.isArray(endorRows)) groups.push(endorRows);
  if (Array.isArray(wizRows)) groups.push(wizRows);
  const endor = groups.some((rows) => rows.some(isEndorFinding));
  const wiz =
    Array.isArray(wizRows) || groups.some((rows) => rows.some(isWizFinding));
  if (Array.isArray(wizRows) && wizRows.some(isOtherScannerReport)) return mixed;
  if (endor && wiz) return mixed;

  if (
    isUnsupportedWizExport(value) ||
    root?.detectionMethod === "EXTERNAL_NETWORK_SCAN"
  )
    return { kind: "unsupported", reason: "wiz-export" };

  if (root && "list" in root) {
    if (!Array.isArray(endorRows) || !endor || !endorRows.every(isEndorFinding))
      return unknownFormat;
    const response = object(list?.response);
    const token = response?.next_page_token;
    if (
      list?.response != null &&
      (!response ||
        response.next_page_id ||
        (token != null && token !== "" && token !== 0 && token !== "0"))
    )
      return incomplete;
    return { kind: "detected", format: ENDOR };
  }
  if (isEndorFinding(value)) return { kind: "detected", format: ENDOR };
  if (root?.errors && (!Array.isArray(root.errors) || root.errors.length))
    return incomplete;
  if (connection && root && !("id" in root)) {
    const page = object(connection.pageInfo);
    if (
      connection.pageInfo != null &&
      (!page || ("hasNextPage" in page && page.hasNextPage !== false))
    )
      return incomplete;
    // The named connection identifies the report. The parser reports invalid rows by their original index.
    if (!Array.isArray(wizRows) || wizRows.some(isUnsupportedWizExport))
      return { kind: "unsupported", reason: "wiz-export" };
    return { kind: "detected", format: WIZ };
  }
  if (wiz && records.every(isWizFinding))
    return { kind: "detected", format: WIZ };
  return unknownFormat;
}

function isSnykReport(text: string): boolean {
  // The adapter limits a logical header to 32 Ki characters. Stop at a real
  // line boundary so a truncated column cannot turn into a match.
  const limit = 32 * 1024;
  let prefix = text.slice(0, limit);
  if (prefix.length < text.length)
    prefix = prefix.slice(
      0,
      Math.max(prefix.lastIndexOf("\r"), prefix.lastIndexOf("\n")) + 1,
    );
  if (/^[\r\n]/.test(prefix)) return false;
  const first = csvRows(prefix).next();
  if (first.done) return false;
  const header = first.value;
  if (
    header.some((name) => !name.trim()) ||
    new Set(header).size !== header.length ||
    !["PROBLEM_TITLE", "PROBLEM_ID", "PROJECT_URL", "ASSET_FINDING_ID"].every(
      (key) => header.includes(key),
    )
  )
    return false;
  const rows = csvRows(text, header.length);
  rows.next();
  let count = 0;
  for (const row of rows) {
    if (++count > 10_000 || row.length !== header.length) return false;
  }
  return true;
}

function detectText(text: string): ReportFormatDetection {
  if (!/^\s*[\[{]/.test(text)) {
    return isSnykReport(text)
      ? { kind: "detected", format: SNYK }
      : unknownFormat;
  }
  try {
    return detectJson(JSON.parse(text));
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
  }
  // Only Wiz accepts newline-delimited JSON.
  const rows: unknown[] = [];
  for (const [line] of text.matchAll(/[^\r\n]+/g)) {
    if (!line.trim()) continue;
    if (rows.length >= 10_000) return oversized;
    rows.push(JSON.parse(line));
  }
  return detectJson(rows);
}

export async function detectReportFormat(
  file: File,
  maxBytes: number,
): Promise<ReportFormatDetection> {
  if (!Number.isSafeInteger(maxBytes) || maxBytes <= 0 || file.size > maxBytes)
    return oversized;
  try {
    const magic = new Uint8Array(await file.slice(0, 2).arrayBuffer());
    const decoder = new TextDecoder("utf-8", { fatal: true });
    if (magic[0] !== 0x1f || magic[1] !== 0x8b) {
      return detectText(decoder.decode(await file.arrayBuffer()));
    }
    const reader = file
      .stream()
      .pipeThrough(new DecompressionStream("gzip"))
      .getReader();
    let bytes = 0;
    let text = "";
    try {
      for (;;) {
        const chunk = await reader.read();
        if (chunk.done) break;
        bytes += chunk.value.byteLength;
        if (bytes > maxBytes) return oversized;
        text += decoder.decode(chunk.value, { stream: true });
      }
      const result = detectText(text + decoder.decode());
      return result.kind === "detected" && result.format !== WIZ
        ? unknownFormat
        : result;
    } finally {
      await reader.cancel();
    }
  } catch {
    return { kind: "unsupported", reason: "unreadable" };
  }
}
