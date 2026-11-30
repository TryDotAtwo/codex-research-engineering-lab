import { z } from "zod";

import type { DefenseFactoryRequest } from "./contract";
import type { PrivateImportIdentity } from "./private-import-scope";

type Create = DefenseFactoryRequest<"imported_findings_assessments_create">;
const prefix = "csc-pending-assessment:";
const id = z.string().min(1).max(4096);
const version = z.number().int().positive();
const body: z.ZodType<Create["requestBody"]> = z.strictObject({
  request_id: z.uuid(),
  context_version: id,
  observation_id: z.string().regex(/^aio_[0-9a-f]{64}$/),
  observation_version: version,
  association_version: version,
  target: z.strictObject({
    repo_id: id,
    repo_connector_id: id,
    commit_sha: z.string().regex(/^[0-9a-f]{40}$/),
  }),
  environment_id: id.optional(),
});

function scopeKey(scope: PrivateImportIdentity) {
  return (
    prefix +
    JSON.stringify([scope.accountId, scope.userId, scope.workspaceId]) +
    ":"
  );
}

export function pendingAssessment(
  scope: PrivateImportIdentity,
  findingId: string,
): Create | undefined {
  try {
    const raw = sessionStorage.getItem(scopeKey(scope) + findingId);
    if (!raw) return;
    const saved = body.safeParse(JSON.parse(raw));
    if (saved.success)
      return {
        operation: "imported_findings_assessments_create",
        parameters: { path: { imported_finding_id: findingId } },
        requestBody: saved.data,
      };
  } catch {
    // Storage may be disabled. A new assessment must be recoverable before dispatch.
  }
}

export function savePendingAssessment(
  scope: PrivateImportIdentity,
  request: Create,
) {
  sessionStorage.setItem(
    scopeKey(scope) + request.parameters.path.imported_finding_id,
    JSON.stringify(body.parse(request.requestBody)),
  );
}

export function clearPendingAssessment(
  scope: PrivateImportIdentity,
  request: Create,
) {
  const id = request.parameters.path.imported_finding_id;
  if (
    pendingAssessment(scope, id)?.requestBody.request_id ===
    request.requestBody.request_id
  )
    sessionStorage.removeItem(scopeKey(scope) + id);
}

// A signed-out tab or a different account/workspace must never retain the old owner's requests.
export function discardOtherAssessmentScopes(scope?: PrivateImportIdentity) {
  const current = scope && scopeKey(scope);
  try {
    for (let index = sessionStorage.length - 1; index >= 0; index--) {
      const key = sessionStorage.key(index);
      if (key?.startsWith(prefix) && (!current || !key.startsWith(current)))
        sessionStorage.removeItem(key);
    }
  } catch {
    // Access to storage can be denied by the host.
  }
}

type Publish = DefenseFactoryRequest<"imported_findings_assessments_publish">;
const publicationBody: z.ZodType<Publish["requestBody"]> = z.strictObject({
  request_id: z.uuid(),
  destination_environment_id: id,
  severity: z
    .enum(["critical", "high", "medium", "low", "informational"])
    .optional(),
});
function publicationKey(
  scope: PrivateImportIdentity,
  findingId: string,
  assessmentId: string,
) {
  return (
    scopeKey(scope) + "publication:" + JSON.stringify([findingId, assessmentId])
  );
}

export function pendingPublication(
  scope: PrivateImportIdentity,
  findingId: string,
  assessmentId: string,
): Publish | undefined {
  try {
    const raw = sessionStorage.getItem(
      publicationKey(scope, findingId, assessmentId),
    );
    if (!raw) return;
    const saved = publicationBody.safeParse(JSON.parse(raw));
    if (saved.success)
      return {
        operation: "imported_findings_assessments_publish",
        parameters: {
          path: { imported_finding_id: findingId, assessment_id: assessmentId },
        },
        requestBody: saved.data,
      };
  } catch {
    // Storage may be disabled or contain an invalid saved request.
  }
}

export function savePendingPublication(
  scope: PrivateImportIdentity,
  request: Publish,
) {
  const { imported_finding_id, assessment_id } = request.parameters.path;
  sessionStorage.setItem(
    publicationKey(scope, imported_finding_id, assessment_id),
    JSON.stringify(publicationBody.parse(request.requestBody)),
  );
}

export function clearPendingPublication(
  scope: PrivateImportIdentity,
  request: Publish,
) {
  const { imported_finding_id, assessment_id } = request.parameters.path;
  if (
    pendingPublication(scope, imported_finding_id, assessment_id)?.requestBody
      .request_id === request.requestBody.request_id
  )
    sessionStorage.removeItem(
      publicationKey(scope, imported_finding_id, assessment_id),
    );
}
