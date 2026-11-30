import { FormattedMessage } from "react-intl";
import { useParams } from "react-router";

import { DetailBreadcrumbs } from "./breadcrumbs";
import { scanMessages } from "./scans-messages";
import { formatShortRunId } from "./scans-model";
import { DefenseFactoryRequestError } from "../client";
import { RequestRetry } from "../ui";
import { ScanDetailLoading } from "./scan-detail-loading";

export function ScanDetailBreadcrumbs({ scanId }: { scanId?: string }) {
  const { id } = useParams();
  const currentId = scanId ?? id;
  return (
    <DetailBreadcrumbs
      collection="scans"
      label={
        currentId ? (
          <FormattedMessage
            {...scanMessages.scanId}
            values={{ id: formatShortRunId(currentId) }}
          />
        ) : undefined
      }
      title={currentId}
    />
  );
}

export function ScanDetailState({
  loading = false,
  error,
  retry,
  retrying = false,
}: {
  loading?: boolean;
  error?: Error | null;
  retry?: () => unknown;
  retrying?: boolean;
}) {
  // Unknown request failures stay retryable when no status is provided.
  const unavailable =
    !error ||
    (error instanceof DefenseFactoryRequestError &&
      (error.status === 403 || error.status === 404));

  return (
    <div className="df-scan-detail">
      <div className="df-repository-actions">
        <ScanDetailBreadcrumbs />
      </div>
      {loading ? (
        <ScanDetailLoading />
      ) : (
        <div
          className="flex w-full max-w-[600px] items-start justify-between gap-4 rounded-[12px] border border-token-border-light p-5 text-[14px] leading-5"
          role="status"
        >
          <div>
            <h1 className="text-token-text-primary font-semibold">
              {unavailable ? (
                <FormattedMessage
                  id="codexSecurity.workbench.scans.detail.unavailable.title"
                  defaultMessage="Scan unavailable"
                  description="Heading for a missing or inaccessible scan without revealing whether it exists."
                />
              ) : (
                <FormattedMessage
                  id="codexSecurity.workbench.scans.detail.error.title"
                  defaultMessage="Couldn’t load this scan"
                  description="Heading when a scan request fails and can be retried."
                />
              )}
            </h1>
            <p className="mt-1 text-token-text-secondary">
              {unavailable ? (
                <FormattedMessage
                  id="codexSecurity.workbench.scans.detail.unavailable.description"
                  defaultMessage="This scan may no longer exist, or you may not have access to it."
                  description="Privacy-preserving explanation for a missing or inaccessible scan."
                />
              ) : (
                <FormattedMessage
                  id="codexSecurity.workbench.scans.detail.error.description"
                  defaultMessage="Something went wrong. Try again in a moment."
                  description="Recovery guidance for a scan request failure with an adjacent Retry control."
                />
              )}
            </p>
          </div>
          {!unavailable && retry ? (
            <RequestRetry
              loadingStyle="skeleton"
              retry={retry}
              retrying={retrying}
            />
          ) : null}
        </div>
      )}
    </div>
  );
}
