import type { ReactNode } from "react";
import { FormattedMessage } from "react-intl";

import { ReportFileDownloads } from "../report-file-downloads";
import type { DefenseFactoryResponse } from "../contract";
import { ExternalLink } from "../link";
import { DateTime } from "../ui";
import { WorkbenchBadge } from "./controls";
import { FindingSourceIcon } from "./finding-source-icon";
import { privateImportSource } from "./finding-source-types";
import { FindingSeverityBadge } from "./finding-badges";
import {
  FindingDetailLayout,
  FindingMetadataRow,
} from "./finding-detail-layout";
import "./finding-detail-design.css";
import "./private-imported-finding-detail.css";
import { SavedEvidence } from "./saved-scanner-evidence";

export function ImportedScannerSource({
  provider,
}: {
  provider: PrivateReport["source"]["provider"];
}) {
  const source = privateImportSource(provider);
  return (
    <span className="inline-flex items-center gap-1.5">
      <FindingSourceIcon sources={[source]} />
      <span aria-hidden="true">{source.name}</span>
    </span>
  );
}

type PrivateReport = DefenseFactoryResponse<"imported_findings_get">;

export function importedLocationLabel({
  path,
  start_line,
  end_line,
}: NonNullable<PrivateReport["observation"]["evidence"]["locations"]>[number]) {
  if (start_line == null) return path;
  const range =
    end_line != null && end_line !== start_line ? `–${end_line}` : "";
  return `${path}:${start_line}${range}`;
}

function ReportedSeverity({
  severity,
}: {
  severity: PrivateReport["observation"]["evidence"]["severity"];
}) {
  return severity ? (
    <FindingSeverityBadge severity={severity} />
  ) : (
    <WorkbenchBadge>
      <FormattedMessage
        id="defenseFactory.inbox.unknownSeverity"
        defaultMessage="Unknown severity"
        description="The scanner did not provide a recognized severity; do not infer one."
      />
    </WorkbenchBadge>
  );
}

export function PrivateImportedFindingDetail({
  report,
  observation,
  observationCount,
  children,
  history,
  assessment,
}: {
  children?: ReactNode;
  history: ReactNode;
  assessment: ReactNode;
  observationCount?: number;
  report: Pick<PrivateReport, "source" | "source_finding_id" | "association">;
  observation: PrivateReport["observation"];
}) {
  const evidence = observation.evidence;
  const description = evidence.description?.trim();
  const preview =
    description && description.length > 240
      ? description
          .slice(0, 240)
          .replace(/\s+\S*$/, "")
          .trimEnd() + "…"
      : description;
  const repositories = [
    ...new Set(
      report.association.targets.flatMap((target) =>
        target.type === "repository" ? [target.repo_id] : [],
      ),
    ),
  ];
  const savedAt = new Date(observation.created_at * 1000).toISOString();
  return (
    <FindingDetailLayout
      heading={
        <>
          <header className="df-finding-design-heading">
            <h1>{evidence.title}</h1>
            <p>
              <FormattedMessage
                id="defenseFactory.inbox.privateEvidenceLabel"
                defaultMessage="Private scanner evidence"
                description="Saved private scanner evidence is separate from shared finding status and Codex assessment."
              />
              {observationCount !== undefined && (
                <>
                  {" "}
                  ·{" "}
                  <FormattedMessage
                    id="defenseFactory.observationHistory.total"
                    defaultMessage="{count, plural, one {# observation} other {# observations}}"
                    description="Number of private observations when the complete history is available."
                    values={{ count: observationCount }}
                  />
                </>
              )}
            </p>
          </header>
          {assessment && <div className="mt-5">{assessment}</div>}
        </>
      }
      primaryProperties={
        <dl className="df-finding-metadata">
          <FindingMetadataRow
            label={
              <FormattedMessage
                id="defenseFactory.inbox.severityLabel"
                defaultMessage="Reported severity"
                description="Severity claimed by the scanner, not a Codex assessment."
              />
            }
          >
            <ReportedSeverity severity={evidence.severity} />
          </FindingMetadataRow>
          <FindingMetadataRow
            label={
              <FormattedMessage
                id="defenseFactory.inbox.sourceLabel"
                defaultMessage="Scanner"
                description="Source scanner for a private imported report."
              />
            }
          >
            <ImportedScannerSource provider={report.source.provider} />
          </FindingMetadataRow>
        </dl>
      }
      properties={
        <>
          <dl className="df-finding-metadata">
            <FindingMetadataRow
              label={
                <FormattedMessage
                  id="defenseFactory.inbox.visibilityLabel"
                  defaultMessage="Visibility"
                  description="Visibility metadata for a private imported report."
                />
              }
            >
              <FormattedMessage
                id="defenseFactory.inbox.private"
                defaultMessage="Only you"
                description="Visibility of private imported scanner evidence."
              />
            </FindingMetadataRow>

            <FindingMetadataRow
              label={
                <FormattedMessage
                  id="defenseFactory.inbox.versionLabel"
                  defaultMessage="Evidence version"
                  description="Saved private evidence version."
                />
              }
            >
              {observation.version}
            </FindingMetadataRow>
            <FindingMetadataRow
              label={
                <FormattedMessage
                  id="defenseFactory.inbox.observationSavedLabel"
                  defaultMessage="Saved"
                  description="When this version of the private source evidence was saved."
                />
              }
            >
              <DateTime value={savedAt} />
            </FindingMetadataRow>
          </dl>
        </>
      }
    >
      {children}
      {description && (
        <section className="df-finding-report-section">
          <h2>
            <FormattedMessage
              id="defenseFactory.inbox.scannerDescriptionHeading"
              defaultMessage="Scanner summary"
              description="Summary saved by the source scanner."
            />
          </h2>
          {preview === description ? (
            <p className="whitespace-pre-wrap break-words text-sm leading-6">
              {description}
            </p>
          ) : (
            <details className="group">
              <summary className="cursor-pointer text-sm">
                <FormattedMessage
                  id="defenseFactory.inbox.fullDescription"
                  defaultMessage="Full scanner description"
                  description="Expand the original scanner description."
                />
                <span className="mt-1 block break-words leading-6 text-secondary group-open:hidden">
                  {preview}
                </span>
              </summary>
              <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6">
                {description}
              </p>
            </details>
          )}
        </section>
      )}
      {history}
      {evidence.url ? (
        <ExternalLink href={evidence.url} className="text-sm underline">
          <FormattedMessage
            id="defenseFactory.inbox.sourceLink"
            defaultMessage="View in scanner"
            description="Open the scanner's source finding link."
          />
        </ExternalLink>
      ) : null}
      {evidence.packages?.length ? (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold">
            <FormattedMessage
              id="defenseFactory.inbox.packages"
              defaultMessage="Reported packages"
              description="Packages reported by the source scanner."
            />
          </h2>
          <ul className="space-y-3">
            {evidence.packages.map((item, index) => (
              <li key={index} className="text-sm break-words">
                <span className="font-medium">{item.name}</span>
                {item.installed_version ? ` ${item.installed_version}` : null}
                {item.manifest_path ? (
                  <div className="text-xs text-secondary">
                    {item.manifest_path}
                  </div>
                ) : null}
                {item.fixed_versions?.length ? (
                  <div className="text-xs text-secondary">
                    <FormattedMessage
                      id="defenseFactory.inbox.fixedVersions"
                      defaultMessage="Reported fixed versions: {versions}"
                      description="Vendor-provided fixed versions, not a verified Codex fix."
                      values={{ versions: item.fixed_versions.join(", ") }}
                    />
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {evidence.locations?.length ? (
        <section className="df-private-reported-locations space-y-2">
          <h2 className="text-sm font-semibold">
            <FormattedMessage
              id="defenseFactory.inbox.locations"
              defaultMessage="Reported locations"
              description="Source scanner locations without an authorized repository attachment."
            />
          </h2>
          <ul className="space-y-1 text-sm">
            {evidence.locations.map((location, index) => (
              <li className="break-all" key={index}>
                {importedLocationLabel(location)}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <div
        id="private-scanner-evidence"
        className="rounded-xl border border-default p-4"
      >
        <SavedEvidence evidence={evidence} />
      </div>
      <details className="mt-4 text-xs text-secondary">
        <summary className="cursor-pointer py-2">
          <FormattedMessage
            id="defenseFactory.inbox.provenance"
            defaultMessage="Import details"
            description="Expand saved source identity and original report provenance."
          />
        </summary>
        <dl className="space-y-3 py-2 break-all">
          <div>
            <dt>
              <FormattedMessage
                id="defenseFactory.inbox.sourceId"
                defaultMessage="Scanner finding ID"
                description="Finding identifier from the source scanner."
              />
            </dt>
            <dd>{report.source_finding_id}</dd>
          </div>
          {repositories.length > 0 && (
            <div>
              <dt>
                <FormattedMessage
                  id="defenseFactory.inbox.targetRepositoryIds"
                  defaultMessage="Associated repository IDs"
                  description="Technical identifiers recorded in the private finding's repository association."
                />
              </dt>
              <dd>{repositories.join(", ")}</dd>
            </div>
          )}
          {observation.input_file_id !== null ? (
            <div>
              <dt>
                <FormattedMessage
                  id="defenseFactory.inbox.fileId"
                  defaultMessage="Original report ID"
                  description="Saved original input file identifier."
                />
              </dt>
              <dd>{observation.input_file_id}</dd>
              <dd>
                <ReportFileDownloads
                  key={observation.id}
                  originalFileId={observation.input_file_id}
                />
              </dd>
            </div>
          ) : (
            <div>
              <dt>
                <FormattedMessage
                  id="defenseFactory.inbox.inputMethod"
                  defaultMessage="Input method"
                  description="How the finding was imported."
                />
              </dt>
              <dd>
                <FormattedMessage
                  id="defenseFactory.inbox.structuredInput"
                  defaultMessage="Structured API request"
                  description="The finding was submitted directly through the API."
                />
              </dd>
            </div>
          )}
          <div>
            <dt>
              <FormattedMessage
                id="defenseFactory.inbox.inputHash"
                defaultMessage="Original input SHA-256"
                description="Hash of the exact retained original report or request bytes."
              />
            </dt>
            <dd>{observation.input_sha256}</dd>
          </div>
        </dl>
      </details>
    </FindingDetailLayout>
  );
}
