import { z } from "zod";

import { csvRows } from "./report-format";
import type { PrivateImportIdentity } from "./private-import-scope";
import {
  storageKey,
  loadUploadedReport,
  isValidSourceKey,
  type FileImportRequest,
} from "./pending-import-request";

type Format = FileImportRequest["input"]["format"];

type SourceIdentity =
  | { kind: "detected"; value: string; label?: string }
  | { kind: "missing" | "mixed" | "incomplete" };

function sourceIdentity(values: Iterable<unknown>): SourceIdentity {
  let value: string | undefined;
  let incomplete = false;
  for (const candidate of values) {
    if (candidate == null || candidate === "") {
      incomplete = true;
    } else if (typeof candidate !== "string" || !isValidSourceKey(candidate)) {
      return { kind: "incomplete" };
    } else if (value !== undefined && value !== candidate) {
      return { kind: "mixed" };
    } else {
      value = candidate;
    }
  }
  if (value === undefined) return { kind: "missing" };
  return incomplete ? { kind: "incomplete" } : { kind: "detected", value };
}

function property(record: unknown, key: string): unknown {
  return record !== null &&
    typeof record === "object" &&
    Object.hasOwn(record, key)
    ? (record as Record<string, unknown>)[key]
    : undefined;
}

function snykIdentity(text: string): SourceIdentity {
  const rows = csvRows(text);
  const first = rows.next();
  if (first.done) return { kind: "missing" };
  const header = first.value;
  const id = header.indexOf("ORG_PUBLIC_ID");
  const slug = header.indexOf("ORG_SLUG");
  if (new Set(header).size !== header.length) return { kind: "incomplete" };
  let firstSlug: string | undefined;
  let mixedSlugs = false;
  function* ids() {
    for (const row of rows) {
      if (row.length !== header.length) throw new Error("Invalid CSV row");
      // A group export may span multiple organizations, even with IDs omitted.
      const orgSlug = row[slug];
      if (orgSlug) {
        if (firstSlug && firstSlug !== orgSlug) mixedSlugs = true;
        firstSlug = orgSlug;
      }
      const uuid = row[id];
      if (uuid && !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(uuid))
        throw new Error("Invalid organization UUID");
      yield uuid;
    }
  }
  const result = sourceIdentity(ids());
  if (mixedSlugs) return { kind: "mixed" };
  if (result.kind === "detected" && firstSlug && isValidSourceKey(firstSlug))
    return { ...result, label: firstSlug };
  return result;
}

export async function readReportSource(
  file: File,
  format: Format,
  receipt: { sizeBytes: number; sha256: string },
): Promise<SourceIdentity | { kind: "mismatch" }> {
  if (format !== "endor.findings_json.v1" && format !== "snyk.issues_csv.v1") {
    return { kind: "missing" };
  }
  if (file.size !== receipt.sizeBytes) return { kind: "mismatch" };
  try {
    const bytes = await file.arrayBuffer();
    const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
    if (
      Array.from(hash, (n) => n.toString(16).padStart(2, "0")).join("") !==
      receipt.sha256
    )
      return { kind: "mismatch" };
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    if (format === "snyk.issues_csv.v1") return snykIdentity(text);
    const report: unknown = JSON.parse(text);
    const list = property(report, "list");
    const findings = list === undefined ? [report] : property(list, "objects");
    if (!Array.isArray(findings)) return { kind: "incomplete" };
    const namespaces = findings.map((finding) =>
      property(property(finding, "tenant_meta"), "namespace"),
    );
    const envelope =
      list === undefined
        ? undefined
        : property(property(report, "tenant_meta"), "namespace");
    if (envelope !== undefined && namespaces.length) namespaces.push(envelope);
    return sourceIdentity(namespaces);
  } catch {
    return { kind: "incomplete" };
  }
}

const savedIdentity = z.object({
  id: z.string(),
  sha256: z.string(),
  identity: z.discriminatedUnion("kind", [
    z.object({
      kind: z.literal("detected"),
      value: z.string().refine(isValidSourceKey),
      label: z.string().refine(isValidSourceKey).optional(),
    }),
    z.object({ kind: z.enum(["mixed", "missing", "incomplete"]) }),
  ]),
});

// Retain only the source decision for this tab's reauthorized original.
export function loadReportIdentity(
  scope: PrivateImportIdentity,
  format: Format,
  file: { id: string; sha256: string },
): SourceIdentity | undefined {
  try {
    const stored = savedIdentity.safeParse(
      JSON.parse(
        sessionStorage.getItem(storageKey(scope) + ":source:" + format) ??
          "null",
      ),
    );
    if (
      stored.success &&
      stored.data.id === file.id &&
      stored.data.sha256 === file.sha256
    )
      return stored.data.identity;
  } catch {
    // A host may disable session storage.
  }
}

export function saveReportIdentity(
  scope: PrivateImportIdentity,
  format: Format,
  file: { id: string; sha256: string },
  identity: SourceIdentity,
): void {
  try {
    if (loadUploadedReport(scope) === file.id)
      sessionStorage.setItem(
        storageKey(scope) + ":source:" + format,
        JSON.stringify({ id: file.id, sha256: file.sha256, identity }),
      );
  } catch {
    // The current selection remains available in memory.
  }
}
