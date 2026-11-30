import { useProposedUI } from "../validation-preview/preview-context";
import type { components } from "@oai/aardvark-client/components";
import { DotsHorizontal } from "@oai/ds/icons/dots-horizontal";
import { StopStrokeMd } from "@oai/ds/icons/stop-stroke-md";
import { LoadingIndicator } from "@oai/ds/ui/indicator";
import { Menu } from "@oai/ds/ui/menu";
import { Modal } from "@oai/ds/ui/modal";
import { SegmentedControl } from "@oai/ds/ui/segmented-control";
import { useId, useState, type ReactNode } from "react";
import { FormattedMessage, useIntl } from "react-intl";
import { useLocation, useSearchParams } from "react-router";

import { useCloud } from "../app-context";
import {
  NewScanLink,
  useNativeSidebarNewScanAvailable,
} from "../billing-plan-access";
import { RepositoryScopeLabel } from "../repository-path";
import { ExternalLink } from "../link";
import { RunningScanCreditNotice } from "../scan-credit-notice";
import { getReasoningEffortLabels, modelLabels } from "../scan-model-labels";
import { usePageView } from "../use-page-view";
import { WorkbenchButton as Button, WorkbenchLink } from "./controls";
import {
  WorkbenchLoading,
  WorkbenchSkeleton,
  WorkbenchState,
  WorkbenchStatusBadge,
} from "./layout";
import { canRerunRepositoryScan, RerunScanButton } from "./rerun-scan-modal";
import { ScanResultsPending } from "./scan-results-pending";
import { ScanQueueNotice } from "./scan-queue-notice";
import { ScanExecutionSource, ScanProgressCard } from "./scan-progress-card";
import { ScanProgressCardSkeleton } from "./scan-progress-loading";
import { WorkbenchIcon } from "./icons";
import { ScanDetailBreadcrumbs } from "./scan-detail-navigation";
import { ScanDetailHeader } from "./scan-detail-header";
import {
  ScanFailureDetails,
  ScanFindingsUnavailable,
  ScanOutputValidationWarning,
  scanFailureRecovery,
} from "./scan-failure-details";
import { WorkbenchScanTypeBadge } from "./scan-type-badge";
import {
  WorkbenchScanCommitBadge,
  WorkbenchScanDurationBadge,
  WorkbenchScanInitiatorBadge,
  WorkbenchScanRepositoryBadge,
  WorkbenchScanTokens,
} from "./scans-metadata";
import {
  getScanCommitHash,
  getScanDisplayStatus,
  getScanStatus,
  getScanUsage,
  isScanActive,
  isScanInProgress,
  type ScanProgress,
  type WorkbenchScan,
} from "./scans-model";
import { scanMessages } from "./scans-messages";
import type { ScanType } from "./scan-types";
import { workbenchStyles, workbenchTabProps } from "./styles";

/**
 * Render loading, execution, processing, and result details from the supplied scan and
 * query evidence.
 */
export function ScanDetailPresentation(
  props: {
    outputs?: ReactNode;
    findings?: ReactNode;
    progress?: ScanProgress;
    checkingCompletion?: boolean;
    billingError?: components["schemas"]["BillableActivityUsage"]["billing_error"];
    isCanceling?: boolean;
    onRequestCancel?: () => void;
    cancelConfirmation?: ReactNode;
  } & (
    | { loading: true; scan?: WorkbenchScan; id: string; scanType: ScanType }
    | { loading?: false; scan: WorkbenchScan; id?: never; scanType?: never }
  ),
) {
  const {
    scan: scanInfo,
    loading = false,
    checkingCompletion = false,
    progress,
    outputs,
    findings,
    billingError,
    isCanceling,
    onRequestCancel,
    cancelConfirmation,
  } = props;
  const scan = scanInfo && { ...scanInfo, progress };
  const id = props.loading ? props.id : props.scan.id;
  const scanType = props.loading ? props.scanType : props.scan.scanType;
  const proposed = useProposedUI();
  const sidebarNewScanAvailable = useNativeSidebarNewScanAvailable();
  const [searchParams, setSearchParams] = useSearchParams();
  const intl = useIntl();
  const cloud = useCloud();
  const location = useLocation();
  const panelId = useId();
  const [selectedPanel, setSelectedPanel] = useState<"outputs" | "findings">(
    proposed && searchParams.get("panel") === "outputs"
      ? "outputs"
      : "findings",
  );
  const [hasOpenedOutputs, setHasOpenedOutputs] = useState(
    selectedPanel === "outputs",
  );
  const scanMetadata =
    scan && !loading
      ? {
          repoId: scan.repositoryId,
          scanKind: scan.scanType,
          runId: scan.workflow?.run_id,
          scanId: scan.commitScan?.id,
          scanConfigurationId: scan.commitScan?.scan_configuration_id,
          repoConnectorId:
            scan.workflow?.repo_connector_id ??
            scan.commitScan?.scan_input.repo_connector_id ??
            undefined,
          environmentId:
            scan.workflow?.environment_id ??
            scan.commitScan?.scan_input.environment_id ??
            undefined,
          status: getScanStatus(scan),
          source: scan.scanType,
        }
      : null;
  const outputsLabel = intl.formatMessage({
    id: "codexSecurity.workbench.scans.detail.panels.outputs",
    defaultMessage: "Outputs",
    description:
      "Selector option for generated files and artifact previews on a scan detail page.",
  });
  const findingsLabel = intl.formatMessage({
    id: "codexSecurity.workbench.scans.detail.panels.findings",
    defaultMessage: "Findings",
    description:
      "Selector option for findings associated with a scan on a scan detail page.",
  });
  const scanStatus = scan ? getScanStatus(scan) : undefined;
  const displayStatus = getScanDisplayStatus(
    scanStatus,
    progress,
    scan?.processing,
  );
  const inProgress = isScanInProgress(displayStatus);
  const workflowSteps =
    !loading && scan?.workflow && "rerun_settings" in scan.workflow
      ? scan.workflow.rerun_settings?.steps
      : undefined;
  const commitAnalysis = !loading && scan?.commitScan?.commit_analysis;
  const savedSteps = commitAnalysis ? [commitAnalysis] : workflowSteps;
  const savedModels =
    !loading && scan?.workflow && "models" in scan.workflow
      ? scan.workflow.models ?? []
      : [];
  const effortLabels = getReasoningEffortLabels(intl);
  const models = savedSteps
    ? Array.from(
        new Set(
          savedSteps.flatMap(({ model, reasoning_effort }) => {
            if (
              !model ||
              (commitAnalysis && !Object.hasOwn(modelLabels, model))
            )
              return [];
            const label = modelLabels[model] ?? model;
            return [
              reasoning_effort &&
              (!commitAnalysis || Object.hasOwn(effortLabels, reasoning_effort))
                ? `${label} · ${effortLabels[reasoning_effort] ?? reasoning_effort}`
                : label,
            ];
          }),
        ),
      )
    : savedModels.map((model) => modelLabels[model] ?? model);
  const isFailedRepositoryScan = scanStatus === "failed" && !!scan?.workflow;
  const shouldLoadOutputs = hasOpenedOutputs;
  const outputValidationWarning =
    scan?.workflow &&
    "output_validation_warning" in scan.workflow &&
    scan.workflow.output_validation_warning;
  const findingsUnavailable =
    isFailedRepositoryScan || Boolean(outputValidationWarning);
  const canShowFindings =
    scan &&
    (!scan.workflow ||
      (scanStatus === "completed" && !outputValidationWarning));
  const isCompleted = scanStatus === "completed" || scanStatus === "finished";
  const showScanTypeTitle =
    isCompleted &&
    !outputValidationWarning &&
    !inProgress &&
    (scan?.commitScan ||
      scan?.workflow?.workflow_id === "codex-security.security-scan");
  const isQueued = displayStatus === "queued" || displayStatus === "created";
  const showProgressCard =
    !loading &&
    (checkingCompletion ||
      isQueued ||
      (inProgress && !outputValidationWarning));
  const showProgressFindings =
    showProgressCard && !!scan?.commitScan && !isQueued;
  const ticketLayout = isCompleted || isQueued || showProgressCard;
  const cancelLabel = intl.formatMessage({
    id: "codexSecurity.workbench.scans.detail.cancel.button.label",
    defaultMessage: "Cancel the scan",
    description:
      "Accessible label for the owner action that opens scan cancellation confirmation.",
  });
  usePageView(
    scanMetadata ? { page: "scan_details", ...scanMetadata } : null,
    id,
  );
  usePageView(
    scanMetadata &&
      (showProgressFindings ||
        (!showProgressCard && selectedPanel === "findings")) &&
      !(scan?.workflow && getScanStatus(scan) === "failed")
      ? { page: "scan_findings", ...scanMetadata }
      : null,
    `${id}:${selectedPanel}`,
  );
  const setupSearch = new URLSearchParams();
  if (scan) setupSearch.set("repo_id", scan.repositoryId);
  if (scan?.repositoryUrl) setupSearch.set("repo", scan.repositoryUrl);
  for (const path of scan?.workflow?.scope?.paths ?? []) {
    setupSearch.append("path", path);
  }
  const scanSetupLinkProps = {
    to: { pathname: "/scans/new", search: setupSearch.toString() },
    state: { backgroundLocation: location },
  };
  const canCancel =
    (isQueued || inProgress) &&
    scan?.workflow != null &&
    scan.workflow.is_owner !== false &&
    ["queued", "preparing", "running", "validating_output"].includes(
      scan.workflow.status,
    );

  const failureRecovery =
    isFailedRepositoryScan && scan?.workflow
      ? scanFailureRecovery(scan.workflow)
      : null;
  const scanAction = (
    <>
      <WorkbenchIcon name="play" />
      <FormattedMessage
        id="defenseFactory.navigation.newScan"
        defaultMessage="New Scan"
        description="Button label in Codex Security Cloud that opens the New Scan configuration drawer without starting a scan."
      />
    </>
  );
  const recoveryLabel = (
    <>
      <WorkbenchIcon name="newScan" />
      <FormattedMessage
        id="codexSecurity.workbench.scans.failure.recovery.newScan"
        defaultMessage="New scan"
        description="Primary recovery action in the empty Findings panel. Opens scan setup or the rerun review dialog without starting a scan."
      />
    </>
  );
  const findingsRecoveryAction =
    (!isFailedRepositoryScan && outputValidationWarning) ||
    failureRecovery === "retry" ? (
      scan?.workflow && canRerunRepositoryScan(scan.workflow) ? (
        <RerunScanButton
          key={scan.workflow.run_id}
          workflow={scan.workflow}
          repositoryName={scan.repositoryName}
          canEditEnvironment={scan.canEditEnvironment === true}
          compact
        >
          {recoveryLabel}
        </RerunScanButton>
      ) : (
        <NewScanLink
          {...scanSetupLinkProps}
          size="compact"
          className="rounded-full!"
        >
          {recoveryLabel}
        </NewScanLink>
      )
    ) : null;

  return (
    <div
      className={`df-scan-detail${ticketLayout ? " df-scan-detail--ticket" : ""}`}
      aria-busy={loading || checkingCompletion || undefined}
    >
      {loading || checkingCompletion ? (
        <span role="status" className="sr-only">
          <FormattedMessage
            id="codexSecurity.workbench.scans.detail.loading"
            defaultMessage="Loading scan…"
            description="Loading status while the selected Security scan is retrieved."
          />
        </span>
      ) : null}
      <div className="df-repository-actions">
        <ScanDetailBreadcrumbs scanId={id} />
        <div className="df-scan-actions">
          {canCancel && isQueued ? (
            <Menu>
              <Menu.Trigger>
                <Button
                  color="outlineSurface"
                  size="iconCircleSm"
                  loading={isCanceling}
                  disabled={loading || isCanceling}
                  aria-label={intl.formatMessage({
                    id: "codexSecurity.workbench.scans.detail.actions",
                    defaultMessage: "Scan actions",
                    description:
                      "Accessible label for the queued scan actions menu.",
                  })}
                >
                  <DotsHorizontal aria-hidden className="h-4 w-4" />
                </Button>
              </Menu.Trigger>
              <Menu.Content align="end">
                <Menu.Item onSelect={onRequestCancel}>{cancelLabel}</Menu.Item>
              </Menu.Content>
            </Menu>
          ) : canCancel ? (
            <Button
              color={showProgressCard ? "outlineSurface" : "primary"}
              size={showProgressCard ? "iconCircleSm" : "toolbar"}
              aria-label={cancelLabel}
              loadingStyle="skeleton"
              loading={isCanceling}
              disabled={loading || isCanceling}
              onClick={onRequestCancel}
            >
              <StopStrokeMd aria-hidden className="h-4 w-4 shrink-0" />
              {showProgressCard ? null : cancelLabel}
            </Button>
          ) : !loading &&
            !checkingCompletion &&
            !findingsUnavailable &&
            displayStatus === "finished" &&
            scan?.workflow &&
            canRerunRepositoryScan(scan.workflow) ? (
            <RerunScanButton
              key={scan.workflow.run_id}
              workflow={scan.workflow}
              repositoryName={scan.repositoryName}
              canEditEnvironment={scan.canEditEnvironment === true}
            />
          ) : !loading && isCompleted ? (
            <NewScanLink
              {...scanSetupLinkProps}
              color={findingsUnavailable ? "outlineSurface" : "primary"}
              className="df-scan-rerun"
            >
              <FormattedMessage
                id="defenseFactory.navigation.newScan"
                defaultMessage="New Scan"
                description="Button label in Codex Security Cloud that opens the New Scan configuration drawer without starting a scan."
              />
            </NewScanLink>
          ) : sidebarNewScanAvailable ? null : loading ? (
            <Button disabled>{scanAction}</Button>
          ) : failureRecovery === "support" ||
            failureRecovery === "unavailable" ||
            isQueued ||
            showProgressCard ? null : (
            <NewScanLink
              {...scanSetupLinkProps}
              color={findingsUnavailable ? "outlineSurface" : "primary"}
            >
              {scanAction}
            </NewScanLink>
          )}
        </div>
      </div>
      {loading ? (
        <ScanProgressCardSkeleton
          stepCount={scanType === "commit_scan" ? 6 : 4}
        />
      ) : (
        <div className={showProgressCard ? "contents" : "df-scan-detail-grid"}>
          {checkingCompletion ? (
            <ScanProgressCardSkeleton stepCount={6} />
          ) : showProgressCard && scan ? (
            <ScanProgressCard scan={scan} />
          ) : scan ? (
            <ScanDetailHeader
              scan={scan}
              hideStatus={Boolean(outputValidationWarning)}
              title={
                showScanTypeTitle ? (
                  scanType === "commit_scan" ? (
                    <FormattedMessage
                      id="codexSecurity.workbench.scans.detail.completed.commit.title"
                      defaultMessage="Commit scan"
                      description="Heading above results from a completed commit scan."
                    />
                  ) : (
                    <FormattedMessage
                      id="codexSecurity.workbench.scans.detail.completed.repository.title"
                      defaultMessage="Repository scan"
                      description="Heading above results from a completed whole-repository or selected-path scan."
                    />
                  )
                ) : undefined
              }
            />
          ) : null}
          {showProgressCard ? (
            <RunningScanCreditNotice />
          ) : (
            <aside
              className="df-scan-metadata"
              aria-label={intl.formatMessage({
                id: "codexSecurity.workbench.scans.detail.metadata.label",
                defaultMessage: "Scan details",
                description:
                  "Accessible label for the repository, initiator, revision, scope, model, and usage sidebar.",
              })}
            >
              <dl>
                {outputValidationWarning && scan ? (
                  <ScanMetadata
                    label={intl.formatMessage({
                      id: "codexSecurity.workbench.scans.detail.executionStatus",
                      defaultMessage: "Execution status",
                      description:
                        "Label for the recorded execution status when output validation failed. Completed execution does not mean validated results are available.",
                    })}
                  >
                    <WorkbenchStatusBadge variant="neutral">
                      <FormattedMessage {...scanMessages.completed} />
                    </WorkbenchStatusBadge>
                  </ScanMetadata>
                ) : null}
                <ScanMetadata
                  label={intl.formatMessage(scanMessages.repository)}
                >
                  {scan && !scan.isRepositoryLoading ? (
                    <WorkbenchScanRepositoryBadge scan={scan} />
                  ) : (
                    <ScanSkeleton />
                  )}
                </ScanMetadata>
                <ScanMetadata
                  label={intl.formatMessage(scanMessages.initiatedBy)}
                >
                  {scan ? (
                    <WorkbenchScanInitiatorBadge scan={scan} />
                  ) : (
                    <ScanSkeleton />
                  )}
                </ScanMetadata>
                {scan && getScanCommitHash(scan) ? (
                  <ScanMetadata label={intl.formatMessage(scanMessages.commit)}>
                    <WorkbenchScanCommitBadge scan={scan} />
                  </ScanMetadata>
                ) : null}
                <ScanMetadata
                  label={intl.formatMessage({
                    id: "codexSecurity.workbench.scans.detail.type.label",
                    defaultMessage: "Scope",
                    description:
                      "Metadata label distinguishing a whole-repository scan from a commit scan on scan details.",
                  })}
                >
                  {scanType === "repository_scan" && scan?.workflow ? (
                    <RepositoryScopeLabel
                      paths={scan.workflow.scope?.paths}
                      wholeRepositoryLabel="full"
                    />
                  ) : (
                    <WorkbenchScanTypeBadge scanType={scanType} />
                  )}
                </ScanMetadata>
                {models.length > 0 ? (
                  <ScanMetadata
                    label={intl.formatMessage(
                      {
                        id: "codexSecurity.workbench.scans.detail.models.label",
                        defaultMessage:
                          "{count, plural, one {Model} other {Models}}",
                        description:
                          "Short sidebar label on a scan's details page for the model and reasoning effort saved with that scan. Count is the number of distinct configurations.",
                      },
                      { count: models.length },
                    )}
                  >
                    {intl.formatList(models)}
                  </ScanMetadata>
                ) : null}
                {scan &&
                (scan.environmentLabel || scan.isEnvironmentLoading) ? (
                  <ScanMetadata
                    label={intl.formatMessage({
                      id: "codexSecurity.workbench.scans.detail.environment.label",
                      defaultMessage: "Cloud environment",
                      description:
                        "Metadata label for the authorized cloud environment used by this security scan.",
                    })}
                  >
                    {scan.isEnvironmentLoading ? (
                      <WorkbenchLoading>
                        <WorkbenchSkeleton className="h-5 w-32" />
                      </WorkbenchLoading>
                    ) : (
                      <span className={workbenchStyles.scanValue}>
                        <WorkbenchIcon name="cloud" />
                        {scan.environmentId ? (
                          <ExternalLink
                            href={
                              new URL(
                                `/settings/cloud-environments/${encodeURIComponent(scan.environmentId)}`,
                                cloud.webOrigin,
                              ).href
                            }
                            target="_blank"
                            rel="noopener noreferrer"
                            className="min-w-0 truncate text-inherit underline-offset-2 hover:underline"
                            title={scan.environmentLabel ?? undefined}
                          >
                            {scan.environmentLabel}
                          </ExternalLink>
                        ) : (
                          scan.environmentLabel
                        )}
                      </span>
                    )}
                  </ScanMetadata>
                ) : null}
                {scan ? <ScanUsageMetadata scan={scan} /> : null}
                {ticketLayout && scan ? (
                  <ScanMetadata
                    label={intl.formatMessage({
                      id: "codexSecurity.workbench.scans.detail.source",
                      defaultMessage: "Source",
                      description:
                        "Execution service for the cloud workflow and commit scans shown on this page.",
                    })}
                  >
                    <ScanExecutionSource />
                  </ScanMetadata>
                ) : null}
              </dl>
            </aside>
          )}
          <div
            className={showProgressCard ? "contents" : "df-scan-detail-main"}
          >
            {!showProgressCard && (
              <>
                {!loading && scan && inProgress ? (
                  <div className="df-scan-progress">
                    <div role="status" className="df-scan-progress-label">
                      <span aria-hidden="true" className="shrink-0">
                        <LoadingIndicator size={16} />
                      </span>
                      <ScanProgressMessage scan={scan} />
                    </div>
                    <WorkbenchScanDurationBadge scan={scan} />
                  </div>
                ) : null}

                {scanStatus === "cancel_requested" && (
                  <WorkbenchState variant="inline" loading>
                    <FormattedMessage
                      id="codexSecurity.workbench.scans.detail.cancel.waiting"
                      defaultMessage="Cancellation requested. Waiting for the scan to stop…"
                      description="Shown until the scan service confirms the outcome of cancellation."
                    />
                  </WorkbenchState>
                )}
                {scanStatus === "canceled" && (
                  <WorkbenchState variant="inline">
                    <FormattedMessage
                      id="codexSecurity.workbench.scans.detail.cancel.stopped"
                      defaultMessage="This scan was canceled."
                      description="Confirmation that the repository scan has stopped."
                    />
                  </WorkbenchState>
                )}

                {!loading &&
                  scanStatus === "completed" &&
                  !outputValidationWarning &&
                  new URLSearchParams(location.search).get("onboarding") ===
                    "1" && (
                    <WorkbenchState variant="inline">
                      <p>
                        <FormattedMessage
                          id="security.onboarding.monitoringAfterScanning"
                          defaultMessage="Scan new commits automatically to check future changes to this repository."
                          description="Invitation to set up continuous monitoring after the first repository scan finishes scanning."
                        />
                      </p>
                      <WorkbenchLink
                        color="outlineSurface"
                        to={{
                          pathname: "/scans/new",
                          search: `${setupSearch.toString()}&scan_type=continuous_scan`,
                        }}
                        state={{ backgroundLocation: location }}
                      >
                        <FormattedMessage
                          id="security.onboarding.enableMonitoring"
                          defaultMessage="Set up continuous monitoring"
                          description="Open existing monitoring setup without enabling it automatically"
                        />
                      </WorkbenchLink>
                    </WorkbenchState>
                  )}

                {inProgress ? <RunningScanCreditNotice /> : null}

                {outputValidationWarning ? (
                  <ScanOutputValidationWarning />
                ) : null}

                {scanStatus === "completed" &&
                !outputValidationWarning &&
                billingError === "insufficient_balance" ? (
                  <WorkbenchState variant="inline">
                    <FormattedMessage
                      id="codexSecurity.workbench.scans.detail.insufficientBalance"
                      defaultMessage="Your balance was insufficient to cover usage for this scan. Your results are still available. Add credits before starting another scan."
                      description="Warning when the scan's usage could not be billed because the customer's credit balance was insufficient. Scan results remain available."
                    />
                  </WorkbenchState>
                ) : null}

                {isFailedRepositoryScan && scan?.workflow ? (
                  <ScanFailureDetails
                    key={scan.id}
                    run={scan.workflow}
                    canEditEnvironment={scan.canEditEnvironment === true}
                    action={
                      <NewScanLink
                        {...scanSetupLinkProps}
                        color="dangerSolid"
                        hideWhenSidebarAvailable={failureRecovery === "retry"}
                      >
                        {failureRecovery === "retry" ? (
                          <FormattedMessage
                            id="codexSecurity.workbench.scans.failure.recovery.startNewScan"
                            defaultMessage="Start new scan"
                            description="Button in a failed repository scan alert that opens setup for a new scan of the same repository. Does not resume or immediately launch the failed scan."
                          />
                        ) : (
                          <FormattedMessage
                            id="codexSecurity.workbench.scans.failure.recovery.reviewSettings"
                            defaultMessage="Review scan settings"
                            description="Button in the failed repository scan alert. Opens scan setup for the same repository so the user can review settings before explicitly starting another scan."
                          />
                        )}
                      </NewScanLink>
                    }
                  />
                ) : null}

                <>
                  <div className="-m-1 flex w-fit max-w-full shrink-0 p-1">
                    <SegmentedControl<"outputs" | "findings">
                      {...workbenchTabProps}
                      value={selectedPanel}
                      onChange={(panel) => {
                        setSelectedPanel(panel);
                        if (proposed) {
                          const next = new URLSearchParams(searchParams);
                          next.set("panel", panel);
                          setSearchParams(next, {
                            replace: true,
                            state: location.state,
                          });
                        }
                        if (panel === "outputs") setHasOpenedOutputs(true);
                      }}
                      aria-label={intl.formatMessage({
                        id: "codexSecurity.workbench.scans.detail.panels.selector",
                        defaultMessage: "Scan panels",
                        description:
                          "Accessible name for the Findings and Outputs selector on a scan detail page.",
                      })}
                    >
                      <SegmentedControl.Option
                        value="findings"
                        aria-controls={`${panelId}-findings`}
                      >
                        {findingsLabel}
                      </SegmentedControl.Option>
                      <SegmentedControl.Option
                        value="outputs"
                        aria-controls={`${panelId}-outputs`}
                      >
                        {outputsLabel}
                      </SegmentedControl.Option>
                    </SegmentedControl>
                  </div>

                  <section
                    id={`${panelId}-outputs`}
                    aria-label={outputsLabel}
                    className="df-scan-panel"
                    hidden={selectedPanel !== "outputs"}
                  >
                    {outputValidationWarning &&
                    shouldLoadOutputs &&
                    (scan?.workflow?.output_ids?.length ?? 0) > 0 ? (
                      <WorkbenchState variant="inline">
                        <FormattedMessage
                          id="codexSecurity.workbench.scans.failure.outputs.unvalidated"
                          defaultMessage="Saved outputs may be incomplete or unvalidated. They are not published findings."
                          description="Notice above raw saved outputs after output validation failed. Candidates in those files are not published security findings."
                        />
                      </WorkbenchState>
                    ) : null}
                    {loading && shouldLoadOutputs ? (
                      <ScanPanelSkeleton />
                    ) : isQueued ? (
                      <ScanQueueNotice />
                    ) : shouldLoadOutputs && scan ? (
                      outputs ?? <ScanOutputsPlaceholder scan={scan} />
                    ) : null}
                  </section>
                </>
              </>
            )}
            {(!showProgressCard || showProgressFindings) && (
              <section
                id={`${panelId}-findings`}
                aria-label={findingsLabel}
                className={`df-scan-panel df-scan-findings${showProgressFindings ? " empty:hidden" : ""}`}
                hidden={!showProgressCard && selectedPanel !== "findings"}
              >
                {loading ? (
                  findings ?? <ScanPanelSkeleton />
                ) : isQueued ? (
                  <ScanQueueNotice />
                ) : findingsUnavailable ? (
                  <ScanFindingsUnavailable
                    outputValidationFailed={Boolean(outputValidationWarning)}
                    executionUnknown={failureRecovery === "support"}
                    action={findingsRecoveryAction}
                  />
                ) : showProgressFindings || canShowFindings ? (
                  findings
                ) : inProgress ? (
                  <ScanResultsPending />
                ) : null}
              </section>
            )}
          </div>
        </div>
      )}

      {loading ? null : cancelConfirmation}
    </div>
  );
}

function ScanProgressMessage({ scan }: { scan: WorkbenchScan }) {
  switch (getScanStatus(scan)) {
    case "created":
    case "queued":
      return (
        <FormattedMessage
          id="codexSecurity.workbench.scans.detail.progress.queued.label"
          defaultMessage="Scan is queued..."
          description="Status in the scan progress banner while a scan is waiting to start. Appears alongside a spinner and elapsed duration; plain text with no placeholders."
        />
      );
    case "preparing":
      return (
        <FormattedMessage
          id="codexSecurity.workbench.scans.detail.progress.preparing.label"
          defaultMessage="Preparing scan..."
          description="Status in the scan progress banner while the scan environment is being prepared, before scanning begins. Appears alongside a spinner and elapsed duration; plain text with no placeholders."
        />
      );
    case "running":
    case "in_progress":
      return (
        <FormattedMessage
          id="codexSecurity.workbench.scans.detail.progress.running.label"
          defaultMessage="Scan is currently running..."
          description="Status in the scan progress banner while a scan is running. Visible with empty or populated findings, alongside a spinner and live elapsed duration; plain text with no placeholders."
        />
      );
    case "validating_output":
      return (
        <FormattedMessage
          id="codexSecurity.workbench.scans.detail.progress.validating.label"
          defaultMessage="Validating scan results..."
          description="Status in the scan progress banner while the scan output is being validated after execution. Appears alongside a spinner and elapsed duration; plain text with no placeholders."
        />
      );
    default:
      return null;
  }
}

export function ScanOutputsPlaceholder({ scan }: { scan: WorkbenchScan }) {
  if (
    scan.workflow &&
    isScanActive(scan) &&
    getScanStatus(scan) !== "cancel_requested"
  ) {
    return <ScanResultsPending />;
  }
  return (
    <WorkbenchState>
      <FormattedMessage
        id="codexSecurity.workbench.scans.detail.outputs.empty"
        defaultMessage="No outputs available."
        description="Empty state when a finished scan has no generated files available."
      />
    </WorkbenchState>
  );
}

function ScanUsageMetadata({ scan }: { scan: WorkbenchScan }) {
  const intl = useIntl();
  const usage = getScanUsage(scan);
  const tokensLabel = intl.formatMessage(scanMessages.tokensUsed);
  if (getScanStatus(scan) === "queued" || getScanStatus(scan) === "created") {
    return <ScanMetadata label={tokensLabel}>—</ScanMetadata>;
  }
  if (isScanActive(scan)) {
    return (
      <ScanMetadata label={tokensLabel}>
        <FormattedMessage
          id="codexSecurity.workbench.scans.usage.pending"
          defaultMessage="Available after scan"
          description="Final usage is not available until the scan ends."
        />
      </ScanMetadata>
    );
  }
  if (!usage) return null;

  return (
    <ScanMetadata label={tokensLabel}>
      <WorkbenchScanTokens scan={scan} />
    </ScanMetadata>
  );
}

function ScanMetadata({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

export function ScanCancelConfirmation({
  open,
  canceling,
  failed,
  onOpenChange,
  onConfirm,
}: {
  open: boolean;
  canceling: boolean;
  failed: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
}) {
  return (
    <Modal
      open={open}
      onOpenChange={(nextOpen) => {
        if (!canceling) onOpenChange(nextOpen);
      }}
    >
      <Modal.Content portalClassName="df-modal-portal" maxWidth={440}>
        <Modal.Body>
          <Modal.Title>
            <FormattedMessage
              id="codexSecurity.workbench.scans.detail.cancel.confirmation"
              defaultMessage="Cancel this scan?"
              description="Confirmation title before canceling a running repository security scan."
            />
          </Modal.Title>
          <Modal.Description>
            <FormattedMessage
              id="codexSecurity.workbench.scans.detail.cancel.description"
              defaultMessage="The scan will stop as soon as the current work can be canceled."
              description="Explanation in the scan cancellation confirmation."
            />
          </Modal.Description>
          {failed ? (
            <div className="mt-4">
              <WorkbenchState variant="inline">
                <FormattedMessage
                  id="codexSecurity.workbench.scans.detail.cancel.error"
                  defaultMessage="The cancellation request could not be completed. Try again."
                  description="Sanitized error after a scan cancellation request fails."
                />
              </WorkbenchState>
            </div>
          ) : null}
        </Modal.Body>
        <Modal.Footer>
          <Button
            color="ghostSecondary"
            disabled={canceling}
            onClick={() => onOpenChange(false)}
          >
            <FormattedMessage
              id="codexSecurity.workbench.scans.detail.cancel.dismiss"
              defaultMessage="Keep running"
              description="Dismisses scan cancellation and leaves the scan running."
            />
          </Button>
          <Button
            color="dangerSolid"
            loadingStyle="skeleton"
            loading={canceling}
            disabled={canceling}
            onClick={onConfirm}
          >
            <FormattedMessage
              id="codexSecurity.workbench.scans.detail.cancel.confirm"
              defaultMessage="Cancel scan"
              description="Confirms cancellation of a running repository security scan."
            />
          </Button>
        </Modal.Footer>
      </Modal.Content>
    </Modal>
  );
}

function ScanSkeleton({
  className = "h-4 w-28 rounded-xs",
}: {
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={`inline-block max-w-full bg-secondary-soft align-middle motion-safe:animate-pulse ${className}`}
    />
  );
}

function ScanPanelSkeleton() {
  return (
    <div className="grid gap-4 py-4" aria-hidden="true">
      <ScanSkeleton className="h-8 w-full rounded-xs" />
      {Array.from({ length: 5 }, (_, index) => (
        <ScanSkeleton key={index} className="h-10 w-full rounded-xs" />
      ))}
    </div>
  );
}
