import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";

import { useCloud } from "./app-context";
import { securityClient } from "./client";
import {
  memberScope,
  onboardingPreferenceMutation,
  type Preference,
} from "./onboarding-preference";

export function useSaveOnboarding() {
  const cloud = useCloud();
  const cache = useQueryClient();
  const scope = memberScope(cloud);
  const { mutate } = useMutation(
    onboardingPreferenceMutation(cache, securityClient, scope),
  );
  return useCallback(
    (status: Preference) => mutate({ member: scope, status }),
    [mutate, scope],
  );
}
