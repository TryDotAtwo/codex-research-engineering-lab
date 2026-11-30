import { Input } from "@oai/ds/ui/input";
import { Textarea } from "@oai/ds/ui/textarea";
import { useId, useState, type ReactNode } from "react";
import { FormattedMessage, useIntl } from "react-intl";

import { useCloud } from "./app-context";
import { MonitoringHistory } from "./monitoring-history";
import { NotificationSettings } from "./notifications";
import { isSpendingLimitValid } from "./spending-limit";
import { WorkbenchButton } from "./workbench/controls";
import { ScanSetupFieldRow } from "./workbench/scan-setup-layout";

export const DEFAULT_CONTINUOUS_SCAN_LOOKBACK_DAYS = 7;

export type ContinuousScanDraft = {
  spendingLimitUsd: string;
  lookbackDays: number | null;
  notifications: Parameters<typeof NotificationSettings>[0]["value"];
  attackConcerns: string;
  focusAreas: string;
  additionalContext: string;
};

function SpendingLimitError() {
  return (
    <FormattedMessage
      id="defenseFactory.monitoring.spendingLimit.invalid"
      defaultMessage="Enter a nonnegative dollar amount with at most two decimal places (up to 9,999,999,999.99)."
      description="Validation error for a scan configuration spending limit."
    />
  );
}

export function ContinuousScanAdvanced({
  branch,
  value,
  onChange,
  disabled,
  allowEarliest,
  notificationError,
}: {
  branch?: string | null;
  value: ContinuousScanDraft;
  onChange: (updates: Partial<ContinuousScanDraft>) => void;
  disabled: boolean;
  allowEarliest: boolean;
  notificationError?: ReactNode;
}) {
  const [expanded, setExpanded] = useState(false);
  const contentId = useId();
  return (
    <div className="df-scan-advanced">
      <div className="df-scan-advanced-fields mb-4">
        <ScanSetupFieldRow
          label={
            <FormattedMessage
              id="codexSecurity.createPanel.branch"
              defaultMessage="Branch"
              description="Label for the branch field in the create scan panel."
            />
          }
          description={
            <FormattedMessage
              id="codexSecurity.createPanel.branchTooltip"
              defaultMessage="Currently, Daybreak only supports scanning the repository default branch"
              description="Tooltip for the branch field in the create scan panel."
            />
          }
          value={<span>{branch ?? "—"}</span>}
        />
        <MonitoringHistory
          value={value.lookbackDays}
          initialValue={DEFAULT_CONTINUOUS_SCAN_LOOKBACK_DAYS}
          onChange={(lookbackDays) => onChange({ lookbackDays })}
          disabled={disabled}
          allowEarliest={allowEarliest}
        />
      </div>
      <WorkbenchButton
        color="outlineSurface"
        size="compact"
        radius="full"
        aria-expanded={expanded}
        aria-controls={contentId}
        onClick={() => setExpanded(!expanded)}
      >
        <span className="df-scan-advanced-chevron" aria-hidden="true" />
        <FormattedMessage
          id="defenseFactory.scan.advanced"
          defaultMessage="Advanced"
          description="Show or hide advanced continuous monitoring settings."
        />
      </WorkbenchButton>
      <div id={contentId} hidden={!expanded}>
        <div className="df-scan-advanced-fields">
          <ContinuousScanFields
            value={value}
            onChange={onChange}
            disabled={disabled}
            showHistory={false}
            notificationError={expanded ? notificationError : undefined}
          />
          <ThreatModelGuidanceFields
            value={value}
            onChange={onChange}
            disabled={disabled}
          />
        </div>
      </div>
      {!expanded && !isSpendingLimitValid(value.spendingLimitUsd) && (
        <p role="alert" className="df-scan-field-description">
          <SpendingLimitError />
        </p>
      )}
      {!expanded && notificationError && (
        <p role="alert" className="df-scan-field-description">
          {notificationError}
        </p>
      )}
    </div>
  );
}

export function ContinuousScanFields({
  value,
  onChange,
  initialLookbackDays = value.lookbackDays,
  disabled,
  allowEarliest = true,
  showHistory = true,
  notificationError,
  children,
}: {
  value: Pick<
    ContinuousScanDraft,
    "lookbackDays" | "notifications" | "spendingLimitUsd"
  >;
  onChange: (
    updates: Partial<
      Pick<
        ContinuousScanDraft,
        "lookbackDays" | "notifications" | "spendingLimitUsd"
      >
    >,
  ) => void;
  initialLookbackDays?: number | null;
  disabled: boolean;
  allowEarliest?: boolean;
  showHistory?: boolean;
  notificationError?: ReactNode;
  children?: ReactNode;
}) {
  const cloud = useCloud();
  return (
    <>
      {showHistory && (
        <MonitoringHistory
          value={value.lookbackDays}
          initialValue={initialLookbackDays}
          onChange={(lookbackDays) => onChange({ lookbackDays })}
          disabled={disabled}
          allowEarliest={allowEarliest}
        />
      )}
      <div className="df-monitoring-field">
        <label htmlFor="monitoring-spending-limit">
          <FormattedMessage
            id="defenseFactory.monitoring.monthlySpendingLimit.label"
            defaultMessage="Monthly continuous monitoring spending limit (USD)"
            description="Optional monthly cost threshold for this commit scan configuration."
          />
        </label>
        <div className="min-w-0 space-y-2">
          <Input
            id="monitoring-spending-limit"
            name="spending_limit_usd"
            className="df-control"
            type="text"
            inputMode="decimal"
            value={value.spendingLimitUsd}
            disabled={disabled}
            aria-describedby="monitoring-spending-limit-help"
            aria-invalid={!isSpendingLimitValid(value.spendingLimitUsd)}
            onChange={(event) =>
              onChange({ spendingLimitUsd: event.target.value })
            }
          />
          <p
            id="monitoring-spending-limit-help"
            className="df-scan-field-description"
          >
            <FormattedMessage
              id="defenseFactory.monitoring.monthlySpendingLimit.help"
              defaultMessage="Scans pause when this month's commit scan costs reach the limit, including free allowance. The spending period resets on the first of each month (UTC). Leave blank for unlimited."
              description="Explains the monthly gross cost limit, UTC calendar months, and how to leave the spending limit unlimited."
            />
          </p>
          {!isSpendingLimitValid(value.spendingLimitUsd) && (
            <p role="alert" className="df-scan-field-description">
              <SpendingLimitError />
            </p>
          )}
        </div>
      </div>
      {children}
      {cloud.notifications?.canConfigure && (
        <>
          <NotificationSettings
            value={value.notifications}
            onChange={(notifications) => onChange({ notifications })}
            disabled={disabled}
          />
          {notificationError && (
            <p role="alert" className="df-scan-field-description">
              {notificationError}
            </p>
          )}
        </>
      )}
    </>
  );
}

export function ThreatModelGuidanceFields({
  value,
  onChange,
  disabled,
}: {
  value: Pick<
    ContinuousScanDraft,
    "attackConcerns" | "focusAreas" | "additionalContext"
  >;
  onChange: (
    updates: Partial<
      Pick<
        ContinuousScanDraft,
        "attackConcerns" | "focusAreas" | "additionalContext"
      >
    >,
  ) => void;
  disabled: boolean;
}) {
  const intl = useIntl();
  return (
    <section className="df-scan-section flex flex-col gap-4 py-4">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-[14px] font-medium">
            <FormattedMessage
              id="codexSecurity.createPanel.scopingGuidance.label"
              defaultMessage="Threat model scoping guidance"
              description="Section heading for optional repository context that guides the initial threat model."
            />
          </h3>
          <span className="rounded-full bg-token-bg-tertiary px-2 py-0.5 text-[11px] font-medium text-token-text-tertiary">
            <FormattedMessage
              id="codexSecurity.createPanel.scopingGuidance.optional"
              defaultMessage="Optional"
              description="Marks the three repository guidance fields as optional."
            />
          </span>
        </div>
        <p className="df-scan-field-description">
          <FormattedMessage
            id="codexSecurity.createPanel.scopingGuidance.help"
            defaultMessage="Share any areas you want Daybreak to prioritize while it generates the initial threat model. You can skip these questions."
            description="Explains that the repository guidance fields are optional."
          />
        </p>
      </div>
      <label className="flex flex-col gap-2 text-[14px]">
        <FormattedMessage
          id="codexSecurity.createPanel.scopingGuidance.attacks.label"
          defaultMessage="Are there any attack vectors you are most concerned about?"
          description="Optional attack concerns for the initial threat model."
        />
        <Textarea
          value={value.attackConcerns}
          disabled={disabled}
          placeholder={intl.formatMessage({
            id: "codexSecurity.createPanel.scopingGuidance.attacks.placeholder",
            defaultMessage:
              "Examples: Auth bypasses, Account takeover, LLM prompt injection, Bypassing custom data protections",
            description:
              "Examples of attack concerns for the initial threat model.",
          })}
          onChange={(event) => onChange({ attackConcerns: event.target.value })}
        />
      </label>
      <label className="flex flex-col gap-2 text-[14px]">
        <FormattedMessage
          id="codexSecurity.createPanel.scopingGuidance.focus.label"
          defaultMessage="Which parts of the application should we focus on?"
          description="Optional repository areas to prioritize in the initial threat model."
        />
        <Textarea
          value={value.focusAreas}
          disabled={disabled}
          placeholder={intl.formatMessage({
            id: "codexSecurity.createPanel.scopingGuidance.focus.placeholder",
            defaultMessage:
              "Examples: 'Focus on the authorization system', 'Make sure the admin panel is secure', 'The billing flow has had issues in the past', 'Users can upload files, is that safe?'",
            description:
              "Examples of repository areas to prioritize in the initial threat model.",
          })}
          onChange={(event) => onChange({ focusAreas: event.target.value })}
        />
      </label>
      <label className="flex flex-col gap-2 text-[14px]">
        <FormattedMessage
          id="codexSecurity.createPanel.scopingGuidance.context.label"
          defaultMessage="Is there anything else we should know about this repository?"
          description="Optional additional repository context for the initial threat model."
        />
        <Textarea
          value={value.additionalContext}
          disabled={disabled}
          placeholder={intl.formatMessage({
            id: "codexSecurity.createPanel.scopingGuidance.context.placeholder",
            defaultMessage:
              "Let us know if there is any other information that might help us secure your code base, feel free to put anything here",
            description:
              "Optional additional context that could help secure this repository.",
          })}
          onChange={(event) =>
            onChange({ additionalContext: event.target.value })
          }
        />
      </label>
    </section>
  );
}
