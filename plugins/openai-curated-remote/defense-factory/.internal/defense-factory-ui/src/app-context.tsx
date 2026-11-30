import { createContext, useContext } from "react";
import type { DefenseFactoryBootstrap } from "./contract";

export const CloudContext = createContext<DefenseFactoryBootstrap | null>(null);

export type WelcomeState =
  | { kind: "setup" }
  | { kind: "workspace"; hasScans: boolean; hasEnabledReviews: boolean }
  | null;

export const WelcomeContext = createContext<WelcomeState>(null);

export const NavigationErrorContext = createContext<{
  error: Error | null;
  retry: () => unknown;
  retrying: boolean;
} | null>(null);

export function useCloud(): DefenseFactoryBootstrap {
  const cloud = useContext(CloudContext);
  if (!cloud) throw new Error("Daybreak has not connected to its host");
  return cloud;
}

export function useFindingDetailDesign() {
  const cloud = useCloud();
  return (
    cloud.canonicalFindingsEnabled === true &&
    cloud.findingDetailDesignEnabled === true
  );
}
