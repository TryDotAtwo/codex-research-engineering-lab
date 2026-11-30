import { useMutation, useQuery } from "@tanstack/react-query";
import {
  getImportUploads,
  getShareUrl,
  manageEndorConnection,
  connectSnykApiKey,
  disconnectSnykApiKey,
  openLink,
  readScannerAccounts,
  readWizAccounts,
} from "./client";
import type { PrivateImportIdentity } from "./private-import-scope";
import { availableScannerFormats } from "./report-scanner-formats";
import { useEffect, useState } from "react";
import { SettingsSetupSelection, useScannerSetup } from "./scanner-setup";
import { DotsHorizontal } from "@oai/ds/icons/dots-horizontal";
import { Menu } from "@oai/ds/ui/menu";
import { Modal } from "@oai/ds/ui/modal";
import { FormattedMessage, useIntl } from "react-intl";
import { useLocation, useNavigate } from "react-router";
import { GithubAdvisoryIntegration } from "./github-advisory-integration";
import { WizRepositoryAccess } from "./report-wiz-repository";
import { ScopedScannerAccess } from "./report-wiz-projects";
import { ReportImportActivity } from "./report-import-activity";
import { ScannerProviderMark } from "./scanner-provider-mark";
import { WorkbenchIcon } from "./workbench/icons";
import { WorkbenchButton, WorkbenchLink } from "./workbench/controls";

const providers = {
  snyk: "Snyk Open Source",
  endor: "Endor Labs",
  wiz: "Wiz",
} as const;
type Provider = keyof typeof providers;

export function ReportIntegrations({
  scope,
}: {
  scope: PrivateImportIdentity;
}) {
  const hostSettings = useQuery({
    queryKey: ["scanner-settings-host", scope],
    queryFn: async () => {
      const host = await getImportUploads();
      if (!host) return null;
      try {
        const context = await host.getContext();
        const formats =
          context.nativeJobVersion === 1 &&
          context.can_read &&
          context.can_upload &&
          context.can_create_import_jobs
            ? availableScannerFormats(context)
            : [];
        return {
          formats,
          advisoryContext:
            context.nativeScannerImportVersion === 1 &&
            context.nativeScannerAssessmentReviewVersion === 1 &&
            context.can_read &&
            context.can_create_import_jobs &&
            context.formats.includes("security.findings.v1")
              ? context.context_version
              : undefined,
          snykApiKey: context.nativeSnykApiKeyConnectionVersion === 1,
        };
      } finally {
        await host.cancel().catch(() => {});
      }
    },
    enabled: !!scope.workspaceId,
    retry: false,
    gcTime: 0,
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
  });
  const native =
    hostSettings.isFetchedAfterMount &&
    !hostSettings.isFetching &&
    !hostSettings.isError
      ? hostSettings.data
      : undefined;
  return (
    <section className="flex min-w-0 flex-col gap-3" aria-label="Integrations">
      <p className="text-sm text-secondary">
        <FormattedMessage
          id="defenseFactory.integrations.intro"
          defaultMessage="Connect tools or import findings into Daybreak."
        />
      </p>
      <ul className="divide-y divide-token-border-light overflow-hidden rounded-xl border border-token-border-light">
        {(Object.keys(providers) as Provider[]).map((provider) => (
          <ProviderRow
            key={provider}
            scope={scope}
            checkingFileAccess={hostSettings.isFetching}
            nativeSnykApiKey={native?.snykApiKey === true}
            provider={provider}
            canImportFile={
              !!scope.workspaceId &&
              native?.formats.some((item) => item.provider === provider) ===
                true
            }
          />
        ))}
        {hostSettings.isFetchedAfterMount &&
          !hostSettings.isError &&
          hostSettings.data?.advisoryContext && (
            <GithubAdvisoryIntegration
              key={JSON.stringify(scope)}
              scope={scope}
              contextVersion={hostSettings.data.advisoryContext}
            />
          )}
      </ul>
      <WorkbenchLink
        className="self-start"
        color="ghostSecondary"
        to="/imports/activity"
        state={{ importOrigin: "settings" }}
      >
        <FormattedMessage
          id="defenseFactory.reportImport.myImports"
          defaultMessage="My recent imports"
        />
      </WorkbenchLink>
    </section>
  );
}
function ProviderRow({
  scope,
  provider,
  nativeSnykApiKey,
  checkingFileAccess,
  canImportFile,
}: {
  scope: PrivateImportIdentity;
  provider: Provider;
  nativeSnykApiKey: boolean;
  checkingFileAccess: boolean;
  canImportFile: boolean;
}) {
  const name = providers[provider];
  const intl = useIntl();
  const location = useLocation();
  const navigate = useNavigate();
  const [open, setOpen] = useState<{
    reference?: string;
    panel?: "history" | "details";
  }>();
  const history = open?.panel === "history";
  const actionId = `scanner-settings-action-${provider}`;
  const accounts = useQuery({
    queryKey:
      provider === "wiz"
        ? ["wiz-import-accounts", scope]
        : ["scanner-import-accounts", scope, provider],
    queryFn: () =>
      provider === "wiz" ? readWizAccounts() : readScannerAccounts(provider),
    enabled: !!scope.workspaceId,
    retry: false,
    gcTime: 0,
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
  });
  const current =
    (provider === "wiz"
      ? accounts.isFetchedAfterMount
      : !accounts.isFetching) &&
    !accounts.isError &&
    accounts.data?.status === "available"
      ? accounts.data
      : undefined;
  const linked =
    current?.links.some((link) => link.status === "linked") === true;
  const expired =
    !linked &&
    current?.links.some((link) => link.status === "reauth_required") === true;
  const { setupReference, canReconnect, canManageEndor, checkingSetup } =
    useScannerSetup(scope, provider, current);
  const endor = useMutation({
    mutationFn: manageEndorConnection,
    onSettled: async (status) => {
      if (status === "cancelled") return;
      setOpen(undefined);
      await accounts.refetch();
    },
  });
  const snyk = useMutation({
    mutationFn: (connectionId: string | undefined) =>
      connectionId === undefined
        ? connectSnykApiKey()
        : disconnectSnykApiKey(connectionId),
    onSettled: async (status) => {
      if (status === "cancelled") return;
      setOpen(undefined);
      await accounts.refetch();
    },
  });
  const appId =
    provider !== "endor" &&
    current?.can_open_apps_connect === true &&
    current.links.length === 0 &&
    !current.setup_reference
      ? current.app_id
      : null;
  const stockConnect = useMutation({
    mutationFn: async (id: string) => {
      const returnUrl = await getShareUrl("/app-settings/integrations");
      // The host's share URL ends in /mcp-app/{app}/{tool} under its router base.
      const url = new URL(
        `../../apps/${provider}/${encodeURIComponent(id)}/connect`,
        returnUrl,
      );
      url.searchParams.set("return_to", returnUrl);
      await openLink(url.href);
    },
    onSuccess: () => {
      void accounts.refetch();
    },
  });
  const { refetch } = accounts;
  useEffect(() => {
    if (!stockConnect.isSuccess) return;
    const refresh = () => {
      void refetch();
    };
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [refetch, stockConnect.isSuccess]);
  const hasSnykApiKeyHost =
    provider === "snyk" &&
    nativeSnykApiKey &&
    current?.can_connect_snyk_api_key === true;
  const canConnectSnykApiKey = hasSnykApiKeyHost && current.links.length === 0;
  const managedSnykLink =
    hasSnykApiKeyHost && current.app_id === null && current.links.length === 1
      ? current.links[0]
      : undefined;
  const expiredEndor =
    canManageEndor && expired && current?.links.length === 1
      ? current.links[0]
      : undefined;
  const firstEndor = canManageEndor && current?.links.length === 0;
  const deviceSignIn =
    provider === "wiz" &&
    !accounts.isError &&
    accounts.data?.can_connect_wiz_device === true;
  const canConnect =
    deviceSignIn ||
    firstEndor ||
    (canManageEndor && expired) ||
    canConnectSnykApiKey ||
    !!appId ||
    (!linked && (expired ? canReconnect : !!setupReference));
  const canImport =
    current?.can_submit_selection !== false &&
    current?.links.some(
      (link) => link.status === "linked" && link.can_submit_selection === true,
    );
  const action = canImport
    ? "import"
    : canConnect
      ? expired
        ? "reconnect"
        : "connect"
      : "details";
  const checking =
    (accounts.isFetching && !current) ||
    (action === "details" && (checkingSetup || checkingFileAccess));
  const fileOnly = canImportFile && action === "details" && !checking;
  const uploadId = `scanner-settings-upload-${provider}`;
  const menuId =
    canImportFile && !fileOnly
      ? uploadId
      : `scanner-settings-options-${provider}`;
  const fileRoute = `/imports/new?provider=${provider}`;
  const historyLabel = intl.formatMessage(
    {
      id: "defenseFactory.integrations.history",
      defaultMessage: "{name} import history",
    },
    { name },
  );
  const label = intl.formatMessage(
    {
      id: "defenseFactory.integrations.rowAction",
      defaultMessage:
        "{action, select, import {Import} connect {Connect} reconnect {Reconnect} other {Details}}",
    },
    { action },
  );
  const scannerAccess = (
    <ScopedScannerAccess
      scope={scope}
      provider={provider}
      name={provider === "snyk" ? "Snyk" : name}
      canImportFile={canImportFile}
    />
  );
  return (
    <li className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-4 py-3">
      <ScannerProviderMark provider={provider} />
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <h3 className="text-sm font-medium">{name}</h3>{" "}
          {linked && (
            <span className="rounded-full bg-green-500/10 px-2 py-0.5 text-xs">
              <FormattedMessage
                id="defenseFactory.integrations.linked"
                defaultMessage="Connected"
              />
            </span>
          )}
        </div>
        <p className="text-sm text-secondary">
          {fileOnly ? (
            <FormattedMessage
              id="defenseFactory.integrations.uploadDescription"
              defaultMessage="Upload a report exported from {name}."
              values={{ name }}
            />
          ) : (
            <FormattedMessage
              id="defenseFactory.integrations.providerDescription"
              defaultMessage="{provider, select, snyk {Import Snyk Open Source dependency vulnerabilities.} endor {Import findings from Endor Labs.} other {Import findings from Wiz.}}"
              values={{ provider }}
            />
          )}
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-2">
        {fileOnly ? (
          <WorkbenchLink
            id={uploadId}
            aria-label={intl.formatMessage(
              {
                id: "defenseFactory.integrations.uploadForProvider",
                defaultMessage: "Upload file for {name}",
              },
              { name },
            )}
            color="outlineSurface"
            to={fileRoute}
            state={{ backgroundLocation: location }}
          >
            <FormattedMessage
              id="defenseFactory.integrations.uploadFile"
              defaultMessage="Upload file"
            />
          </WorkbenchLink>
        ) : (
          <WorkbenchButton
            color="outlineSurface"
            id={actionId}
            loading={checking}
            disabled={
              checking ||
              accounts.isFetching ||
              snyk.isPending ||
              endor.isPending ||
              stockConnect.isPending
            }
            aria-busy={checking || undefined}
            aria-label={
              checking
                ? intl.formatMessage(
                    {
                      id: "defenseFactory.scanner.checkingConnection",
                      defaultMessage: "Checking {name} connection",
                    },
                    { name },
                  )
                : label + " " + name
            }
            onClick={() => {
              if (canConnectSnykApiKey) {
                snyk.mutate(undefined);
                return;
              }
              if (expiredEndor) {
                endor.mutate({
                  operation: "replace",
                  connection_id: expiredEndor.link_id,
                });
                return;
              }
              if (firstEndor) {
                endor.mutate({ operation: "connect" });
                return;
              }
              if (appId && !deviceSignIn) {
                stockConnect.mutate(appId);
                return;
              }

              setOpen({ reference: setupReference ?? undefined });
            }}
          >
            {label}
          </WorkbenchButton>
        )}
        <Menu>
          <Menu.Trigger>
            <WorkbenchButton
              id={menuId}
              color="ghost"
              size="compact"
              uniform
              aria-label={intl.formatMessage(
                {
                  id: "defenseFactory.integrations.moreActions",
                  defaultMessage: "More actions for {name}",
                },
                { name },
              )}
            >
              <DotsHorizontal className="icon-sm" aria-hidden />
            </WorkbenchButton>
          </Menu.Trigger>
          <Menu.Content align="end">
            {canImportFile && !fileOnly && (
              <Menu.Item
                onSelect={() => {
                  void navigate(fileRoute, {
                    state: {
                      backgroundLocation: location,
                    },
                  });
                }}
              >
                <FormattedMessage
                  id="defenseFactory.integrations.uploadFile"
                  defaultMessage="Upload file"
                />
              </Menu.Item>
            )}
            {fileOnly && (
              <Menu.Item
                onSelect={() => {
                  setOpen({
                    reference: setupReference ?? undefined,
                    panel: "details",
                  });
                }}
              >
                <FormattedMessage
                  id="defenseFactory.integrations.connectionDetails"
                  defaultMessage="Connection details"
                />
              </Menu.Item>
            )}
            <Menu.Item
              onSelect={() => {
                setOpen({ panel: "history" });
              }}
            >
              {historyLabel}
            </Menu.Item>
          </Menu.Content>
        </Menu>
      </div>
      {stockConnect.isError && (
        <span
          className="col-span-2 col-start-2 text-sm text-secondary"
          role="alert"
        >
          <FormattedMessage
            id="defenseFactory.request.error.link"
            defaultMessage="The link couldn’t be opened. Please try again."
          />
        </span>
      )}
      {provider === "snyk" &&
        (snyk.isError ||
          snyk.data === "unavailable" ||
          snyk.data === "refresh_required") && (
          <p
            role="status"
            className="col-span-2 col-start-2 text-sm text-secondary"
          >
            <FormattedMessage
              id="defenseFactory.snyk.checkConnection"
              defaultMessage="Check your Snyk connection in Settings before trying again."
            />
          </p>
        )}
      {provider === "endor" &&
        (endor.isError ||
          endor.data === "unavailable" ||
          endor.data === "refresh_required") && (
          <p
            role="status"
            className="col-span-2 col-start-2 text-sm text-secondary"
          >
            <FormattedMessage
              id="defenseFactory.endor.checkConnection"
              defaultMessage="Check your Endor connection in Settings before trying again."
            />
          </p>
        )}
      {open && (
        <Modal
          open
          onOpenChange={(next) => {
            if (!next) setOpen(undefined);
          }}
        >
          <Modal.Content
            maxWidth={480}
            portalClassName="df-modal-portal df-scan-portal"
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              document
                .getElementById(open.panel ? menuId : actionId)
                ?.focus({ preventScroll: true });
            }}
            backdrop="fade"
            className="df-repository-modal df-scan-modal"
          >
            <div data-scanner-import className="contents">
              <div className="df-scan-header">
                <div>
                  <Modal.Title>
                    {history ? (
                      historyLabel
                    ) : (
                      <FormattedMessage
                        id="defenseFactory.integrations.providerTitle"
                        defaultMessage="{action, select, connect {Connect {name}} reconnect {Reconnect {name}} details {{name} details} other {Import findings from {name}}}"
                        values={{ name, action }}
                      />
                    )}
                  </Modal.Title>
                  <div
                    data-scanner-selection
                    className={
                      deviceSignIn || history || action !== "details"
                        ? "sr-only"
                        : undefined
                    }
                  >
                    <Modal.Description>
                      <FormattedMessage
                        id="defenseFactory.integrations.actionHelp"
                        defaultMessage="{action, select, history {View your private imports from {name}.} details {View connection availability for {name}.} connect {Connect your account to choose findings.} reconnect {Sign in again to restore access to {name}.} other {Choose findings to import from {name}.}}"
                        values={{ action: history ? "history" : action, name }}
                      />
                    </Modal.Description>
                  </div>
                </div>
                <WorkbenchButton
                  color="ghost"
                  size="iconCircle"
                  aria-label={intl.formatMessage({
                    id: "defenseFactory.integrations.close",
                    defaultMessage: "Close",
                  })}
                  onClick={() => setOpen(undefined)}
                >
                  <WorkbenchIcon name="close" />
                </WorkbenchButton>
              </div>
              <div className="df-scan-body min-w-0">
                {history ? (
                  <ReportImportActivity source={{ provider }} />
                ) : (
                  <>
                    <SettingsSetupSelection.Provider
                      value={{
                        reference: open.reference,
                        relist: () => setOpen(undefined),
                      }}
                    >
                      {deviceSignIn && accounts.data ? (
                        <WizRepositoryAccess
                          scope={scope}
                          connection={accounts.data}
                          refresh={refetch}
                          projectAccess={
                            accounts.data.links.length ||
                            setupReference ||
                            canReconnect
                              ? scannerAccess
                              : null
                          }
                          appsConnect={
                            appId && (
                              <WorkbenchButton
                                disabled={stockConnect.isPending}
                                onClick={() => stockConnect.mutate(appId)}
                              >
                                <FormattedMessage
                                  id="defenseFactory.wiz.connectWithApps"
                                  defaultMessage="Connect through Apps"
                                />
                              </WorkbenchButton>
                            )
                          }
                        />
                      ) : (
                        scannerAccess
                      )}
                    </SettingsSetupSelection.Provider>
                    {(managedSnykLink ||
                      (canManageEndor && !!current?.links.length)) && (
                      <details
                        data-scanner-selection
                        open={expired || undefined}
                        className="df-wiz-management text-sm"
                      >
                        <summary>
                          <FormattedMessage
                            id="defenseFactory.wiz.manage"
                            defaultMessage="Manage connection"
                          />
                        </summary>
                        <div>
                          {managedSnykLink && (
                            <WorkbenchButton
                              color="ghostSecondary"
                              disabled={snyk.isPending}
                              onClick={() =>
                                snyk.mutate(managedSnykLink.link_id)
                              }
                            >
                              <FormattedMessage
                                id="defenseFactory.snyk.disconnect"
                                defaultMessage="Disconnect Snyk"
                              />
                            </WorkbenchButton>
                          )}
                          {canManageEndor && !!current?.links.length && (
                            <WorkbenchButton
                              color="ghostSecondary"
                              disabled={endor.isPending}
                              onClick={() =>
                                endor.mutate({ operation: "connect" })
                              }
                            >
                              <FormattedMessage
                                id="defenseFactory.endor.connectAnother"
                                defaultMessage="Connect another Endor account"
                              />
                            </WorkbenchButton>
                          )}
                          {canManageEndor &&
                            current?.links.map((connection) => (
                              <div
                                key={connection.link_id}
                                className="flex flex-wrap gap-2"
                              >
                                <WorkbenchButton
                                  color="ghostSecondary"
                                  disabled={endor.isPending}
                                  onClick={() =>
                                    endor.mutate({
                                      operation: "replace",
                                      connection_id: connection.link_id,
                                    })
                                  }
                                >
                                  <FormattedMessage
                                    id="defenseFactory.endor.replace"
                                    defaultMessage="Replace credentials for {name}"
                                    values={{ name: connection.label }}
                                  />
                                </WorkbenchButton>
                                <WorkbenchButton
                                  color="ghostSecondary"
                                  disabled={endor.isPending}
                                  onClick={() =>
                                    endor.mutate({
                                      operation: "disconnect",
                                      connection_id: connection.link_id,
                                    })
                                  }
                                >
                                  <FormattedMessage
                                    id="defenseFactory.endor.disconnect"
                                    defaultMessage="Disconnect {name}"
                                    values={{ name: connection.label }}
                                  />
                                </WorkbenchButton>
                              </div>
                            ))}
                        </div>
                      </details>
                    )}
                  </>
                )}
              </div>
            </div>
          </Modal.Content>
        </Modal>
      )}
    </li>
  );
}
