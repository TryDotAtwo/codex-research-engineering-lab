import type { ReactNode } from "react";
import { FormattedMessage, useIntl } from "react-intl";

import { WorkbenchSkeleton } from "./layout";
import { ScanId } from "./scan-id";
import {
  WorkbenchScanDurationBadge,
  WorkbenchScanStatusBadge,
} from "./scans-metadata";
import {
  getScanFinishedAt,
  getScanStartedAt,
  getScanStatus,
  isScanActive,
  type WorkbenchScan,
} from "./scans-model";

const timeOptions: Intl.DateTimeFormatOptions = {
  year: "numeric",
  month: "short",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
  timeZoneName: "short",
};

/**
 * Render scan identity, status, durable time range, and duration, hiding timing for queued
 * scans.
 */
export function ScanDetailHeader({
  scan,
  title,
  hideStatus = false,
}: {
  scan: WorkbenchScan;
  title?: ReactNode;
  hideStatus?: boolean;
}) {
  const intl = useIntl();
  const status = getScanStatus(scan);
  const isQueued = status === "queued" || status === "created";
  const startedAt = getScanStartedAt(scan);
  const finishedAt = isScanActive(scan) ? null : getScanFinishedAt(scan);
  const timestamp = finishedAt || startedAt;
  const timeRange =
    finishedAt && Date.parse(startedAt) <= Date.parse(finishedAt)
      ? intl.formatDateTimeRange(
          new Date(startedAt),
          new Date(finishedAt),
          timeOptions,
        )
      : Number.isNaN(Date.parse(timestamp))
        ? timestamp
        : intl.formatDate(timestamp, timeOptions);

  return (
    <header className="df-scan-heading">
      <h1>
        <span>
          {title ??
            (scan.isRepositoryLoading ? (
              <span>
                <span role="status" className="sr-only">
                  <FormattedMessage
                    id="codexSecurity.workbench.scans.detail.repository.loading"
                    defaultMessage="Loading repository…"
                    description="Loading status for the repository name on scan details."
                  />
                </span>
                <span aria-busy="true">
                  <WorkbenchSkeleton className="h-6 w-48" />
                </span>
              </span>
            ) : (
              scan.repositoryName
            ))}
        </span>
        <span aria-hidden>·</span>
        <ScanId key={scan.id} id={scan.id} />
      </h1>
      <div className="flex flex-wrap items-center gap-1.5 text-sm text-token-text-secondary">
        {hideStatus ? null : <WorkbenchScanStatusBadge scan={scan} />}
        {!isQueued ? (
          <>
            <time dateTime={timestamp}>{timeRange}</time>
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden>·</span>
              <WorkbenchScanDurationBadge scan={scan} />
            </span>
          </>
        ) : null}
      </div>
    </header>
  );
}
