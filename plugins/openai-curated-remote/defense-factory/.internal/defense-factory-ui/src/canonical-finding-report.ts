import type { DefenseFactoryResponse } from "./contract";

export type CanonicalFindingReport =
  DefenseFactoryResponse<"canonical_findings_get">;

/**
 * Shared report body for Copy report and Chat. Source references are provenance,
 * not snapshots of raw reports; consumers add their own action instructions.
 */
export function formatCanonicalFindingReport(
  finding: CanonicalFindingReport,
): string {
  const sections = [
    `# ${finding.title?.trim() || "Untitled finding"}`,
    [
      "Canonical finding · current state",
      `Canonical ID: ${finding.id}`,
      `Repository: ${finding.repo_id}`,
      `Severity: ${finding.severity.level}`,
      `Status: ${finding.status}`,
      `Updated: ${finding.updated_at}`,
      ...(finding.version == null
        ? []
        : [`Canonical record version: ${finding.version}`]),
      ...(finding.resolution_reason
        ? [`Resolution reason: ${finding.resolution_reason}`]
        : []),
      ...(finding.resolution_set_by_email
        ? [`Resolved by: ${finding.resolution_set_by_email}`]
        : []),
    ].join("\n"),
  ];
  if (finding.summary) sections.push(`## Summary\n\n${finding.summary}`);
  if (finding.severity.rationale)
    sections.push(`## Severity rationale\n\n${finding.severity.rationale}`);
  if (finding.locations.length)
    sections.push(
      "## Affected locations\n\n" +
        finding.locations
          .map(
            (location) =>
              `- ${location.path}${
                location.start_line == null
                  ? ""
                  : `:${location.start_line}${
                      location.end_line == null ? "" : `-${location.end_line}`
                    }`
              }`,
          )
          .join("\n"),
    );
  if (finding.remediation)
    sections.push(`## Remediation\n\n${finding.remediation}`);
  if (finding.source) {
    sections.push(
      "## Representative observation reference\n\n" +
        "Recorded source provenance, not a copy of the original evidence or canonical lifecycle state. " +
        "Source versions and digests identify the recorded observation; they do not guarantee that historical report content is available.\n\n" +
        JSON.stringify(finding.source, null, 2),
    );
  }
  return sections.join("\n\n");
}
