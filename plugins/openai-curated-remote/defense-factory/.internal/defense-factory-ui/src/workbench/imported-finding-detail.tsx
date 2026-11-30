import { FormattedMessage } from "react-intl";

import type { DefenseFactoryResponse } from "../contract";
import { ExternalLink } from "../link";
import { DateTime, repositoryLabel } from "../ui";
import { FindingSeverityBadge } from "./finding-badges";
import {
  FindingDetailHeading,
  FindingDetailToolbar,
  FindingMetadataRow,
} from "./finding-detail-layout";
import {
  findingProviderLabels,
  importedFindingKindLabels,
} from "./finding-source-types";
import { ImportedEvidenceDetails } from "./imported-evidence-details";

type FindingDetail = DefenseFactoryResponse<"findings_get">;

export function ImportedFindingDetail({ finding }: { finding: FindingDetail }) {
  if (finding.source.kind !== "imported") return null;
  const source = finding.source;
  const evidence = finding.imported_evidence;
  const packages = evidence?.packages ?? [];
  const advisories = evidence?.advisory_ids ?? [];
  const sourceUpdated =
    source.source_updated_at == null
      ? null
      : new Date(source.source_updated_at * 1000);
  return (
    <section className="df-finding-detail">
      <FindingDetailToolbar title={finding.title} />
      <div className="df-finding-detail-grid">
        <div className="df-finding-detail-main">
          <FindingDetailHeading
            title={finding.title}
            status={finding.status}
            updatedAt={finding.updated_at}
          />
          <p className="text-sm text-secondary">
            {source.published_after_assessment ? (
              <FormattedMessage
                id="codexSecurity.findings.external.publication.description"
                defaultMessage="Published after a Daybreak assessment of a finding from {provider}."
                description="Notice on a published external scanner finding."
                values={{ provider: findingProviderLabels[source.provider] }}
              />
            ) : (
              <FormattedMessage
                id="codexSecurity.findings.external.assessment.description"
                defaultMessage="Not assessed by Daybreak. This finding and its severity were reported by {provider}."
                description="Notice on an external scanner finding in Security Cloud. Codex has stored the vendor's report without validating it. The provider placeholder is a scanner brand such as Wiz."
                values={{ provider: findingProviderLabels[source.provider] }}
              />
            )}
          </p>
          {finding.summary ? (
            <p className="whitespace-pre-wrap">{finding.summary}</p>
          ) : null}
          {evidence ? (
            <>
              {evidence.details ? (
                <ImportedEvidenceDetails details={evidence.details} />
              ) : null}
              {packages.length > 0 ? (
                <section>
                  <h2 className="mb-3 font-semibold">
                    <FormattedMessage
                      id="codexSecurity.findings.external.packages.title"
                      defaultMessage="Reported packages"
                      description="Heading for package names and installed versions from the saved external scanner evidence in Security Cloud."
                    />
                  </h2>
                  <ul className="space-y-2">
                    {packages.map((pkg, index) => (
                      <li key={index} className="break-words">
                        <code>{pkg.name}</code>
                        {pkg.installed_version ? (
                          <code className="ml-2">{pkg.installed_version}</code>
                        ) : null}
                        {pkg.manifest_path ? (
                          <div className="text-sm text-secondary">
                            {pkg.manifest_path}
                          </div>
                        ) : null}
                        {pkg.fixed_versions?.length ? (
                          <div className="mt-1 text-sm">
                            <FormattedMessage
                              id="codexSecurity.findings.external.packages.fixedVersions"
                              defaultMessage="Reported fixed versions: {versions}"
                              description="Versions the scanner reports as fixing this package. This is vendor evidence, not a Codex-verified fix."
                              values={{
                                versions: (
                                  <code>{pkg.fixed_versions.join(", ")}</code>
                                ),
                              }}
                            />
                          </div>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}
              {evidence.locations?.length ? (
                <section>
                  <h2 className="mb-3 font-semibold">
                    <FormattedMessage
                      id="codexSecurity.findings.external.locations.title"
                      defaultMessage="Reported locations"
                      description="Source file locations supplied by the external scanner. Missing line numbers remain unspecified."
                    />
                  </h2>
                  <ul className="space-y-2">
                    {evidence.locations.map((location, index) => (
                      <li key={index} className="break-words">
                        <code>
                          {location.path}
                          {location.line != null ? `:${location.line}` : ""}
                          {index === 0 &&
                          evidence.details?.code?.end_line != null
                            ? `–${evidence.details.code.end_line}`
                            : ""}
                        </code>
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}
              {advisories.length > 0 ? (
                <p className="break-words">{advisories.join(", ")}</p>
              ) : null}
              {evidence.url ? (
                <ExternalLink href={evidence.url}>
                  <FormattedMessage
                    id="codexSecurity.findings.external.source.open"
                    defaultMessage="Open source report"
                    description="Link from a Security Cloud imported finding to the original report on the external scanner's website."
                  />
                </ExternalLink>
              ) : null}
              <details>
                <summary className="cursor-pointer">
                  <FormattedMessage
                    id="codexSecurity.findings.external.evidence.title"
                    defaultMessage="Saved scanner evidence"
                    description="Expands the exact saved version of external scanner evidence linked to this Cloud finding."
                  />
                </summary>
                <pre className="mt-3 overflow-x-auto text-xs break-words whitespace-pre-wrap">
                  {JSON.stringify(evidence, null, 2)}
                </pre>
              </details>
            </>
          ) : !source.published_after_assessment ? (
            <p role="status">
              <FormattedMessage
                id="codexSecurity.findings.external.evidence.unavailable"
                defaultMessage="The saved evidence for this finding is unavailable."
                description="An imported Cloud finding exists but its linked evidence version cannot be read. A different evidence version must not be substituted."
              />
            </p>
          ) : null}
        </div>
        <aside className="df-finding-detail-aside">
          <dl className="df-finding-metadata">
            <FindingMetadataRow
              label={
                <FormattedMessage
                  id="codexSecurity.findings.external.provider.label"
                  defaultMessage="Scanner"
                  description="Metadata label identifying the external scanner that reported this Security Cloud finding."
                />
              }
            >
              {findingProviderLabels[source.provider]}
            </FindingMetadataRow>
            {source.finding_kind ? (
              <FindingMetadataRow
                label={
                  <FormattedMessage
                    id="codexSecurity.findings.external.kind.label"
                    defaultMessage="Finding type"
                    description="Category of the external scanner finding."
                  />
                }
              >
                <FormattedMessage
                  {...importedFindingKindLabels[source.finding_kind]}
                />
              </FindingMetadataRow>
            ) : null}
            {source.source_status ? (
              <FindingMetadataRow
                label={
                  <FormattedMessage
                    id="codexSecurity.findings.external.status.label"
                    defaultMessage="Scanner status"
                    description="Vendor status preserved independently of Cloud lifecycle status."
                  />
                }
              >
                {source.source_status}
              </FindingMetadataRow>
            ) : null}
            <FindingMetadataRow
              label={
                <FormattedMessage
                  id="codexSecurity.findings.external.severity.label"
                  defaultMessage="Reported severity"
                  description="Metadata label for the severity assigned by the external scanner, not a Codex assessment."
                />
              }
            >
              <FindingSeverityBadge severity={finding.criticality} />
            </FindingMetadataRow>
            <FindingMetadataRow
              label={
                <FormattedMessage
                  id="codexSecurity.findings.external.repository.label"
                  defaultMessage="Repository"
                  description="Metadata label for the destination repository of an external scanner finding in Security Cloud."
                />
              }
            >
              {repositoryLabel(finding.repo_url)}
            </FindingMetadataRow>
            <FindingMetadataRow
              label={
                <FormattedMessage
                  id="codexSecurity.findings.external.updated.label"
                  defaultMessage="Source updated"
                  description="Metadata label for the time the scanner last changed this report, which differs from the Cloud upload time."
                />
              }
            >
              <DateTime
                value={
                  sourceUpdated && Number.isFinite(sourceUpdated.getTime())
                    ? sourceUpdated.toISOString()
                    : null
                }
              />
            </FindingMetadataRow>
            {evidence?.code_revision ? (
              <FindingMetadataRow
                label={
                  <FormattedMessage
                    id="codexSecurity.findings.external.revision.label"
                    defaultMessage="Reported revision"
                    description="Metadata label for the source revision supplied by the external scanner or build evidence. It is not inferred from the user's local checkout."
                  />
                }
              >
                <code className="break-all">{evidence.code_revision}</code>
              </FindingMetadataRow>
            ) : null}
          </dl>
        </aside>
      </div>
    </section>
  );
}
