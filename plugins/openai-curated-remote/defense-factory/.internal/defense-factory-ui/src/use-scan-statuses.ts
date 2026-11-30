import { useQuery } from "@tanstack/react-query";

import { useCloud } from "./app-context";
import { securityClient } from "./client";
import { scanListData } from "./scan-list-queries";
import {
  scanStatusKey,
  scanStatusQuery,
  type ScanStatusTarget,
} from "./scan-status-queries";

/**
 * Read processing status when the host capability and caller enable it.
 *
 * Expose data and its reference-keyed map only after a read since mount, so cached
 * results from an earlier access decision do not become the current status.
 */
export function useScanStatuses(
  references: readonly ScanStatusTarget[],
  enabled = true,
) {
  const cloud = useCloud();
  const active =
    enabled && cloud.scanStatusEnabled === true && references.length > 0;
  const query = useQuery({
    ...scanStatusQuery(securityClient, cloud, references),
    enabled: active,
  });
  const data =
    active && query.isFetchedAfterMount ? scanListData(query) : undefined;
  return {
    ...query,
    data,
    byReference: new Map(
      data?.items.map((item) => [scanStatusKey(item.reference), item]),
    ),
  };
}
