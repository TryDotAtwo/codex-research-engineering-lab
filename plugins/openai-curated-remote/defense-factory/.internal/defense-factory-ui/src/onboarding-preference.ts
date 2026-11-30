import { mutationOptions, type QueryClient } from "@tanstack/react-query";
import type { DefenseFactoryBootstrap, DefenseFactoryClient } from "./contract";

export type Preference = "dismissed" | "completed";

export function memberScope(cloud: DefenseFactoryBootstrap) {
  return cloud.identity?.userId
    ? JSON.stringify([
        cloud.accountId,
        cloud.identity.userId,
        cloud.identity.workspaceId,
      ])
    : null;
}

/** Serialize a member's preference changes and recheck the active host before each write. */
export function onboardingPreferenceMutation(
  cache: QueryClient,
  client: DefenseFactoryClient,
  scope: string | null,
) {
  return mutationOptions({
    scope: { id: "csc:onboarding:" + scope },
    mutationFn: async (change: {
      member: string | null;
      status: Preference;
    }) => {
      const key = ["bootstrap"];
      if (cache.getQueryState(key)?.fetchStatus === "fetching") {
        // A host/account transition may already be refreshing the active identity.
        await cache.refetchQueries(
          { queryKey: key, exact: true },
          { cancelRefetch: false },
        );
      }
      const bootstrap = cache.getQueryState<DefenseFactoryBootstrap>(key);
      const current = bootstrap?.data;
      if (
        !change.member ||
        !current ||
        bootstrap.status !== "success" ||
        memberScope(current) !== change.member ||
        !current.onboarding ||
        current.onboarding.status === "completed" ||
        current.onboarding.status === change.status
      ) {
        return null;
      }
      return client.request({
        operation: "onboarding_update",
        requestBody: { status: change.status },
      });
    },
    onSuccess: (onboarding, change) => {
      if (!onboarding) return;
      cache.setQueryData<DefenseFactoryBootstrap>(["bootstrap"], (previous) =>
        previous &&
        memberScope(previous) === change.member &&
        previous.onboarding?.status !== "completed"
          ? { ...previous, onboarding }
          : previous,
      );
    },
  });
}
