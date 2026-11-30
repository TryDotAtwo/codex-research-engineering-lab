import { useMutation, useQuery } from "@tanstack/react-query";
import { useId, useState } from "react";
import { FormattedMessage, useIntl } from "react-intl";
import { useParams } from "react-router";

import { useCloud } from "./app-context";
import { copyText, securityClient } from "./client";
import { getRepositoryConnectionState } from "./repository-connector";
import { useRepositoryCatalog } from "./use-repository-catalog";
import { useDebouncedValue } from "./use-debounced-value";
import { ActionError, RequestRetry, repositoryLabel } from "./ui";
import {
  WorkbenchButton,
  WorkbenchLink,
  WorkbenchSearchInput,
} from "./workbench/controls";
import { WorkbenchState } from "./workbench/layout";

export function ImportFindings() {
  const cloud = useCloud();
  const { repositoryId } = useParams();
  if (!cloud.canImportFindings) {
    return (
      <WorkbenchState>
        <FormattedMessage
          id="codexSecurity.import.unavailable"
          defaultMessage="Finding imports are not available for this account."
          description="Message on the Security Cloud Import page when the account does not have access to external scanner findings."
        />
      </WorkbenchState>
    );
  }
  return repositoryId ? (
    <ImportInstructions repositoryId={repositoryId} />
  ) : (
    <ImportRepositorySelection />
  );
}

function ImportRepositorySelection() {
  const intl = useIntl();
  const searchId = useId();
  const [search, setSearch] = useState("");
  const term = useDebouncedValue(search.trim(), 300);
  const catalog = useRepositoryCatalog(term);
  const loading = catalog.isFetching || term !== search.trim();
  return (
    <section className="mx-auto flex w-full max-w-3xl flex-col gap-6 p-6">
      <WorkbenchLink to="/findings" color="outlineSurface">
        <FormattedMessage
          id="codexSecurity.import.findings.link"
          defaultMessage="View findings"
          description="Link from a repository's Import page to its Security Cloud Findings list."
        />
      </WorkbenchLink>
      <h1 className="heading-lg">
        <FormattedMessage
          id="codexSecurity.import.title"
          defaultMessage="Import findings"
          description="Title of the Security Cloud page with instructions for importing selected external scanner findings through Codex."
        />
      </h1>
      <p>
        <FormattedMessage
          id="codexSecurity.import.repository.choose"
          defaultMessage="Choose the repository these findings belong to."
          description="First step of importing findings from the global Findings page. Selecting a repository does not start a scan or upload data."
        />
      </p>
      <WorkbenchSearchInput
        id={searchId}
        searchQuery={search}
        onSearchQueryChange={setSearch}
        placeholder={intl.formatMessage({
          id: "codexSecurity.import.repository.search",
          defaultMessage: "Search repositories",
          description:
            "Search authorized destinations before preparing an import.",
        })}
        label={intl.formatMessage({
          id: "codexSecurity.import.repository.search",
          defaultMessage: "Search repositories",
          description:
            "Search authorized destinations before preparing an import.",
        })}
      />
      {catalog.repositories.length > 0 ? (
        <ul className="divide-y divide-default">
          {catalog.repositories.map((repo) => (
            <li key={repo.id} className="py-3">
              <WorkbenchLink
                to={`/repositories/${encodeURIComponent(repo.id)}/import`}
                color="outlineSurface"
              >
                {repositoryLabel(repo.clone_url)}
              </WorkbenchLink>
            </li>
          ))}
        </ul>
      ) : !catalog.error ? (
        <p role="status">
          <FormattedMessage
            id="codexSecurity.import.repository.results"
            defaultMessage="{loading, select, true {Loading repositories…} other {No matching repositories. Try another search or check your repository access.}}"
            description="Loading and empty states in the import destination selector."
            values={{ loading }}
          />
        </p>
      ) : null}
      {catalog.error ? (
        <WorkbenchState
          action={
            <RequestRetry
              retrying={catalog.isFetching}
              retry={() => catalog.refetch()}
            />
          }
        >
          <FormattedMessage
            id="codexSecurity.import.repository.searchError"
            defaultMessage="Repositories could not be loaded. Try again."
            description="Recoverable repository discovery failure before an import."
          />
        </WorkbenchState>
      ) : null}
      {catalog.hasNextPage ? (
        <WorkbenchButton
          color="outlineSurface"
          loading={catalog.isFetchingNextPage}
          disabled={catalog.isFetching}
          onClick={() => void catalog.fetchNextPage()}
        >
          <FormattedMessage
            id="codexSecurity.import.repository.more"
            defaultMessage="Load more repositories"
            description="Loads the next authorized repository page in the import destination selector."
          />
        </WorkbenchButton>
      ) : null}
    </section>
  );
}

function ImportInstructions({ repositoryId }: { repositoryId: string }) {
  const cloud = useCloud();
  const intl = useIntl();
  const { connectorId, canQuery } = getRepositoryConnectionState(
    cloud,
    repositoryId,
  );
  const repository = useQuery({
    queryKey: [
      "import-repository",
      cloud.accountId,
      cloud.identity?.userId,
      repositoryId,
      connectorId,
    ],
    queryFn: () =>
      securityClient.request({
        operation: "github_get",
        parameters: {
          path: { repo_id: repositoryId },
          query: { connector_id: connectorId },
        },
      }),
    enabled:
      cloud.canImportFindings === true && canQuery && Boolean(repositoryId),
  });
  const accountLabel =
    cloud.workspaceName ??
    intl.formatMessage({
      id: "codexSecurity.import.account.personal",
      defaultMessage: "Personal account",
      description:
        "Human-readable label for the personal account used by the import pilot. Cloud's internal owner ID is not the ChatGPT account ID.",
    });
  const appUrl = new URL(
    cloud.hostAppUrl ??
      "/mcp-app/connector_openai_defense_factory/open_defense_factory",
    cloud.webOrigin,
  );
  appUrl.hash = `/repositories/${encodeURIComponent(repositoryId)}/findings`;
  const apiBaseUrl =
    cloud.importApiBaseUrl ?? `${appUrl.origin}/backend-api/aardvark`;
  const prompt =
    `Use Codex Security to import selected Wiz dependency, SAST, repository secret, or IaC findings into Daybreak repository ${JSON.stringify(repositoryId)} ` +
    `using the same signed-in ${JSON.stringify(accountLabel)} as this Daybreak page. ` +
    `Set CODEX_SECURITY_CLOUD_BASE_URL=${JSON.stringify(apiBaseUrl)} and CODEX_SECURITY_CLOUD_WEB_URL=${JSON.stringify(appUrl.href)} for this import. ` +
    "Use my local Wiz access or a report I provide. For SAST, repository secrets, and IaC, resolve the vendor repository ID to its full source-control URL and verify it matches this destination. Exclude cloud-resource findings. " +
    "Preview the destination, selected findings and exclusions, and wait for my confirmation before uploading. " +
    "Preserve the original evidence and leave unknown scanner revisions unknown.";
  const copy = useMutation({ mutationFn: () => copyText(prompt) });
  if (repository.isPending && canQuery) return <WorkbenchState loading />;
  if (
    !canQuery ||
    repository.error ||
    !repository.data ||
    repository.data.id !== repositoryId
  ) {
    return (
      <WorkbenchState
        action={
          canQuery ? (
            <RequestRetry retry={() => repository.refetch()} />
          ) : undefined
        }
      >
        <FormattedMessage
          id="codexSecurity.import.repository.unavailable"
          defaultMessage="This repository could not be loaded. Check your repository access and try again."
          description="Error on the external finding Import page when the destination repository cannot be read. No upload prompt is offered until the repository is confirmed."
        />
      </WorkbenchState>
    );
  }
  return (
    <section className="mx-auto flex max-w-3xl flex-col gap-6 p-6">
      <WorkbenchLink
        to={`/repositories/${encodeURIComponent(repositoryId)}/findings`}
        color="outlineSurface"
      >
        <FormattedMessage
          id="codexSecurity.import.findings.link"
          defaultMessage="View findings"
          description="Link from a repository's Import page to its Security Cloud Findings list."
        />
      </WorkbenchLink>
      <header>
        <h1 className="heading-lg">
          <FormattedMessage
            id="codexSecurity.import.title"
            defaultMessage="Import findings"
            description="Title of the Security Cloud page with instructions for importing selected external scanner findings through Codex."
          />
        </h1>
        <p className="mt-2 text-secondary">
          {repositoryLabel(repository.data.clone_url)}
        </p>
        <p className="text-sm text-secondary">
          {accountLabel} · {appUrl.origin}
        </p>
      </header>
      <ol className="list-decimal space-y-4 pl-5">
        <li>
          <FormattedMessage
            id="codexSecurity.import.signin"
            defaultMessage="Sign in to Codex with the same account you are using here. This repository needs an existing Cloud environment; Codex will check it before uploading."
            description="First step on the Cloud Import page. The local session and Cloud destination must use the same account. The initial import flow requires an existing authorized Cloud environment for the repository, but does not require running a scan."
          />
        </li>
        <li>
          <FormattedMessage
            id="codexSecurity.import.prepare"
            defaultMessage="For dependency findings, export Wiz Vulnerability Findings as JSON with Detailed columns. For SAST, repository secrets, or IaC, use API JSON with repository URLs, or ask Codex to convert a CSV report to the documented import format. Provide your report or local Wiz connection using the request below."
            description="Second step on the Cloud Import page. Vendor credentials remain in the local session, and the user supplies the vendor connection or report."
          />
        </li>
        <li>
          <FormattedMessage
            id="codexSecurity.import.confirm"
            defaultMessage="Check the repository and selected findings, then confirm the upload. Codex will return the results and a link to Daybreak."
            description="Final step on the Cloud Import page. The user must review the destination and selection before any finding is uploaded."
          />
        </li>
      </ol>
      <pre className="rounded-md bg-secondary p-4 text-sm whitespace-pre-wrap break-words">
        {prompt}
      </pre>
      <ActionError
        error={copy.error}
        message={
          <FormattedMessage
            id="codexSecurity.import.copy.error"
            defaultMessage="The request could not be copied. Please try again."
            description="Error after copying the import request from the Security Cloud Import page fails."
          />
        }
      >
        <WorkbenchButton
          onClick={() => copy.mutate()}
          disabled={copy.isPending}
          loading={copy.isPending}
        >
          {copy.isSuccess ? (
            <FormattedMessage
              id="codexSecurity.import.copy.success"
              defaultMessage="Copied"
              description="Confirmation on the Copy request button after the import request was copied to the clipboard."
            />
          ) : (
            <FormattedMessage
              id="codexSecurity.import.copy.action"
              defaultMessage="Copy request"
              description="Copies the prepared import request so the user can paste it into a local Codex conversation."
            />
          )}
        </WorkbenchButton>
      </ActionError>
      <p className="text-sm text-secondary">
        <FormattedMessage
          id="codexSecurity.import.assessment.notice"
          defaultMessage="Imported findings retain the scanner’s evidence and severity. Daybreak has not assessed them."
          description="Explains that the external-finding import stores scanner claims and does not perform a Codex assessment. This page does not offer assessment."
        />
      </p>
    </section>
  );
}
