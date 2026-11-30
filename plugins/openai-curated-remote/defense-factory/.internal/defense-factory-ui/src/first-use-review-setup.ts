import { useQueryClient, type QueryClient } from "@tanstack/react-query";

import { useCloud } from "./app-context";
import { automaticReviewEnabled } from "./bulk-security-review-model";
import type { DefenseFactoryBootstrap, DefenseFactoryResponse } from "./contract";
import { repositoryReviewKey } from "./scan-list-queries";
import { useSaveOnboarding } from "./save-onboarding";

export function canSetUpFirstUseReviews(cloud: DefenseFactoryBootstrap) {
  return (
    cloud.securityReviewEnabled === true &&
    cloud.securityReviewRolloutEnabled === true &&
    cloud.securityReviewBatchEnabled === true &&
    cloud.isWorkspaceAdmin === true &&
    !!cloud.identity?.workspaceId
  );
}

/** Reuse settings already shown in Repositories without fetching them on Overview. */
export function hasCachedEnabledReviews(
  cache: QueryClient,
  cloud: DefenseFactoryBootstrap,
) {
  if (!cloud.identity?.userId || cloud.securityReviewRolloutEnabled !== true)
    return false;
  const settings = cache.getQueriesData<DefenseFactoryResponse<"security_review_get">>({
    queryKey: repositoryReviewKey(cloud),
    predicate: (query) =>
      query.state.status === "success" &&
      query.state.fetchStatus === "idle" &&
      !query.state.isInvalidated,
  });
  return settings.some(([, data]) => automaticReviewEnabled(data?.security_review ?? null));
}

/** Only record completion after the service confirms automatic PR reviews are enabled. */
export function useRecordEnabledReviews() {
  const cloud = useCloud();
  const cache = useQueryClient();
  const saveOnboarding = useSaveOnboarding();
  return () => {
    void cache.invalidateQueries({
      queryKey: repositoryReviewKey(cloud),
    });
    if (cloud.onboarding && cloud.onboarding.status !== "completed") {
      saveOnboarding("completed");
    }
  };
}
