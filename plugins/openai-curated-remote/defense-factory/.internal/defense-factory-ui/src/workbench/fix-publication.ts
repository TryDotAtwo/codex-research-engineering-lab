import { securityClient } from "../client";
import type { FixProgress } from "./fix-progress";

export function canPublishFix(patch: FixProgress | null | undefined) {
  return (
    patch?.status === "ready" &&
    !patch.pull_request_url &&
    !patch.has_pull_request &&
    (patch.pull_request_status == null || patch.pull_request_status === "failed")
  );
}

export function createFixPr(
  findingId: string,
  patchId: string,
  chatWorkspaceId?: string,
) {
  return securityClient.request({
    operation: "finding_patches_create_pr",
    parameters: { path: { finding_id: findingId, patch_id: patchId } },
    requestBody: {
      mode: "draft",
      ...(chatWorkspaceId ? { chat_workspace_id: chatWorkspaceId } : {}),
    },
  });
}
