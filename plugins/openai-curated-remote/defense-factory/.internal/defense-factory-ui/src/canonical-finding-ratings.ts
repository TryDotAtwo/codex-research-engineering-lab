import type { DefenseFactoryResponse } from "./contract";

type Finding = DefenseFactoryResponse<"canonical_findings_get">;
type Observation = DefenseFactoryResponse<"findings_get">;
type Rating = { kind: "confidence" | "likelihood"; value: string };
type SavedReason = { field: "rationale" | "why"; text: string };

function savedReason(value: unknown): SavedReason | undefined {
  if (!value || typeof value !== "object") return;
  if (
    "rationale" in value &&
    typeof value.rationale === "string" &&
    value.rationale.trim()
  )
    return { field: "rationale", text: value.rationale.trim() };
  if ("why" in value && typeof value.why === "string" && value.why.trim())
    return { field: "why", text: value.why.trim() };
}

function reportedLevel(assessment: unknown): string | undefined {
  if (assessment && typeof assessment === "object" && "level" in assessment) {
    return typeof assessment.level === "string"
      ? assessment.level.trim() || undefined
      : undefined;
  }
  // Older reports may put a rating or an entire explanation in the same field.
  if (typeof assessment !== "string") return;
  const level = assessment.trim();
  if (
    /^(?:(?:very )?(?:low|high|likely|unlikely)|medium|moderate|rare|possible|almost certain)$/i.test(
      level,
    )
  )
    return level;
}

export function canonicalFindingRatings(
  finding: Finding,
  observation?: Observation,
) {
  const canonicalLevel = reportedLevel(finding.confidence);
  let reported: unknown;
  let reportIsShown = false;
  let likelihood: string | undefined;
  if (
    observation?.source.kind === "repository_scan" ||
    observation?.source.kind === "pr_review"
  ) {
    const report =
      observation.source.kind === "repository_scan"
        ? observation.repository_evidence
        : observation.pull_request_review_evidence;
    reported = report?.confidence;
    reportIsShown =
      !observation.commit_detail &&
      report ===
        (observation.repository_evidence ??
          observation.pull_request_review_evidence);
    const path = report?.attackPath ?? report?.attack_path;
    if (path && typeof path === "object" && "likelihood" in path) {
      likelihood = reportedLevel(path.likelihood);
    }
  } else if (observation?.source.kind === "commit_scan") {
    const commit = observation.commit_detail;
    const membership = finding.source?.commit_scan;
    // A newer version of a commit report may describe a different assessment.
    if (membership && commit && commit.version === membership.finding_version) {
      likelihood = reportedLevel(
        commit.commit_analysis?.attack_path_analysis?.likelihood,
      );
    }
  }

  const ratings: Rating[] = [];
  const reportLevel = reportedLevel(reported);
  const confidence = canonicalLevel ?? reportLevel;
  if (confidence) ratings.push({ kind: "confidence", value: confidence });
  if (likelihood) ratings.push({ kind: "likelihood", value: likelihood });
  const canonicalReason = savedReason(finding.confidence);
  const reportReason = reportIsShown ? savedReason(reported) : undefined;
  const canonicalInReport = Boolean(
    canonicalLevel &&
    reportIsShown &&
    canonicalLevel.toLowerCase() === reportLevel?.toLowerCase() &&
    (!canonicalReason || canonicalReason.text === reportReason?.text),
  );
  const useReportedReason = !canonicalLevel || canonicalInReport;
  const reason = useReportedReason ? reportReason : canonicalReason;
  return {
    ratings,
    canonicalInReport,
    confidenceHelp:
      confidence && reason
        ? { ...reason, fromReport: useReportedReason }
        : undefined,
  };
}
