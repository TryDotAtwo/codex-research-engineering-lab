import {
  defenseFactoryImportJobRequestSchema as requestSchema,
  type DefenseFactoryImportJobRequest,
} from "./native-imports";
import { z } from "zod";

import type { PrivateImportIdentity } from "./private-import-scope";

export {
  defenseFactoryProviderFormats as providerFormats,
  isValidSourceKey,
} from "@oai/first-party-plugin-bridge/defense-factory";
export type FileImportRequest = DefenseFactoryImportJobRequest;

export function storageKey(scope: PrivateImportIdentity): string {
  return `csc-pending-import:${JSON.stringify([
    scope.accountId,
    scope.userId,
    scope.workspaceId,
  ])}`;
}

/** Restore references only, within this tab's signed-in account and workspace. */
export function loadPendingImport(
  scope: PrivateImportIdentity,
): FileImportRequest | null {
  try {
    const stored: unknown = JSON.parse(
      sessionStorage.getItem(storageKey(scope)) ?? "null",
    );
    const result = requestSchema.safeParse(stored);
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

/** False means the caller must retain the attempt in its mounted page. */
export function savePendingImport(
  scope: PrivateImportIdentity,
  request: FileImportRequest,
): boolean {
  const result = requestSchema.safeParse(request);
  if (!result.success) return false;
  try {
    sessionStorage.setItem(storageKey(scope), JSON.stringify(result.data));
    return true;
  } catch {
    return false;
  }
}

/** Finishing an older attempt must not remove a newer pending request. */
export function clearPendingImport(
  scope: PrivateImportIdentity,
  requestId: string,
): void {
  try {
    if (loadPendingImport(scope)?.request_id === requestId)
      sessionStorage.removeItem(storageKey(scope));
  } catch {
    // The caller can still clear its in-memory attempt when storage is denied.
  }
}

/** Restore this tab’s file reference unless the user dismissed recovery for the pending request. */
export function loadUploadedReport(
  scope: PrivateImportIdentity,
  pending?: FileImportRequest | null,
): string | null {
  try {
    const id = sessionStorage.getItem(storageKey(scope) + ":file");
    if (id != null && /^aifile_[0-9a-f]{32}$/.test(id)) return id;
    // A pending job still needs its exact request, even if its file notice was dismissed.
    return pending && id !== `dismissed:${pending.request_id}`
      ? pending.input.file_id
      : null;
  } catch {
    return null;
  }
}

export function saveUploadedReport(
  scope: PrivateImportIdentity,
  id: string | null,
): boolean {
  try {
    if (id !== loadUploadedReport(scope)) {
      sessionStorage.removeItem(
        storageKey(scope) + ":source:endor.findings_json.v1",
      );
      sessionStorage.removeItem(
        storageKey(scope) + ":source:snyk.issues_csv.v1",
      );
    }
    if (id == null) sessionStorage.removeItem(storageKey(scope) + ":file");
    else if (/^aifile_[0-9a-f]{32}$/.test(id))
      sessionStorage.setItem(storageKey(scope) + ":file", id);
    else return false;
    return true;
  } catch {
    return false;
  }
}

const directUploadId =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function isUploadReference(id: string) {
  return id.startsWith("multipart:")
    ? z.string().uuid().safeParse(id.slice("multipart:".length)).success
    : directUploadId.test(id);
}
const scopedUpload = z.object({ provider: z.string(), id: z.string() });

export function loadReportUploadRequest(
  scope: PrivateImportIdentity,
  provider?: string | null,
): string | null {
  try {
    const stored = sessionStorage.getItem(storageKey(scope) + ":upload");
    if (!stored) return null;
    if (isUploadReference(stored)) return provider ? null : stored;
    const result = scopedUpload.safeParse(JSON.parse(stored));
    if (
      !result.success ||
      (provider && provider !== result.data.provider) ||
      !isUploadReference(result.data.id)
    )
      return null;
    return result.data.id;
  } catch {
    return null;
  }
}

export function saveReportUploadRequest(
  scope: PrivateImportIdentity,
  id: string | null,
  provider?: string | null,
): boolean {
  try {
    const key = storageKey(scope) + ":upload";
    if (id === null) sessionStorage.removeItem(key);
    else if (!isUploadReference(id)) return false;
    else
      sessionStorage.setItem(
        key,
        provider ? JSON.stringify({ provider, id }) : id,
      );
    return true;
  } catch {
    return false;
  }
}

/** Keep the pending job for replay without automatically reopening its dismissed original. */
export function rememberDismissedOriginal(
  scope: PrivateImportIdentity,
  requestId: string,
): boolean {
  try {
    sessionStorage.setItem(
      storageKey(scope) + ":file",
      `dismissed:${requestId}`,
    );
    return true;
  } catch {
    return false;
  }
}

// The earlier widget retained one unresolved request. Keep that request when
// upgrading an open tab and track each subsequent report independently.
const trackedReport = z.object({
  request: requestSchema,
  fileName: z.string().optional(),
  jobId: z
    .string()
    .regex(/^import_[0-9a-f]{32}$/)
    .nullable(),
});
export type TrackedReport = z.infer<typeof trackedReport>;

export function loadTrackedReports(
  scope: PrivateImportIdentity,
): TrackedReport[] {
  const previous = loadPendingImport(scope);
  let reports: TrackedReport[] = [];
  try {
    const saved = JSON.parse(
      sessionStorage.getItem(storageKey(scope) + ":reports") ?? "[]",
    );
    reports = z.array(trackedReport).parse(saved);
  } catch {
    // The existing request can still be recovered if storage is unavailable.
  }
  if (
    previous &&
    !reports.some(({ request }) => request.request_id === previous.request_id)
  )
    reports.push({ request: previous, jobId: null });
  return reports;
}

export function saveTrackedReports(
  scope: PrivateImportIdentity,
  reports: TrackedReport[],
): boolean {
  try {
    sessionStorage.setItem(
      storageKey(scope) + ":reports",
      JSON.stringify(reports),
    );
    const previous = loadPendingImport(scope);
    if (
      previous &&
      reports.some(({ request }) => request.request_id === previous.request_id)
    ) {
      const fileKey = storageKey(scope) + ":file";
      if (sessionStorage.getItem(fileKey) == null)
        sessionStorage.setItem(fileKey, previous.input.file_id);
      clearPendingImport(scope, previous.request_id);
    }
    return true;
  } catch {
    return false;
  }
}
