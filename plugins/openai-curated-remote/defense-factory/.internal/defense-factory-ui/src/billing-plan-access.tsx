import { TriangleExclamationErrorWarning } from "@oai/ds/icons/triangle-exclamation-error-warning";
import {
  useSyncExternalStore,
  type ComponentProps,
  type ReactNode,
} from "react";
import { FormattedMessage, useIntl } from "react-intl";
import { Navigate } from "react-router";

import { useCloud } from "./app-context";
import type { DefenseFactoryBootstrap } from "./contract";
import {
  getNativeSidebarNewScanAvailable,
  subscribeToNativeSidebar,
} from "./client";
import { WorkbenchButton, WorkbenchLink } from "./workbench/controls";

export function planAllowsNewScans(
  access: DefenseFactoryBootstrap["billingAccess"],
) {
  return (access ?? "supported") === "supported";
}

export function useBillingPlanAccess() {
  const cloud = useCloud();
  const access = cloud.billingAccess ?? "supported";
  return { access, canStartScan: planAllowsNewScans(access) };
}

export function useNativeSidebarNewScanAvailable() {
  return useSyncExternalStore(
    subscribeToNativeSidebar,
    getNativeSidebarNewScanAvailable,
    () => false,
  );
}

export function NewScanLink({
  hideWhenSidebarAvailable = false,
  ...props
}: ComponentProps<typeof WorkbenchLink> & {
  hideWhenSidebarAvailable?: boolean;
}) {
  const { canStartScan } = useBillingPlanAccess();
  const sidebarAvailable = useNativeSidebarNewScanAvailable();
  if (hideWhenSidebarAvailable && sidebarAvailable && canStartScan) return null;
  return canStartScan ? (
    <WorkbenchLink {...props} />
  ) : (
    <WorkbenchButton
      disabled
      color={props.color}
      size={props.size}
      className={props.className}
    >
      {props.children}
    </WorkbenchButton>
  );
}

export function NewScanAccess({ children }: { children: ReactNode }) {
  const { canStartScan } = useBillingPlanAccess();
  return canStartScan ? children : <Navigate replace to="/repositories" />;
}

export function LegacyPlanDetails({ titleId }: { titleId?: string }) {
  const cloud = useCloud();
  const intl = useIntl();
  const { access } = useBillingPlanAccess();
  const endsAt = Date.parse(cloud.legacyPlanGraceEndsAt ?? "");
  const hasDeadline = Number.isFinite(endsAt);
  const grace = access === "legacy_grace";
  const workspace =
    cloud.workspaceName ||
    intl.formatMessage({
      id: "defenseFactory.billing.legacyPlan.account.fallback",
      defaultMessage: "your account",
      description: "Fallback account name in access notices.",
    });
  const date = hasDeadline
    ? intl.formatDate(endsAt, { month: "long", day: "numeric" })
    : "";
  const deadline = hasDeadline
    ? intl.formatDate(endsAt, {
        year: "numeric",
        month: "long",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
        timeZoneName: "short",
      })
    : "";
  return (
    <div className="space-y-2">
      <h2 id={titleId} className="text-base font-semibold text-primary">
        {grace && hasDeadline ? (
          <FormattedMessage
            id="defenseFactory.billing.legacyPlan.graceTitle"
            defaultMessage="Daybreak access ends {date}"
            description="Date-only heading for temporary legacy-plan access."
            values={{ date }}
          />
        ) : grace ? (
          <FormattedMessage
            id="defenseFactory.billing.legacyPlan.undatedGraceTitle"
            defaultMessage="Temporary Daybreak access"
            description="Fallback heading when a temporary-access response omits its deadline."
          />
        ) : (
          <FormattedMessage
            id="defenseFactory.billing.legacyPlan.unavailableTitle"
            defaultMessage="Your plan doesn’t support Daybreak"
            description="The account lacks the Security Cloud entitlement and grace access."
          />
        )}
      </h2>
      <p className="text-base text-secondary">
        {grace && hasDeadline ? (
          <FormattedMessage
            id="defenseFactory.billing.legacyPlan.graceDescription"
            defaultMessage="Existing continuous monitoring and scan results in {workspace} remain available until {deadline}. New scans aren’t available on this plan."
            description="Accounts without the entitlement retain pre-launch scans and results through the grace deadline."
            values={{ workspace, deadline }}
          />
        ) : grace ? (
          <FormattedMessage
            id="defenseFactory.billing.legacyPlan.undatedGraceDescription"
            defaultMessage="Existing continuous monitoring and scan results remain available during the grace period. New scans aren’t available on this plan."
            description="Fallback explanation when a temporary-access response omits its deadline."
          />
        ) : hasDeadline ? (
          <FormattedMessage
            id="defenseFactory.billing.legacyPlan.expiredDescription"
            defaultMessage="Free access ended on {deadline}. Continuous monitoring and scan results are no longer available on this plan."
            description="Explain expired grace access for an existing account."
            values={{ deadline }}
          />
        ) : (
          <FormattedMessage
            id="defenseFactory.billing.legacyPlan.newDescription"
            defaultMessage="Switch to a supported plan to use Daybreak."
            description="Explain why an account without the entitlement or grace access cannot use Security Cloud."
          />
        )}
      </p>
      {grace && (
        <p className="text-base text-secondary">
          <FormattedMessage
            id="defenseFactory.billing.legacyPlan.contact"
            defaultMessage="A supported plan is required to continue using Daybreak after free access ends."
            description="Accounts without the entitlement need a supported plan rather than credits or a billing opt-in."
          />
        </p>
      )}
    </div>
  );
}

export function LegacyPlanBanner() {
  const { access } = useBillingPlanAccess();
  if (access === "supported") return null;
  return (
    <section
      className="mx-6 mb-4 flex items-start gap-3 rounded-xl bg-token-bg-secondary-surface p-4"
      aria-label="Account plan"
    >
      <TriangleExclamationErrorWarning
        className="mt-0.5 size-5 shrink-0 text-warning"
        aria-hidden="true"
      />
      <LegacyPlanDetails />
    </section>
  );
}
