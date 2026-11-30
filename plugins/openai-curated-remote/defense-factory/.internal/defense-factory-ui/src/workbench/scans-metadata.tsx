import { Commit as CommitIcon } from "@oai/ds/icons/commit";
import { Popover } from "@oai/ds/ui/popover";
import clsx from "clsx";
import { useEffect, useState, type ComponentProps } from "react";
import { useIntl } from "react-intl";

import { ExternalLink } from "../link";
import {
  commitUrl,
  getRelativeTimeParts,
  parseDateString,
  shortHash,
} from "./findings-utils";
import { WorkbenchSkeleton, WorkbenchStatusBadge } from "./layout";
import { WorkbenchInitiatorBadge } from "./initiator-badge";
import { scanMessages as messages } from "./scans-messages";
import {
  formatDateTime,
  formatDuration,
  getScanCommitHash,
  getScanFinishedAt,
  getScanStartedAt,
  getScanStatusPresentation,
  getScanUsage,
  isScanDurationLive,
  type WorkbenchScan,
} from "./scans-model";
import { workbenchStyles } from "./styles";
import Table from "./table";
import { TokenUsageTooltip } from "./token-usage-tooltip";

export function WorkbenchScanTokens({
  scan,
  className,
}: {
  scan: WorkbenchScan;
  className?: string;
}) {
  const intl = useIntl();
  const tokens = getScanUsage(scan)?.token_counts;
  if (tokens == null) return <span>—</span>;
  const cost = scan.commitScan?.usage?.total_cost_usd;
  return (
    <TokenUsageTooltip
      tokens={tokens}
      footer={
        cost != null ? (
          <>
            <dl className="flex items-baseline justify-between gap-6">
              <dt className="text-token-text-secondary">
                {intl.formatMessage({
                  id: "codexSecurity.workbench.scans.tokens.costBeforeCredits",
                  defaultMessage: "Cost before credits",
                  description:
                    "Recorded cost of this commit scan before credits or billing exemptions.",
                })}
              </dt>
              <dd className="text-end tabular-nums">
                {intl.formatNumber(Number(cost), {
                  style: "currency",
                  currency: "USD",
                })}
              </dd>
            </dl>
            <p className="mt-1 max-w-[34ch] text-xs text-pretty text-token-text-secondary">
              {intl.formatMessage({
                id: "codexSecurity.workbench.scans.tokens.costExclusions",
                defaultMessage:
                  "Excludes cost of deduplication, validation, and patch generation.",
                description:
                  "Explains which work is excluded from the displayed commit scan cost.",
              })}
            </p>
          </>
        ) : null
      }
    >
      <button
        type="button"
        className={clsx(
          "interactive-button rounded-sm underline decoration-dotted underline-offset-4",
          className,
        )}
        aria-label={intl.formatMessage(
          {
            id: "codexSecurity.workbench.scans.tokens.breakdown.label",
            defaultMessage: "{count, number} tokens used. Show token breakdown",
            description:
              "Accessible label for the token breakdown button in Security Cloud scan details. {count} is the total number of tokens used by the scan.",
          },
          { count: tokens.total_tokens },
        )}
      >
        {intl.formatNumber(tokens.total_tokens)}
      </button>
    </TokenUsageTooltip>
  );
}

export function WorkbenchScanStatusBadge({ scan }: { scan: WorkbenchScan }) {
  const intl = useIntl();
  if (scan.checkingCompletion) return <WorkbenchSkeleton className="h-5 w-20" />;
  const presentation = getScanStatusPresentation(scan);
  return (
    <WorkbenchStatusBadge variant={presentation.variant}>
      {intl.formatMessage(presentation.message)}
    </WorkbenchStatusBadge>
  );
}

export function ScanHistoryStart({
  value,
  awaitingStart,
  relativeTo,
  rowLinkProps,
}: {
  value: string | null | undefined;
  awaitingStart: boolean;
  relativeTo?: number;
  rowLinkProps: ComponentProps<typeof Table.RowTextLink>;
}) {
  const intl = useIntl();
  const relative = getRelativeTimeParts(parseDateString(value), relativeTo);
  if (!relative || !value) {
    return (
      <Table.RowTextLink {...rowLinkProps}>
        {awaitingStart
          ? intl.formatMessage({
              id: "codexSecurity.workbench.scans.notStarted",
              defaultMessage: "Not started",
              description:
                "Shown in the Started column while a queued scan waits to begin.",
            })
          : "—"}
      </Table.RowTextLink>
    );
  }
  if (relativeTo === undefined) {
    return (
      <Table.RowTextLink {...rowLinkProps}>
        <WorkbenchScanTimestamp value={value} />
      </Table.RowTextLink>
    );
  }
  const label = intl.formatRelativeTime(
    relative.unit === "second" ? 0 : relative.value,
    relative.unit,
    { numeric: "auto", style: "short" },
  );
  return (
    <Popover>
      <Popover.Trigger>
        <button
          type="button"
          className="interactive-button rounded-sm text-token-text-secondary underline decoration-dotted underline-offset-4"
          aria-label={intl.formatMessage(
            {
              id: "codexSecurity.workbench.scans.showExactStart",
              defaultMessage: "Started {relativeTime}. Show exact start time",
              description:
                "Accessible label for the relative scan start time button in compact history rows.",
            },
            { relativeTime: label },
          )}
        >
          {label}
        </button>
      </Popover.Trigger>
      <Popover.Content
        align="start"
        minWidth="auto"
        aria-label={intl.formatMessage(messages.started)}
      >
        <time dateTime={value} className="block px-3 py-2 text-sm">
          {intl.formatDate(value, { dateStyle: "medium", timeStyle: "long" })}
        </time>
      </Popover.Content>
    </Popover>
  );
}

export function WorkbenchScanStartedBadge({ scan }: { scan: WorkbenchScan }) {
  return <WorkbenchScanTimestamp value={getScanStartedAt(scan)} />;
}

export function WorkbenchScanTimestamp({ value }: { value: string }) {
  const intl = useIntl();
  const timestamp = new Date(value);
  return (
    <time
      dateTime={value}
      title={formatDateTime(intl, value)}
      className="flex flex-col text-[14px] leading-5 whitespace-nowrap tabular-nums"
    >
      {Number.isNaN(timestamp.getTime()) ? (
        value
      ) : (
        <>
          <span>
            {intl.formatDate(timestamp, {
              day: "2-digit",
              month: "short",
              year: "numeric",
            })}
          </span>
          <span className="text-[12px] text-token-text-secondary">
            {intl.formatTime(timestamp, {
              hour: "2-digit",
              minute: "2-digit",
              hour12: false,
              timeZoneName: "short",
            })}
          </span>
        </>
      )}
    </time>
  );
}

/**
 * Render elapsed time and tick once per second only while the scan has a valid start and a
 * live duration.
 */
export function WorkbenchScanDurationBadge({ scan }: { scan: WorkbenchScan }) {
  const intl = useIntl();
  const [now, setNow] = useState(Date.now);
  const startedAt = getScanStartedAt(scan);
  const live =
    isScanDurationLive(scan) &&
    !getScanFinishedAt(scan) &&
    Number.isFinite(Date.parse(startedAt));

  useEffect(() => {
    if (!live) return;
    setNow(Date.now());
    const interval = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => window.clearInterval(interval);
  }, [live, startedAt]);

  if (scan.checkingCompletion) return <WorkbenchSkeleton className="h-5 w-10" />;

  return (
    <span
      className="shrink-0 whitespace-nowrap tabular-nums"
      title={intl.formatMessage(messages.duration)}
    >
      {formatDuration(intl, scan, now)}
    </span>
  );
}

export function WorkbenchScanRepositoryBadge({
  scan,
  rowLinkProps,
}: {
  scan: WorkbenchScan;
  rowLinkProps?: ComponentProps<typeof Table.RowTextLink>;
}) {
  const intl = useIntl();
  const content = scan.repositoryUrl ? (
    <ExternalLink
      href={scan.repositoryUrl}
      target="_blank"
      rel="noopener noreferrer"
      className="min-w-0 truncate text-(--color-text-info-surface) underline-offset-2 hover:underline"
      title={scan.repositoryName}
    >
      {scan.repositoryName}
    </ExternalLink>
  ) : rowLinkProps ? (
    <Table.RowTextLink
      {...rowLinkProps}
      className="min-w-0 truncate"
      title={scan.repositoryName}
    >
      {scan.repositoryName}
    </Table.RowTextLink>
  ) : (
    <span className="min-w-0 truncate" title={scan.repositoryName}>
      {scan.repositoryName}
    </span>
  );
  return (
    <span
      className={workbenchStyles.scanValue}
      title={intl.formatMessage(messages.repository)}
    >
      {content}
    </span>
  );
}

export function WorkbenchScanCommitBadge({
  scan,
  rowLinkProps,
  compact = false,
}: {
  scan: WorkbenchScan;
  rowLinkProps?: ComponentProps<typeof Table.RowTextLink>;
  compact?: boolean;
}) {
  const intl = useIntl();
  const commitHash = getScanCommitHash(scan);
  if (!commitHash) return null;
  const href = commitUrl(scan.repositoryUrl, commitHash);
  return (
    <span
      className={clsx(workbenchStyles.scanValue, "df-scan-commit")}
      title={intl.formatMessage(messages.commit)}
    >
      {!compact ? (
        <CommitIcon aria-hidden className="icon-sm shrink-0" />
      ) : null}
      {href ? (
        <ExternalLink
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="font-mono font-normal text-inherit underline-offset-2 hover:underline"
          title={commitHash}
        >
          {shortHash(commitHash)}
        </ExternalLink>
      ) : rowLinkProps ? (
        <Table.RowTextLink
          {...rowLinkProps}
          className="font-mono font-normal"
          title={commitHash}
        >
          {shortHash(commitHash)}
        </Table.RowTextLink>
      ) : (
        <span className="font-mono font-normal" title={commitHash}>
          {shortHash(commitHash)}
        </span>
      )}
    </span>
  );
}

export function WorkbenchScanInitiatorBadge({
  scan,
  compact = false,
}: {
  scan: WorkbenchScan;
  compact?: boolean;
}) {
  const intl = useIntl();
  const initiator = scan.workflow
    ? (scan.workflow.initiator_name ??
      (scan.workflow.is_owner === false
        ? intl.formatMessage({
            id: "codexSecurity.workbench.scans.detail.initiatedBy.workspaceMember",
            defaultMessage: "Workspace member",
            description:
              "Fallback initiator value when the workspace member's name is unavailable.",
          })
        : intl.formatMessage({
            id: "codexSecurity.workbench.scans.detail.initiatedBy.you",
            defaultMessage: "You",
            description:
              "Short initiator value for a scan started by the current viewer.",
          })))
    : scan.commitScan.triggered_by === "system"
      ? intl.formatMessage({
          id: "codexSecurity.workbench.scans.detail.initiatedBy.system",
          defaultMessage: "System",
          description:
            "Initiator label for an automatically started commit scan, shown in the scans table and details page instead of a person's name.",
        })
      : scan.commitScan.triggered_by;
  return compact ? (
    <span className="wrap-anywhere" title={initiator}>
      {initiator}
    </span>
  ) : (
    <WorkbenchInitiatorBadge name={initiator} />
  );
}
