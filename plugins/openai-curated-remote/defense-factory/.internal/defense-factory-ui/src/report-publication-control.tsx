import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { FormattedMessage } from "react-intl";
import { z } from "zod";
import type { DefenseFactoryImportContext } from "./native-imports";
import { getImportUploads, securityClient } from "./client";
import { ActivePublicationGrants } from "./report-active-publication-grants";
import { ImportRepositoryPicker } from "./import-repository-picker";
import { loadRepositoryEnvironments } from "./repository-connector";
import type { PrivateImportIdentity } from "./private-import-scope";
import { storageKey } from "./pending-import-request";
import { WorkbenchButton } from "./workbench/controls";

const destination = z.object({
  type: z.literal("repository"),
  repo_id: z.string().min(1),
  repo_connector_id: z.string().min(1),
  environment_id: z.string().min(1),
});
const permissionSchema = z.object({
  request_id: z.string().uuid(),
  import_id: z.string().regex(/^import_[0-9a-f]{32}$/),
  audience_workspace_id: z.string().min(1),
  evidence: z.literal("assessed_finding_and_source_v1"),
  destinations: z.array(destination).min(1).max(100),
});
const journalSchema = z.object({
  permission: permissionSchema,
  contextVersion: z.string().min(1),
  grantedAt: z.string().nullable(),
  expiresAt: z.string().nullable(),
  revoked: z.boolean(),
  rejected: z.literal(true).optional(),
  labels: z.record(z.string(), z.string()),
});
type Destination = z.infer<typeof destination>;
type Journal = z.infer<typeof journalSchema>;

function EnvironmentChoice({
  scopeKey,
  repo,
  atLimit,
  add,
}: {
  scopeKey: string;
  atLimit: boolean;
  repo: { id: string; connector: string; name: string };
  add: (destination: Destination, label: string) => void;
}) {
  const [id, setId] = useState("");
  const query = useQuery({
    queryKey: [
      "import-publication-environments",
      scopeKey,
      repo.id,
      repo.connector,
    ],
    queryFn: () =>
      loadRepositoryEnvironments(securityClient, repo.id, repo.connector),
    retry: false,
    gcTime: 0,
    refetchOnMount: "always",
  });
  const options =
    query.isFetchedAfterMount && !query.isFetching && !query.error
      ? (query.data ?? [])
      : [];
  const chosen = options.find((x) => x.id === id);
  return (
    <>
      <label>
        <FormattedMessage
          id="defenseFactory.grant.environment"
          defaultMessage="Publication environment"
        />
        <select
          className="block max-w-full"
          value={chosen?.id ?? ""}
          onChange={(e) => setId(e.target.value)}
        >
          <option value="">—</option>
          {options.map((e) => (
            <option key={e.id} value={e.id}>
              {e.label}
            </option>
          ))}
        </select>
      </label>
      {query.isError && (
        <p role="alert">
          <FormattedMessage
            id="defenseFactory.grant.environmentError"
            defaultMessage="Environment access could not be verified."
          />
        </p>
      )}
      {query.isSuccess && !query.isFetching && !options.length && (
        <p>
          <FormattedMessage
            id="defenseFactory.grant.noEnvironment"
            defaultMessage="No accessible environment matches this repository and connection."
          />
        </p>
      )}
      <WorkbenchButton
        disabled={!chosen || atLimit}
        onClick={() => {
          if (chosen && !atLimit)
            add(
              {
                type: "repository",
                repo_id: repo.id,
                repo_connector_id: repo.connector,
                environment_id: chosen.id,
              },
              repo.name + " · " + chosen.label,
            );
        }}
      >
        <FormattedMessage
          id="defenseFactory.grant.add"
          defaultMessage="Add publication destination"
        />
      </WorkbenchButton>
      {atLimit && (
        <p>
          <FormattedMessage
            id="defenseFactory.grant.limit"
            defaultMessage="You can select up to 100 repositories. Remove one to add another."
          />
        </p>
      )}
    </>
  );
}

function PublicationEditor({
  jobId,
  workspace,
  contextVersion,
  canCreate,
  canManage,
  scopeKey,
}: {
  jobId: string;
  workspace: string;
  contextVersion: string;
  canCreate: boolean;
  canManage: boolean;
  scopeKey: string;
}) {
  const [saved, setSaved] = useState<Journal | null>(() => {
    try {
      const r = journalSchema.safeParse(
        JSON.parse(sessionStorage.getItem(scopeKey) ?? "null"),
      );
      return r.success &&
        r.data.permission.import_id === jobId &&
        r.data.permission.audience_workspace_id === workspace
        ? r.data
        : null;
    } catch {
      return null;
    }
  });
  const [destinations, setDestinations] = useState<Destination[]>([]);
  const [labels, setLabels] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState<{
    status?: number;
    code: string;
    action: "grant" | "revoke";
  }>();
  const [receiptStorageFailed, setReceiptStorageFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const [grantRevision, setGrantRevision] = useState(0);
  const selected = saved?.permission.destinations ?? destinations;
  const expired =
    !!saved?.grantedAt &&
    !!saved.expiresAt &&
    Date.parse(saved.expiresAt) <= Date.now();
  const closed = saved?.revoked || saved?.rejected || expired;
  function startNewRequest() {
    if (!closed || !saved || running.current) return;
    try {
      const stored = sessionStorage.getItem(scopeKey);
      if (
        stored !== null &&
        journalSchema.parse(JSON.parse(stored)).permission.request_id !==
          saved.permission.request_id
      ) {
        setFailure({ action: "grant", code: "invalid_saved_request" });
        return;
      }
      sessionStorage.removeItem(scopeKey);
      setSaved(null);
      setDestinations([]);
      setLabels({});
      setFailure(undefined);
      setReceiptStorageFailed(false);
    } catch {
      setFailure({ action: "grant", code: "request_not_sent" });
    }
  }
  function confirmReceipt(value: Journal) {
    setSaved(value);
    try {
      sessionStorage.setItem(scopeKey, JSON.stringify(value));
      setReceiptStorageFailed(false);
    } catch {
      setReceiptStorageFailed(true);
    }
  }
  async function act(action: "grant" | "revoke") {
    if (
      running.current ||
      closed ||
      (action === "revoke" && (!canManage || !saved)) ||
      (action === "grant" && (!canCreate || !selected.length))
    )
      return;
    let entry = saved;
    if (
      action === "grant" &&
      entry &&
      (entry.grantedAt || entry.contextVersion !== contextVersion)
    )
      return;
    running.current = true;
    setBusy(true);
    setFailure(undefined);
    let sent = false;
    try {
      if (!entry) {
        const raw = sessionStorage.getItem(scopeKey);
        if (raw !== null) {
          const previous = journalSchema.safeParse(JSON.parse(raw));
          if (
            !previous.success ||
            previous.data.permission.import_id !== jobId ||
            previous.data.permission.audience_workspace_id !== workspace
          ) {
            setFailure({ action, code: "invalid_saved_request" });
            return;
          }
          setSaved(previous.data);
          return;
        }
        entry = {
          permission: {
            request_id: crypto.randomUUID(),
            import_id: jobId,
            audience_workspace_id: workspace,
            evidence: "assessed_finding_and_source_v1",
            destinations: [...destinations],
          },
          contextVersion,
          grantedAt: null,
          expiresAt: null,
          revoked: false,
          labels,
        };
        sessionStorage.setItem(scopeKey, JSON.stringify(entry));
        setSaved(entry);
      }
      const files = await getImportUploads();
      if (!files) {
        setFailure({ code: "unsupported_host", action });
        return;
      }
      try {
        const current = await files.getContext();
        if (current.context_version !== contextVersion || !current.can_read) {
          setFailure({ status: 412, code: "context_changed", action });
          return;
        }
        if (action === "revoke") {
          if (current.nativeReportPublicationManagementVersion !== 1) {
            setFailure({ code: "unsupported_host", action });
            return;
          }
          sent = true;
          const result = await files.revokeReportPublication?.(
            jobId,
            entry.permission.request_id,
            contextVersion,
          );
          if (!result) {
            setFailure({ code: "unsupported_host", action });
            return;
          }
          if (result.status !== "ok") {
            setFailure({
              action,
              status: result.httpStatus,
              code: result.code,
            });
            return;
          }
          const closed = { ...entry, revoked: true };
          confirmReceipt(closed);
          setGrantRevision((value) => value + 1);
        } else {
          if (current.nativeReportPublicationVersion !== 1) {
            setFailure({ code: "unsupported_host", action });
            return;
          }
          sent = true;
          const result = await files.grantReportPublication?.(
            jobId,
            entry.permission,
            entry.contextVersion,
          );
          if (!result) {
            setFailure({ code: "unsupported_host", action });
            return;
          }
          if (result.status !== "ok") {
            // A denied replay can follow a successful request whose acknowledgment was lost.
            if (!saved && [403, 404, 422].includes(result.httpStatus ?? 0)) {
              confirmReceipt({ ...entry, rejected: true });
            }
            setFailure({
              action,
              status: result.httpStatus,
              code: result.code,
            });
            return;
          }
          const accepted = {
            ...entry,
            grantedAt: result.grant.granted_at,
            expiresAt: result.grant.execution_expires_at,
            revoked: !!result.grant.revoked_at,
          };
          confirmReceipt(accepted);
          setGrantRevision((value) => value + 1);
        }
      } finally {
        await files.cancel().catch(() => {});
      }
    } catch {
      setFailure({
        action,
        code: sent ? "response_unconfirmed" : "request_not_sent",
      });
    } finally {
      running.current = false;
      setBusy(false);
    }
  }
  const management = canManage ? (
    <ActivePublicationGrants
      key={grantRevision}
      jobId={jobId}
      workspace={workspace}
      scopeKey={scopeKey}
      contextVersion={contextVersion}
      onRevoked={(id) => {
        if (saved?.permission.request_id === id)
          confirmReceipt({ ...saved, revoked: true });
      }}
    />
  ) : null;
  if (!canCreate) return management;
  return (
    <div className="flex min-w-0 flex-col items-start gap-2 text-sm">
      <p>
        <FormattedMessage
          id="defenseFactory.grant.terms"
          defaultMessage="Allow reportable assessments from run {run} and their source evidence to be shared with workspace {workspace} in the destinations below. The deadline to publish is 24 hours after the original grant."
          values={{ run: jobId, workspace }}
        />
      </p>
      {management}
      {!saved && (
        <ImportRepositoryPicker scopeKey={scopeKey}>
          {(repo) => (
            <EnvironmentChoice
              key={repo.id + repo.connector}
              scopeKey={scopeKey}
              repo={repo}
              atLimit={
                destinations.length >= 100 &&
                !destinations.some(
                  (d) =>
                    d.repo_id === repo.id &&
                    d.repo_connector_id === repo.connector,
                )
              }
              add={(target, label) => {
                setDestinations((old) => [
                  ...old.filter(
                    (d) =>
                      d.repo_id !== target.repo_id ||
                      d.repo_connector_id !== target.repo_connector_id,
                  ),
                  target,
                ]);
                setLabels((old) => ({
                  ...old,
                  [target.environment_id]: label,
                }));
              }}
            />
          )}
        </ImportRepositoryPicker>
      )}
      <ul>
        {selected.map((d) => (
          <li
            key={JSON.stringify([d.repo_id, d.repo_connector_id])}
            className="break-all"
          >
            <strong>{(saved?.labels ?? labels)[d.environment_id]}</strong>{" "}
            {d.repo_id} · {d.repo_connector_id} · {d.environment_id}{" "}
            {!saved && (
              <WorkbenchButton
                onClick={() =>
                  setDestinations(selected.filter((item) => item !== d))
                }
              >
                <FormattedMessage
                  id="defenseFactory.grant.remove"
                  defaultMessage="Remove"
                />
              </WorkbenchButton>
            )}
          </li>
        ))}
      </ul>
      {closed ? (
        <>
          <p role="status">
            {saved?.revoked ? (
              <FormattedMessage
                id="defenseFactory.grant.closed"
                defaultMessage="Permission revoked."
              />
            ) : saved?.rejected ? (
              <FormattedMessage
                id="defenseFactory.grant.rejected"
                defaultMessage="Permission request rejected."
              />
            ) : (
              <FormattedMessage
                id="defenseFactory.grant.expired"
                defaultMessage="The publication permission has expired."
              />
            )}
          </p>
          <WorkbenchButton onClick={startNewRequest}>
            <FormattedMessage
              id="defenseFactory.grant.startNew"
              defaultMessage="Start a new permission request"
            />
          </WorkbenchButton>
        </>
      ) : (
        <>
          {saved?.grantedAt && (
            <p role="status">
              <FormattedMessage
                id="defenseFactory.grant.accepted"
                defaultMessage="Last confirmed grant: {granted}. Execution deadline: {expires}."
                values={{
                  granted: saved.grantedAt,
                  expires: saved.expiresAt,
                }}
              />
            </p>
          )}
          {saved && !saved.grantedAt && !failure && (
            <p>
              {canManage ? (
                <FormattedMessage
                  id="defenseFactory.grant.unknown"
                  defaultMessage="This request has no confirmed grant receipt. You can retry or revoke this same request."
                />
              ) : (
                <FormattedMessage
                  id="defenseFactory.grant.unknownRetry"
                  defaultMessage="This request has no confirmed grant receipt. You can retry this same request."
                />
              )}
            </p>
          )}
          {!saved?.grantedAt && (
            <WorkbenchButton
              disabled={
                busy ||
                !selected.length ||
                (!!saved && saved.contextVersion !== contextVersion)
              }
              onClick={() => void act("grant")}
            >
              {saved ? (
                <FormattedMessage
                  id="defenseFactory.grant.retry"
                  defaultMessage="Retry same permission request"
                />
              ) : (
                <FormattedMessage
                  id="defenseFactory.grant.confirm"
                  defaultMessage="Allow publication for these destinations"
                />
              )}
            </WorkbenchButton>
          )}
          {saved && canManage && (
            <WorkbenchButton disabled={busy} onClick={() => void act("revoke")}>
              <FormattedMessage
                id="defenseFactory.grant.revoke"
                defaultMessage="Revoke this permission"
              />
            </WorkbenchButton>
          )}
        </>
      )}
      {receiptStorageFailed && (
        <p role="status">
          <FormattedMessage
            id="defenseFactory.grant.receiptNotSaved"
            defaultMessage="The service confirmed this change, but this tab could not save the receipt."
          />
        </p>
      )}
      {failure && (
        <p role="alert">
          <FormattedMessage
            id="defenseFactory.grant.failure"
            defaultMessage="{reason, select, denied {Permission or destination access was denied.} context {The workspace context changed. Reopen this run.} unavailable {The report or destination is unavailable.} unknown {The service did not confirm the outcome.} other {The request could not be completed.}} {code}"
            values={{
              reason:
                failure.status === 401 || failure.status === 403
                  ? "denied"
                  : failure.status === 412
                    ? "context"
                    : failure.status === 404
                      ? "unavailable"
                      : (failure.status ?? 0) >= 500 ||
                          failure.code === "response_unconfirmed"
                        ? "unknown"
                        : "other",
              code: failure.code,
            }}
          />
        </p>
      )}
    </div>
  );
}

export function ReportPublicationControl({
  jobId,
  context,
  scope,
}: {
  jobId: string;
  context: DefenseFactoryImportContext;
  scope: PrivateImportIdentity;
}) {
  const [open, setOpen] = useState(false);
  if (
    (context.nativeReportPublicationManagementVersion !== 1 &&
      context.nativeReportPublicationVersion !== 1) ||
    !context.can_read ||
    !scope.workspaceId
  )
    return null;
  const scopeKey = storageKey(scope) + ":publication:" + jobId;
  return (
    <section className="my-3">
      <WorkbenchButton aria-expanded={open} onClick={() => setOpen(!open)}>
        <FormattedMessage
          id="defenseFactory.grant.control"
          defaultMessage="Publication permission"
        />
      </WorkbenchButton>
      {open && (
        <PublicationEditor
          key={scopeKey}
          scopeKey={scopeKey}
          canManage={context.nativeReportPublicationManagementVersion === 1}
          canCreate={context.nativeReportPublicationVersion === 1}
          contextVersion={context.context_version}
          jobId={jobId}
          workspace={scope.workspaceId}
        />
      )}
    </section>
  );
}
