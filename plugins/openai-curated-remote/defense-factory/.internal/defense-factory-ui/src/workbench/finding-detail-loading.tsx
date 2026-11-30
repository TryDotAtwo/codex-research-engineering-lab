import { FormattedMessage } from "react-intl";

import { DateTime, Report, repositoryLabel } from "../ui";
import { findingPreviewSummary } from "../finding-preview";
import { CommitFindingViewToggle } from "./commit-finding-content";
import {
  FindingDetailHeading,
  FindingDetailToolbar,
  FindingMetadataRow,
  FindingSkeleton,
} from "./finding-detail-layout";
import { FindingSeverityBadge, FindingStatusBadge } from "./finding-badges";
import { CLOSED_FINDING_STATUSES, shortHash } from "./findings-utils";
import type { Finding } from "./types";

export function FindingDetailLoading({ finding }: { finding?: Finding }) {
  const readOnlyFinding =
    finding != null && finding.source.kind !== "commit_scan";
  const summary = findingPreviewSummary(finding);
  const heading = (
    <FindingDetailHeading
      title={finding?.title}
      status={finding?.status}
      updatedAt={finding?.updated_at}
    />
  );
  return (
    <section className="df-finding-detail" aria-busy="true">
      <span role="status" className="sr-only">
        <FormattedMessage
          id="codex.security.findings.detail.loading"
          defaultMessage="Loading finding…"
          description="Loading status while an authorized Security finding is retrieved."
        />
      </span>
      <FindingDetailToolbar
        title={finding?.title}
        actions={
          <FindingSkeleton
            className={`h-7 w-24 rounded-2xl${finding?.source.kind === "repository_scan" ? " min-h-[34px]" : ""}`}
          />
        }
      />
      {!readOnlyFinding &&
      finding &&
      CLOSED_FINDING_STATUSES.includes(finding.status) ? (
        <div className="df-finding-detail-notice">
          <FindingSkeleton className="h-12 w-full rounded-xs" />
        </div>
      ) : null}
      <div
        className={`df-finding-detail-grid${readOnlyFinding ? "" : " df-finding-detail-editable-grid"}`}
      >
        {!readOnlyFinding ? (
          <div className="df-finding-detail-header">
            {heading}
            <CommitFindingViewToggle
              showPatch={false}
              onShowReport={() => {}}
              onShowPatch={() => {}}
              patchAvailable={false}
            />
          </div>
        ) : null}
        <div className="df-finding-detail-main">
          {readOnlyFinding ? heading : null}
          <div className={readOnlyFinding ? "space-y-6" : "space-y-8"}>
            <section className="df-finding-report-section">
              <h2>
                <FormattedMessage
                  id="codex.security.findings.detail.summary.label"
                  defaultMessage="Summary"
                  description="Heading for the summary of a Security finding."
                />
              </h2>
              <div className="df-finding-report-body">
                {summary ? (
                  readOnlyFinding ? (
                    <p className="whitespace-pre-wrap">{summary}</p>
                  ) : (
                    <Report>{summary}</Report>
                  )
                ) : (
                  <FindingReportSkeleton />
                )}
              </div>
            </section>
            <section className="df-finding-report-section" aria-hidden="true">
              <FindingSkeleton className="mb-2.5 h-3 w-25 rounded-xs" />
              <FindingReportSkeleton />
            </section>
            <section className="df-finding-report-section" aria-hidden="true">
              <FindingSkeleton className="mb-2.5 h-3 w-25 rounded-xs" />
              <FindingSkeleton className="h-36 w-full rounded-xs" />
            </section>
          </div>
        </div>
        <aside className="df-finding-detail-aside">
          <dl className="df-finding-metadata">
            <FindingMetadataRow
              label={
                readOnlyFinding ? (
                  <FormattedMessage
                    id="codex.security.findings.detail.reported_severity.label"
                    defaultMessage="Reported severity"
                    description="Severity assigned in the saved repository scan report."
                  />
                ) : (
                  <FormattedMessage
                    id="codex.security.findings.detail.severity.label"
                    defaultMessage="Severity"
                    description="Severity metadata label on a commit-scan finding."
                  />
                )
              }
            >
              <div
                className={
                  readOnlyFinding ? undefined : "flex min-h-7 items-center"
                }
              >
                {finding ? (
                  <FindingSeverityBadge
                    severity={finding.criticality}
                    density="compact"
                  />
                ) : (
                  <FindingSkeleton />
                )}
              </div>
            </FindingMetadataRow>
            <FindingMetadataRow
              label={
                <FormattedMessage
                  id="defenseFactory.finding.metadata.status"
                  defaultMessage="Status"
                  description="The finding triage status, not a linked issue status."
                />
              }
            >
              <div
                className={
                  readOnlyFinding ? undefined : "flex min-h-7 items-center"
                }
              >
                {finding ? (
                  <FindingStatusBadge
                    status={finding.status}
                    density="compact"
                  />
                ) : (
                  <FindingSkeleton />
                )}
              </div>
            </FindingMetadataRow>
            {!readOnlyFinding ? (
              <FindingMetadataRow
                label={
                  <FormattedMessage
                    id="defenseFactory.finding.metadata.owner"
                    defaultMessage="Owner"
                    description="Person assigned to this finding."
                  />
                }
              >
                <FindingSkeleton className="h-8 w-full rounded-xs" />
              </FindingMetadataRow>
            ) : null}
            <FindingMetadataRow
              label={
                readOnlyFinding ? (
                  <FormattedMessage
                    id="codex.security.findings.detail.revision.label"
                    defaultMessage="Observed revision"
                    description="Commit revision where the repository scan observed the vulnerability."
                  />
                ) : (
                  <FormattedMessage
                    id="codex.security.findings.detail.commit.label"
                    defaultMessage="Commit"
                    description="Commit metadata label on a commit-scan finding."
                  />
                )
              }
            >
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                {finding?.observed_revision ? (
                  <span className="font-mono text-sm">
                    {shortHash(finding.observed_revision)}
                  </span>
                ) : (
                  <FindingSkeleton className="h-4 w-16 rounded-xs" />
                )}
                {!readOnlyFinding ? (
                  <span className="text-xs leading-5">
                    <FindingSkeleton className="h-3 w-40 rounded-xs" />
                  </span>
                ) : null}
              </div>
              {!readOnlyFinding ? (
                <p className="text-xs leading-5">
                  <FindingSkeleton className="h-3 w-40 rounded-xs" />
                </p>
              ) : null}
            </FindingMetadataRow>
            <FindingMetadataRow
              label={
                <FormattedMessage
                  id="codex.security.findings.detail.repository.label"
                  defaultMessage="Repository"
                  description="Repository whose code was scanned."
                />
              }
            >
              {finding ? (
                repositoryLabel(finding.repo_url)
              ) : (
                <FindingSkeleton />
              )}
            </FindingMetadataRow>
            <FindingMetadataRow
              label={
                <FormattedMessage
                  id="defenseFactory.finding.metadata.detected"
                  defaultMessage="Detected"
                  description="When this finding was created."
                />
              }
            >
              {finding ? (
                <DateTime value={finding.created_at} />
              ) : (
                <FindingSkeleton />
              )}
            </FindingMetadataRow>
            {readOnlyFinding ? (
              <FindingMetadataRow
                label={
                  <FormattedMessage
                    id="codex.security.findings.detail.locations.label"
                    defaultMessage="Affected locations"
                    description="Repository-relative files and lines identified by a Security finding."
                  />
                }
              >
                {finding.locations?.length ? (
                  finding.locations.map((location) => (
                    <div
                      className="font-mono break-all"
                      key={`${location.path}:${location.start_line}:${location.end_line}`}
                    >
                      {location.path}
                      {location.start_line ? `:${location.start_line}` : ""}
                    </div>
                  ))
                ) : (
                  <FindingSkeleton />
                )}
              </FindingMetadataRow>
            ) : null}
          </dl>
        </aside>
      </div>
    </section>
  );
}

function FindingReportSkeleton() {
  return (
    <div className="grid gap-[5px]" aria-hidden="true">
      <FindingSkeleton />
      <FindingSkeleton />
      <FindingSkeleton />
      <FindingSkeleton className="h-4 w-[70%] rounded-xs" />
    </div>
  );
}
