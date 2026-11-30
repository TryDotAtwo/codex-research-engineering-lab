import type { DefenseFactoryResponse } from "./contract";

type Saved = DefenseFactoryResponse<"imported_findings_assessments_get">;
type Report = DefenseFactoryResponse<"imported_findings_get">;
type Target = Extract<
  Report["association"]["targets"][number],
  { type: "repository" }
>;

export function matchesAssessmentSelection(
  saved: Saved,
  assessmentId: string,
  report: Report,
  observation: Report["observation"],
  confirmed?: { target: Target },
  requestedCommit?: string,
): boolean {
  const { source, target } = saved;
  const output = saved.assessment;
  if (
    output &&
    (output.source.imported_finding_id !== source.imported_finding_id ||
      output.source.observation_id !== source.observation_id ||
      output.source.observation_version !== source.observation_version ||
      output.source.association_id !== source.association_id ||
      output.source.association_version !== source.association_version ||
      output.target.repo_id !== target.repo_id ||
      output.target.repo_connector_id !== target.repo_connector_id ||
      output.target.commit_sha !== target.commit_sha)
  )
    return false;
  return (
    saved.id === assessmentId &&
    saved.imported_finding_id === report.id &&
    source.imported_finding_id === report.id &&
    source.observation_id === observation.id &&
    source.observation_version === observation.version &&
    source.association_version === report.association.version &&
    (!requestedCommit || target.commit_sha === requestedCommit) &&
    (!confirmed ||
      (confirmed.target.repo_id === target.repo_id &&
        confirmed.target.repo_connector_id === target.repo_connector_id)) &&
    report.association.targets.some(
      (item) =>
        item.type === "repository" &&
        item.repo_id === target.repo_id &&
        item.repo_connector_id === target.repo_connector_id,
    )
  );
}

export type ActiveAssessmentStatus = Exclude<
  Saved["status"],
  "completed" | "failed" | "canceled"
>;

export function isAssessmentActive(
  status: Saved["status"],
): status is ActiveAssessmentStatus {
  return status !== "completed" && status !== "failed" && status !== "canceled";
}
