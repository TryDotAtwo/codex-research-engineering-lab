import { Select } from "@oai/ds/ui/select";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { FormattedMessage, useIntl } from "react-intl";

import { DefenseFactoryRequestError, securityClient } from "./client";
import { useCloud } from "./app-context";
import type { DefenseFactoryRequest, DefenseFactoryResponse } from "./contract";
import type { PrivateImportIdentity } from "./private-import-scope";
import {
  getGithubConnectorIdFromRepositoryId,
  PUBLIC_GITHUB_CONNECTOR_ID,
} from "./repository-connector";
import { PrivateFindingAssessment } from "./private-finding-assessment";
import { useDebouncedValue } from "./use-debounced-value";
import { importedRepositoryUrl } from "./imported-repository-url";
import {
  normalizeRepositoryUrl,
  resolveRepositorySelection,
} from "./repository-selection";
import { useRepositoryCatalog } from "./use-repository-catalog";
import { WorkbenchButton } from "./workbench/controls";

type Report = DefenseFactoryResponse<"imported_findings_get">;
type Target = Extract<
  Report["association"]["targets"][number],
  { type: "repository" }
>;
type Attempt = {
  request: DefenseFactoryRequest<"imported_findings_targets_replace">;
  observationId: string;
  observationVersion: number;
  target?: Target;
};
type SaveState =
  | { status: "idle" | "preparing" | "context-error" }
  | { status: "saving" | "uncertain"; attempt: Attempt; retryAt?: number }
  | {
      status: "blocked";
      reason: "changed" | "reset" | "unavailable" | "invalid";
    }
  | { status: "accepted"; attempt: Attempt; version: number };

// Retain an uncertain request across navigation or same-identity sign-in refresh.
// Private target metadata stays in memory and is never written to browser storage.
const pendingChoices = new Map<string, Attempt>();

function clearPending(key: string, attempt: Attempt) {
  if (
    pendingChoices.get(key)?.request.requestBody.request_id ===
    attempt.request.requestBody.request_id
  )
    pendingChoices.delete(key);
}

function hasTarget(targets: Report["association"]["targets"], target: Target) {
  return targets.some(
    (item) =>
      item.type === "repository" &&
      item.repo_id === target.repo_id &&
      item.repo_connector_id === target.repo_connector_id,
  );
}

// Keep this hook in InboxDetail: its evidence children unmount during reauthorization.
export function usePrivateRepositorySelection(
  scope: PrivateImportIdentity,
  findingId: string,
  refresh: () => void,
) {
  const key = JSON.stringify([
    scope.accountId,
    scope.userId,
    scope.workspaceId,
    findingId,
  ]);
  const [state, setState] = useState<SaveState>(() => {
    const attempt = pendingChoices.get(key);
    return attempt ? { status: "uncertain", attempt } : { status: "idle" };
  });
  const [choice, setChoice] = useState<Target | undefined>(
    () => pendingChoices.get(key)?.target,
  );
  const mounted = useRef(false);
  const sending = useRef(false);
  useLayoutEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const cloud = useCloud();
  const send = async (attempt: Attempt) => {
    if (cloud.privateFindingTargetEditsEnabled !== true) {
      sending.current = false;
      return;
    }
    setState({ status: "saving", attempt });
    try {
      const receipt = await securityClient.request(attempt.request);
      if (!mounted.current) return;
      if (
        receipt.imported_finding_id !==
          attempt.request.parameters.path.imported_finding_id ||
        receipt.version <= attempt.request.requestBody.expected_version ||
        (attempt.target
          ? !hasTarget(receipt.targets, attempt.target)
          : receipt.targets.length !== 0)
      ) {
        // An unrecognized reply cannot establish whether the write happened.
        setState({ status: "uncertain", attempt });
        return;
      }
      clearPending(key, attempt);
      setState({ status: "accepted", attempt, version: receipt.version });
      // Replays return the original receipt even if a later edit superseded it.
      refresh();
    } catch (error) {
      if (!mounted.current) return;
      if (
        error instanceof DefenseFactoryRequestError &&
        (error.status === 409 ||
          error.status === 412 ||
          error.status === 403 ||
          error.status === 404 ||
          error.status === 400 ||
          error.status === 422)
      ) {
        clearPending(key, attempt);
        setState({
          status: "blocked",
          reason:
            error.status === 412
              ? "reset"
              : error.status === 409
              ? "changed"
              : error.status === 403 || error.status === 404
              ? "unavailable"
              : "invalid",
        });
      } else {
        // This includes sign-in recovery within the same PrivateImportScope.
        setState({
          status: "uncertain",
          attempt,
          retryAt:
            error instanceof DefenseFactoryRequestError &&
            error.code === "repository_check_unavailable"
              ? Date.now() + 5000
              : undefined,
        });
      }
    } finally {
      sending.current = false;
    }
  };

  const confirm = async (
    report: Report,
    observation: Report["observation"],
    target?: Target,
  ) => {
    if (
      sending.current ||
      state.status === "uncertain" ||
      state.status === "blocked"
    )
      return;
    sending.current = true;
    setState({ status: "preparing" });
    try {
      const context = await securityClient.request({
        operation: "finding_import_context_get",
      });
      if (!mounted.current) return;
      if (!context.can_read) {
        setState({ status: "blocked", reason: "unavailable" });
        return;
      }
      const alreadySaved =
        target && hasTarget(report.association.targets, target);
      const targets = target
        ? alreadySaved
          ? report.association.targets
          : [...report.association.targets, target]
        : [];
      if (!alreadySaved && cloud.privateFindingTargetEditsEnabled !== true) {
        setState({ status: "blocked", reason: "unavailable" });
        return;
      }
      const attempt: Attempt = {
        request: {
          operation: "imported_findings_targets_replace",
          parameters: { path: { imported_finding_id: report.id } },
          requestBody: {
            request_id: crypto.randomUUID(),
            context_version: context.context_version,
            expected_version: report.association.version,
            targets,
          },
        },
        observationId: observation.id,
        observationVersion: observation.version,
        target,
      };
      if (alreadySaved) {
        setState({
          status: "accepted",
          attempt,
          version: report.association.version,
        });
      } else {
        pendingChoices.set(key, attempt);
        await send(attempt);
      }
    } catch {
      if (mounted.current) setState({ status: "context-error" });
    } finally {
      sending.current = false;
    }
  };

  return {
    state,
    choice,
    scope,
    choose: setChoice,
    confirm,
    retry: () => {
      if (
        state.status !== "uncertain" ||
        sending.current ||
        (state.retryAt != null && Date.now() < state.retryAt)
      )
        return;
      sending.current = true;
      void send(state.attempt);
    },
    reload: () => {
      setState({ status: "idle" });
      setChoice(undefined);
      refresh();
    },
  };
}

export function PrivateRepositorySelection({
  report,
  observation,
  selection,
  reload,
}: {
  report: Report;
  observation: Report["observation"];
  selection: ReturnType<typeof usePrivateRepositorySelection>;
  reload: () => void;
}) {
  const intl = useIntl();
  const cloud = useCloud();
  const [search, setSearch] = useState("");
  const searchQuery = useDebouncedValue(search.trim(), 250);
  const catalog = useRepositoryCatalog(searchQuery, true, "always");
  const reportUrl =
    observation.origin === "file_import" &&
    !report.association.targets.some((item) => item.type === "repository")
      ? importedRepositoryUrl(
          report.source.provider,
          observation.evidence.source_data,
        )
      : undefined;
  const canSuggest =
    !!reportUrl &&
    !selection.choice &&
    catalog.canQuery &&
    cloud.privateFindingTargetEditsEnabled === true;
  const match = useQuery({
    queryKey: [
      "private-repository-match",
      cloud.accountId,
      cloud.identity?.workspaceId,
      cloud.identity?.userId,
      catalog.connectorIds,
      reportUrl,
    ],
    enabled: canSuggest,
    queryFn: () =>
      resolveRepositorySelection(
        securityClient,
        { id: null, name: null, url: reportUrl!, connectorId: null },
        catalog.connectorIds,
      ),
    staleTime: 0,
    gcTime: 0,
    retry: false,
    refetchOnMount: "always",
  });
  const suggested =
    canSuggest &&
    match.isSuccess &&
    match.isFetchedAfterMount &&
    !match.isFetching &&
    match.data.id &&
    match.data.connectorId
      ? {
          type: "repository" as const,
          repo_id: match.data.id,
          repo_connector_id: match.data.connectorId,
        }
      : undefined;
  const chosen = selection.choice ?? suggested;
  const [retryReady, setRetryReady] = useState(true);
  const retryAt =
    selection.state.status === "uncertain"
      ? selection.state.retryAt
      : undefined;
  useEffect(() => {
    setRetryReady(retryAt == null || Date.now() >= retryAt);
    if (retryAt == null) return;
    const timer = setTimeout(
      () => setRetryReady(true),
      Math.max(0, retryAt - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [retryAt]);
  const chosenQuery = useQuery({
    queryKey: [
      "private-repository-choice",
      cloud.accountId,
      cloud.identity?.workspaceId,
      cloud.identity?.userId,
      report.id,
      report.association.version,
      chosen?.repo_id,
      chosen?.repo_connector_id,
    ],
    enabled: !!chosen,
    queryFn: () =>
      securityClient.request({
        operation: "github_get",
        parameters: {
          path: { repo_id: chosen!.repo_id },
          query: { connector_id: chosen!.repo_connector_id },
        },
      }),
    retry: false,
    staleTime: 0,
    gcTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
  });
  const { state } = selection;
  const saving = state.status === "preparing" || state.status === "saving";
  const locked =
    saving || state.status === "uncertain" || state.status === "blocked";
  const catalogReady =
    catalog.canQuery &&
    catalog.isFetchedAfterMount &&
    (!catalog.isFetching || catalog.isFetchingNextPage) &&
    (!catalog.isError || catalog.isFetchNextPageError) &&
    searchQuery === search.trim();
  const repository =
    chosen &&
    chosenQuery.isFetchedAfterMount &&
    !chosenQuery.isFetching &&
    !chosenQuery.error &&
    chosenQuery.data?.id === chosen.repo_id &&
    (selection.choice ||
      normalizeRepositoryUrl(chosenQuery.data.clone_url) === reportUrl)
      ? chosenQuery.data
      : undefined;
  const repositories = catalogReady
    ? catalog.repositories.filter(
        (item) => item.id !== chosen?.repo_id || !!repository,
      )
    : [];
  const target = repository ? chosen : undefined;
  const matchSettled =
    canSuggest &&
    match.isFetchedAfterMount &&
    !match.isFetching &&
    (!suggested ||
      (chosenQuery.isFetchedAfterMount && !chosenQuery.isFetching));
  const options =
    repository && !repositories.some((item) => item.id === repository.id)
      ? [repository, ...repositories]
      : repositories;
  const full =
    target &&
    !hasTarget(report.association.targets, target) &&
    report.association.targets.length >= 100;
  const confirmed =
    state.status === "accepted" &&
    !!target &&
    !!state.attempt.target &&
    target.repo_id === state.attempt.target.repo_id &&
    target?.repo_connector_id === state.attempt.target.repo_connector_id &&
    state.attempt.observationId === observation.id &&
    state.attempt.observationVersion === observation.version &&
    state.version === report.association.version &&
    hasTarget(report.association.targets, state.attempt.target);

  const canSave =
    target &&
    (hasTarget(report.association.targets, target) ||
      cloud.privateFindingTargetEditsEnabled === true);
  return (
    <div className="space-y-3 text-sm">
      <p className="text-xs text-secondary">
        {matchSettled ? (
          repository ? (
            <FormattedMessage
              id="defenseFactory.repositoryChoice.reportMatch"
              defaultMessage="The report identifies this repository. You can change it before confirming."
              description="Explain the selection from the imported evidence."
            />
          ) : (
            <FormattedMessage
              id="defenseFactory.repositoryChoice.manualMatch"
              defaultMessage="Choose a repository. The report could not be matched to a single accessible repository."
              description="Ask the user to resolve an unavailable or ambiguous repository."
            />
          )
        ) : (
          <FormattedMessage
            id="defenseFactory.repositoryChoice.help"
            defaultMessage="Choose where this evidence applies. Other saved mappings are kept. This does not run a scan."
            description="Explain the explicit repository choice without implying assessment or sharing."
          />
        )}
      </p>
      <Select
        block
        pill={false}
        searchable
        disabled={locked}
        aria-label={intl.formatMessage({
          id: "defenseFactory.repositoryChoice.label",
          defaultMessage: "Repository for this evidence",
          description:
            "Choose an authorized repository for the displayed private evidence.",
        })}
        placeholder={intl.formatMessage({
          id: "defenseFactory.repositoryChoice.placeholder",
          defaultMessage: "Choose a repository",
          description: "Shown when the finding has no selected repository.",
        })}
        value={repository?.id ?? ""}
        searchValue={search}
        onSearchChange={setSearch}
        searchPredicate={(option) =>
          repositories.some((item) => item.id === option.value)
        }
        searchPlaceholder={intl.formatMessage({
          id: "defenseFactory.plugin.searchRepos",
          defaultMessage: "Search repositories",
          description: "Search accessible GitHub repositories.",
        })}
        options={options.map((item) => ({
          value: item.id,
          label: item.repository_full_name,
          description:
            catalog.connectorIds.length > 1
              ? item.clone_url.replace(/\.git$/, "")
              : undefined,
        }))}
        onChange={(option) =>
          selection.choose({
            type: "repository",
            repo_id: option.value,
            repo_connector_id:
              getGithubConnectorIdFromRepositoryId(option.value) ??
              PUBLIC_GITHUB_CONNECTOR_ID,
          })
        }
        pagination={{
          hasNextPage:
            catalogReady &&
            !catalog.isFetchNextPageError &&
            !!catalog.hasNextPage,
          isFetching: catalog.isFetching,
          onLoadMore: () => {
            void catalog.fetchNextPage({ cancelRefetch: false });
          },
        }}
      />
      {catalog.isFetching ? (
        <p role="status">
          <FormattedMessage
            id="defenseFactory.repositoryChoice.loading"
            defaultMessage="Loading repositories…"
            description="Fresh repository discovery is in progress."
          />
        </p>
      ) : catalog.error || !catalog.canQuery ? (
        <div role="status">
          {catalog.isFetchNextPageError ? (
            <FormattedMessage
              id="defenseFactory.repositoryChoice.pageUnavailable"
              defaultMessage="More repositories couldn’t be loaded. Your loaded repositories are still available."
              description="A failed later page does not hide authorized repositories already loaded."
            />
          ) : catalog.isError || !catalog.canQuery ? (
            <FormattedMessage
              id="defenseFactory.repositoryChoice.unavailable"
              defaultMessage="Repositories are unavailable. Check your GitHub connection and try again."
              description="A failed repository discovery is not an empty catalog."
            />
          ) : (
            <FormattedMessage
              id="defenseFactory.repositoryChoice.partial"
              defaultMessage="Some GitHub connections couldn’t be loaded. Showing repositories from available connections."
              description="Partial discovery failure leaves authorized repositories available for selection."
            />
          )}
          <WorkbenchButton
            color="ghost"
            onClick={() => {
              if (catalog.isFetchNextPageError)
                void catalog.fetchNextPage({ cancelRefetch: false });
              else void catalog.refetch();
            }}
          >
            {catalog.isFetchNextPageError ? (
              <FormattedMessage
                id="defenseFactory.repositoryChoice.retryPage"
                defaultMessage="Retry loading more repositories"
                description="Retry the failed repository page while keeping loaded choices available."
              />
            ) : (
              <FormattedMessage
                id="defenseFactory.repositoryChoice.retryCatalog"
                defaultMessage="Reload repositories"
                description="Retry authorized repository discovery."
              />
            )}
          </WorkbenchButton>
        </div>
      ) : catalogReady && repositories.length === 0 ? (
        <p role="status">
          <FormattedMessage
            id="defenseFactory.repositoryChoice.empty"
            defaultMessage="No matching repositories"
            description="Authorized repository discovery returned no matches."
          />
        </p>
      ) : null}
      {chosen &&
      (chosenQuery.isFetching || !chosenQuery.isFetchedAfterMount) ? (
        <p role="status">
          <FormattedMessage
            id="defenseFactory.inbox.checkingRepository"
            defaultMessage="Checking repository access…"
            description="Reauthorize a saved repository before showing its name."
          />
        </p>
      ) : chosen && !repository ? (
        <div role="status">
          <FormattedMessage
            id="defenseFactory.repositoryChoice.selectedUnavailable"
            defaultMessage="The selected repository is unavailable."
            description="Hide a cached repository choice after its access check fails."
          />
          <WorkbenchButton color="ghost" onClick={() => chosenQuery.refetch()}>
            <FormattedMessage
              id="defenseFactory.repositoryChoice.retryChoice"
              defaultMessage="Check selected repository again"
              description="Reauthorize the explicitly selected repository without saving it."
            />
          </WorkbenchButton>
        </div>
      ) : null}
      {full && (
        <p role="alert">
          <FormattedMessage
            id="defenseFactory.repositoryChoice.full"
            defaultMessage="This finding already has the maximum number of saved mappings. Choose an existing repository."
            description="Preserve existing mappings when the backend target limit is reached."
          />
        </p>
      )}
      <WorkbenchButton
        disabled={locked || !canSave || !!full}
        onClick={() => {
          if (target) {
            selection.choose(target);
            void selection.confirm(report, observation, target);
          }
        }}
      >
        <FormattedMessage
          id="defenseFactory.repositoryChoice.confirm"
          defaultMessage="Confirm repository"
          description="Explicitly save this repository choice for the private finding."
        />
      </WorkbenchButton>
      {cloud.privateFindingTargetEditsEnabled === true &&
        report.association.targets.length > 0 && (
          <WorkbenchButton
            color="ghost"
            disabled={locked}
            onClick={() => void selection.confirm(report, observation)}
          >
            <FormattedMessage
              id="defenseFactory.repositoryChoice.clear"
              defaultMessage="Clear all saved targets"
              description="Explicitly remove every private repository, endpoint and system mapping."
            />
          </WorkbenchButton>
        )}
      {saving && (
        <p role="status">
          <FormattedMessage
            id="defenseFactory.repositoryChoice.saving"
            defaultMessage="Saving repository choice…"
            description="Repository association save is pending."
          />
        </p>
      )}
      {state.status === "context-error" && (
        <p role="alert">
          <FormattedMessage
            id="defenseFactory.repositoryChoice.contextError"
            defaultMessage="Couldn’t prepare the save. Confirm the repository to try again."
            description="The context read failed before any target update was sent."
          />
        </p>
      )}
      {state.status === "uncertain" && (
        <div role="alert" className="space-y-2">
          <p>
            <FormattedMessage
              id="defenseFactory.repositoryChoice.uncertain"
              defaultMessage="The save could not be confirmed. Keep this page open and retry the same choice to check its result. If needed, sign in again with the same account."
              description="Retain an uncertain repository write and its exact request for explicit retry."
            />
          </p>
          <WorkbenchButton
            disabled={
              !retryReady || cloud.privateFindingTargetEditsEnabled !== true
            }
            onClick={selection.retry}
          >
            <FormattedMessage
              id="defenseFactory.repositoryChoice.retrySave"
              defaultMessage="Retry repository save"
              description="Resend the unchanged repository save request."
            />
          </WorkbenchButton>
        </div>
      )}
      {state.status === "blocked" && (
        <div role="alert" className="space-y-2">
          <p>
            {state.reason === "reset" ? (
              <FormattedMessage
                id="defenseFactory.repositoryChoice.reset"
                defaultMessage="Your private import state changed. Reload it before making a new choice."
                description="The original save context is no longer current."
              />
            ) : state.reason === "changed" ? (
              <FormattedMessage
                id="defenseFactory.repositoryChoice.changed"
                defaultMessage="The saved mapping changed. Reload and review it before confirming a new choice."
                description="A target version or request identity conflict requires a new reviewed edit."
              />
            ) : (
              <FormattedMessage
                id="defenseFactory.repositoryChoice.denied"
                defaultMessage="The repository choice is unavailable or could not be saved. Reload the mapping and check access before trying again."
                description="Access or input rejection must not be treated as an empty saved mapping."
              />
            )}
          </p>
          <WorkbenchButton onClick={selection.reload}>
            <FormattedMessage
              id="defenseFactory.repositoryChoice.reload"
              defaultMessage="Reload repository mapping"
              description="Retire a rejected attempt and read the current private finding."
            />
          </WorkbenchButton>
        </div>
      )}
      {cloud.privateFindingAssessmentsEnabled === true && (
        <PrivateFindingAssessment
          scope={selection.scope}
          report={report}
          observation={observation}
          reload={reload}
          confirmed={
            confirmed &&
            target &&
            repository &&
            state.status === "accepted"
              ? {
                  target,
                  repositoryName: repository.repository_full_name,
                  defaultBranch: repository.default_branch,
                  contextVersion:
                    state.attempt.request.requestBody.context_version,
                }
              : undefined
          }
        />
      )}
      {state.status === "accepted" && repository && (
        <p role="status">
          {confirmed ? (
            <FormattedMessage
              id="defenseFactory.repositoryChoice.confirmed"
              defaultMessage="Repository confirmed for this evidence."
              description="An explicit choice matches the current saved association and displayed observation; assessment remains separate."
            />
          ) : (
            <FormattedMessage
              id="defenseFactory.repositoryChoice.review"
              defaultMessage="The evidence or saved mapping changed. Review it and confirm a repository again."
              description="An accepted old save is not consent for a different observation or a later association."
            />
          )}
        </p>
      )}
    </div>
  );
}
