import { useMutation } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";
import { FormattedMessage, useIntl } from "react-intl";
import { z } from "zod";

import {
  DefenseFactoryRequestError,
  manageWizDevice,
  type readWizAccounts,
} from "./client";
import type { PrivateImportIdentity } from "./private-import-scope";
import { ConnectedImportUnavailable } from "./report-scanner-findings";
import { WizProjectPreview } from "./report-scanner-snapshots";
import {
  ScannerAccessBlocked,
  ScannerAccountExpired,
  ScannerCanSubmit,
} from "./scanner-read-policy";
import { WorkbenchButton } from "./workbench/controls";

const uuid = z.string().uuid();
const filters = z.strictObject({
  containerRepository: z.strictObject({ equals: z.tuple([uuid]) }),
  resourceType: z.strictObject({
    equals: z.tuple([z.literal("CONTAINER_IMAGE")]),
  }),
});

function wizView(value: string) {
  try {
    const url = new URL(value.trim());
    if (
      url.origin !== "https://app.wiz.io" ||
      url.username ||
      url.password ||
      url.hash
    )
      return;
    const match =
      /^\/mt\/([^/]+)\/[a-zA-Z0-9_-]+\/findings\/vulnerability-findings\/?$/.exec(
        url.pathname,
      );
    const tenant = uuid.safeParse(match?.[1]);
    if (!tenant.success) return;
    for (const key of url.searchParams.keys()) {
      if (
        !["filters", "groupBy", "tenantsView"].includes(key) ||
        url.searchParams.getAll(key).length !== 1
      )
        return;
    }
    const group = url.searchParams.get("groupBy");
    const tenants = url.searchParams.get("tenantsView");
    if (
      (group !== null && group !== "[]") ||
      (tenants !== null && tenants !== "flat")
    )
      return;
    const parsed = filters.parse(
      JSON.parse(url.searchParams.get("filters") ?? ""),
    );
    return {
      tenant_id: tenant.data.toLowerCase(),
      repository_id: parsed.containerRepository.equals[0].toLowerCase(),
    };
  } catch {
    return;
  }
}

// The first-party sandbox's popup mode opens outside the app's blocking Settings dialog.
async function openWizDevicePopup(href: string): Promise<void> {
  const host = (
    window as Window & {
      openai?: {
        openExternal?: (link: {
          href: string;
          openMode: "popup";
          redirectUrl: false;
        }) => void | Promise<void>;
      };
    }
  ).openai;
  if (!host?.openExternal)
    throw new Error("Wiz authorization cannot be opened.");
  await host.openExternal({ href, openMode: "popup", redirectUrl: false });
}

type Connection = Awaited<ReturnType<typeof readWizAccounts>>;
type Challenge = {
  request: string;
  tenant?: string;
  url: string;
  expires: number;
  interval: number;
};

type Account = Connection["links"][number];

function accountName(account: Account) {
  const name = account.label.trim();
  return name &&
    name !== account.link_id &&
    name !== account.tenant_id &&
    !uuid.safeParse(name).success
    ? name
    : undefined;
}

export function wizAccountOption(account: Account, accounts: Account[]) {
  const name = accountName(account);
  if (name && accounts.filter((row) => accountName(row) === name).length === 1)
    return name;
  return [name, account.tenant_id ?? account.link_id]
    .filter(Boolean)
    .join(" · ");
}

export function WizRepositoryAccess({
  scope,
  connection,
  refresh,
  projectAccess,
  appsConnect,
}: {
  scope: PrivateImportIdentity;
  connection: Connection;
  refresh: () => Promise<unknown>;
  projectAccess: ReactNode;
  appsConnect: ReactNode;
}) {
  const intl = useIntl();
  const [method, setMethod] = useState<"project" | "view">("project");
  const [url, setUrl] = useState("");
  const [block, setBlock] = useState<string>();
  const view = method === "view" ? wizView(url) : undefined;
  const linked = connection.links.filter((row) => row.status === "linked");
  const link = view && linked.find((row) => row.tenant_id === view.tenant_id);
  const expiredView =
    !!view &&
    !link &&
    connection.links.some(
      (row) =>
        row.tenant_id === view.tenant_id && row.status === "reauth_required",
    );
  const onlyExpired =
    connection.links.length > 0 &&
    connection.links.every(
      (row) => row.tenant_id && row.status === "reauth_required",
    );
  const reconnectOnly = onlyExpired && (!view || expiredView);
  const account = view ? link : linked.length === 1 ? linked[0] : undefined;
  const name = account && accountName(account);
  const invalid = method === "view" && !!url.trim() && !view;
  return (
    <div className="df-wiz-import">
      <div data-scanner-selection className="df-wiz-connection">
        {account && (
          <p>
            {name ? (
              <FormattedMessage
                id="defenseFactory.wiz.connectedAccount"
                defaultMessage="Connected to {account}"
                values={{ account: name }}
              />
            ) : (
              <FormattedMessage
                id="defenseFactory.wiz.connected"
                defaultMessage="Connected to Wiz"
              />
            )}
          </p>
        )}
        <WizTenantAccess
          key={view?.tenant_id ?? "general"}
          view={view}
          connection={connection}
          refresh={refresh}
          appsConnect={appsConnect}
        />
      </div>
      {!reconnectOnly && (
        <fieldset data-scanner-selection className="df-wiz-method">
          <legend>
            <FormattedMessage
              id="defenseFactory.wiz.importFrom"
              defaultMessage="Import from"
            />
          </legend>
          <div>
            {(["project", "view"] as const).map((value) => (
              <label key={value}>
                <input
                  type="radio"
                  name="wiz-import-method"
                  checked={method === value}
                  onChange={() => {
                    setMethod(value);
                    setBlock(undefined);
                  }}
                />
                {value === "project" ? (
                  <FormattedMessage
                    id="defenseFactory.wiz.projectMethod"
                    defaultMessage="Project"
                  />
                ) : (
                  <FormattedMessage
                    id="defenseFactory.wiz.viewMethod"
                    defaultMessage="Saved Wiz view"
                  />
                )}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      {method === "project" ? (
        projectAccess
      ) : expiredView || reconnectOnly ? (
        <>
          {url.trim() && (
            <details className="df-wiz-management">
              <summary>
                <FormattedMessage
                  id="defenseFactory.wiz.viewMethod"
                  defaultMessage="Saved Wiz view"
                />
              </summary>
              <p className="break-all text-sm">{url}</p>
            </details>
          )}
          {linked.length > 0 && (
            <WorkbenchButton
              color="ghostSecondary"
              onClick={() => {
                setUrl("");
                setBlock(undefined);
              }}
            >
              <FormattedMessage
                id="defenseFactory.wiz.useAnotherView"
                defaultMessage="Use another saved view"
              />
            </WorkbenchButton>
          )}
        </>
      ) : (
        <>
          <label data-scanner-selection className="df-scanner-field">
            <FormattedMessage
              id="defenseFactory.wiz.viewUrl"
              defaultMessage="Saved view URL"
            />
            <input
              type="url"
              value={url}
              placeholder="https://app.wiz.io/…"
              aria-invalid={invalid}
              aria-describedby={invalid ? "wiz-view-help" : undefined}
              onChange={(event) => {
                setUrl(event.target.value);
                setBlock(undefined);
              }}
            />
          </label>
          {invalid && (
            <p id="wiz-view-help" role="status">
              <FormattedMessage
                id="defenseFactory.wiz.repositoryScopeHelp"
                defaultMessage="Use a Wiz vulnerability findings view filtered to one container repository and container images."
              />
            </p>
          )}
          {block ? (
            <ConnectedImportUnavailable reason={block} name="Wiz" />
          ) : view && link ? (
            <ScannerAccessBlocked.Provider value={setBlock}>
              <ScannerCanSubmit.Provider
                value={
                  connection.can_submit_selection !== false &&
                  link.can_submit_selection === true
                }
              >
                <ScannerAccountExpired.Provider value={refresh}>
                  <WizProjectPreview
                    key={JSON.stringify([link.link_id, view.repository_id])}
                    scope={scope}
                    link={link.link_id}
                    repository={view}
                    project={{
                      id: `wiz-repository/${view.tenant_id}/${view.repository_id}`,
                      name: intl.formatMessage({
                        id: "defenseFactory.wiz.repositoryImages",
                        defaultMessage: "Container images in this repository",
                      }),
                    }}
                  />
                </ScannerAccountExpired.Provider>
              </ScannerCanSubmit.Provider>
            </ScannerAccessBlocked.Provider>
          ) : linked.length > 0 && !view ? (
            <WorkbenchButton disabled>
              <FormattedMessage
                id="defenseFactory.wiz.previewFiltered"
                defaultMessage="Preview findings"
              />
            </WorkbenchButton>
          ) : null}
        </>
      )}
    </div>
  );
}

function WizTenantAccess({
  view,
  connection,
  refresh,
  appsConnect,
}: {
  view?: { tenant_id: string; repository_id: string };
  connection: Connection;
  refresh: () => Promise<unknown>;
  appsConnect: ReactNode;
}) {
  const tenant = view?.tenant_id;
  const deviceLinks = connection.links.filter(
    (row) => row.tenant_id && row.status === "linked",
  );
  const linked = connection.links.some((row) => row.status === "linked");
  const match = deviceLinks.find((row) => row.tenant_id === tenant);
  const expired = connection.links.filter(
    (row) => row.tenant_id && row.status === "reauth_required",
  );
  const needsSignIn = tenant
    ? expired.some((row) => row.tenant_id === tenant)
    : !linked && expired.length === 1;
  const requestedTenant =
    tenant ?? (needsSignIn ? expired[0]?.tenant_id : undefined);
  const [challenge, setChallenge] = useState<Challenge>();
  const [state, setState] = useState<
    "pending" | "denied" | "expired" | "failed" | "wrongTenant"
  >();
  // The refreshed Wiz link can arrive before our poll. Its revision is the completed request ID.
  if (
    challenge &&
    deviceLinks.some(
      (row) =>
        (!challenge.tenant || row.tenant_id === challenge.tenant) &&
        row.link_id.startsWith("wiz.") &&
        row.link_id.endsWith(`.${challenge.request}`),
    )
  ) {
    setChallenge(undefined);
    setState(undefined);
  }
  const start = useMutation({
    mutationFn: async () => {
      const request_id = crypto.randomUUID();
      const device = await manageWizDevice({
        provider: "wiz",
        operation: "wizDeviceBegin",
        ...(requestedTenant && { tenant_id: requestedTenant }),
        request_id,
      });
      if (
        device.status !== "started" ||
        !device.request_id ||
        !device.verification_uri_complete ||
        !device.expires_at
      )
        throw new Error("Incomplete sign-in");
      const expires = Date.parse(device.expires_at);
      if (!Number.isFinite(expires)) throw new Error("Invalid Wiz challenge");
      return {
        request: device.request_id,
        ...(requestedTenant && { tenant: requestedTenant }),
        url: device.verification_uri_complete,
        expires,
        interval: device.retry_after_seconds ?? 5,
      };
    },
    onSuccess: (next) => {
      setState("pending");
      setChallenge(next);
    },
  });
  const disconnect = useMutation({
    mutationFn: (id: string) =>
      manageWizDevice({
        provider: "wiz",
        operation: "wizDeviceDisconnect",
        link_id: id,
      }),
    onSuccess: async () => {
      setChallenge(undefined);
      setState(undefined);
      await refresh();
    },
  });
  const verifyLink = useMutation({ mutationFn: openWizDevicePopup });
  // Do not restart the provider challenge if a status read is interrupted.
  useEffect(() => {
    if (!challenge) return;
    let disposed = false;
    let timer: ReturnType<typeof setTimeout>;
    async function poll(active: Challenge) {
      if (Date.now() >= active.expires) {
        setState("expired");
        setChallenge(undefined);
        return;
      }
      try {
        const device = await manageWizDevice({
          provider: "wiz",
          operation: "wizDevicePoll",
          request_id: active.request,
          ...(active.tenant && { tenant_id: active.tenant }),
        });
        if (disposed) return;
        if (device.status === "pending") {
          timer = setTimeout(
            () => void poll(active),
            Math.max(1, device.retry_after_seconds ?? 5) * 1000,
          );
        } else if (device.status === "connected") {
          setChallenge(undefined);
          setState(undefined);
          await refresh();
        } else {
          setState(device.status === "denied" ? "denied" : "expired");
          setChallenge(undefined);
        }
      } catch (error) {
        if (disposed) return;
        if (
          error instanceof DefenseFactoryRequestError &&
          error.code === "wrong_wiz_tenant"
        ) {
          setState("wrongTenant");
          setChallenge(undefined);
        } else setState("failed");
      }
    }
    timer = setTimeout(
      () => void poll(challenge),
      Math.max(1, challenge.interval) * 1000,
    );
    return () => {
      disposed = true;
      clearTimeout(timer);
    };
  }, [challenge, refresh]);
  const signIn = !challenge && !match && (
    <WorkbenchButton
      disabled={start.isPending}
      color={linked && !view ? "ghostSecondary" : "primary"}
      onClick={() => start.mutate()}
    >
      {needsSignIn ? (
        <FormattedMessage
          id="defenseFactory.wiz.signInAgain"
          defaultMessage="Sign in to Wiz again"
        />
      ) : linked && !view ? (
        <FormattedMessage
          id="defenseFactory.wiz.connectAnother"
          defaultMessage="Connect another Wiz account"
        />
      ) : (
        <FormattedMessage
          id="defenseFactory.wiz.memberSignIn"
          defaultMessage="Sign in to Wiz"
        />
      )}
    </WorkbenchButton>
  );
  return (
    <>
      {(!linked || view) && signIn}
      {(linked || appsConnect) && (
        <details className="df-wiz-management">
          <summary>
            <FormattedMessage
              id="defenseFactory.wiz.manage"
              defaultMessage="Manage connection"
            />
          </summary>
          <div>
            {deviceLinks.map((account) => (
              <WorkbenchButton
                color="ghostSecondary"
                key={account.link_id}
                disabled={disconnect.isPending}
                onClick={() => disconnect.mutate(account.link_id)}
              >
                {deviceLinks.length === 1 ? (
                  <FormattedMessage
                    id="defenseFactory.wiz.disconnect"
                    defaultMessage="Disconnect"
                  />
                ) : (
                  <FormattedMessage
                    id="defenseFactory.wiz.disconnectAccount"
                    defaultMessage="Disconnect {account}"
                    values={{ account: wizAccountOption(account, deviceLinks) }}
                  />
                )}
              </WorkbenchButton>
            ))}
            {linked && !view && signIn}
            {appsConnect}
          </div>
        </details>
      )}
      {challenge && (
        <>
          <WorkbenchButton onClick={() => verifyLink.mutate(challenge.url)}>
            <FormattedMessage
              id="defenseFactory.wiz.openVerification"
              defaultMessage="Open Wiz to authorize"
            />
          </WorkbenchButton>
          {state === "pending" && (
            <p role="status">
              <FormattedMessage
                id="defenseFactory.wiz.awaiting"
                defaultMessage="Waiting for authorization in Wiz."
              />
            </p>
          )}
          {state === "failed" && (
            <WorkbenchButton
              onClick={() => {
                setState("pending");
                setChallenge({ ...challenge });
              }}
            >
              <FormattedMessage
                id="defenseFactory.wiz.retryDevice"
                defaultMessage="Check sign-in again"
              />
            </WorkbenchButton>
          )}
        </>
      )}
      {state === "wrongTenant" && (
        <p role="alert">
          <FormattedMessage
            id="defenseFactory.wiz.wrongTenant"
            defaultMessage="Wiz authorized a different tenant. Switch to the tenant from your URL in Wiz, then sign in again."
          />
        </p>
      )}
      {(state === "expired" || state === "denied") && (
        <p role="status">
          <FormattedMessage
            id="defenseFactory.wiz.deviceEnded"
            defaultMessage="Wiz sign-in ended. Start a new sign-in to connect this tenant."
          />
        </p>
      )}
      {(start.isError || disconnect.isError || verifyLink.isError) && (
        <p role="alert">
          <FormattedMessage
            id="defenseFactory.wiz.deviceFailed"
            defaultMessage="The Wiz connection request failed. Please try again."
          />
        </p>
      )}
    </>
  );
}
