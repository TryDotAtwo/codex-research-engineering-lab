import { useQuery } from "@tanstack/react-query";
import { useLocation, useSearchParams } from "react-router";
import { Expand } from "@oai/ds/icons/expand";
import {
  WorkbenchButton as Button,
  WorkbenchLink,
} from "../workbench/controls";
import { WorkbenchIcon } from "../workbench/icons";
import { ExternalLink } from "../link";
import { Report, RequestState } from "../ui";
import { useCloud } from "../app-context";
import { DefenseFactoryRequestError, securityClient } from "../client";
import { scanQueryIdentityKey } from "../scan-list-queries";

// Host/transport exceptions can contain private details. Only display approved messages.
const policyTimeoutMessage = "GitHub did not respond in time. Try again.";
const policyErrors = new Set([
  "Your GitHub connection is missing or needs authorization.",
  "GitHub denied access to this repository. Check your connection and organization access.",
  "GitHub is rate limiting requests. Try again later.",
  policyTimeoutMessage,
  "This policy exceeds the 64 KB display limit.",
  "This policy is not a UTF-8 text file.",
  "This policy file could not be found at this revision.",
  "Only regular SECURITY.md files can be displayed.",
  "This repository has no default branch to read.",
]);
function policyError(error: Error | null, fallback: string) {
  return error && policyErrors.has(error.message) ? error.message : fallback;
}

function retryPolicyTimeout(failureCount: number, error: Error) {
  if (failureCount >= 1 || !(error instanceof Error)) return false;
  return (
    error.message === policyTimeoutMessage ||
    // callServerTool can reject with MCP RequestTimeout before Sheep responds.
    ("code" in error && error.code === -32001) ||
    (error instanceof DefenseFactoryRequestError &&
      (error.category === "deadline_exceeded" ||
        error.status === 408 ||
        error.status === 504))
  );
}

export function useRepositoryPolicies(repoId: string, connectorId?: string) {
  const cloud = useCloud();
  const listing = useQuery({
    queryKey: [
      "repository-policies",
      ...scanQueryIdentityKey(cloud),
      connectorId,
      repoId,
    ],
    queryFn: () =>
      securityClient.request({
        operation: "repository_policies",
        parameters: { query: { repo_id: repoId, connector_id: connectorId } },
      }),
    staleTime: 0,
    refetchOnMount: "always",
    retry: retryPolicyTimeout,
  });
  // Reopening the folder must verify repository access before revealing cached paths or content.
  const policies =
    listing.isFetchedAfterMount && !listing.error ? listing.data : undefined;
  return { listing, policies };
}

export function PolicyFileTree({
  repoId,
  connectorId,
  fullName,
}: {
  repoId: string;
  connectorId?: string;
  fullName?: string;
}) {
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const { policies } = useRepositoryPolicies(repoId, connectorId);
  if (!policies?.files.length) return null;
  const files = policies.files;
  const path = params.get("policy") || files[0];
  function select(file: string) {
    const next = new URLSearchParams(params);
    next.set("policy", file);
    setParams(next, { state: location.state });
  }
  function fileButton(file: string) {
    return (
      <Button
        color={path === file ? "secondary" : "ghostSecondary"}
        size="compact"
        className="policy-tree-file"
        aria-label={file}
        aria-pressed={path === file}
        onClick={() => select(file)}
      >
        <WorkbenchIcon name="document" />
        <span>SECURITY.md</span>
      </Button>
    );
  }
  function tree(prefix: string) {
    const names = [
      ...new Set(
        files
          .filter((file) => file.startsWith(prefix))
          .map((file) => file.slice(prefix.length).split("/")[0]),
      ),
    ];
    return names.map((name) => {
      const file = prefix + name;
      return files.includes(file) ? (
        <div key={file}>{fileButton(file)}</div>
      ) : (
        <details key={file} open>
          <summary>
            <WorkbenchIcon name="folder" />
            {name}
          </summary>
          <div className="policy-tree-children">{tree(file + "/")}</div>
        </details>
      );
    });
  }
  return (
    <div className="policy-tree">
      <details open>
        <summary>
          <WorkbenchIcon name="folder" />
          {fullName?.split("/").pop() ?? "Repository"}
        </summary>
        <div className="policy-tree-children">{tree("")}</div>
      </details>
    </div>
  );
}
export function PolicyBrowser({
  repoId,
  connectorId,
  repoUrl,
  expandTo,
}: {
  repoId: string;
  connectorId?: string;
  repoUrl?: string;
  expandTo?: string;
}) {
  const [params] = useSearchParams();
  const location = useLocation();
  const cloud = useCloud();
  const identity = [...scanQueryIdentityKey(cloud), connectorId, repoId];
  const { listing, policies } = useRepositoryPolicies(repoId, connectorId);
  const files = policies?.files ?? [];
  const requested = params.get("policy");
  const path = requested || files[0];
  const selected = path != null && files.includes(path);
  const revision = policies?.revision ?? "";
  const file = useQuery({
    queryKey: ["repository-policy-file", ...identity, revision, path],
    queryFn: () =>
      securityClient.request({
        operation: "repository_policy_file",
        parameters: {
          query: {
            repo_id: repoId,
            connector_id: connectorId,
            revision,
            path: path ?? "",
          },
        },
      }),
    enabled: Boolean(policies && selected),
    staleTime: 5 * 60_000,
    gcTime: 5 * 60_000,
    retry: retryPolicyTimeout,
  });
  const repositoryUrl =
    repoUrl && /^https:\/\//i.test(repoUrl)
      ? repoUrl.replace(/(?:\.git)?\/$|\.git$/, "")
      : undefined;
  const revisionUrl = repositoryUrl && `${repositoryUrl}/blob/${revision}/`;
  const browseRepository = repositoryUrl && revision && (
    <ExternalLink
      href={`${repositoryUrl}/tree/${revision}`}
      openInNewTab
      target="_blank"
      rel="noopener noreferrer"
      className="proposal-text-link"
    >
      Browse repository on GitHub
    </ExternalLink>
  );
  const sourceUrl =
    revisionUrl && selected
      ? `${revisionUrl}${path.split("/").map(encodeURIComponent).join("/")}`
      : undefined;
  return (
    <section aria-label="Security policy files">
      <header className="repository-context-toolbar policy-toolbar">
        <div className="policy-file-info">
          <h3 className="font-mono text-sm">
            {selected ? path : "Security policies"}
          </h3>
          {policies && (
            <span className="text-xs text-secondary">
              {policies.branch} · {revision.slice(0, 7)}
            </span>
          )}
        </div>
        <div className="policy-file-actions">
          {sourceUrl && (
            <ExternalLink
              href={sourceUrl}
              openInNewTab
              target="_blank"
              rel="noopener noreferrer"
              className="proposal-text-link"
            >
              View on GitHub
            </ExternalLink>
          )}
          {expandTo && (
            <WorkbenchLink
              to={expandTo}
              state={location.state}
              color="ghostSecondary"
              size="compact"
              aria-label="Expand security policies"
            >
              <Expand className="icon-sm" aria-hidden />
            </WorkbenchLink>
          )}
        </div>
      </header>
      <div className="repository-context-body">
        {policies?.incomplete && files.length > 0 && (
          <p role="status" className="mb-3 text-sm text-secondary">
            There may be more SECURITY.md files at this revision.{" "}
            {browseRepository}
          </p>
        )}
        {!policies ? (
          <RequestState error={listing.error} retry={() => listing.refetch()}>
            {policyError(listing.error, "Could not load policy files.")}
          </RequestState>
        ) : !files.length ? (
          <div className="policy-empty">
            <h3>No SECURITY.md files to display</h3>
            <p className="text-sm text-secondary">
              {policies.incomplete
                ? `We checked your default branch (${policies.branch}) on GitHub when this page opened. We couldn’t list every file, so we may have missed a SECURITY.md file.`
                : "Consider adding a SECURITY.md file to describe your security expectations."}
            </p>
            {browseRepository}
          </div>
        ) : !selected ? (
          <p>
            This policy is not in the available listing. Select a file from the
            tree.
          </p>
        ) : (
          <article aria-label={path}>
            {file.error || !file.data ? (
              <RequestState error={file.error} retry={() => file.refetch()}>
                {policyError(file.error, "Could not load this policy file.")}
              </RequestState>
            ) : !file.data.content ? (
              <p>This SECURITY.md file is empty.</p>
            ) : (
              <Report baseUrl={sourceUrl} rootUrl={revisionUrl}>
                {file.data.content}
              </Report>
            )}
          </article>
        )}
      </div>
    </section>
  );
}
