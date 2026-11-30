import type { DefenseFactoryReportPublicationPermission } from "./native-imports";

export type IntakeDestination = Omit<
  DefenseFactoryReportPublicationPermission["destinations"][number],
  "type"
>;

export type PublicationDestinationOption = IntakeDestination & {
  repository_name: string;
  environment_name: string;
};

export function repositoryKey(d: IntakeDestination) {
  return JSON.stringify([d.repo_id, d.repo_connector_id]);
}

export function destinationKey(d: IntakeDestination) {
  return JSON.stringify([d.repo_id, d.repo_connector_id, d.environment_id]);
}

export type PublicationPreview = {
  version: 1;
  preview_version: string;
  destinations: PublicationDestinationOption[];
};

export type IntakePublication = Pick<
  DefenseFactoryReportPublicationPermission,
  "audience_workspace_id" | "evidence"
> & { preview_version: string; destinations: IntakeDestination[] };
