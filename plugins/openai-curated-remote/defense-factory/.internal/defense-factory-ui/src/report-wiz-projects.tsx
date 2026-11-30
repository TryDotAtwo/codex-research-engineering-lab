import {
  skipToken,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useState } from "react";
import { FormattedMessage } from "react-intl";
import {
  DefenseFactoryRequestError,
  readScannerAccounts,
  openScannerConnectionSheet,
  readWizAccounts,
} from "./client";
import type { PrivateImportIdentity } from "./private-import-scope";
import { WorkbenchButton } from "./workbench/controls";

import { useScannerSetup } from "./scanner-setup";
import { wizAccountOption } from "./report-wiz-repository";
import { ScannerProjectAccess } from "./report-scanner-snapshots";
import {
  ScannerAccessBlocked,
  ScannerCanSubmit,
  ScannerAccountExpired,
  useScannerAccessBlock,
  scannerAccessBlock,
} from "./scanner-read-policy";
import {
  ConnectedImportUnavailable,
  ScannerProjectReadError,
} from "./report-scanner-findings";

const privateRead = {
  retry: false,
  gcTime: 0,
  staleTime: 0,
  refetchOnMount: "always",
  refetchOnWindowFocus: true,
} as const;

export function ScopedScannerAccess({
  scope,
  provider,
  name,
  canImportFile,
}: {
  scope: PrivateImportIdentity;
  provider: "wiz" | "snyk" | "endor";
  name: string;
  canImportFile: boolean;
}) {
  const client = useQueryClient();
  const key = ["scanner-host-approval-required", scope, provider];
  const denial = useQuery<boolean>({
    queryKey: key,
    queryFn: skipToken,
    staleTime: Infinity,
    gcTime: Infinity,
  });
  const [unavailable, setUnavailable] = useState<string>();
  if (denial.data)
    return (
      <p role="status">
        {canImportFile ? (
          <FormattedMessage
            id="defenseFactory.scanner.approvalRequired"
            defaultMessage="Your workspace requires approval for each {name} read. Export a report from {name}, then choose Upload file in Settings."
            values={{ name }}
          />
        ) : (
          <FormattedMessage
            id="defenseFactory.scanner.approvalRequiredNoUpload"
            defaultMessage="Your workspace requires approval for each {name} read. Export a report from {name} to import it in an app with file import enabled."
            values={{ name }}
          />
        )}
      </p>
    );
  if (unavailable === "approval_policy_unavailable")
    return (
      <p role="status">
        <FormattedMessage
          id="defenseFactory.scanner.approvalPolicyUnavailable"
          defaultMessage="This installation couldn’t verify the workspace policy for reading {name}. Export a report from {name} to import the findings from a file."
          values={{ name }}
        />
      </p>
    );
  if (unavailable)
    return <ConnectedImportUnavailable reason={unavailable} name={name} />;
  return (
    <ScannerAccessBlocked.Provider
      value={(reason) => {
        if (reason === "host_approval_required") client.setQueryData(key, true);
        else setUnavailable(reason);
      }}
    >
      <div data-scanner-import className="contents">
        {provider === "wiz" ? (
          <Accounts scope={scope} />
        ) : (
          <RegisteredAccounts scope={scope} provider={provider} />
        )}
      </div>
    </ScannerAccessBlocked.Provider>
  );
}

function accountLinks(
  links: Awaited<ReturnType<typeof readScannerAccounts>>["links"],
  expiredLink: string | null,
) {
  return links.map((link) =>
    link.link_id === expiredLink && link.status === "linked"
      ? { ...link, status: "reauth_required" as const }
      : link,
  );
}
function RegisteredAccounts({
  scope,
  provider,
}: {
  scope: PrivateImportIdentity;
  provider: "snyk" | "endor";
}) {
  const [expiredLink, setExpiredLink] = useState<string | null>(null);
  const [link, setLink] = useState("");
  const query = useQuery({
    ...privateRead,
    queryKey: ["scanner-import-accounts", scope, provider],
    queryFn: () => readScannerAccounts(provider),
  });

  const connectedImportUnavailable = query.data?.can_submit_selection === false;
  const { setupReference, canReconnect, relist } = useScannerSetup(
    scope,
    provider,
    query.data,
    expiredLink,
  );
  const setup = useMutation({
    mutationFn: openScannerConnectionSheet,
    onSettled: (result, error) => {
      if (result === "connected") setExpiredLink(null);
      if (result === "relist") relist?.();
      if (!scannerAccessBlock(error)) void query.refetch();
    },
  });
  if (useScannerAccessBlock(query.error, setup.error)) return null;
  if (query.isFetching) return <Checking />;
  const status = query.error || !query.data ? "unavailable" : query.data.status;
  if (status !== "available")
    return (
      <p role="status">
        <FormattedMessage
          id="defenseFactory.scanner.unavailable"
          defaultMessage="{status, select, unregistered {No connector is registered here.} disabled {This connector is disabled.} other {Account access could not be verified here.}}"
          values={{ status }}
        />
      </p>
    );
  const accounts = accountLinks(query.data?.links ?? [], expiredLink);
  const linked = accounts.filter((account) => account.status === "linked");
  const singleConnection =
    accounts.length === 1 &&
    linked.length === 1 &&
    (provider === "endor" ||
      (provider === "snyk" &&
        query.data?.can_connect_snyk_api_key === true &&
        query.data.app_id === null));
  const selected = singleConnection
    ? linked[0]
    : linked.find((account) => account.link_id === link);
  const canSubmit =
    !connectedImportUnavailable &&
    !!selected &&
    selected.can_submit_selection !== false;
  const showUnavailable = selected
    ? !canSubmit
    : connectedImportUnavailable &&
      (linked.length > 0 || !(setupReference || canReconnect));
  return (
    <ScannerCanSubmit.Provider value={canSubmit}>
      {showUnavailable && (
        <ConnectedImportUnavailable
          reason={
            selected?.submit_unavailable_reason ??
            query.data?.submit_unavailable_reason
          }
          name={provider === "snyk" ? "Snyk" : "Endor Labs"}
        />
      )}
      {provider === "snyk" &&
        setupReference &&
        !linked.length &&
        !accounts.some((account) => account.status === "reauth_required") && (
          <WorkbenchButton
            disabled={setup.isPending}
            onClick={() => setup.mutate({ provider, setupReference })}
          >
            <FormattedMessage
              id="defenseFactory.scanner.openSetup"
              defaultMessage="Set up {provider}"
              values={{ provider: "Snyk" }}
            />
          </WorkbenchButton>
        )}
      {setup.isError && (
        <p role="status">
          <FormattedMessage
            id="defenseFactory.scanner.setupFailed"
            defaultMessage="Setup did not confirm access."
          />
        </p>
      )}
      {accounts.length > linked.length && (
        <ul data-scanner-selection>
          {accounts
            .filter((account) => account.status !== "linked")
            .map((account) => (
              <li key={account.link_id}>
                <FormattedMessage
                  id="defenseFactory.wiz.accountStatus"
                  defaultMessage="{status, select, linked {{label}} reauth_required {{label} (sign-in required)} insufficient_scope {{label} (additional access required)} other {{label} (unavailable)}}"
                  values={{ label: account.label, status: account.status }}
                />
                {provider === "snyk" &&
                  canReconnect &&
                  account.status === "reauth_required" && (
                    <WorkbenchButton
                      disabled={setup.isPending}
                      onClick={() =>
                        setup.mutate({
                          provider,
                          reauthorizeLinkId: account.link_id,
                        })
                      }
                    >
                      <FormattedMessage
                        id="defenseFactory.wiz.reauthorize"
                        defaultMessage="Sign in again to {account}"
                        values={{ account: account.label }}
                      />
                    </WorkbenchButton>
                  )}
              </li>
            ))}
        </ul>
      )}
      {!accounts.length && (
        <p>
          <FormattedMessage
            id="defenseFactory.scanner.noAccounts"
            defaultMessage="No accounts are available to you here."
          />
        </p>
      )}
      {linked.length > 0 && (
        <>
          {!singleConnection && (
            <label data-scanner-selection className="df-scanner-field text-sm">
              <FormattedMessage
                id="defenseFactory.scanner.accountChoice"
                defaultMessage="{provider} account"
                values={{
                  provider: provider === "snyk" ? "Snyk" : "Endor Labs",
                }}
              />
              <select
                value={selected?.link_id ?? ""}
                onChange={(e) => setLink(e.target.value)}
              >
                <option value="">
                  <FormattedMessage
                    id="defenseFactory.wiz.chooseAccount"
                    defaultMessage="Choose an account"
                  />
                </option>
                {linked.map((account) => (
                  <option key={account.link_id} value={account.link_id}>
                    {account.label}
                  </option>
                ))}
              </select>
            </label>
          )}
          {selected && (
            <ScannerAccountExpired.Provider
              value={() => setExpiredLink(selected.link_id)}
            >
              <ScannerProjectAccess
                key={JSON.stringify([scope, selected.link_id])}
                provider={provider}
                scope={scope}
                link={selected.link_id}
              />
            </ScannerAccountExpired.Provider>
          )}
        </>
      )}
    </ScannerCanSubmit.Provider>
  );
}

function Accounts({ scope }: { scope: PrivateImportIdentity }) {
  const [expiredLink, setExpiredLink] = useState<string | null>(null);
  const [linkId, setLinkId] = useState("");
  const query = useQuery({
    ...privateRead,
    queryKey: ["wiz-import-accounts", scope],
    queryFn: readWizAccounts,
  });
  const connectedImportUnavailable = query.data?.can_submit_selection === false;
  const { setupReference, canReconnect, relist } = useScannerSetup(
    scope,
    "wiz",
    query.data,
    expiredLink,
  );
  const setup = useMutation({
    mutationFn: openScannerConnectionSheet,
    onMutate: () => setLinkId(""),
    onSettled: (result, error) => {
      if (result === "connected") setExpiredLink(null);
      if (result === "relist") relist?.();
      if (!scannerAccessBlock(error)) void query.refetch();
    },
  });
  if (useScannerAccessBlock(query.error, setup.error)) return null;
  if (query.isFetching && !query.isFetchedAfterMount) return <Checking />;
  if (query.error || !query.data || query.data.status !== "available")
    return <Unavailable error={query.error} />;
  const links = accountLinks(query.data.links, expiredLink);
  const deviceImport = query.data.can_connect_wiz_device === true;
  const onlyAccount =
    deviceImport && links.length === 1 && links[0].status === "linked";
  const selected = onlyAccount
    ? links[0]
    : links.find((link) => link.link_id === linkId && link.status === "linked");
  const canSubmit =
    !connectedImportUnavailable &&
    !!selected &&
    selected.can_submit_selection !== false;
  const showUnavailable = selected
    ? !canSubmit
    : connectedImportUnavailable &&
      (links.some((link) => link.status === "linked") ||
        !(setupReference || canReconnect));
  return (
    <ScannerCanSubmit.Provider value={canSubmit}>
      {showUnavailable && (
        <ConnectedImportUnavailable
          reason={
            selected?.submit_unavailable_reason ??
            query.data.submit_unavailable_reason
          }
          name="Wiz"
        />
      )}
      {!links.length &&
        (setupReference ? (
          <WorkbenchButton
            disabled={query.isFetching || setup.isPending}
            onClick={() => setup.mutate({ provider: "wiz", setupReference })}
          >
            <FormattedMessage
              id="defenseFactory.wiz.connect"
              defaultMessage="Connect Wiz"
            />
          </WorkbenchButton>
        ) : (
          <p className="text-sm">
            <FormattedMessage
              id="defenseFactory.wiz.noAccounts"
              defaultMessage="There are no Wiz accounts available to you."
            />
          </p>
        ))}
      {canReconnect &&
        links
          .filter((link) => link.status === "reauth_required")
          .map((link) => (
            <WorkbenchButton
              key={link.link_id}
              data-scanner-selection
              disabled={query.isFetching || setup.isPending}
              onClick={() =>
                setup.mutate({
                  provider: "wiz",
                  reauthorizeLinkId: link.link_id,
                })
              }
            >
              <FormattedMessage
                id="defenseFactory.wiz.reauthorize"
                defaultMessage="Sign in again to {account}"
                values={{ account: link.label }}
              />
            </WorkbenchButton>
          ))}
      {(setup.isError || setup.data === "cancelled") && (
        <p role="status" className="text-sm">
          <FormattedMessage
            id="defenseFactory.wiz.setupIncomplete"
            defaultMessage="Wiz setup did not finish."
          />
        </p>
      )}
      {links.length > 0 &&
        !onlyAccount &&
        !(
          deviceImport &&
          links.length === 1 &&
          links[0].tenant_id &&
          links[0].status === "reauth_required"
        ) && (
          <label data-scanner-selection className="df-scanner-field text-sm">
            <FormattedMessage
              id="defenseFactory.wiz.account"
              defaultMessage="Wiz account"
            />
            <select
              value={selected?.link_id ?? ""}
              disabled={query.isFetching}
              onChange={(event) => setLinkId(event.target.value)}
            >
              <option value="">
                <FormattedMessage
                  id="defenseFactory.wiz.chooseAccount"
                  defaultMessage="Choose an account"
                />
              </option>
              {links.map((link) => (
                <option
                  key={link.link_id}
                  value={link.link_id}
                  disabled={link.status !== "linked"}
                >
                  <FormattedMessage
                    id="defenseFactory.wiz.accountStatus"
                    defaultMessage="{status, select, linked {{label}} reauth_required {{label} (sign-in required)} insufficient_scope {{label} (additional access required)} other {{label} (unavailable)}}"
                    values={{
                      status: link.status,
                      label: deviceImport
                        ? wizAccountOption(link, links)
                        : link.label,
                    }}
                  />
                </option>
              ))}
            </select>
          </label>
        )}
      {selected && (
        <ScannerAccountExpired.Provider
          value={
            deviceImport && selected.tenant_id
              ? query.refetch
              : () => setExpiredLink(selected.link_id)
          }
        >
          <ScannerProjectAccess
            provider="wiz"
            checkingAccount={query.isFetching}
            canFilterWiz={query.data.can_connect_wiz_device === true}
            key={JSON.stringify([scope, selected.link_id])}
            link={selected.link_id}
            scope={scope}
          />
        </ScannerAccountExpired.Provider>
      )}
    </ScannerCanSubmit.Provider>
  );
}

function Checking() {
  return (
    <p role="status" className="text-sm">
      <FormattedMessage
        id="defenseFactory.wiz.checking"
        defaultMessage="Checking access…"
      />
    </p>
  );
}
function Unavailable({ error }: { error: Error | null }) {
  if (
    error instanceof DefenseFactoryRequestError &&
    error.status === 409 &&
    error.code === "project_selection_changed"
  )
    return <ScannerProjectReadError error={error} />;
  if (
    error instanceof DefenseFactoryRequestError &&
    error.code === "action_forbidden"
  )
    return (
      <p role="status" className="text-sm">
        <FormattedMessage
          id="defenseFactory.wiz.projectReadDenied"
          defaultMessage="This account cannot read Wiz projects here."
        />
      </p>
    );
  return (
    <p role="status" className="text-sm">
      <FormattedMessage
        id="defenseFactory.wiz.unavailable"
        defaultMessage="Wiz project access could not be verified."
      />
    </p>
  );
}
