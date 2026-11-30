import { CheckCircleFilled } from "@oai/ds/icons/check-circle-filled";
import { LoadingIndicator } from "@oai/ds/ui/indicator";
import { useId, type ReactNode } from "react";
import { defineMessages, useIntl, type MessageDescriptor } from "react-intl";

import { WorkbenchDaybreakIcon } from "./icons";
import { WorkbenchSkeleton, WorkbenchStatusBadge } from "./layout";
import { ScanId } from "./scan-id";
import {
  WorkbenchScanCommitBadge,
  WorkbenchScanDurationBadge,
  WorkbenchScanInitiatorBadge,
  WorkbenchScanStartedBadge,
  WorkbenchScanStatusBadge,
} from "./scans-metadata";
import {
  getScanCommitHash,
  getScanDisplayStatus,
  getScanStatus,
  hasPendingRepositoryFindings,
  isScanInProgress,
  isPreparingEnvironment,
  type ScanPhase,
  type WorkbenchScan,
} from "./scans-model";
import { scanMessages } from "./scans-messages";
import type { ScanType } from "./scan-types";
import "./scan-progress-card.css";

const progressMessages = defineMessages({
  queuedActivity: {
    id: "codexSecurity.workbench.scans.progressCard.queuedActivity",
    defaultMessage: "Your scan will start automatically.",
    description:
      "Waiting message before any scan progress step has started. Does not estimate a queue duration.",
  },
  preparing: {
    id: "codexSecurity.workbench.scans.progressCard.preparing",
    defaultMessage: "Preparing scan",
    description: "First scan progress step, while its environment is prepared.",
  },
  scanning: {
    id: "codexSecurity.workbench.scans.progressCard.scanning",
    defaultMessage: "Scanning",
    description: "Scan progress step while the security workflow executes.",
  },
  preparingActivity: {
    id: "codexSecurity.workbench.scans.progressCard.preparingActivity",
    defaultMessage: "Preparing the scan environment.",
    description: "Current activity under the active Preparing scan step.",
  },
  scanningActivity: {
    id: "codexSecurity.workbench.scans.progressCard.scanningActivity",
    defaultMessage: "Analyzing code for potential security issues.",
    description: "Current activity under the active Scanning step.",
  },
  validating: {
    id: "codexSecurity.workbench.scans.progressCard.validatingFindings",
    defaultMessage: "Validating findings",
    description:
      "Active scan step that checks whether potential security findings are valid.",
  },
  attackPaths: {
    id: "codexSecurity.workbench.scans.progressCard.analyzingAttackPaths",
    defaultMessage: "Analyzing attack paths",
    description:
      "Active scan step investigating how an attacker could reach a potential vulnerability.",
  },
  fixes: {
    id: "codexSecurity.workbench.scans.progressCard.generatingFixes",
    defaultMessage: "Generating fixes",
    description:
      "Active scan step preparing proposed code fixes for security findings.",
  },
  matching: {
    id: "codexSecurity.workbench.scans.progressCard.matchingFindings",
    defaultMessage: "Matching findings",
    description:
      "Scan step that matches new detections to existing security findings.",
  },
  repositoryMatching: {
    id: "codexSecurity.workbench.scans.progressCard.repositoryMatching",
    defaultMessage:
      "We’re matching detections to existing findings. Results will appear here when they’re ready.",
    description:
      "Explains why there are no reviewable results while a repository scan matches detections to findings.",
  },
  findingsPending: {
    id: "codexSecurity.workbench.scans.progressCard.findingsPending",
    defaultMessage: "Findings pending",
    description:
      "A repository scan finished and is waiting for findings to become available.",
  },
  passed: {
    id: "codexSecurity.workbench.scans.progressCard.optionalStagePassed",
    defaultMessage: "Completed or skipped",
    description:
      "Accessible status and tooltip for an optional security scan stage when a later stage is active.",
  },
  unreported: {
    id: "codexSecurity.workbench.scans.progressCard.activityUnreported",
    defaultMessage: "Activity not reported",
    description:
      "Screen reader description for a scan milestone whose activity could not be verified.",
  },
  source: {
    id: "codexSecurity.workbench.scans.progressCard.source",
    defaultMessage: "Source",
    description:
      "Metadata label for the service executing a cloud security scan.",
  },
});

// These detail routes contain cloud workflow runs and cloud commit scans.
// This identifies their execution service, not the client that initiated them.
export function ScanExecutionSource({
  compact = false,
}: {
  compact?: boolean;
}) {
  return (
    <span className="df-scan-execution-source">
      {!compact ? (
        <span className="df-scan-execution-source-icon" aria-hidden="true">
          <WorkbenchDaybreakIcon />
        </span>
      ) : null}
      <span>Daybreak</span>
    </span>
  );
}

type ScanActivity = { step: MessageDescriptor; detail?: MessageDescriptor };

function scanActivity(
  scan: WorkbenchScan,
  phase?: ScanPhase | null,
): ScanActivity | null {
  // A repository saves its scan output before validation. A commit saves after
  // any validation or fixes, without recording which optional stages ran.
  switch (phase ?? scan.workflow?.status) {
    case "preparation":
    case "preparing":
      return {
        step: progressMessages.preparing,
        detail: progressMessages.preparingActivity,
      };
    case "scan_in_progress":
    case "running":
      return {
        step: progressMessages.scanning,
        detail: progressMessages.scanningActivity,
      };
    case "validating_findings":
      return { step: progressMessages.validating };
    case "analyzing_attack_paths":
      return { step: progressMessages.attackPaths };
    case "generating_fixes":
      return { step: progressMessages.fixes };
    case "deduplication":
      return { step: progressMessages.matching };
    case "saving_results":
      if (scan.commitScan) return null;
  }
  return { step: progressMessages.scanning };
}

/**
 * Render the status step and timer for queued scans or ongoing execution and publication;
 * otherwise return null.
 */
export function ScanProgressCard({
  scan,
}: {
  scan: WorkbenchScan;
}) {
  const intl = useIntl();
  const titleId = useId();
  const status = getScanStatus(scan);
  const displayStatus = getScanDisplayStatus(status, scan.progress, scan.processing);
  const preparingEnvironment = isPreparingEnvironment(scan);
  const queued = displayStatus === "queued" || displayStatus === "created";
  const finished = status === "completed" || status === "finished";
  const findingsPending = hasPendingRepositoryFindings(scan);
  let phase: ScanPhase | null | undefined;
  if (!finished || !scan.processing) {
    phase = scan.progress?.phase;
  } else if (scan.processing.processing_state === "validating") {
    phase = "validating_findings";
  } else if (scan.processing.processing_state === "deduplicating") {
    phase = "deduplication";
  } else {
    phase = null;
  }
  if (!queued && !isScanInProgress(displayStatus)) {
    return null;
  }

  return (
    <section className="df-scan-progress-card" aria-labelledby={titleId}>
      <div className="df-scan-progress-card-heading">
        <h1 id={titleId}>
          {scan.isRepositoryLoading ? (
            <WorkbenchSkeleton className="h-6 w-48" />
          ) : (
            <span>{scan.repositoryName}</span>
          )}
          <span aria-hidden="true">·</span>
          <ScanId id={scan.id} />
        </h1>
        <div
          className="df-scan-progress-card-status puik-root"
          data-active-label={intl.formatMessage(scanMessages.inProgress)}
        >
          {finished ? (
            <WorkbenchScanStatusBadge scan={scan} />
          ) : (
            <WorkbenchStatusBadge
              variant={queued && !preparingEnvironment ? "neutral" : "info"}
            >
              {intl.formatMessage(
                preparingEnvironment
                  ? scanMessages.preparingEnvironment
                  : queued
                    ? scanMessages.queued
                    : scanMessages.inProgress,
              )}
            </WorkbenchStatusBadge>
          )}
        </div>
      </div>
      <dl className="df-scan-progress-card-metadata">
        <ProgressMetadata label={intl.formatMessage(progressMessages.source)}>
          <ScanExecutionSource compact />
        </ProgressMetadata>
        <ProgressMetadata label={intl.formatMessage(scanMessages.initiatedBy)}>
          <WorkbenchScanInitiatorBadge scan={scan} compact />
        </ProgressMetadata>
        <ProgressMetadata
          label={intl.formatMessage(scanMessages.started)}
          className="df-scan-progress-started"
        >
          <span
            className={queued ? "invisible" : undefined}
            aria-hidden={queued || undefined}
          >
            <WorkbenchScanStartedBadge scan={scan} />
          </span>
          {queued ? <span>—</span> : null}
        </ProgressMetadata>
        {getScanCommitHash(scan) ? (
          <ProgressMetadata label={intl.formatMessage(scanMessages.commit)}>
            <WorkbenchScanCommitBadge scan={scan} compact />
          </ProgressMetadata>
        ) : null}
        <ProgressMetadata
          label={intl.formatMessage(scanMessages.duration)}
          className="df-scan-progress-duration"
        >
          {queued ? "—" : <WorkbenchScanDurationBadge scan={scan} />}
        </ProgressMetadata>
      </dl>
      {!findingsPending && (
        <ScanProgressTimeline
          scanType={scan.scanType}
          queued={queued && !preparingEnvironment}
          activity={
            preparingEnvironment
              ? {
                  step: progressMessages.preparing,
                  detail: scanMessages.preparingEnvironmentDescription,
                }
              : queued
                ? undefined
                : finished && !phase
                  ? null
                  : scanActivity(scan, phase)
          }
        />
      )}
      {scan.workflow && phase === "deduplication" && (
        <p
          className="mt-4 text-center text-sm text-token-text-secondary"
          role={findingsPending ? "status" : undefined}
        >
          {intl.formatMessage(
            findingsPending
              ? progressMessages.findingsPending
              : progressMessages.repositoryMatching,
          )}
        </p>
      )}
    </section>
  );
}

function milestoneState(index: number, currentStep: number, queued: boolean) {
  if (index === currentStep) return "active";
  if (queued || (currentStep >= 0 && index > currentStep)) return "pending";
  return currentStep >= 0 || index < 2 ? "complete" : "unreported";
}

function ScanProgressTimeline({
  scanType,
  queued,
  activity,
}: {
  scanType: ScanType;
  queued: boolean;
  activity?: ScanActivity | null;
}) {
  const intl = useIntl();
  const milestones: MessageDescriptor[] = [
    progressMessages.preparing,
    progressMessages.scanning,
    progressMessages.validating,
    ...(scanType === "commit_scan"
      ? [progressMessages.attackPaths, progressMessages.fixes]
      : []),
    progressMessages.matching,
  ];
  const currentStep = activity ? milestones.indexOf(activity.step) : -1;
  return (
    <>
      <ol
        className="df-scan-progress-steps"
        aria-label={intl.formatMessage({
          id: "codexSecurity.workbench.scans.progressCard.steps",
          defaultMessage: "Scan progress",
          description: "Accessible label for the ordered scan progress phases.",
        })}
      >
        {milestones.map((step, index) => {
          const state = milestoneState(index, currentStep, queued);
          const active = state === "active";
          const outcome =
            state === "unreported"
              ? intl.formatMessage(progressMessages.unreported)
              : state === "complete" && index >= 2
                ? intl.formatMessage(progressMessages.passed)
                : undefined;
          const detail =
            queued && index === 0
              ? progressMessages.queuedActivity
              : active && activity?.detail;
          return (
            <li
              key={step.id}
              className="df-scan-progress-step"
              data-state={state}
              aria-current={active ? "step" : undefined}
            >
              <span
                className="df-scan-progress-marker"
                title={outcome}
                aria-hidden="true"
              >
                {state === "complete" ? (
                  <CheckCircleFilled />
                ) : active ? (
                  <LoadingIndicator size={18} />
                ) : (
                  <span className="df-scan-progress-marker-pending" />
                )}
              </span>
              <div className="df-scan-progress-step-copy">
                <span role={active && !detail ? "status" : undefined}>
                  {intl.formatMessage(step)}
                </span>
                {outcome && <span className="sr-only">{outcome}</span>}
                {detail ? (
                  <p role="status">{intl.formatMessage(detail)}</p>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>
      {activity === null && (
        <p
          className="mt-3 text-center text-sm text-token-text-secondary"
          role="status"
        >
          {intl.formatMessage(scanMessages.processingResults)}
        </p>
      )}
    </>
  );
}

function ProgressMetadata({
  label,
  children,
  className,
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}
