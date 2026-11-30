import { useQuery } from "@tanstack/react-query";
import { createContext, useContext } from "react";
import { hasScannerConnectionSheet, type readScannerAccounts } from "./client";
import type { PrivateImportIdentity } from "./private-import-scope";

type Connection = Awaited<ReturnType<typeof readScannerAccounts>>;

/** The registration shown when the member opened the Settings dialog. */
export const SettingsSetupSelection = createContext<{
  reference?: string;
  relist: () => void;
} | null>(null);

export function useScannerSetup(
  scope: PrivateImportIdentity,
  provider: Parameters<typeof hasScannerConnectionSheet>[0],
  connection: Connection | undefined,
  expiredLink?: string | null,
) {
  const selection = useContext(SettingsSetupSelection);
  const reference = connection?.setup_reference;
  const reconnect =
    connection?.links.some(
      (link) =>
        link.status === "reauth_required" ||
        (link.status === "linked" && link.link_id === expiredLink),
    ) === true;
  const first =
    typeof reference === "string" &&
    /^[0-9a-f]{64}$/.test(reference) &&
    (!selection || selection.reference === reference);
  const eligible =
    !!scope.workspaceId &&
    connection?.status === "available" &&
    (provider === "endor" ||
      (reconnect
        ? connection.can_open_setup === true &&
          (provider !== "wiz" || connection.app_id != null)
        : first));
  const host = useQuery({
    queryKey: ["scanner-import-setup", scope, provider, reconnect],
    queryFn: () => hasScannerConnectionSheet(provider, !reconnect),
    enabled: eligible,
    retry: false,
    gcTime: 0,
    staleTime: 0,
    refetchOnMount: "always",
  });
  const available =
    eligible && !host.isFetching && !host.isError && host.data === true;
  return {
    checkingSetup: eligible && host.isFetching,
    canManageEndor: available && provider === "endor",
    setupReference:
      available && provider !== "endor" && !reconnect ? reference : undefined,
    canReconnect: available && provider !== "endor" && reconnect,
    relist: selection?.relist,
  };
}
