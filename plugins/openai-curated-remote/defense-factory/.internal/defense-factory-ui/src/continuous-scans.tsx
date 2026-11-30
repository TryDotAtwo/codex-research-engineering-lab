import { useQuery } from "@tanstack/react-query";
import { FormattedMessage } from "react-intl";
import { useSearchParams } from "react-router";

import { useCloud } from "./app-context";
import { securityClient } from "./client";
import { scanQueryIdentityKey } from "./scan-list-queries";
import { repositoryLabel } from "./ui";
import { useScanProgress } from "./use-scan-progress";
import { useScanStatuses } from "./use-scan-statuses";
import { scanStatusKey, type ScanStatusReference } from "./scan-status-queries";
import { ScanDetailPresentation } from "./workbench/scan-detail-presentation";
import { ScanDetailState } from "./workbench/scan-detail-navigation";
import { ScanFindings } from "./workbench/scan-findings";
import { WorkbenchState } from "./workbench/layout";
import {
  getScanStatus,
  type CommitScanRun,
  type WorkbenchScan,
} from "./workbench/scans-model";

const activeStatuses = new Set(["created", "in_progress"]);

function normalizedRepositoryUrl(repositoryUrl?: string | null) {
  return repositoryUrl?.replace(/\.git$/, "");
}

function CommitScanReport({ run }: { run: CommitScanRun }) {
  const analysis = run.commit_analysis;
  if (!analysis) {
    return (
      <WorkbenchState variant="inline">
        <FormattedMessage
          id="codexSecurity.workbench.scans.commitReport.unavailable"
          defaultMessage="The detailed analysis is unavailable for this run."
          description="Shown in Outputs when a completed commit scan has no matching discovery result."
        />
      </WorkbenchState>
    );
  }

  return (
    <article className="border-token-border-light space-y-4 rounded-xl border p-5">
      <h3 className="text-token-text-primary text-lg font-semibold">
        <FormattedMessage
          id="codexSecurity.workbench.scans.commitReport.title"
          defaultMessage="Commit scan report"
          description="Heading above the saved discovery summary for a single commit."
        />
      </h3>
      <div>
        {analysis.commit_subject && (
          <p className="font-medium">{analysis.commit_subject}</p>
        )}
        <code className="text-token-text-secondary break-all text-xs">
          {run.scan_input.commit_hash}
        </code>
      </div>
      <p className="whitespace-pre-wrap break-words">
        {analysis.summary || (
          <FormattedMessage
            id="codexSecurity.workbench.scans.commitReport.noSummary"
            defaultMessage="No written summary was recorded for this scan."
            description="Fallback when discovery saved commit metadata without a summary."
          />
        )}
      </p>
      {analysis.changed_files?.length ? (
        <section>
          <h4 className="mb-2 font-semibold">
            <FormattedMessage
              id="codexSecurity.workbench.scans.commitReport.files"
              defaultMessage="Recorded changed files"
              description="The worker may retain only a subset of the paths changed by a commit."
            />
          </h4>
          <ul className="text-token-text-secondary list-inside list-disc space-y-1">
            {analysis.changed_files.map((path) => (
              <li key={path}>
                <code className="break-all text-xs">{path}</code>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </article>
  );
}

/**
 * Resolve a commit scan from its configuration or repository context and coordinate
 * progress, publication, and findings.
 */
export function ContinuousScanDetail({
  configurationId,
  repositoryId,
  scanId,
}: {
  configurationId?: string | null;
  repositoryId?: string | null;
  scanId: string;
}) {
  const cloud = useCloud();
  const identityKey = scanQueryIdentityKey(cloud);
  const [search] = useSearchParams();
  const includeDeleted = search.get("include_deleted") === "true";
  const repoIdFromSearch = search.get("repo_id");
  const repoUrlFromSearch = search.get("repo");
  const scopeHintsAreValid = Boolean(
    (!search.has("repo_id") || repoIdFromSearch?.trim()) &&
    (!search.has("repo") || repoUrlFromSearch?.trim()) &&
    (!repositoryId || !repoIdFromSearch || repositoryId === repoIdFromSearch),
  );
  const configuration = useQuery({
    queryKey: [
      "continuous-scan-configuration",
      ...identityKey,
      configurationId,
      includeDeleted,
    ],
    queryFn: () =>
      securityClient.request({
        operation: "monitoring_get",
        parameters: {
          path: { id: configurationId ?? "" },
          query: { include_deleted: includeDeleted },
        },
      }),
    enabled: Boolean(configurationId),
    refetchOnMount: "always",
    staleTime: 0,
  });
  const authorizedConfiguration =
    configuration.isFetchedAfterMount && !configuration.error
      ? configuration.data
      : undefined;
  const configurationMatchesRoute = Boolean(
    scopeHintsAreValid &&
    configurationId &&
    authorizedConfiguration &&
    (authorizedConfiguration.id === configurationId ||
      authorizedConfiguration.hid === configurationId) &&
    authorizedConfiguration.scan_type === "continuous_scan" &&
    (includeDeleted || !authorizedConfiguration.soft_deleted_at) &&
    (!repositoryId ||
      authorizedConfiguration.scan_input.repo_id === repositoryId) &&
    (!repoIdFromSearch ||
      authorizedConfiguration.scan_input.repo_id === repoIdFromSearch) &&
    (!repoUrlFromSearch ||
      normalizedRepositoryUrl(authorizedConfiguration.scan_input.repo_url) ===
        normalizedRepositoryUrl(repoUrlFromSearch)),
  );
  const run = useQuery({
    queryKey: [
      "continuous-scan",
      ...identityKey,
      configurationId,
      scanId,
      includeDeleted,
    ],
    queryFn: () =>
      securityClient.request({
        operation: "monitoring_scan_get",
        parameters: {
          path: {
            id: configurationId ?? "",
            scan_id: scanId,
          },
          query: { include_deleted: includeDeleted },
        },
      }),
    // This endpoint also authorizes the configuration and checks scan membership.
    // Use the route ID so its request can run alongside monitoring_get.
    enabled: Boolean(configurationId) && scopeHintsAreValid,
    refetchOnMount: "always",
    staleTime: 0,
    refetchInterval: (query) =>
      query.state.data && activeStatuses.has(query.state.data.status)
        ? 4_000
        : false,
  });
  const authorizedRun =
    run.isFetchedAfterMount && !run.error ? run.data : undefined;
  const runMatchesConfiguration = Boolean(
    authorizedConfiguration &&
    authorizedRun &&
    authorizedRun.id === scanId &&
    (authorizedRun.scan_configuration_id === authorizedConfiguration.id ||
      authorizedRun.scan_configuration_id === authorizedConfiguration.hid) &&
    authorizedRun.scan_input.repo_id ===
      authorizedConfiguration.scan_input.repo_id &&
    normalizedRepositoryUrl(authorizedRun.scan_input.repo_url) ===
      normalizedRepositoryUrl(authorizedConfiguration.scan_input.repo_url) &&
    (authorizedRun.scan_input.repo_connector_id ?? null) ===
      (authorizedConfiguration.scan_input.repo_connector_id ?? null) &&
    (!repositoryId || authorizedRun.scan_input.repo_id === repositoryId),
  );
  const statusReference: ScanStatusReference | undefined =
    configurationMatchesRoute && runMatchesConfiguration && authorizedRun
      ? {
          kind: "commit",
          scan_id: scanId,
          configuration_id: authorizedRun.scan_configuration_id,
        }
      : undefined;
  const processingStatuses = useScanStatuses(
    statusReference && authorizedRun
      ? [
          {
            reference: statusReference,
            startedAt: authorizedRun.started_at,
            status: authorizedRun.status,
          },
        ]
      : [],
  );
  const processing = statusReference
    ? processingStatuses.byReference.get(scanStatusKey(statusReference))
    : undefined;
  const { progress, checkingCompletion } = useScanProgress(
    {
      operation: "monitoring_scan_progress",
      parameters: {
        path: { id: configurationId ?? "", scan_id: scanId },
        query: { include_deleted: includeDeleted },
      },
    },
    configurationMatchesRoute && runMatchesConfiguration
      ? authorizedRun
      : undefined,
    processing,
  );
  const environments = useQuery({
    queryKey: ["scan-environments", ...identityKey],
    queryFn: () => securityClient.request({ operation: "environments_list" }),
    enabled: scopeHintsAreValid && Boolean(run.data?.scan_input.environment_id),
    refetchOnMount: "always",
    staleTime: 0,
  });

  const detailBasePath = repositoryId
    ? `/repositories/${encodeURIComponent(repositoryId)}/findings`
    : "/findings";
  // History and detail caches do not establish current access. Keep the
  // skeleton until both the configuration and scan requests succeed.
  const loading = (
    <ScanDetailPresentation
      loading
      id={scanId}
      scanType="commit_scan"
      findings={
        <ScanFindings
          scanAuthorized={false}
          detailBasePath={detailBasePath}
          repositoryFilter={run.data?.scan_input.repo_url}
          scanId={scanId}
          scanStatus={run.data?.status}
          source="commit_scan"
        />
      }
    />
  );
  if (!configurationId || !scopeHintsAreValid) return <ScanDetailState />;
  if (configuration.isPending || !configuration.isFetchedAfterMount) {
    return loading;
  }
  if (configuration.error) {
    return (
      <ScanDetailState
        error={configuration.error}
        retrying={configuration.isFetching}
        retry={() => configuration.refetch()}
      />
    );
  }
  if (!configurationMatchesRoute) return <ScanDetailState />;
  if (run.isPending || !run.isFetchedAfterMount) {
    return loading;
  }
  if (run.error) {
    return (
      <ScanDetailState
        error={run.error}
        retrying={run.isFetching}
        retry={() => run.refetch()}
      />
    );
  }
  if (!authorizedRun || !runMatchesConfiguration) {
    return <ScanDetailState />;
  }

  const repositoryUrl = authorizedRun.scan_input.repo_url;
  const scan: WorkbenchScan = {
    id: authorizedRun.id,
    commitScan: authorizedRun,
    processing,
    scanType: "commit_scan",
    repositoryId: authorizedRun.scan_input.repo_id,
    repositoryName:
      repositoryLabel(repositoryUrl) || authorizedRun.scan_input.repo_id,
    repositoryUrl,
    environmentId: authorizedRun.scan_input.environment_id,
    isEnvironmentLoading:
      Boolean(authorizedRun.scan_input.environment_id) &&
      !environments.isFetchedAfterMount &&
      !environments.error,
    environmentLabel:
      environments.isFetchedAfterMount && !environments.error
        ? environments.data?.find(
            (environment) =>
              environment.id === authorizedRun.scan_input.environment_id,
          )?.label
        : undefined,
  };

  return (
    <ScanDetailPresentation
      scan={scan}
      outputs={
        authorizedRun.commit_report_enabled === true &&
        getScanStatus(scan) === "finished" ? (
          <CommitScanReport run={authorizedRun} />
        ) : undefined
      }
      checkingCompletion={
        checkingCompletion && processing?.processing_state !== "complete"
      }
      progress={progress}
      findings={
        <ScanFindings
          detailBasePath={detailBasePath}
          repositoryId={authorizedRun.scan_input.repo_id}
          repositoryUrl={repositoryUrl}
          repositoryFilter={repositoryUrl}
          scanId={authorizedRun.id}
          scanStatus={getScanStatus(scan)}
          commitAnalysis={authorizedRun.commit_analysis}
          enabled={
            !checkingCompletion || processing?.processing_state === "complete"
          }
          progress={progress}
          processing={processing}
          source="commit_scan"
        />
      }
      isCanceling={false}
      onRequestCancel={() => undefined}
    />
  );
}
