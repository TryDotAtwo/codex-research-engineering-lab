import type { ReactNode } from "react";
import { FormattedMessage } from "react-intl";
import { ScanSetupAlert } from "./scan-setup-alerts";

import { useCloud } from "./app-context";
import { useScanUsage } from "./billing-opt-in";
import { PersonalCredits } from "./personal-credits";
import { scanCreditsExhausted } from "./security-billing-model";
import { WorkbenchButton as Button } from "./workbench/controls";
import { WorkbenchIcon } from "./workbench/icons";
import {
  useWorkspaceCreditAction,
  WorkspaceCredits,
} from "./workspace-credits";

export function RunningScanCreditNotice() {
  const cloud = useCloud();
  const usage = useScanUsage();
  if (
    !cloud.billingEnabled ||
    usage.isError ||
    !scanCreditsExhausted(usage.data)
  ) {
    return null;
  }
  return (
    <div
      role="status"
      className="rounded-3xl border border-default bg-surface-secondary px-4 py-3 text-sm text-primary shadow-sm"
    >
      {cloud.identity?.workspaceId != null ? (
        cloud.workspaceName ? (
          <FormattedMessage
            id="defenseFactory.scan.running.workspaceCreditsExhausted"
            defaultMessage="This scan will finish. {workspaceName} needs more credits before you can start another."
            description="An active scan continues when its workspace runs out of credits."
            values={{ workspaceName: cloud.workspaceName }}
          />
        ) : (
          <FormattedMessage
            id="defenseFactory.scan.running.unnamedWorkspaceCreditsExhausted"
            defaultMessage="This scan will finish. Your workspace needs more credits before you can start another."
            description="An active scan continues when its unnamed workspace runs out of credits."
          />
        )
      ) : (
        <FormattedMessage
          id="defenseFactory.scan.running.personalCreditsExhausted"
          defaultMessage="This scan will finish. You need more credits before you can start another."
          description="An active scan continues when a personal account runs out of credits."
        />
      )}
    </div>
  );
}

export function ScanFundingError({
  children,
  onRetry,
  retrying,
}: {
  children: ReactNode;
  onRetry: () => void;
  retrying: boolean;
}) {
  const cloud = useCloud();
  const isWorkspace = cloud.identity?.workspaceId != null;
  const { data: action } = useWorkspaceCreditAction(isWorkspace);
  return (
    <ScanSetupAlert
      action={
        <div className="flex flex-wrap items-center gap-3">
          {isWorkspace ? (
            action === "requested" ? (
              <p role="status" className="text-sm text-secondary">
                <FormattedMessage
                  id="defenseFactory.scan.workspaceCreditsRequested"
                  defaultMessage="Request sent to your workspace admin."
                  description="New scan credit notice after a workspace member successfully requests credits."
                />
              </p>
            ) : (
              <WorkspaceCredits primary />
            )
          ) : (
            <PersonalCredits primary />
          )}
          <Button
            color="ghostSecondary"
            size="toolbar"
            disabled={retrying}
            onClick={onRetry}
          >
            <FormattedMessage
              id="defenseFactory.scan.funding.tryAgain"
              defaultMessage="Try again"
              description="Retry starting the scan after resolving its funding error."
            />
          </Button>
        </div>
      }
    >
      {children}
    </ScanSetupAlert>
  );
}

export function ScanCreditNotice() {
  const cloud = useCloud();
  const isWorkspace = cloud.identity?.workspaceId != null;
  const { data: workspaceCreditAction } = useWorkspaceCreditAction(isWorkspace);
  const requestSent = workspaceCreditAction === "requested";

  let title: ReactNode;
  let description: ReactNode;
  let action: ReactNode;
  if (requestSent) {
    title = (
      <FormattedMessage
        id="defenseFactory.scan.workspaceCreditsRequested"
        defaultMessage="Request sent to your workspace admin."
        description="New scan credit notice after a workspace member successfully requests credits."
      />
    );
    description = (
      <FormattedMessage
        id="defenseFactory.scan.workspaceCreditsRequestedDescription"
        defaultMessage="You can run this scan once workspace credits are available."
        description="Explain when a workspace member can continue after requesting credits."
      />
    );
    action = null;
  } else if (!isWorkspace) {
    title = (
      <FormattedMessage
        id="defenseFactory.scan.noPersonalCredits"
        defaultMessage="You have no available credits."
        description="New scan credit notice for a personal account."
      />
    );
    description = (
      <FormattedMessage
        id="defenseFactory.scan.addPersonalCredits"
        defaultMessage="Add credits to run this scan."
        description="Explain how to fund a new repository scan in a personal account."
      />
    );
    action = <PersonalCredits primary />;
  } else {
    if (cloud.workspaceName) {
      title = (
        <FormattedMessage
          id="defenseFactory.scan.workspaceNoCredits"
          defaultMessage="{workspaceName} has no available credits."
          description="New scan credit notice naming the current workspace."
          values={{ workspaceName: cloud.workspaceName }}
        />
      );
    } else {
      title = (
        <FormattedMessage
          id="defenseFactory.scan.noWorkspaceCredits"
          defaultMessage="This workspace has no available credits."
          description="New scan credit notice when the workspace name is unavailable."
        />
      );
    }
    if (workspaceCreditAction === "request") {
      description = (
        <FormattedMessage
          id="defenseFactory.scan.requestWorkspaceCredits"
          defaultMessage="Request credits from your workspace admin to run this scan."
          description="Explain how a workspace member can fund a new repository scan."
        />
      );
    } else {
      description = (
        <FormattedMessage
          id="defenseFactory.scan.addWorkspaceCredits"
          defaultMessage="Add workspace credits to run this scan."
          description="Explain how to fund a new repository scan in a workspace."
        />
      );
    }
    action = <WorkspaceCredits primary />;
  }

  return (
    <div
      role="status"
      className="flex flex-wrap items-center gap-3 rounded-3xl border border-default bg-surface-primary py-4 pl-5 pr-3 text-[14px] leading-5 shadow-sm"
    >
      <WorkbenchIcon name="credits" />
      <div className="min-w-0 flex-1 basis-48">
        <p className="font-medium text-primary">{title}</p>
        <p className="text-secondary">{description}</p>
      </div>
      {action}
    </div>
  );
}
