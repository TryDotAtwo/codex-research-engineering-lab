import { Modal } from "@oai/ds/ui/modal";
import { useMutation, useQuery } from "@tanstack/react-query";
import { githubAdvisoryIds } from "@oai/first-party-plugin-bridge/defense-factory";
import { useEffect, useRef, useState } from "react";
import { FormattedMessage, useIntl } from "react-intl";

import { AssessmentRevisionPicker } from "./assessment-revision-picker";
import {
  DefenseFactoryRequestError,
  readScannerAccounts,
  readScannerImportCapabilities,
  reviewGithubAdvisories,
  submitScannerSelection,
} from "./client";
import { ConnectedScannerConfirmation } from "./connected-scanner-confirmation";
import { GithubConnectionSettings } from "./github-connection-settings";
import { ExternalLink } from "./link";
import { RepositoryScannerImport } from "./repository-scanner-import";
import { PUBLIC_GITHUB_CONNECTOR_ID } from "./repository-connector";
import { ImportRepositoryPicker } from "./import-repository-picker";
import type { PrivateImportIdentity } from "./private-import-scope";
import { ScannerProviderMark } from "./scanner-provider-mark";
import {
  parseStoredScannerRequest,
  type ScannerSelectionRequest,
} from "./scanner-selection-request";
import { WorkbenchButton, WorkbenchLink } from "./workbench/controls";
import { WorkbenchIcon } from "./workbench/icons";

type Props = { scope: PrivateImportIdentity; contextVersion: string };
type ReviewInput = Parameters<typeof reviewGithubAdvisories>[0];

export function GithubAdvisoryIntegration({ scope, contextVersion }: Props) {
  const intl = useIntl();
  const [open, setOpen] = useState(false);
  const [all, setAll] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const connection = useQuery({
    queryKey: ["github-advisory-connection", scope, contextVersion],
    queryFn: () => readScannerAccounts("github"),
    retry: false,
    gcTime: 0,
  });
  const available =
    !connection.isError && connection.data?.status === "available";
  const capabilities = useQuery({
    queryKey: [
      "github-published-advisories-capabilities",
      scope,
      contextVersion,
    ],
    queryFn: () =>
      readScannerImportCapabilities(
        "github",
        PUBLIC_GITHUB_CONNECTOR_ID,
        contextVersion,
      ),
    enabled: available,
    retry: false,
    gcTime: 0,
  });
  const canImportAll =
    available &&
    !capabilities.isError &&
    capabilities.data?.can_import_repository === true;
  const canImportIds =
    available && connection.data?.can_submit_selection === true;
  if (!canImportIds && !canImportAll) return null;
  return (
    <li className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] sm:grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-4 py-3">
      <ScannerProviderMark provider="github" />
      <div className="min-w-0">
        <h3 className="text-sm font-medium">GitHub Security Advisories</h3>
        <p className="text-sm text-secondary">
          <FormattedMessage
            id="defenseFactory.ghsa.description"
            defaultMessage="Assess public advisories against a connected repository."
          />
        </p>
      </div>
      <WorkbenchButton
        ref={trigger}
        className="col-start-2 justify-self-start sm:col-start-auto"
        color="outlineSurface"
        onClick={() => {
          setAll(!canImportIds);
          setOpen(true);
        }}
      >
        <FormattedMessage
          id="defenseFactory.ghsa.useRepository"
          defaultMessage="Use connected repository"
        />
      </WorkbenchButton>
      {open && (
        <Modal open onOpenChange={setOpen}>
          <Modal.Content
            maxWidth={480}
            portalClassName="df-modal-portal df-scan-portal"
            className="df-repository-modal df-scan-modal"
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              trigger.current?.focus();
            }}
          >
            <div className="df-scan-header">
              <div className="min-w-0">
                <Modal.Title>
                  <FormattedMessage
                    id="defenseFactory.ghsa.title"
                    defaultMessage="Import GitHub Security Advisories"
                  />
                </Modal.Title>
                <div className="sr-only">
                  <Modal.Description>
                    <FormattedMessage
                      id="defenseFactory.ghsa.summary"
                      defaultMessage="Review public GitHub advisories against a repository revision."
                    />
                  </Modal.Description>
                </div>
              </div>
              <WorkbenchButton
                size="iconCircle"
                color="ghost"
                aria-label={intl.formatMessage({
                  id: "defenseFactory.integrations.close",
                  defaultMessage: "Close",
                })}
                onClick={() => setOpen(false)}
              >
                <WorkbenchIcon name="close" />
              </WorkbenchButton>
            </div>
            <div className="df-scan-body min-w-0">
              {all ? (
                canImportAll ? (
                  <RepositoryScannerImport
                    scope={scope}
                    provider="github"
                    link={PUBLIC_GITHUB_CONNECTOR_ID}
                    onClose={() =>
                      canImportIds ? setAll(false) : setOpen(false)
                    }
                  />
                ) : (
                  <p role="alert">
                    <FormattedMessage
                      id="defenseFactory.ghsa.repoPermissionChanged"
                      defaultMessage="Access to repository advisory imports changed. Reopen Settings to check access."
                    />
                  </p>
                )
              ) : (
                <AdvisoryImport
                  key={contextVersion}
                  contextVersion={contextVersion}
                  onImportAll={canImportAll ? () => setAll(true) : undefined}
                  scope={scope}
                  onCancel={() => setOpen(false)}
                />
              )}
            </div>
          </Modal.Content>
        </Modal>
      )}
    </li>
  );
}

function originalRequest(key: string) {
  const raw = sessionStorage.getItem(key);
  if (raw === null) return null;
  const saved = parseStoredScannerRequest(JSON.parse(raw));
  if (saved?.provider !== "github")
    throw new Error("Invalid stored GitHub advisory confirmation");
  return saved;
}

function AdvisoryImport({
  scope,
  contextVersion,
  onCancel,
  onImportAll,
}: Props & { onCancel: () => void; onImportAll?: () => void }) {
  const key =
    "csc-ghsa-confirm:" +
    JSON.stringify([scope.accountId, scope.userId, scope.workspaceId]);
  const [pending, setPending] = useState(() => {
    try {
      return originalRequest(key);
    } catch {
      return undefined;
    }
  });
  const [storageError, setStorageError] = useState(false);
  const [input, setInput] = useState("");
  const [selection, setSelection] = useState<ReviewInput>();
  const [retryAt, setRetryAt] = useState(() => {
    try {
      return Number(sessionStorage.getItem(key + ":check-after")) || 0;
    } catch {
      return 0;
    }
  });
  const busy = useRef(false);
  const ids = githubAdvisoryIds.safeParse([
    ...new Set(
      input
        .split(/[\s,]+/)
        .filter(Boolean)
        .map((id) => id.toLowerCase().replace(/^ghsa-/, "GHSA-")),
    ),
  ]);
  useEffect(() => {
    if (!retryAt) return;
    const timer = window.setTimeout(
      () => setRetryAt(0),
      Math.max(0, retryAt - Date.now()),
    );
    return () => window.clearTimeout(timer);
  }, [retryAt]);
  const submit = useMutation({
    mutationFn: ({
      request,
      recover,
    }: {
      request: ScannerSelectionRequest;
      recover: boolean;
    }) => submitScannerSelection(request, recover),
    onSuccess: (result, { request }) => {
      try {
        if (originalRequest(key)?.request_id !== request.request_id) return;
        if (result.status === "pending") {
          const deadline = Date.now() + result.retryAfterMs;
          sessionStorage.setItem(key + ":check-after", String(deadline));
          setRetryAt(deadline);
        } else {
          sessionStorage.removeItem(key);
          sessionStorage.removeItem(key + ":check-after");
        }
      } catch {
        setStorageError(true);
      }
    },
    onSettled: () => {
      busy.current = false;
    },
  });
  function send(request: ScannerSelectionRequest, recover: boolean) {
    if (busy.current || retryAt > Date.now()) return;
    try {
      const saved = originalRequest(key);
      if (recover ? saved?.request_id !== request.request_id : saved !== null) {
        setPending(saved);
        return;
      }
      if (!recover) sessionStorage.setItem(key, JSON.stringify(request));
    } catch {
      setStorageError(true);
      return;
    }
    busy.current = true;
    setPending(request);
    submit.mutate({ request, recover });
  }
  if (submit.data?.status === "accepted")
    return (
      <div className="space-y-3">
        <p role="status">
          <FormattedMessage
            id="defenseFactory.ghsa.started"
            defaultMessage="Your import has started. You can close Settings and follow the assessment in Activity."
          />
        </p>
        <WorkbenchLink
          to={"/imports/activity/" + encodeURIComponent(submit.data.import_id)}
          state={{ importOrigin: "settings" }}
        >
          <FormattedMessage
            id="defenseFactory.ghsa.activity"
            defaultMessage="View saved import"
          />
        </WorkbenchLink>
      </div>
    );
  if (pending === undefined || storageError)
    return (
      <p role="alert">
        <FormattedMessage
          id="defenseFactory.ghsa.storageError"
          defaultMessage="Couldn’t verify the saved confirmation in this browser. Check My recent imports before starting another import."
        />
      </p>
    );
  if (pending) {
    const conflict =
      submit.error instanceof DefenseFactoryRequestError &&
      submit.error.status === 409
        ? submit.error.code
        : undefined;
    const contextChanged =
      pending.context_version !== contextVersion ||
      conflict === "context_changed";
    const changed =
      contextChanged ||
      conflict === "project_selection_changed" ||
      conflict === "scanner_review_changed";
    return (
      <div className="space-y-3">
        <p role="status">
          {submit.isPending ? (
            <FormattedMessage
              id="defenseFactory.ghsa.starting"
              defaultMessage="Checking your advisory import…"
            />
          ) : contextChanged ? (
            <FormattedMessage
              id="defenseFactory.ghsa.contextChanged"
              defaultMessage="Your import context changed. Check Activity for the original import before reviewing these advisories again."
            />
          ) : changed ? (
            <FormattedMessage
              id="defenseFactory.ghsa.changed"
              defaultMessage="The reviewed source or destination changed. Review the advisories again."
            />
          ) : (
            <FormattedMessage
              id="defenseFactory.ghsa.checkOriginalHelp"
              defaultMessage="Check the original confirmation to find out whether your import started."
            />
          )}
        </p>
        {contextChanged && (
          <WorkbenchLink
            to="/imports/activity"
            color="ghostSecondary"
            state={{ importOrigin: "settings" }}
          >
            <FormattedMessage
              id="defenseFactory.reportImport.myImports"
              defaultMessage="My recent imports"
            />
          </WorkbenchLink>
        )}
        {changed ? (
          <WorkbenchButton
            disabled={submit.isPending}
            onClick={() => {
              try {
                if (originalRequest(key)?.request_id !== pending.request_id)
                  return;
                sessionStorage.removeItem(key);
                sessionStorage.removeItem(key + ":check-after");
              } catch {
                setStorageError(true);
                return;
              }
              setInput(pending.occurrence_ids.join("\n"));
              setPending(null);
              setSelection(undefined);
              setRetryAt(0);
              submit.reset();
            }}
          >
            <FormattedMessage
              id="defenseFactory.ghsa.reviewAgain"
              defaultMessage="Review advisories again"
            />
          </WorkbenchButton>
        ) : (
          <WorkbenchButton
            disabled={submit.isPending || retryAt > Date.now()}
            onClick={() => send(pending, true)}
          >
            <FormattedMessage
              id="defenseFactory.scanner.recoverImport"
              defaultMessage="Check original import"
            />
          </WorkbenchButton>
        )}
      </div>
    );
  }
  if (selection)
    return (
      <AdvisoryReview
        scope={scope}
        contextVersion={contextVersion}
        selection={selection}
        onCancel={onCancel}
        onEdit={() => setSelection(undefined)}
        onConfirm={(request) => send(request, false)}
      />
    );
  return (
    <div className="flex min-w-0 flex-col gap-3">
      {onImportAll && (
        <WorkbenchButton
          className="self-start"
          color="outlineSurface"
          onClick={onImportAll}
        >
          <FormattedMessage
            id="defenseFactory.ghsa.importPublished"
            defaultMessage="Import all published advisories"
          />
        </WorkbenchButton>
      )}
      <label className="df-scanner-field">
        <FormattedMessage
          id="defenseFactory.ghsa.ids"
          defaultMessage="Public GHSA IDs"
        />
        <textarea
          rows={3}
          className="w-full rounded-lg border border-default bg-surface-primary p-2"
          value={input}
          onChange={(e) => setInput(e.target.value)}
        />
      </label>
      <p className="text-sm text-secondary">
        <FormattedMessage
          id="defenseFactory.ghsa.idsHelp"
          defaultMessage="Enter up to 20 distinct GHSA IDs, separated by commas or whitespace."
        />
      </p>
      {input.trim() && !ids.success && (
        <p role="alert">
          <FormattedMessage
            id="defenseFactory.ghsa.invalidIds"
            defaultMessage="Use IDs in the form GHSA-xxxx-xxxx-xxxx. Review up to 20 distinct advisories at a time."
          />
        </p>
      )}
      {ids.success && (
        <ImportRepositoryPicker
          scopeKey={key}
          empty={<GithubConnectionSettings compact />}
        >
          {(repo) =>
            repo.connector !== PUBLIC_GITHUB_CONNECTOR_ID ? (
              <p role="alert">
                <FormattedMessage
                  id="defenseFactory.ghsa.publicGithubOnly"
                  defaultMessage="Choose a repository connected through GitHub.com."
                />
              </p>
            ) : (
              <AssessmentRevisionPicker
                key={JSON.stringify([repo.connector, repo.id, ...ids.data])}
                allowCommit
                repository={{
                  repo_id: repo.id,
                  connector_id: repo.connector,
                  defaultBranch: repo.defaultBranch,
                  reportedRevision: null,
                  scopeKey: key,
                }}
                label={
                  <FormattedMessage
                    id="defenseFactory.ghsa.review"
                    defaultMessage="Review advisories"
                  />
                }
                onResolve={(commit_sha) =>
                  setSelection({
                    operation: "reviewGithubAdvisories",
                    request_id: crypto.randomUUID(),
                    advisory_ids: ids.data,
                    project_checkout: {
                      repo_id: repo.id,
                      repo_connector_id: repo.connector,
                      commit_sha,
                    },
                  })
                }
              />
            )
          }
        </ImportRepositoryPicker>
      )}
    </div>
  );
}

function AdvisoryReview({
  scope,
  contextVersion,
  selection,
  onEdit,
  onCancel,
  onConfirm,
}: Props & {
  selection: ReviewInput;
  onEdit: () => void;
  onCancel: () => void;
  onConfirm: (request: ScannerSelectionRequest) => void;
}) {
  const review = useQuery({
    queryKey: ["github-advisory-review", scope, contextVersion, selection],
    queryFn: () => reviewGithubAdvisories(selection, contextVersion),
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
    retry: false,
    gcTime: 0,
  });
  const rateLimit =
    review.error instanceof DefenseFactoryRequestError &&
    review.error.status === 429
      ? review.error
      : undefined;
  const deadline = rateLimit?.retryAt ?? 0;
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!deadline || now >= deadline) return;
    const timer = window.setTimeout(
      () => setNow(Date.now()),
      Math.max(0, Math.min(deadline - Date.now(), 2147483647)),
    );
    return () => window.clearTimeout(timer);
  }, [deadline, now]);
  const data = review.data;
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <WorkbenchButton
        color="ghostSecondary"
        className="self-start"
        onClick={onEdit}
      >
        <FormattedMessage
          id="defenseFactory.ghsa.edit"
          defaultMessage="Edit selection"
        />
      </WorkbenchButton>
      {review.isPending ? (
        <p role="status">
          <FormattedMessage
            id="defenseFactory.ghsa.checking"
            defaultMessage="Checking the selected advisories and repository…"
          />
        </p>
      ) : review.isError || !data ? (
        <div role="alert" className="space-y-2">
          <p>
            {rateLimit ? (
              <FormattedMessage
                id="defenseFactory.ghsa.rateLimit"
                defaultMessage="GitHub’s public read limit was reached. Try again later."
              />
            ) : (
              <FormattedMessage
                id="defenseFactory.ghsa.couldNotReview"
                defaultMessage="Couldn’t verify every selected advisory and its checkout. Check the IDs and repository access, then review again."
              />
            )}
          </p>
          <WorkbenchButton
            color="ghostSecondary"
            disabled={review.isFetching || now < deadline}
            onClick={() => void review.refetch()}
          >
            <FormattedMessage
              id="defenseFactory.ghsa.retry"
              defaultMessage="Retry review"
            />
          </WorkbenchButton>
        </div>
      ) : (
        <>
          <div>
            <h3 className="font-medium">GitHub Advisory Database</h3>
            <p className="text-sm text-secondary">
              <FormattedMessage
                id="defenseFactory.ghsa.unassessed"
                defaultMessage="Repository applicability has not been assessed."
              />
            </p>
          </div>
          <p className="break-words">
            <FormattedMessage
              id="defenseFactory.ghsa.target"
              defaultMessage="Revision to assess in {repository}"
              values={{
                repository: <strong>{data.groups[0]?.repository_name}</strong>,
              }}
            />
            <code className="block break-all text-xs">
              {selection.project_checkout.commit_sha}
            </code>
          </p>
          <ul className="space-y-2">
            {data.advisories.map((a) => (
              <li key={a.id} className="break-words">
                <strong>{a.title}</strong>
                <div>
                  <ExternalLink href={a.url} className="underline">
                    {a.id}
                  </ExternalLink>
                  {a.advisory_ids
                    .filter(
                      (alias) => alias.toLowerCase() !== a.id.toLowerCase(),
                    )
                    .map((alias) => (
                      <span key={alias}> · {alias}</span>
                    ))}
                </div>
                <p className="text-secondary">
                  {[a.state, a.advisory_type].filter(Boolean).join(" · ")}
                </p>
                {!a.affected_packages.length && (
                  <p className="text-secondary">
                    <FormattedMessage
                      id="defenseFactory.ghsa.noRanges"
                      defaultMessage="GitHub lists no structured package ranges for this advisory."
                    />
                  </p>
                )}
                {a.affected_packages.map((pkg, index) => (
                  <p key={index} className="text-secondary">
                    {[pkg.ecosystem, pkg.name, pkg.vulnerable_version_range]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                ))}
              </li>
            ))}
          </ul>
          <ConnectedScannerConfirmation
            count={data.advisories.length}
            unit="advisory"
            workspace={scope.workspaceId}
            preview={data}
            canAssess
            disabled={review.isFetching}
            onCancel={onCancel}
            onConfirm={(publication) =>
              onConfirm({
                operation: "submit",
                provider: "github",
                request_id: selection.request_id,
                project_checkout: selection.project_checkout,
                link_id: selection.project_checkout.repo_connector_id,
                project_id: selection.project_checkout.repo_id,
                selection_token: data.selection_token,
                occurrence_ids: data.advisories.map((a) => a.id),
                assess_after_import: true,
                reviewed_groups: data.groups,
                assessment_version: data.assessment_version,
                context_version: contextVersion,
                ...(publication && { publication }),
              })
            }
          />
        </>
      )}
    </div>
  );
}
