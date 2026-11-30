import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { FormattedMessage, useIntl } from "react-intl";

import { useCloud } from "../app-context";
import { securityClient } from "../client";
import { scanQueryIdentityKey } from "../scan-list-queries";
import { RequestRetry } from "../ui";
import { RepositoryMetadataRow } from "./repository-metadata-row";

export function RepositoryCost({
  configurationId,
}: {
  configurationId: string;
}) {
  const intl = useIntl();
  const cloud = useCloud();
  const cost = useQuery({
    queryKey: [
      "repository-cost",
      ...scanQueryIdentityKey(cloud),
      configurationId,
    ],
    queryFn: () =>
      securityClient.request({
        operation: "monitoring_cost",
        parameters: { path: { id: configurationId } },
      }),
    retry: false,
    refetchOnMount: "always",
    refetchOnWindowFocus: "always",
    refetchInterval: 60_000,
  });
  // Reauthorize on mount, and hide retained values if access or refresh fails.
  const data = cost.isFetchedAfterMount && !cost.error ? cost.data : undefined;
  const loading = !cost.isFetchedAfterMount && cost.isFetching;
  const count = data?.lifetime_commit_scan_count;
  const average = data?.lifetime_commit_scan_average_cost_usd;
  const renderValue = (value: string | null | undefined, noScans = false) => {
    let content: ReactNode;
    if (loading) {
      content = (
        <FormattedMessage
          id="codexSecurity.workbench.repositories.cost.loading"
          defaultMessage="Loading…"
          description="Repository scan count and average cost are loading."
        />
      );
    } else if (value != null) {
      content = value;
    } else if (noScans) {
      content = (
        <FormattedMessage
          id="codexSecurity.workbench.repositories.cost.noScans"
          defaultMessage="No recorded scans"
          description="No commit scans have recorded usage to average."
        />
      );
    } else {
      content = (
        <>
          <FormattedMessage
            id="codexSecurity.workbench.repositories.cost.unavailable"
            defaultMessage="Unavailable"
            description="Scan count or average cost could not be retrieved."
          />
          <RequestRetry
            retry={() => cost.refetch()}
            retrying={cost.isFetching}
          />
        </>
      );
    }
    return (
      <div
        className="flex items-center gap-2 tabular-nums"
        role="status"
        aria-busy={loading}
      >
        {content}
      </div>
    );
  };

  return (
    <>
      <RepositoryMetadataRow
        label={intl.formatMessage({
          id: "codexSecurity.workbench.repositories.metadataTotalCommitsScanned",
          defaultMessage: "Total commits scanned",
          description:
            "Number of distinct commit scans with recorded usage for this configuration.",
        })}
        value={renderValue(count != null ? intl.formatNumber(count) : null)}
      />
      <RepositoryMetadataRow
        label={intl.formatMessage({
          id: "codexSecurity.workbench.repositories.metadataAverageCostPerCommit",
          defaultMessage: "Average cost per commit",
          description:
            "Average gross cost per commit scan with recorded usage.",
        })}
        value={
          <>
            {renderValue(
              average != null
                ? intl.formatNumber(Number(average), {
                    style: "currency",
                    currency: "USD",
                  })
                : null,
              count === 0,
            )}
            <p className="text-token-text-tertiary mt-1 text-xs leading-4">
              <FormattedMessage
                id="codexSecurity.workbench.repositories.cost.coverageDescription"
                defaultMessage="Before credits or grace-period coverage."
                description="Costs include usage covered by credits or legacy grace."
              />
            </p>
          </>
        }
      />
    </>
  );
}
