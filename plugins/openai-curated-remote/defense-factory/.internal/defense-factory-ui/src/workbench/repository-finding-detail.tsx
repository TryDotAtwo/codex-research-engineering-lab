import type { components } from "@oai/aardvark-client/components";
import { useContext, useState, type ReactNode } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { WorkbenchButton, WorkbenchLink } from "./controls";
import { FormattedMessage, useIntl } from "react-intl";
import { Navigate, useLocation } from "react-router";

import type { DefenseFactoryResponse } from "../contract";
import { useCloud } from "../app-context";
import {
  canStartConversation,
  securityClient,
  DefenseFactoryRequestError,
} from "../client";
import { ExternalLink } from "../link";
import { DateTime, repositoryLabel, RequestState } from "../ui";
import {
  EmbeddedFindingReportContext,
  FindingDetailToolbar,
  FindingDetailLayout,
  FindingMetadataRow,
} from "./finding-detail-layout";
import { FindingSeverityBadge, FindingStatusBadge } from "./finding-badges";
import {
  locationLabel,
  savedRepositoryHref,
  shortHash,
} from "./findings-utils";
import { WorkbenchIcon } from "./icons";
import { FindingStatusEditor } from "./finding-status-editor";
import { FindingSeverityEditor } from "./finding-severity-editor";
import { ReportedFindingOwner } from "./finding-table-owner";
import { RepositoryFindingFixAction } from "../repository-finding-cloud-fix";
import { FindingTextEditor } from "./finding-text-editor";
import { WorkbenchScanTypeBadge } from "./scan-type-badge";
import { workbenchStyles } from "./styles";
import {
  CanonicalValidation,
  RepositoryCodeEvidence,
  RepositoryEvidenceSection,
  RepositoryEvidenceContent,
  repositoryEvidenceModel,
  type RepositoryEvidenceModel,
} from "./repository-evidence";

import { useFindingRemediation } from "./suggested-fix";
import { FindingFixLink, fixDetailUrl } from "../fix-detail";
import { FixWithCodex } from "./fix-with-codex";

import "./repository-finding-detail.css";

type CombinedFindingDetail = DefenseFactoryResponse<"findings_get">;

export function RepositoryScanLink({
  finding,
}: {
  finding: CombinedFindingDetail;
}) {
  const location = useLocation();
  const runId =
    finding.source.kind === "repository_scan" && finding.source.workflow_run_id;
  if (!runId) return null;
  return (
    <WorkbenchLink
      color="outlineSurface"
      to={`/runs/${encodeURIComponent(runId)}`}
      state={location.state}
    >
      <FormattedMessage
        id="codex.security.findings.detail.source.open_scan"
        defaultMessage="View scan"
        description="Open the Security scan that produced this finding."
      />
    </WorkbenchLink>
  );
}

export function RepositoryFindingDetail({
  finding,
  readOnly = false,
}: {
  finding: CombinedFindingDetail;
  readOnly?: boolean;
}) {
  const { remediationEnabled } = useCloud();
  const location = useLocation();
  const fix = useFindingRemediation(
    readOnly ? null : finding.canonical_finding_id,
  );
  const evidence =
    finding.repository_evidence ??
    (readOnly ? finding.pull_request_review_evidence : null);
  const repositoryDisplayLabel = repositoryLabel(finding.repo_url);
  if (
    !readOnly &&
    fix.available &&
    finding.canonical_finding_id &&
    new URLSearchParams(location.search).get("view") === "fix"
  ) {
    return (
      <Navigate
        replace
        state={location.state}
        to={fixDetailUrl(finding.canonical_finding_id)}
      />
    );
  }
  return (
    <section
      className={`df-finding-detail df-repository-finding${readOnly ? " df-finding-detail-modern" : ""}`}
    >
      <FindingDetailToolbar
        title={finding.title}
        actions={
          <>
            {!readOnly &&
            finding.canonical_finding_id &&
            fix.query.data?.latest_patch ? (
              <FindingFixLink
                canonicalFindingId={finding.canonical_finding_id}
                remediation={fix}
              />
            ) : null}
            <RepositoryScanLink finding={finding} />
            {finding.source.kind === "repository_scan" &&
            !readOnly &&
            !remediationEnabled ? (
              <RepositoryFindingFixAction
                findingId={finding.id}
                fallback={
                  canStartConversation() ? (
                    <FixWithCodex key={finding.id} findingId={finding.id} />
                  ) : null
                }
              />
            ) : null}
          </>
        }
      />
      {readOnly ? (
        <FindingDetailLayout
          heading={
            <header className="df-repository-finding-heading">
              <h1>{finding.title}</h1>
              <p>{repositoryDisplayLabel}</p>
            </header>
          }
          primaryProperties={
            <dl className="df-finding-metadata">
              <RepositoryFindingSeverity finding={finding} />
              <ReportedFindingOwner assignment={finding.assignment} />
              <FindingMetadataRow
                label={
                  <FormattedMessage
                    id="defenseFactory.finding.metadata.status"
                    defaultMessage="Status"
                    description="The finding triage status, not a linked issue status."
                  />
                }
              >
                <FindingStatusBadge status={finding.status} density="compact" />
              </FindingMetadataRow>
            </dl>
          }
          properties={
            <>
              <dl className="df-finding-metadata">
                <RepositoryFindingSourceMetadata finding={finding} />
                {finding.source.kind === "repository_scan" &&
                  finding.resolution_reason && (
                    <FindingMetadataRow
                      label={
                        <FormattedMessage
                          id="codex.security.findings.detail.triage.notes.label"
                          defaultMessage="Triage notes"
                          description="Label for editable notes explaining the assessment or resolution of a full-repository finding in Codex Security Cloud. Notes can be saved without changing the finding's status."
                        />
                      }
                    >
                      <span className="whitespace-pre-wrap break-words">
                        {finding.resolution_reason}
                      </span>
                    </FindingMetadataRow>
                  )}
              </dl>
              <WorkbenchScanTypeBadge scanType={finding.source.kind} />
            </>
          }
        >
          <RepositoryFindingReport finding={finding} evidence={evidence} />
        </FindingDetailLayout>
      ) : (
        <div className="df-finding-detail-grid df-repository-finding-grid">
          <header className="df-repository-finding-heading">
            <h1>{finding.title}</h1>
            <p>{repositoryDisplayLabel}</p>
          </header>
          <div className="df-finding-detail-main">
            <RepositoryFindingReport finding={finding} evidence={evidence} />
          </div>

          <aside className="df-finding-detail-aside">
            <dl className="df-finding-metadata">
              {finding.source.kind === "repository_scan" &&
              !readOnly &&
              finding.version != null ? (
                <RepositoryFindingTriage finding={finding} />
              ) : (
                <>
                  <RepositoryFindingSeverity finding={finding} />
                  <FindingMetadataRow
                    label={
                      <FormattedMessage
                        id="defenseFactory.finding.metadata.status"
                        defaultMessage="Status"
                        description="The finding triage status, not a linked issue status."
                      />
                    }
                  >
                    <FindingStatusBadge
                      status={finding.status}
                      density="compact"
                    />
                  </FindingMetadataRow>
                  {finding.source.kind === "repository_scan" &&
                  finding.resolution_reason ? (
                    <FindingMetadataRow
                      label={
                        <FormattedMessage
                          id="codex.security.findings.detail.triage.notes.label"
                          defaultMessage="Triage notes"
                          description="Label for editable notes explaining the assessment or resolution of a full-repository finding in Codex Security Cloud. Notes can be saved without changing the finding's status."
                        />
                      }
                    >
                      <span className="whitespace-pre-wrap break-words">
                        {finding.resolution_reason}
                      </span>
                    </FindingMetadataRow>
                  ) : null}
                </>
              )}
              <RepositoryFindingSourceMetadata finding={finding} />
            </dl>
            <div className="space-y-2 text-sm text-secondary">
              <WorkbenchScanTypeBadge scanType={finding.source.kind} />
            </div>
          </aside>
        </div>
      )}
    </section>
  );
}

function additionalRemediation(value: unknown, shown: string | undefined) {
  if (!shown) return value;
  if (typeof value === "string")
    return value.trim() === shown ? undefined : value;
  if (value && typeof value === "object" && "summary" in value) {
    const { summary, ...details } = value;
    if (typeof summary === "string" && summary.trim() === shown) return details;
  }
  return value;
}

export function RepositoryFindingReport({
  finding,
  evidence,
  preparedEvidence,
}: {
  finding: CombinedFindingDetail;
  evidence: CombinedFindingDetail["repository_evidence"];
  preparedEvidence?: RepositoryEvidenceModel;
}) {
  const intl = useIntl();
  const remediationTitle = intl.formatMessage({
    id: "codex.security.findings.detail.remediation.label",
    defaultMessage: "Remediation",
    description: "Heading above the suggested repository vulnerability fix.",
  });
  const validationTitle = intl.formatMessage({
    id: "codex.security.findings.detail.validation_confidence.label",
    defaultMessage: "Validation and confidence",
    description:
      "Heading above the saved validation results and confidence assessment in a Security Cloud repository finding report. Either assessment may be absent; this section does not imply runtime reproduction.",
  });
  const confidenceTitle = intl.formatMessage({
    id: "codex.security.findings.detail.confidence.label",
    defaultMessage: "Confidence",
    description:
      "Label for the confidence assessment saved with a Security Cloud repository finding. This is the report's assessment, not proof that the exploit was reproduced.",
  });
  const shownOverview = useContext(EmbeddedFindingReportContext);
  const { codeEvidence, rootCause } =
    preparedEvidence ?? repositoryEvidenceModel(evidence, finding);
  const repositoryHref = savedRepositoryHref(finding.repo_url);
  const revision = finding.observed_revision;
  const remediation = additionalRemediation(
    evidence?.remediation,
    shownOverview?.remediation,
  );
  return (
    <>
      <RepositoryEvidenceSection
        title={
          <FormattedMessage
            id="codex.security.findings.detail.repository.summary.label"
            defaultMessage="Summary"
            description="Heading above the saved vulnerability summary in a Security Cloud repository finding report."
          />
        }
        value={
          finding.summary?.trim() === shownOverview?.summary
            ? undefined
            : finding.summary
        }
      />
      <div className="df-repository-finding-evidence">
        <RepositoryEvidenceSection
          title={
            <FormattedMessage
              id="codex.security.findings.detail.root_cause.label"
              defaultMessage="Root cause"
              description="Heading above the validated cause of a repository vulnerability."
            />
          }
          value={rootCause}
        />
        <RepositoryEvidenceSection
          title={
            <FormattedMessage
              id="codex.security.findings.detail.impact_attack_path.label"
              defaultMessage="Impact and attack path"
              description="Heading above the saved impact and exploitation path in a Security Cloud repository finding report. The report may describe a static source review, not a reproduced exploit."
            />
          }
          value={evidence?.attackPath}
        >
          <RepositoryEvidenceContent
            value={evidence?.attackPath}
            layout={shownOverview ? "attackPath" : undefined}
          />
        </RepositoryEvidenceSection>
        <RepositoryEvidenceSection
          title={remediationTitle}
          value={[
            remediation,
            evidence?.remediationTests,
            evidence?.preventiveControls,
          ]}
        >
          <div className="df-evidence-fields">
            <RepositoryEvidenceContent
              value={remediation}
              layout={shownOverview ? "facts" : undefined}
              label={remediationTitle}
            />
            {shownOverview ? (
              <RepositoryEvidenceContent
                layout="facts"
                label={remediationTitle}
                value={{
                  remediationTests: evidence?.remediationTests,
                  preventiveControls: evidence?.preventiveControls,
                }}
              />
            ) : (
              <>
                <RepositoryEvidenceSection
                  nested
                  title={
                    <FormattedMessage
                      id="codex.security.findings.detail.remediation_tests.label"
                      defaultMessage="Remediation tests"
                      description="Heading above tests suggested in the saved repository finding to verify a fix in Security Cloud. These tests have not necessarily been run."
                    />
                  }
                  value={evidence?.remediationTests}
                  ordered
                />
                <RepositoryEvidenceSection
                  nested
                  title={
                    <FormattedMessage
                      id="codex.security.findings.detail.preventive_controls.label"
                      defaultMessage="Preventive controls"
                      description="Heading above measures suggested in a saved repository finding to prevent similar vulnerabilities in Security Cloud."
                    />
                  }
                  value={evidence?.preventiveControls}
                />
              </>
            )}
          </div>
        </RepositoryEvidenceSection>
        <RepositoryEvidenceSection
          title={validationTitle}
          value={[evidence?.validation, evidence?.confidence]}
        >
          {shownOverview ? (
            <CanonicalValidation
              validation={evidence?.validation}
              confidence={evidence?.confidence}
              validationTitle={validationTitle}
              confidenceTitle={confidenceTitle}
              confidenceTarget={shownOverview.confidenceTarget}
            />
          ) : (
            <div className="df-evidence-fields">
              <RepositoryEvidenceContent value={evidence?.validation} />
              <RepositoryEvidenceSection
                nested
                title={confidenceTitle}
                value={evidence?.confidence}
              />
            </div>
          )}
        </RepositoryEvidenceSection>
      </div>
      {!shownOverview && (
        <RepositoryEvidenceSection
          collapsible
          title={
            <FormattedMessage
              id="codex.security.findings.detail.supporting_evidence.label"
              defaultMessage="Supporting evidence"
              description="Expandable section at the end of a Security Cloud repository finding report containing source code, file locations, and explanations that support the preceding report. Expanded by default."
            />
          }
          value={[codeEvidence, finding.locations]}
        >
          <div className="df-evidence-cards">
            <RepositoryCodeEvidence value={codeEvidence} />
            {finding.locations?.length ? (
              <ul className="df-evidence-locations">
                {finding.locations.map((location) => {
                  const path = location.path
                    .split("/")
                    .map(encodeURIComponent)
                    .join("/");
                  const lines = location.start_line
                    ? `${location.start_line}${location.end_line && location.end_line > location.start_line ? `–${location.end_line}` : ""}`
                    : "";
                  const anchor = location.start_line
                    ? `#L${location.start_line}${location.end_line && location.end_line > location.start_line ? `-L${location.end_line}` : ""}`
                    : "";
                  const href =
                    repositoryHref && revision
                      ? `${repositoryHref}/blob/${encodeURIComponent(revision)}/${path}${anchor}`
                      : null;
                  const content = (
                    <>
                      <WorkbenchIcon name="document" />
                      <code>{location.path}</code>
                      {lines ? (
                        <span className="df-evidence-location-lines">
                          {lines}
                        </span>
                      ) : null}
                      {href ? <WorkbenchIcon name="externalLink" /> : null}
                    </>
                  );
                  return (
                    <li
                      key={`${location.path}:${location.start_line}:${location.end_line}`}
                    >
                      {href ? (
                        <ExternalLink href={href}>{content}</ExternalLink>
                      ) : (
                        <div>{content}</div>
                      )}
                    </li>
                  );
                })}
              </ul>
            ) : null}
          </div>
        </RepositoryEvidenceSection>
      )}
      <footer className="df-repository-finding-footer">
        <div className="df-repository-dates">
          <span>
            <FormattedMessage
              id="defenseFactory.finding.updatedAt"
              defaultMessage="Updated {date}"
              description="The last update time of this finding."
              values={{ date: <DateTime value={finding.updated_at} /> }}
            />
          </span>
        </div>
        {evidence ? (
          <details className="df-evidence-raw">
            <summary className="cursor-pointer">
              <FormattedMessage
                id="codex.security.findings.detail.raw_evidence.label"
                defaultMessage="Raw finding data (JSON)"
                description="Expandable raw saved finding document for diagnostics in Security Cloud. Readable evidence appears above this collapsed section."
              />
            </summary>
            <pre className="mt-3 overflow-x-auto text-xs break-words whitespace-pre-wrap">
              {JSON.stringify(evidence, null, 2)}
            </pre>
          </details>
        ) : null}
      </footer>
    </>
  );
}

export function RepositoryFindingSourceMetadata({
  finding,
  showLocations = true,
}: {
  finding: CombinedFindingDetail;
  showLocations?: boolean;
}) {
  const repositoryHref = savedRepositoryHref(finding.repo_url);
  const repositoryDisplayLabel = repositoryLabel(finding.repo_url);
  const revision = finding.observed_revision;
  const revisionHref =
    repositoryHref && revision
      ? `${repositoryHref}/commit/${encodeURIComponent(revision)}`
      : null;
  return (
    <>
      <div className="df-finding-metadata-row">
        <dt className={workbenchStyles.metadataLabel}>
          <FormattedMessage
            id="codex.security.findings.detail.repository.label"
            defaultMessage="Repository"
            description="Repository whose code was scanned."
          />
        </dt>
        <dd className={`${workbenchStyles.metadataValue} break-words`}>
          {repositoryHref ? (
            <ExternalLink
              href={repositoryHref}
              className={workbenchStyles.link}
            >
              {repositoryDisplayLabel}
            </ExternalLink>
          ) : (
            repositoryDisplayLabel
          )}
        </dd>
      </div>
      <div className="df-finding-metadata-row">
        <dt className={workbenchStyles.metadataLabel}>
          <FormattedMessage
            id="codex.security.findings.detail.revision.label"
            defaultMessage="Observed revision"
            description="Commit revision where the repository scan observed the vulnerability."
          />
        </dt>
        <dd className={`${workbenchStyles.metadataValue} font-mono break-all`}>
          {revisionHref ? (
            <ExternalLink
              href={revisionHref}
              className={workbenchStyles.link}
              title={revision ?? undefined}
            >
              {shortHash(revision ?? "")}
            </ExternalLink>
          ) : revision ? (
            <span title={revision}>{shortHash(revision)}</span>
          ) : (
            "—"
          )}
        </dd>
      </div>
      <FindingMetadataRow
        label={
          <FormattedMessage
            id="defenseFactory.finding.metadata.detected"
            defaultMessage="Detected"
            description="When this finding was created."
          />
        }
      >
        <DateTime value={finding.created_at} />
      </FindingMetadataRow>
      {showLocations && (
        <div className="df-finding-metadata-row">
          <dt className={workbenchStyles.metadataLabel}>
            <FormattedMessage
              id="codex.security.findings.detail.locations.label"
              defaultMessage="Affected locations"
              description="Repository-relative files and lines identified by a Security finding."
            />
          </dt>
          <dd
            className={`${workbenchStyles.metadataValue} flex flex-wrap gap-x-4 gap-y-1`}
          >
            {finding.locations?.length
              ? finding.locations.map((location) => {
                  const path = location.path
                    .split("/")
                    .map(encodeURIComponent)
                    .join("/");
                  const anchor = location.start_line
                    ? `#L${location.start_line}${
                        location.end_line &&
                        location.end_line > location.start_line
                          ? `-L${location.end_line}`
                          : ""
                      }`
                    : "";
                  const href =
                    repositoryHref && revision
                      ? `${repositoryHref}/blob/${encodeURIComponent(
                          revision,
                        )}/${path}${anchor}`
                      : null;
                  return (
                    <div
                      className="font-mono break-all"
                      key={`${location.path}:${location.start_line}:${location.end_line}`}
                    >
                      {href ? (
                        <ExternalLink
                          href={href}
                          className={workbenchStyles.link}
                        >
                          {locationLabel(location)}
                        </ExternalLink>
                      ) : (
                        locationLabel(location)
                      )}
                    </div>
                  );
                })
              : "—"}
          </dd>
        </div>
      )}
    </>
  );
}

function RepositoryFindingSeverity({
  finding,
  children,
}: {
  finding: CombinedFindingDetail;
  children?: ReactNode;
}) {
  return (
    <FindingMetadataRow
      label={
        <FormattedMessage
          id="defenseFactory.finding.metadata.severity"
          defaultMessage="Severity"
          description="The finding's current severity, including any saved triage override."
        />
      }
    >
      {children ?? (
        <FindingSeverityBadge
          severity={finding.criticality}
          density="compact"
        />
      )}
      {finding.criticality_reason && (
        <p className="mt-2 whitespace-pre-wrap break-words text-sm text-secondary">
          {finding.criticality_reason}
        </p>
      )}
    </FindingMetadataRow>
  );
}

function RepositoryFindingTriage({
  finding,
}: {
  finding: CombinedFindingDetail;
}) {
  const cloud = useCloud();
  const cache = useQueryClient();
  const intl = useIntl();
  // Keep the version captured when editing began, even if the detail
  // refreshes in the background. A stale draft must conflict, not overwrite.
  const [notesVersion, setNotesVersion] = useState<number | null>(null);
  const [severityVersion, setSeverityVersion] = useState<number | null>(null);
  const [reloadCount, setReloadCount] = useState(0);
  const scope = [cloud.accountId, cloud.identity?.userId];
  const detailKey = ["finding", ...scope, finding.id];
  const {
    mutateAsync: save,
    error: saveError,
    isPending: saving,
    isSuccess: saved,
    reset: resetSave,
  } = useMutation({
    mutationFn: (body: components["schemas"]["FindingUpdateRequest"]) =>
      securityClient.request({
        operation: "findings_update",
        parameters: { path: { id: finding.id } },
        requestBody: body,
      }),
    onSuccess: async (updated) => {
      cache.setQueryData(detailKey, updated);
      await Promise.all([
        cache.invalidateQueries({ queryKey: ["findings", ...scope] }),
        cache.invalidateQueries({ queryKey: ["scan-findings", ...scope] }),
      ]);
    },
  });
  const {
    mutate: reload,
    error: reloadError,
    isPending: reloading,
    reset: resetReload,
  } = useMutation({
    mutationFn: () =>
      securityClient.request({
        operation: "findings_get",
        parameters: {
          path: { finding_id: finding.id },
          query: { api_version: "v2", view: "report" },
        },
      }),
    onSuccess: (updated) => {
      cache.setQueryData(detailKey, updated);
      setNotesVersion(null);
      setSeverityVersion(null);
      setReloadCount((count) => count + 1);
      resetSave();
    },
  });
  const conflict =
    saveError instanceof DefenseFactoryRequestError && saveError.status === 412;
  const busy = saving || reloading;
  const errorContent = conflict ? (
    <div role="alert" className="flex flex-col gap-3 text-sm">
      <FormattedMessage
        id="codex.security.findings.detail.triage.conflict.message"
        defaultMessage="This finding changed while you were editing. Reload to replace your draft with the latest severity, status, and notes."
        description="Version conflict in the repository finding editor. Reloading discards the unsaved draft and retrieves the current saved values."
      />
      <WorkbenchButton
        type="button"
        color="outlineSurface"
        loading={reloading}
        onClick={() => reload()}
      >
        <FormattedMessage
          id="codex.security.findings.detail.triage.reload.label"
          defaultMessage="Reload finding"
          description="Button shown after a full-repository finding changes during editing in Codex Security. It discards the current draft and loads the latest saved severity, status, and triage notes."
        />
      </WorkbenchButton>
      {reloadError && <RequestState error={reloadError} />}
    </div>
  ) : saveError ? (
    <RequestState error={saveError} />
  ) : null;

  return (
    <>
      <RepositoryFindingSeverity finding={finding}>
        {finding.criticality_editable === true ? (
          <FindingSeverityEditor
            key={`${finding.id}:${reloadCount}`}
            severity={finding.criticality}
            reason={finding.criticality_reason ?? null}
            disabled={busy || conflict || notesVersion !== null}
            showNotesHint={false}
            onOpenChange={(open) => {
              setSeverityVersion(open ? (finding.version ?? 0) : null);
              if (open || conflict) {
                resetSave();
                resetReload();
              }
            }}
            errorContent={errorContent}
            onSave={(criticality, reason) =>
              save({
                criticality,
                criticality_reason: reason,
                version: severityVersion ?? finding.version,
              })
            }
          />
        ) : undefined}
      </RepositoryFindingSeverity>
      <FindingMetadataRow
        label={
          <FormattedMessage
            id="defenseFactory.finding.metadata.status"
            defaultMessage="Status"
            description="The finding triage status, not a linked issue status."
          />
        }
      >
        <FindingStatusEditor
          status={finding.status}
          presentation="menu"
          loading={saving && notesVersion === null && severityVersion === null}
          disabled={
            busy ||
            conflict ||
            notesVersion !== null ||
            severityVersion !== null
          }
          onChange={(status) => {
            resetReload();
            // Unlike commit triage, a status-only edit preserves saved notes.
            void save({ status, version: finding.version }).catch(() => {});
          }}
        />
      </FindingMetadataRow>
      <FindingMetadataRow
        label={
          <FormattedMessage
            id="codex.security.findings.detail.triage.notes.label"
            defaultMessage="Triage notes"
            description="Label for editable notes explaining the assessment or resolution of a full-repository finding in Codex Security Cloud. Notes can be saved without changing the finding's status."
          />
        }
      >
        <FindingTextEditor
          key={`${finding.id}:${reloadCount}`}
          label={intl.formatMessage({
            id: "codex.security.findings.detail.triage.notes.label",
            defaultMessage: "Triage notes",
            description:
              "Label for editable notes explaining the assessment or resolution of a full-repository finding in Codex Security Cloud. Notes can be saved without changing the finding's status.",
          })}
          value={finding.resolution_reason ?? ""}
          disabled={busy || conflict || severityVersion !== null}
          multiline
          onOpenChange={(open) => {
            setNotesVersion(open ? (finding.version ?? 0) : null);
            if (open || conflict) {
              resetSave();
              resetReload();
            }
          }}
          errorContent={errorContent}
          onSave={(notes) =>
            save({
              resolution_reason: notes || null,
              version: notesVersion ?? finding.version,
            })
          }
        >
          <span className="whitespace-pre-wrap break-words">
            {finding.resolution_reason || "—"}
          </span>
        </FindingTextEditor>
        {notesVersion === null && severityVersion === null && errorContent}
        {saved && notesVersion === null && severityVersion === null && (
          <p role="status" className="text-sm text-secondary">
            <FormattedMessage
              id="codex.security.findings.detail.triage.saved.message"
              defaultMessage="Changes saved"
              description="Confirmation after repository finding severity, status, and triage notes are saved in Codex Security Cloud."
            />
          </p>
        )}
      </FindingMetadataRow>
    </>
  );
}
