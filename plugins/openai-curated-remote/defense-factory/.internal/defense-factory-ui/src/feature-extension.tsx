import type { ReactElement } from "react";
import type { MessageDescriptor } from "react-intl";
import type { DefenseFactoryBootstrap } from "./contract";

export interface FeatureExtension {
  routes: ReactElement[];
  navigation: Array<{ id: string; message: MessageDescriptor }>;
  collectionForPath: (path: string) => string | undefined;
  skipsGithubSetup: (path: string) => boolean;
}

export function getFeatureExtension(
  _cloud: DefenseFactoryBootstrap,
): FeatureExtension {
  return {
    routes: [],
    navigation: [],
    collectionForPath: () => undefined,
    skipsGithubSetup: () => false,
  };
}
