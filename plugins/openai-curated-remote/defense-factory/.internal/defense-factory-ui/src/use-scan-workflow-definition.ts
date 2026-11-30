import { useQuery } from "@tanstack/react-query";

import { useCloud } from "./app-context";
import { securityClient } from "./client";

export function useScanWorkflowDefinition(
  enabled = true,
  trigger: "demand" | "cron" = "demand",
  workflowId = "codex-security.security-scan",
) {
  const cloud = useCloud();
  const definitionKey = [
    "workflow-definition",
    cloud.accountId,
    cloud.identity?.workspaceId,
    cloud.identity?.userId,
    workflowId,
  ];
  return useQuery({
    queryKey: [...definitionKey, trigger],
    queryFn: () =>
      securityClient.request({
        operation: "workflow_definition",
        parameters: {
          path: { workflow_id: workflowId },
          query: { trigger },
        },
      }),
    enabled,
    // Keep scope controls mounted while the selected trigger's definition loads.
    // Never reuse another account, workspace, user, or workflow's definition.
    placeholderData: (previous, previousQuery) =>
      definitionKey.every((part, index) => part === previousQuery?.queryKey[index])
        ? previous
        : undefined,
  });
}
