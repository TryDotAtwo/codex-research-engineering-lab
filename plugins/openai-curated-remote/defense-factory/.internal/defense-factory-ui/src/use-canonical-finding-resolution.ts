import { useQuery } from "@tanstack/react-query";

import { useCloud } from "./app-context";
import { securityClient } from "./client";

export function useCanonicalFindingResolution(id: string, enabled = true) {
  const cloud = useCloud();
  return useQuery({
    queryKey: [
      "canonical-finding-resolution",
      cloud.accountId,
      cloud.identity?.userId,
      id,
    ],
    queryFn: () =>
      securityClient.request({
        operation: "canonical_findings_resolve",
        parameters: { path: { finding_id: id } },
      }),
    enabled,
    refetchOnMount: "always",
  });
}
