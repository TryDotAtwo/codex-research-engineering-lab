import { useId } from "react";
import { FormattedMessage, useIntl } from "react-intl";
import { useLocation } from "react-router";

import { useCloud } from "./app-context";
import { useBillingPlanAccess } from "./billing-plan-access";
import { FirstScanHorizon } from "./first-scan-horizon";
import { canSetUpFirstUseReviews } from "./first-use-review-setup";
import { WorkbenchButton, WorkbenchLink } from "./workbench/controls";
import { WorkbenchIcon } from "./workbench/icons";
import "./workspace-welcome.css";

export function WorkspaceWelcome({
  hasScans,
  hasEnabledReviews,
  onDismiss,
}: {
  hasScans: boolean;
  hasEnabledReviews: boolean;
  onDismiss: () => void;
}) {
  const intl = useIntl();
  const titleId = useId();
  const location = useLocation();
  const cloud = useCloud();
  const { canStartScan } = useBillingPlanAccess();
  const offerReviews =
    hasScans && !hasEnabledReviews && canSetUpFirstUseReviews(cloud);

  return (
    <section className="df-workspace-welcome" aria-labelledby={titleId}>
      <div className="df-workspace-welcome-copy">
        <h2 id={titleId}>
          <FormattedMessage
            id="security.firstScan.goal"
            defaultMessage="Find and fix vulnerabilities in your code"
            description="Headline above the Security Cloud first-use actions."
          />
        </h2>
        <p className="mt-1 text-secondary">
          {hasScans ? (
            <FormattedMessage
              id="security.workspaceWelcome.scanDescription"
              defaultMessage="Your team is already scanning repositories. Open a scan to see its progress and results."
              description="Welcome for someone joining a workspace with existing scans."
            />
          ) : (
            <FormattedMessage
              id="security.workspaceWelcome.reviewsDescription"
              defaultMessage="Your team has enabled security reviews on pull requests."
              description="Welcome for a member whose workspace has enabled PR reviews."
            />
          )}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {hasScans && (
            <WorkbenchLink to="/scans" data-pill>
              <FormattedMessage
                id="security.workspaceWelcome.viewScans"
                defaultMessage="View scans"
                description="Open this workspace’s scans from its welcome panel."
              />
            </WorkbenchLink>
          )}
          {offerReviews ? (
            <WorkbenchLink
              to="/repositories?setup=security-review"
              color="outlineSurface"
              data-pill
            >
              <FormattedMessage
                id="security.firstScan.reviews"
                defaultMessage="Set up PR reviews"
                description="Start configuring automatic pull request reviews."
              />
            </WorkbenchLink>
          ) : canStartScan ? (
            <WorkbenchLink
              to="/scans/new"
              state={{ backgroundLocation: location }}
              color={hasScans ? "outlineSurface" : "primary"}
              data-pill
            >
              <FormattedMessage
                id="security.firstScan.repository"
                defaultMessage="Run a repository scan"
                description="Start first-scan setup without executing a scan."
              />
            </WorkbenchLink>
          ) : null}
          {!hasScans && (
            <WorkbenchLink
              to="/repositories"
              color={canStartScan ? "outlineSurface" : "primary"}
              data-pill
            >
              <FormattedMessage
                id="security.workspaceWelcome.viewRepositories"
                defaultMessage="View repositories"
                description="Open the repository catalog from this workspace’s welcome panel."
              />
            </WorkbenchLink>
          )}
        </div>
      </div>
      <div className="df-workspace-welcome-art" aria-hidden="true">
        <FirstScanHorizon />
      </div>
      <WorkbenchButton
        className="df-workspace-welcome-dismiss"
        color="ghostSecondary"
        size="iconCircleSm"
        aria-label={intl.formatMessage({
          id: "security.workspaceWelcome.dismiss",
          defaultMessage: "Dismiss welcome",
          description: "Dismiss the welcome panel on this member’s Overview.",
        })}
        onClick={onDismiss}
      >
        <WorkbenchIcon name="close" />
      </WorkbenchButton>
    </section>
  );
}
