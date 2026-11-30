import { Route } from "react-router";
import type { DefenseFactoryBootstrap } from "../contract";
import type { FeatureExtension } from "../feature-extension";
import { Assessments } from "./assessments";

export function getFeatureExtension(
  cloud: DefenseFactoryBootstrap,
): FeatureExtension {
  const enabled = cloud.assessmentsEnabled === true;
  return {
    routes: [
      <Route key="assessments" path="/assessments" element={<Assessments />} />,
    ],
    navigation: enabled
      ? [
          {
            id: "assessments",
            message: {
              id: "defenseFactory.redAssessments.title",
              defaultMessage: "Red Team",
              description:
                "Title of the current member’s assessment list in Security Cloud.",
            },
          },
        ]
      : [],
    collectionForPath: (path) =>
      enabled && path.startsWith("/assessments") ? "assessments" : undefined,
    skipsGithubSetup: (path) => enabled && path === "/assessments",
  };
}
