import { useQuery } from "@tanstack/react-query";
import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { FormattedMessage, useIntl } from "react-intl";

import { securityClient } from "./client";
import { useDebouncedValue } from "./use-debounced-value";
import { WorkbenchButton, WorkbenchInput } from "./workbench/controls";

const selectClassName =
  "mt-1 block max-w-full appearance-auto rounded-lg border border-default bg-surface-primary px-2 py-1 text-sm";

export type AssessmentRepository = {
  repo_id: string;
  connector_id: string;
  defaultBranch: string;
  reportedRevision: string | null;
  scopeKey: string;
};

export function AssessmentRevisionPicker({
  repository,
  onResolve,
  label,
  allowCommit = false,
}: {
  repository: AssessmentRepository;
  onResolve: (sha: string) => void;
  label?: ReactNode;
  allowCommit?: boolean;
}) {
  const { repo_id, connector_id, defaultBranch, reportedRevision, scopeKey } =
    repository;
  const reported = reportedRevision?.toLowerCase();
  const intl = useIntl();
  const [choice, setChoice] = useState(
    reported ? "report" : defaultBranch ? "default" : "another",
  );
  const [commit, setCommit] = useState("");
  const [filter, setFilter] = useState("");
  const search = useDebouncedValue(filter.trim(), 200);
  const [branch, setBranch] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const current = useRef(false);
  const resolving = useRef(false);
  // Discard an in-flight resolution if the signed-in form or its selection changes.
  useLayoutEffect(() => {
    current.current = true;
    return () => {
      current.current = false;
    };
  }, []);
  const query = { repo_id, connector_id };
  const resolve = (ref: string) =>
    securityClient.request({
      operation: "repository_revision",
      parameters: { query: { ...query, ref } },
    });
  const report = useQuery({
    queryKey: ["assessment-report-revision", scopeKey, reported],
    enabled: !!reported && /^[a-f0-9]{4,40}$/.test(reported),
    queryFn: async () => {
      const { sha } = await resolve(reported!);
      if (!reported || !sha.startsWith(reported) || !/^[a-f0-9]{40}$/.test(sha))
        throw new Error("Different reported commit");
      return sha;
    },
    retry: false,
    gcTime: 0,
    staleTime: Infinity,
  });
  const branches = useQuery({
    queryKey: ["assessment-repository-branches", scopeKey, search],
    enabled: choice === "another" && search === filter.trim(),
    queryFn: () =>
      securityClient.request({
        operation: "repository_branches",
        parameters: { query: { ...query, search } },
      }),
    retry: false,
    gcTime: 0,
  });
  const selectedBranch = choice === "default" ? defaultBranch : branch;
  const available =
    choice === "report"
      ? !!report.data && !report.isError
      : choice === "commit"
        ? /^[0-9a-f]{40}$/.test(commit)
        : choice === "default"
          ? !!defaultBranch
          : search === filter.trim() &&
            !branches.isError &&
            branches.data?.branches.some((item) => item.branch === branch);
  async function start() {
    if (!available || resolving.current) return;
    resolving.current = true;
    setBusy(true);
    setFailed(false);
    try {
      const sha =
        choice === "report"
          ? report.data
          : (
              await resolve(
                choice === "commit" ? commit : "heads/" + selectedBranch,
              )
            ).sha;
      if (
        !sha ||
        !/^[a-f0-9]{40}$/.test(sha) ||
        (choice === "commit" && sha !== commit)
      )
        throw new Error("Invalid commit");
      if (current.current) onResolve(sha);
    } catch {
      if (current.current) setFailed(true);
    } finally {
      resolving.current = false;
      if (current.current) setBusy(false);
    }
  }
  return (
    <div className="space-y-2">
      <label className="block">
        <FormattedMessage
          id="defenseFactory.assessRevision.label"
          defaultMessage="Revision to assess"
          description="Choose the code revision for this assessment."
        />
        <select
          className={selectClassName}
          value={choice}
          disabled={busy}
          onChange={(e) => {
            setChoice(e.target.value);
            setFailed(false);
          }}
        >
          {reported && (
            <option value="report">
              {intl.formatMessage(
                {
                  id: "defenseFactory.assessRevision.report",
                  defaultMessage: "Reported commit {sha}",
                  description:
                    "Commit supplied by the selected scanner observation.",
                },
                { sha: reported.slice(0, 12) },
              )}
            </option>
          )}
          {defaultBranch && (
            <option value="default">
              {intl.formatMessage(
                {
                  id: "defenseFactory.assessRevision.default",
                  defaultMessage: "Current default branch ({branch})",
                  description:
                    "Use the current head of the named default branch.",
                },
                { branch: defaultBranch },
              )}
            </option>
          )}
          {allowCommit && (
            <option value="commit">
              {intl.formatMessage({
                id: "defenseFactory.ghsa.enterCommit",
                defaultMessage: "Enter a commit SHA",
              })}
            </option>
          )}
          <option value="another">
            {intl.formatMessage({
              id: "defenseFactory.assessRevision.another",
              defaultMessage: "Choose another branch",
              description: "Search branches in the confirmed repository.",
            })}
          </option>
        </select>
      </label>
      {choice === "commit" && (
        <label className="df-scanner-field">
          <FormattedMessage
            id="defenseFactory.ghsa.commit"
            defaultMessage="Full commit SHA"
          />
          <WorkbenchInput
            value={commit}
            disabled={busy}
            onChange={(event) =>
              setCommit(event.target.value.trim().toLowerCase())
            }
          />
        </label>
      )}
      {choice === "report" && !available && (
        <p role="status">
          {report.isFetching ? (
            <FormattedMessage
              id="defenseFactory.assessRevision.checking"
              defaultMessage="Checking the reported commit…"
              description="The connector is checking the scanned commit."
            />
          ) : (
            <FormattedMessage
              id="defenseFactory.assessRevision.unavailable"
              defaultMessage="Couldn’t confirm the reported commit in this repository. Choose a branch to assess different code."
              description="An unresolved reported revision requires an explicit fallback."
            />
          )}
        </p>
      )}
      {choice !== "report" && (
        <p>
          <FormattedMessage
            id="defenseFactory.assessRevision.branchHelp"
            defaultMessage="Assess uses the branch’s current commit. It may differ from the code the scanner saw."
            description="Distinguish current code from the scanned revision."
          />
        </p>
      )}
      {choice === "another" && (
        <>
          <label className="block">
            <FormattedMessage
              id="defenseFactory.assessRevision.search"
              defaultMessage="Search branches"
              description="Narrow the list of authorized branches."
            />
            <WorkbenchInput
              value={filter}
              disabled={busy}
              onChange={(e) => {
                setFilter(e.target.value);
                setBranch("");
                setFailed(false);
              }}
            />
          </label>
          <label className="block">
            <FormattedMessage
              id="defenseFactory.assessRevision.branch"
              defaultMessage="Branch"
              description="Select a result from the repository branch search."
            />
            <select
              className={selectClassName}
              value={branch}
              disabled={
                busy ||
                search !== filter.trim() ||
                !branches.data?.branches.length ||
                branches.isError
              }
              onChange={(e) => {
                setBranch(e.target.value);
                setFailed(false);
              }}
            >
              <option value="">
                {intl.formatMessage({
                  id: "defenseFactory.assessRevision.select",
                  defaultMessage: "Select a branch",
                  description: "Select an alternate branch explicitly.",
                })}
              </option>
              {branches.data?.branches.map(({ branch: name }) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          {branches.isSuccess &&
            branches.data.branches.length === 0 &&
            search === filter.trim() && (
              <p role="status">
                <FormattedMessage
                  id="defenseFactory.assessRevision.empty"
                  defaultMessage="No branches found. Try a different search."
                  description="No branches matched in the selected repository."
                />
              </p>
            )}
          {branches.isError && (
            <p role="status">
              <FormattedMessage
                id="defenseFactory.assessRevision.searchFailed"
                defaultMessage="Couldn’t load branches for this repository."
                description="The connector branch search failed."
              />
            </p>
          )}
        </>
      )}
      {failed && (
        <p role="alert">
          <FormattedMessage
            id="defenseFactory.assessRevision.resolveFailed"
            defaultMessage="Couldn’t resolve this branch. Try again or select another revision."
            description="The chosen branch could not be pinned for assessment."
          />
        </p>
      )}
      <WorkbenchButton
        disabled={busy || !available}
        onClick={() => void start()}
      >
        {label ?? (
          <FormattedMessage
            id="defenseFactory.privateAssessment.assess"
            defaultMessage="Assess"
            description="Start a private assessment against the confirmed repository."
          />
        )}
      </WorkbenchButton>
    </div>
  );
}
