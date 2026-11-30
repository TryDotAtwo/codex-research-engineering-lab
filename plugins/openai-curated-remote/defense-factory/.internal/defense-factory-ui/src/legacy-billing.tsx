import { ArrowRight } from "@oai/ds/icons/arrow-right";
import { Button } from "@oai/ds/ui/button";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useReducer, type ReactNode } from "react";
import { FormattedMessage, useIntl } from "react-intl";
import { useNavigate } from "react-router";

import { useCloud } from "./app-context";
import { AppLink, ExternalLink } from "./link";
import {
  BillingDocsLink,
  BillingValueProposition,
  useBillingOptIn,
  useScanUsage,
} from "./billing-opt-in";
import {
  billingAccessNeedsRefresh,
  legacyOptInNotice,
  legacyPlanNotice,
} from "./security-billing-model";

export function useLegacyBilling() {
  const cloud = useCloud();
  const queryClient = useQueryClient();
  const usage = useScanUsage();
  const choice = useBillingOptIn();
  const billingStartsAt = usage.data?.billing_starts_at;
  useEffect(() => {
    const bootstrap = queryClient.getQueryState(["bootstrap"]);
    // Usage already refreshes every minute. Recheck access when that refresh
    // crosses rollout; the backend still decides entitlement and grace access.
    if (
      bootstrap &&
      billingAccessNeedsRefresh(billingStartsAt, bootstrap.dataUpdatedAt)
    ) {
      void queryClient.invalidateQueries(
        { queryKey: ["bootstrap"] },
        { cancelRefetch: false },
      );
    }
  }, [queryClient, billingStartsAt, usage.dataUpdatedAt]);
  const [, updateClock] = useReducer((tick: number) => tick + 1, 0);
  const notice =
    cloud.billingEnabled && (cloud.billingAccess ?? "supported") === "supported"
      ? legacyOptInNotice(usage.data, choice.data)
      : null;
  const planNotice = legacyPlanNotice(cloud);
  const countdown = planNotice ?? notice;
  // Wake at the next countdown tick, warning boundary, or notice expiry.
  const nextUpdate =
    countdown && !countdown.expired
      ? Math.min(
          countdown.endsAt -
            (countdown.count - 1) * (countdown.hours ? 3_600_000 : 86_400_000),
          countdown.urgent ? Infinity : countdown.endsAt - 48 * 3_600_000 + 1,
        )
      : (notice?.hidesAt ?? null);
  useEffect(() => {
    if (nextUpdate === null) return;
    const timer = window.setTimeout(
      updateClock,
      Math.max(0, nextUpdate - Date.now()),
    );
    return () => window.clearTimeout(timer);
  }, [nextUpdate]);
  return {
    usage,
    notice,
    planNotice,
    error: usage.error || (notice && choice.error),
    refresh: () => {
      if ((cloud.billingAccess ?? "supported") !== "supported") {
        void queryClient.invalidateQueries({ queryKey: ["bootstrap"] });
        return;
      }
      void usage.refetch({ cancelRefetch: false });
      if (!planNotice && !usage.data?.allowance.eligible) {
        void choice.refetch({ cancelRefetch: false });
      }
    },
  };
}

export function EnablePaidScanning({
  onNavigate,
  showArrow = false,
  expired = true,
}: {
  onNavigate?: () => void;
  showArrow?: boolean;
  expired?: boolean;
}) {
  const navigate = useNavigate();
  return (
    <Button
      color="primary"
      variant="solid"
      size="lg"
      pill
      onClick={() => {
        onNavigate?.();
        navigate("/billing-opt-in");
      }}
    >
      <FormattedMessage
        id="defenseFactory.billing.enablePaidScanning"
        defaultMessage="{expired, select, true {Re-enable scans} other {Keep scans running}}"
        description="Open the Billing opt-in tab to enable paid scanning."
        values={{ expired: String(expired) }}
      />
      {showArrow && <ArrowRight aria-hidden="true" />}
    </Button>
  );
}

function WorkspaceMembersLink({ children }: { children: ReactNode }) {
  const { identity } = useCloud();
  if (!identity?.workspaceId) return <>{children}</>;
  return (
    <ExternalLink
      href={`https://admin.openai.com/workspace/${encodeURIComponent(identity.workspaceId)}/members`}
      className="underline underline-offset-4"
    >
      {children}
    </ExternalLink>
  );
}

export function MemberBillingGuidance({ expired }: { expired: boolean }) {
  if (expired) {
    return (
      <FormattedMessage
        id="defenseFactory.billing.legacy.expired.repositoryGuidance"
        defaultMessage="The free scanning period has ended. Open a repository to turn continuous monitoring back on at regular token rates."
        description="Guidance on the repository list after the free scanning period ends. Users re-enable monitoring individually using each repository's existing controls."
      />
    );
  }
  return (
    <FormattedMessage
      id="defenseFactory.billing.legacy.memberGuidance.membersLink"
      defaultMessage="Ask a workspace owner to keep these scans running. You can find your workspace owners on the <members>Members page</members>."
      description="Guidance before free scanning ends for members without billing permission. The members tag links to the current workspace's Members page so the user can find an owner."
      values={{
        members: (chunks) => <WorkspaceMembersLink>{chunks}</WorkspaceMembersLink>,
      }}
    />
  );
}

export function LegacyBillingDetails({
  notice,
  titleId,
  onNavigate,
}: {
  notice: NonNullable<ReturnType<typeof legacyOptInNotice>>;
  titleId: string;
  onNavigate: () => void;
}) {
  const intl = useIntl();
  const cloud = useCloud();
  const endDate = intl.formatDate(notice.endsAt, {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "America/Los_Angeles",
  });
  const startDate =
    notice.billingStartsAt === null
      ? intl.formatMessage({
          id: "defenseFactory.billingOptIn.unknownStartDate",
          defaultMessage: "the billing start date",
          description:
            "Fallback when the configured billing start date is unavailable.",
        })
      : intl.formatDate(notice.billingStartsAt, {
          month: "long",
          day: "numeric",
          timeZone: "America/Los_Angeles",
        });
  const description = notice.expired ? (
    <FormattedMessage
      id="defenseFactory.billing.legacy.expired.missingConsentExplanation"
      defaultMessage="Your continuous scans set up before {startDate} ran for free until {endDate}. {isWorkspace, select, true {Because your workspace hadn’t opted in to paid scanning, those scans were turned off.} other {Because your account hadn’t opted in to paid scanning, those scans were turned off.}}"
      description="Informational popover after free continuous scanning ends without a billing choice. startDate is the scan setup cutoff; endDate is the free-period deadline. isWorkspace selects workspace-level consent versus personal account consent. Scans may already have been re-enabled since the deadline."
      values={{
        startDate,
        endDate,
        isWorkspace: String(cloud.identity?.workspaceId != null),
      }}
    />
  ) : !notice.optedIn && !notice.canEnablePaidScanning ? (
    <FormattedMessage
      id="defenseFactory.billing.legacy.memberBillingExplanation"
      defaultMessage="Your scans set up before {startDate} run for free until {endDate}. Ask a workspace owner to enable billing to keep scans running after that date. You can find your workspace owners on the <members>Members page</members>. Usage will be billed at regular token rates."
      description="Pre-deadline Security Cloud billing popover for workspace members without billing permission. startDate is the scan setup cutoff as a month and day; endDate is the free-period deadline with a year. The members tag links to the current workspace's Members page so the user can find an owner."
      values={{
        startDate,
        endDate,
        members: (chunks) => <WorkspaceMembersLink>{chunks}</WorkspaceMembersLink>,
      }}
    />
  ) : notice.optedIn ? (
    <FormattedMessage
      id="defenseFactory.billing.legacy.enabledMonitoringDescription"
      defaultMessage="Billing is enabled for your scans set up before {startDate}. After the free period ends on {endDate}, these scans will continue at regular token rates. You can change this setting any time."
      description="Confirmation in the Security Cloud popover before the free period ends for accounts that opted in. startDate is the scan setup cutoff; endDate is the localized deadline."
      values={{ endDate, startDate }}
    />
  ) : (
    <FormattedMessage
      id="defenseFactory.billing.legacy.enableBillingExplanation"
      defaultMessage="Your scans set up before {startDate} run for free until {endDate}. To keep them running after that date, enable billing. You will be billed for your usage at regular token rates. You can change this setting any time."
      description="Pre-deadline Security Cloud billing popover copy for account owners who have not enabled billing. startDate is the configured scan setup cutoff as a month and day; endDate is the free-period deadline with a year."
      values={{
        startDate,
        endDate,
      }}
    />
  );
  return (
    <>
      <h2 id={titleId} className="text-base font-semibold text-primary">
        {notice.optedIn ? (
          <FormattedMessage
            id="defenseFactory.billingOptIn.billingEnabledTitle"
            defaultMessage="Your scans will keep running"
            description="Heading on the Security Cloud billing opt-in page and free-period popover confirming the account has opted in to paid continuation of existing scans."
          />
        ) : notice.expired ? (
          <FormattedMessage
            id="defenseFactory.billing.legacy.endedTitle"
            defaultMessage="Free continuous monitoring has ended"
            description="Expired legacy grace popover title."
          />
        ) : (
          <FormattedMessage
            id="defenseFactory.billingOptIn.enableBillingTitle"
            defaultMessage="Enable billing to keep scans running"
            description="Heading on the Security Cloud billing opt-in page and free-period popover, asking account owners to enable billing to continue existing scans."
          />
        )}
      </h2>
      {!notice.optedIn && (
        <p className="text-base text-secondary">
          <BillingValueProposition />
        </p>
      )}
      <p className="text-base text-secondary">{description}</p>
      {notice.expired && (
        <p className="text-base text-secondary">
          <FormattedMessage
            id="defenseFactory.billing.legacy.expired.reenableGuidance"
            defaultMessage="You can turn scans back on individually on the <repositories>Repositories page</repositories>. These scans will be billed at regular token rates."
            description="Separate action paragraph in the expired free-scanning popover. The repositories tag links to the Repositories page, where authorized editors can re-enable scans individually with paid usage."
            values={{
              repositories: (chunks) => (
                <AppLink
                  to="/repositories"
                  onClick={onNavigate}
                  className="underline underline-offset-4"
                >
                  {chunks}
                </AppLink>
              ),
            }}
          />
        </p>
      )}
      <BillingDocsLink />
      {notice.canEnablePaidScanning && (
        <div>
          <EnablePaidScanning
            expired={notice.expired}
            showArrow
            onNavigate={onNavigate}
          />
        </div>
      )}
    </>
  );
}
