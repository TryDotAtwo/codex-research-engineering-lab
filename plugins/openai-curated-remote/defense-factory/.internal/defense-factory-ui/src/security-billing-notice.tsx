import { Info } from "@oai/ds/icons/info";
import { TriangleExclamationErrorWarning } from "@oai/ds/icons/triangle-exclamation-error-warning";
import { Button } from "@oai/ds/ui/button";
import { Popover } from "@oai/ds/ui/popover";
import { useId, useState } from "react";
import { FormattedMessage, useIntl } from "react-intl";

import { useCloud } from "./app-context";
import { LegacyPlanDetails } from "./billing-plan-access";
import { LegacyBillingDetails, useLegacyBilling } from "./legacy-billing";
import { freeCreditNotice } from "./security-billing-model";

export function SecurityBillingNotice({
  hideFreeCredits = false,
}: {
  hideFreeCredits?: boolean;
}) {
  const cloud = useCloud();
  const intl = useIntl();
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const {
    usage,
    notice: optInNotice,
    planNotice,
    error,
    refresh,
  } = useLegacyBilling();
  const legacy = planNotice ?? optInNotice;
  const notice = freeCreditNotice(usage.data);
  const warning =
    (planNotice != null || (!optInNotice?.optedIn && !optInNotice?.expired)) &&
    (legacy?.urgent || legacy?.expired);
  const color = planNotice?.expired
    ? "danger"
    : warning
      ? "warning"
      : "secondary";
  if ((!cloud.billingEnabled && !planNotice) || (!notice && !legacy))
    return null;
  if (hideFreeCredits && !legacy) return null;

  const formatAmount = (amount: number) =>
    intl.formatNumber(amount, {
      style: "currency",
      currency: "USD",
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    });
  const remaining = notice ? formatAmount(notice.remaining) : null;
  const workspace =
    cloud.workspaceName ||
    intl.formatMessage({
      id: "defenseFactory.billing.freeCredits.workspace.fallback",
      defaultMessage: "your workspace",
      description:
        "Fallback workspace name in the Security free-credit popover when the host cannot provide its display name.",
    });
  const isWorkspace = cloud.identity?.workspaceId != null;

  return (
    <Popover
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen);
        if (nextOpen) refresh();
      }}
    >
      <Popover.Trigger>
        <Button
          color={color}
          variant="outline"
          size="lg"
          pill
          className="h-[34px] shrink-0 rounded-full! [font-size:14px]! [padding-inline:calc(var(--button-gutter)*var(--control-gutter-pill-scaling))]! whitespace-nowrap bg-token-bg-secondary-surface font-normal text-[color:var(--button-text-color)]!"
        >
          {warning ? (
            <TriangleExclamationErrorWarning aria-hidden="true" />
          ) : (
            <Info aria-hidden="true" />
          )}
          {/* Optically center the font's glyphs with the icon. */}
          <span className="translate-y-[0.5px]">
            {legacy?.expired ? (
              <FormattedMessage
                id="defenseFactory.billing.legacy.expiredChip"
                defaultMessage="Free period ended"
                description="Legacy free scanning has expired."
              />
            ) : legacy?.hours ? (
              <FormattedMessage
                id="defenseFactory.billing.legacy.hours"
                defaultMessage="{count, plural, one {# hour left} other {# hours left}}"
                description="Hours remaining in legacy free scanning."
                values={{ count: legacy.count }}
              />
            ) : legacy ? (
              <FormattedMessage
                id="defenseFactory.billing.legacy.days"
                defaultMessage="{count, plural, one {# day left} other {# days left}}"
                description="Days remaining in legacy free scanning."
                values={{ count: legacy.count }}
              />
            ) : (
              <FormattedMessage
                id="defenseFactory.billing.freeCredits.pill.label"
                defaultMessage="{remaining} free credits"
                description="Header button opening the Security free-credit popover. Remaining is a localized USD amount. Keep the label short."
                values={{ remaining }}
              />
            )}
          </span>
        </Button>
      </Popover.Trigger>
      <Popover.Content
        align="end"
        minWidth="auto"
        width={440}
        className="max-w-[calc(100vw-32px)]"
      >
        <section aria-labelledby={titleId} className="flex flex-col gap-4 p-5">
          {planNotice ? (
            <LegacyPlanDetails titleId={titleId} />
          ) : optInNotice ? (
            <LegacyBillingDetails
              notice={optInNotice}
              titleId={titleId}
              onNavigate={() => setOpen(false)}
            />
          ) : notice ? (
            <>
              <h2 id={titleId} className="text-base font-semibold text-primary">
                <FormattedMessage
                  id="defenseFactory.billing.freeCredits.popover.title"
                  defaultMessage="{remaining} of {total} in free credits remaining"
                  description="Title of the Security credit popover. Remaining and total are localized USD values for the account's free scanning allowance."
                  values={{ remaining, total: formatAmount(notice.total) }}
                />
              </h2>
              <p className="text-base text-secondary">
                {isWorkspace ? (
                  <FormattedMessage
                    id="defenseFactory.billing.freeCredits.popover.workspaceDescription"
                    defaultMessage="Shared by everyone in {workspace} for repository scans and continuous monitoring. These free credits don’t expire."
                    description="Explains the shared Security free allowance in the credit popover. Workspace is the workspace display name or a localized fallback. Both scan types use the same balance."
                    values={{ workspace }}
                  />
                ) : (
                  <FormattedMessage
                    id="defenseFactory.billing.freeCredits.popover.personalDescription"
                    defaultMessage="Available for your repository scans and continuous monitoring. These free credits don’t expire."
                    description="Explains a personal account's Security free scanning allowance in the credit popover. Both scan types use the same balance."
                  />
                )}
              </p>
              <p className="text-base text-secondary">
                {isWorkspace ? (
                  <FormattedMessage
                    id="defenseFactory.billing.freeCredits.popover.workspaceContinuation"
                    defaultMessage="When they run out, scanning can continue with {workspace}’s paid credits."
                    description="Explains paid continuation after Security free credits run out. Workspace is the display name or a localized fallback; this does not guarantee paid funding is available."
                    values={{ workspace }}
                  />
                ) : (
                  <FormattedMessage
                    id="defenseFactory.billing.freeCredits.popover.personalContinuation"
                    defaultMessage="When they run out, scanning can continue with your paid credits."
                    description="Explains paid continuation for a personal account after its Security free credits run out."
                  />
                )}
              </p>
            </>
          ) : null}
          {error ? (
            <p role="status" className="text-sm text-secondary">
              {legacy ? (
                <FormattedMessage
                  id="defenseFactory.billing.legacyGrace.refreshFailed"
                  defaultMessage="Couldn’t refresh your billing information. Showing the last available details."
                  description="Shown when refreshing cached legacy grace information fails."
                />
              ) : (
                <FormattedMessage
                  id="defenseFactory.billing.freeCredits.popover.refreshFailed"
                  defaultMessage="Couldn’t refresh your balance. Showing the last available amount."
                  description="Security free-credit popover warning when a background request failed and the cached balance is still displayed."
                />
              )}
            </p>
          ) : null}
        </section>
      </Popover.Content>
    </Popover>
  );
}
