import type { ReactNode } from "react";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";

import { useCloud } from "../app-context";
import { ExternalLink } from "../link";
import { WorkbenchLink } from "./controls";
import { WorkbenchState } from "./layout";
import { WorkbenchIcon } from "./icons";
import type { WorkflowRun } from "./scans-model";

const failureCategories = defineMessages({
  validation_failed: {
    id: "codexSecurity.workbench.scans.failure.summary.settings",
    defaultMessage: "The scan settings could not be accepted.",
    description:
      "Explanation in a failed repository scan alert when the request was rejected, but no specific failure reason is available.",
  },
  preparation_failed: {
    id: "codexSecurity.workbench.scans.failure.summary.preparation",
    defaultMessage: "The scan could not finish preparing to run.",
    description:
      "Explanation in a failed repository scan alert when preparation failed, but no specific failure reason is available.",
  },
  temporal_start_failed: {
    id: "codexSecurity.workbench.scans.failure.summary.start",
    defaultMessage: "The scan could not start.",
    description:
      "Explanation in a failed repository scan alert when execution could not be started. Does not imply a temporary problem.",
  },
  execution_failed: {
    id: "codexSecurity.workbench.scans.failure.summary.execution",
    defaultMessage: "No further error details are available.",
    description:
      "Fallback explanation in a failed repository scan alert when execution failed without a specific public reason. Does not claim to know the cause.",
  },
  output_validation_failed: {
    id: "codexSecurity.workbench.scans.failure.summary.outputValidation",
    defaultMessage: "The scan’s output could not be validated.",
    description:
      "Explanation in a failed repository scan alert when output failed validation. The output cannot be treated as a completed scan result.",
  },
  remote_execution_unknown: {
    id: "codexSecurity.workbench.scans.failure.summary.executionUnknown",
    defaultMessage: "We could not confirm whether the scan stopped.",
    description:
      "Category for a scan whose remote execution outcome is unknown.",
  },
  internal_error: {
    id: "codexSecurity.workbench.scans.failure.summary.internal",
    defaultMessage: "An internal error prevented the scan from finishing.",
    description:
      "Category for a scan that failed because of an internal error.",
  },
});

// Canonical category-only messages from aardvark/models/workflow/failure.py.
// Replace generic backend wording, but retain specific messages from older
// servers without reason codes. Recovery still depends only on public codes.
const genericFailureMessages = new Set([
  "The workflow request failed validation.",
  "The workflow could not be prepared.",
  "The workflow could not be started.",
  "The workflow execution failed.",
  "The workflow output failed validation.",
  "The workflow execution could not be safely confirmed.",
  "The workflow failed because of an internal error.",
]);

type FailureRecovery =
  | "environment"
  | "settings"
  | "retry"
  | "support"
  | "unavailable";

/** Use the public reason code, never infer a diagnosis from exception prose. */
export function scanFailureRecovery(run: WorkflowRun): FailureRecovery {
  const category = "failure_category" in run ? run.failure_category : null;
  if (category === "remote_execution_unknown") return "support";
  const reason = "failure_reason" in run ? run.failure_reason : null;
  switch (reason) {
    case "workflow_not_implemented":
      return "unavailable";
    case "repository_root_mismatch":
    case "repository_revision_mismatch":
    case "repository_index_flags_invalid":
    case "repository_tracked_files_changed":
    case "repository_integrity_check_failed":
    case "setup_backend_disabled":
    case "setup_dependency_resolution_failed":
    case "setup_failed":
      return "environment";
    case "environment_changed":
    case "repository_worktree_dirty":
      return "settings";
  }
  if (category === "validation_failed" || category === "preparation_failed")
    return "settings";
  return "retry";
}

export function ScanOutputValidationWarning() {
  return (
    <div
      role="alert"
      className="flex items-center gap-3 rounded-2xl border border-text-danger/20 bg-text-danger/5 p-4 text-sm leading-5 text-danger"
    >
      <WorkbenchIcon name="info" />
      <div className="min-w-0 space-y-1.5">
        <h2 className="text-sm font-semibold">
          <FormattedMessage
            id="codexSecurity.workbench.scans.detail.outputValidationFailed.title"
            defaultMessage="Scan output failed to validate"
            description="Error heading when scan execution completed but its output failed validation."
          />
        </h2>
        <p>
          <FormattedMessage
            id="codexSecurity.workbench.scans.detail.outputValidationFailed.description"
            defaultMessage="Execution completed, but the output could not be completed or validated."
            description="Explains that a completed execution did not produce a validated scan result without guessing why."
          />
        </p>
      </div>
    </div>
  );
}

export function ScanFindingsUnavailable({
  outputValidationFailed,
  executionUnknown,
  action,
}: {
  outputValidationFailed: boolean;
  executionUnknown: boolean;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-lg border border-token-border-default px-3.5 py-6 text-center">
      <div className="space-y-1">
        <h2 className="text-base font-semibold leading-[26px] text-token-text-primary">
          <FormattedMessage
            id="codexSecurity.workbench.scans.failure.findings.empty.title"
            defaultMessage="No findings"
            description="Heading for unavailable findings from a failed or unvalidated scan, not a successful zero-findings result."
          />
        </h2>
        <p className="text-sm leading-5 text-token-text-secondary">
          {executionUnknown ? (
            <FormattedMessage
              id="codexSecurity.workbench.scans.failure.findings.unconfirmed"
              defaultMessage="Findings are unavailable because the scan’s status could not be confirmed."
              description="Explains unavailable findings without implying that remote execution definitely stopped."
            />
          ) : outputValidationFailed ? (
            <FormattedMessage
              id="codexSecurity.workbench.scans.failure.findings.outputValidation"
              defaultMessage="No findings were published because the scan output could not be validated."
              description="Explains the empty Findings panel after execution completed but output validation failed. Raw outputs are not published findings."
            />
          ) : (
            <FormattedMessage
              id="codexSecurity.workbench.scans.failure.findings.incomplete"
              defaultMessage="There are no findings because the scan failed to finish."
              description="Explains unavailable findings from a failed workflow without implying that the repository has no vulnerabilities."
            />
          )}
        </p>
      </div>
      {action}
    </div>
  );
}

function FailureRecoveryGuidance({ recovery }: { recovery: FailureRecovery }) {
  const values = {
    support: (chunks: ReactNode) => (
      <ExternalLink
        href="https://help.openai.com/en/articles/6614161-how-can-i-contact-support"
        className="underline"
      >
        {chunks}
      </ExternalLink>
    ),
  };
  switch (recovery) {
    case "environment":
      return (
        <FormattedMessage
          id="codexSecurity.workbench.scans.failure.recovery.environmentSupport"
          defaultMessage="Review the environment setup before starting a new scan, or <support>contact support</support> and include this scan’s page link."
          description="Recovery guidance in a failed repository scan alert for an environment setup or source verification problem. The support tag links to support contact instructions. Editors can open environment settings."
          values={values}
        />
      );
    case "settings":
      return (
        <FormattedMessage
          id="codexSecurity.workbench.scans.failure.recovery.settingsSupport"
          defaultMessage="Review the scan settings and environment before starting a new scan, or <support>contact support</support> and include this scan’s page link."
          description="Recovery guidance in a failed repository scan alert for invalid settings, environment changes, or repository changes during execution. The support tag links to support contact instructions. The primary action opens scan setup without launching a scan."
          values={values}
        />
      );
    case "support":
      return (
        <FormattedMessage
          id="codexSecurity.workbench.scans.failure.recovery.unconfirmedSupport"
          defaultMessage="Before starting another scan, <support>contact support</support> and include this scan’s page link."
          description="Recovery guidance for a repository scan whose remote execution state is unknown. The support tag links to support contact instructions. Do not encourage another scan because execution may still be running."
          values={values}
        />
      );
    case "unavailable":
      return (
        <FormattedMessage
          id="codexSecurity.workbench.scans.failure.recovery.unavailableSupport"
          defaultMessage="Starting another scan of this type will not resolve the issue. <support>Contact support</support> and include this scan’s page link."
          description="Recovery guidance in a failed scan alert when the workflow is not implemented. The support tag links to support contact instructions. No retry action is offered because running it again cannot complete a scan."
          values={values}
        />
      );
    case "retry":
      return (
        <FormattedMessage
          id="codexSecurity.workbench.scans.failure.recovery.newScanSupport"
          defaultMessage="You can start a new scan or <support>contact support</support> and include this scan’s page link."
          description="Recovery guidance for a failed repository scan with a runtime, result-validation, internal, or unspecified error. The support tag links to support contact instructions. Suggests a user-initiated new scan without claiming to know the root cause."
          values={values}
        />
      );
  }
}

export function ScanFailureDetails({
  run,
  canEditEnvironment,
  action,
}: {
  run: WorkflowRun;
  canEditEnvironment: boolean;
  action: ReactNode;
}) {
  const intl = useIntl();
  const cloud = useCloud();
  const message = "failure_message" in run ? run.failure_message?.trim() : null;
  const specificMessage =
    message && !genericFailureMessages.has(message) ? message : null;
  const category = "failure_category" in run ? run.failure_category : null;
  const categoryMessage = category ? failureCategories[category] : undefined;
  const recovery = scanFailureRecovery(run);
  const environmentId = "environment_id" in run ? run.environment_id : null;
  const reason = "failure_reason" in run ? run.failure_reason : null;
  const hasSavedOutput = (run.output_ids?.length ?? 0) > 0;
  const showFailureSummary =
    specificMessage ||
    reason ||
    category !== "execution_failed" ||
    !hasSavedOutput;

  return (
    <WorkbenchState
      variant="inline"
      tone="danger"
      title={
        recovery === "support" ? (
          <FormattedMessage
            id="codexSecurity.workbench.scans.failure.title.unconfirmed"
            defaultMessage="Scan status unknown"
            description="Heading in the repository scan alert when the backend cannot confirm whether execution stopped. Do not imply the scan definitely stopped."
          />
        ) : recovery === "unavailable" ? (
          <FormattedMessage
            id="codexSecurity.workbench.scans.failure.title.unavailable"
            defaultMessage="Scan unavailable"
            description="Heading in the repository scan alert when the selected scan type is not implemented."
          />
        ) : (
          <FormattedMessage
            id="codexSecurity.workbench.scans.failure.title.failed"
            defaultMessage="Scan failed"
            description="Heading in a failed repository scan alert. The failure time is available separately in the scan details sidebar."
          />
        )
      }
    >
      {showFailureSummary ? (
        <p className="min-w-0 whitespace-pre-wrap break-words">
          {reason === "required_artifact_missing" ? (
            <FormattedMessage
              id="codexSecurity.workbench.scans.failure.reason.requiredResultsMissing"
              defaultMessage="The scan did not produce all required results."
              description="Specific failure reason on the repository scan details page when the backend reports a missing required output artifact. Do not imply that the scan found no vulnerabilities."
            />
          ) : reason === "workflow_not_implemented" ? (
            <FormattedMessage
              id="codexSecurity.workbench.scans.failure.reason.unavailable"
              defaultMessage="This scan type is not available yet. No security scan was completed."
              description="Explanation in a failed repository scan alert when the backend reports an unimplemented scan workflow. A connection check alone did not perform a security scan."
            />
          ) : reason === "environment_changed" ? (
            <FormattedMessage
              id="codexSecurity.workbench.scans.failure.reason.environmentChanged"
              defaultMessage="The environment settings changed after this scan started."
              description="Explanation in a failed repository scan alert when settings changed after launch. Recovery guidance separately directs the user to review settings before starting a new scan."
            />
          ) : (
            specificMessage ||
            (categoryMessage ? (
              intl.formatMessage(categoryMessage)
            ) : (
              <FormattedMessage
                id="codexSecurity.workbench.scans.failure.summary.unavailable"
                defaultMessage="No further error details are available."
                description="Fallback in a failed repository scan alert when no public failure reason or category is available."
              />
            ))
          )}
        </p>
      ) : null}
      {hasSavedOutput ? (
        <p className="mt-2 min-w-0 break-words">
          <FormattedMessage
            id="codexSecurity.workbench.scans.failure.output.saved"
            defaultMessage="Partial output was saved. It may be incomplete or unvalidated."
            description="Notice in a failed repository scan alert when the run lists saved output IDs. Output may still be loading or unavailable, and individual files may be validated; do not claim the scan completed or all files are unvalidated."
          />
        </p>
      ) : null}
      <p className="mt-2 min-w-0 break-words">
        <FailureRecoveryGuidance recovery={recovery} />
      </p>
      {recovery === "support" || recovery === "unavailable" ? null : (
        <div className="mt-3">
          {recovery === "environment" && environmentId && canEditEnvironment ? (
            <WorkbenchLink
              href={
                new URL(
                  `/settings/cloud-environments/${encodeURIComponent(environmentId)}`,
                  cloud.webOrigin,
                ).href
              }
              color="dangerSolid"
            >
              <FormattedMessage
                id="codexSecurity.workbench.scans.failure.recovery.editEnvironment"
                defaultMessage="Edit environment"
                description="Primary action below the failed repository scan message for an environment setup or source verification problem. Opens the scan's environment settings without launching a scan."
              />
            </WorkbenchLink>
          ) : (
            action
          )}
        </div>
      )}
    </WorkbenchState>
  );
}
