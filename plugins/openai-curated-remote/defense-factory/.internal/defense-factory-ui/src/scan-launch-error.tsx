import { FormattedMessage } from "react-intl";
import { DefenseFactoryRequestError } from "./client";
import { WorkbenchButton } from "./workbench/controls";
import { WorkbenchState } from "./workbench/layout";
import { ScanSetupAlertPortal } from "./scan-setup-alerts";

export function ScanLaunchErrorNotice({
  error,
  canEditEnvironment,
  onRetry,
  retrying,
}: {
  error: unknown;
  canEditEnvironment: boolean;
  onRetry: () => void;
  retrying: boolean;
}) {
  return (
    <ScanSetupAlertPortal>
      <WorkbenchState
        variant="inline"
        tone="danger"
        action={
          canRetryScanLaunch(error) ? (
            <WorkbenchButton
              color="outlineSurface"
              loading={retrying}
              disabled={retrying}
              onClick={onRetry}
            >
              <FormattedMessage
                id="codexSecurity.workbench.scans.launch.retry"
                defaultMessage="Retry"
                description="Button in the New Scan error notice that retries a temporary launch failure with the same scan request."
              />
            </WorkbenchButton>
          ) : undefined
        }
      >
        <ScanLaunchErrorMessage
          error={error}
          canEditEnvironment={canEditEnvironment}
        />
      </WorkbenchState>
    </ScanSetupAlertPortal>
  );
}

export function canRetryScanLaunch(error: unknown): boolean {
  if (!(error instanceof DefenseFactoryRequestError)) return true;
  if (
    error.code === "github_auth_required" ||
    error.code === "no_github_connection"
  )
    return false;
  // Repeating an invalid or unauthorized request cannot fix its cause.
  // Transient failures and unknown outcomes can reuse the same launch key.
  return (
    error.status == null ||
    error.status === 408 ||
    error.status === 429 ||
    (error.status >= 500 && error.status < 600)
  );
}

export function ScanLaunchErrorMessage({
  error,
  canEditEnvironment,
}: {
  error: unknown;
  canEditEnvironment: boolean;
}) {
  if (error instanceof DefenseFactoryRequestError) {
    switch (error.code) {
      case "insufficient_scan_balance":
        return (
          error.fundingMessage || (
            <FormattedMessage
              id="codexSecurity.workbench.scans.launch.insufficientBalance"
              defaultMessage="Insufficient balance to start this scan. Add credits and try again."
              description="Inline error on the repository scan setup page when the customer's available scan funding is insufficient. Credits are the customer's paid scan balance."
            />
          )
        );
      case "scan_funds_held":
        return (
          error.fundingMessage || (
            <FormattedMessage
              id="codexSecurity.workbench.scans.launch.fundsHeld"
              defaultMessage="Funds are held for other scans. Try again when those scans finish, or add credits."
              description="Inline error on the repository scan setup page when other running scans have reserved the customer's available funds. The user can wait or add credits."
            />
          )
        );
    }
    switch (error.scanLaunchFailure) {
      case "unsupported_environment":
        if (!canEditEnvironment)
          return (
            <FormattedMessage
              id="codexSecurity.workbench.scans.launch.chooseSupportedEnvironment"
              defaultMessage="This environment uses settings that repository scans do not support. Choose another environment, then try again."
              description="Inline launch error when the selected environment has unsupported settings and the user cannot edit it."
            />
          );
        return (
          <FormattedMessage
            id="codexSecurity.workbench.scans.launch.unsupportedEnvironment"
            defaultMessage="This environment uses settings that repository scans do not support. Edit the environment or choose another, then try again."
            description="Inline error on the New Scan page when the selected Cloud environment has unsupported settings. Directs the user to the environment controls without exposing saved settings."
          />
        );
      case "target_unavailable":
        return (
          <FormattedMessage
            id="codexSecurity.workbench.scans.launch.targetUnavailable"
            defaultMessage="The selected repository and environment could not be used for this scan. Check your selection and access, then try again."
            description="Inline New Scan error for an unavailable launch target. Does not distinguish missing resources from permission or repository/environment mismatch failures."
          />
        );
      case "repository_unavailable":
        return (
          <FormattedMessage
            id="codexSecurity.workbench.scans.launch.repositoryUnavailable"
            defaultMessage="The repository or its default branch could not be accessed. Check your GitHub connection and repository access, then try again."
            description="Inline New Scan error when the backend cannot resolve the selected repository and default branch through GitHub."
          />
        );
      case "model_access_unavailable":
        return (
          <FormattedMessage
            id="codexSecurity.workbench.scans.launch.modelAccessUnavailable"
            defaultMessage="Access to the selected model could not be checked. Try again in a moment."
            description="Inline New Scan error when model eligibility lookup is unavailable. This is not a confirmed model-access denial or invalid selection."
          />
        );
    }
    if (
      error.code === "github_auth_required" ||
      error.code === "no_github_connection"
    )
      return (
        <FormattedMessage
          id="codexSecurity.workbench.scans.launch.githubAuthorization"
          defaultMessage="Your GitHub connection needs authorization. Reconnect GitHub, then try again."
          description="Inline New Scan error when scan setup requires a new or renewed GitHub connection."
        />
      );
    switch (error.status) {
      case 400:
      case 422:
        return (
          <FormattedMessage
            id="codexSecurity.workbench.scans.launch.invalidSettings"
            defaultMessage="The scan settings were rejected. Check the repository, environment, model, and reasoning effort, then try again."
            description="Inline New Scan fallback for a rejected request when no more specific safe error is available. Does not display raw validation data."
          />
        );
      case 401:
        return (
          <FormattedMessage
            id="codexSecurity.workbench.scans.launch.signInRequired"
            defaultMessage="Sign in again to start this scan, then retry."
            description="Inline New Scan error when the scan request is unauthenticated."
          />
        );
      case 403:
        return (
          <FormattedMessage
            id="codexSecurity.workbench.scans.launch.accessDenied"
            defaultMessage="You do not have permission to start this scan. Check your workspace and repository access, or ask an admin."
            description="Inline New Scan error for a forbidden request. Does not identify private resources or disclose access-policy details."
          />
        );
      case 404:
        return (
          <FormattedMessage
            id="codexSecurity.workbench.scans.launch.resourceUnavailable"
            defaultMessage="The repository or environment could not be accessed. Check your selection and access, then try again."
            description="Inline New Scan error for a not-found response. Does not claim that a private repository or environment exists."
          />
        );
      case 409:
        return (
          <FormattedMessage
            id="codexSecurity.workbench.scans.launch.conflict"
            defaultMessage="This scan request conflicts with an earlier attempt. Check the Scans page before starting another scan."
            description="Inline New Scan error for a conflicting launch attempt. Directs the user to check existing scans before submitting another."
          />
        );
      case 429:
        return (
          <FormattedMessage
            id="codexSecurity.workbench.scans.launch.rateLimited"
            defaultMessage="Too many requests. Wait a moment, then try again."
            description="Inline New Scan error when scan setup or launch is rate limited."
          />
        );
    }
    if (error.status != null && error.status >= 500 && error.status < 600)
      return (
        <FormattedMessage
          id="codexSecurity.workbench.scans.launch.serverError"
          defaultMessage="Daybreak encountered a server error. Try again in a moment. If this keeps happening, contact support."
          description="Inline New Scan error for a server-side failure during setup or launch, without showing internal exception details."
        />
      );
  }
  return (
    <FormattedMessage
      id="codexSecurity.workbench.scans.launch.unknownError"
      defaultMessage="We could not confirm whether the scan started. Try again. If this keeps happening, contact support."
      description="Inline New Scan fallback when the request outcome is unknown, including connection failures. Retrying preserves the launch key to avoid duplicate scans."
    />
  );
}
