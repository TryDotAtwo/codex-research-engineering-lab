import { useQuery } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { FormattedMessage } from "react-intl";
import { securityClient } from "./client";
import {
  getGithubConnectorIdFromRepositoryId,
  PUBLIC_GITHUB_CONNECTOR_ID,
} from "./repository-connector";
import { useRepositoryCatalog } from "./use-repository-catalog";
import { useDebouncedValue } from "./use-debounced-value";
import { WorkbenchButton, WorkbenchInput } from "./workbench/controls";

type Repository = {
  id: string;
  connector: string;
  name: string;
  defaultBranch: string;
};

export function ImportRepositoryPicker({
  scopeKey,
  children,
  empty,
}: {
  scopeKey: string;
  empty?: ReactNode;
  children: (repository: Repository) => ReactNode;
}) {
  const [search, setSearch] = useState("");
  const [id, setId] = useState("");
  const term = useDebouncedValue(search.trim(), 250);
  const catalog = useRepositoryCatalog(term, true, "always");
  const repos =
    catalog.isFetchedAfterMount &&
    !catalog.isFetching &&
    !catalog.error &&
    term === search.trim()
      ? catalog.repositories
      : [];
  const candidate = repos.find((repo) => repo.id === id);
  const connector =
    getGithubConnectorIdFromRepositoryId(id) ?? PUBLIC_GITHUB_CONNECTOR_ID;
  const verified = useQuery({
    queryKey: ["private-import-repository", scopeKey, id, connector],
    enabled: !!candidate,
    queryFn: () =>
      securityClient.request({
        operation: "github_get",
        parameters: {
          path: { repo_id: id },
          query: { connector_id: connector },
        },
      }),
    retry: false,
    gcTime: 0,
    staleTime: 0,
    refetchOnMount: "always",
  });
  return (
    <div className="flex min-w-0 flex-col items-start gap-2">
      <label>
        <FormattedMessage
          id="defenseFactory.importTarget.search"
          defaultMessage="Search accessible repositories"
        />
        <WorkbenchInput
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setId("");
          }}
        />
      </label>
      <label>
        <FormattedMessage
          id="defenseFactory.importTarget.repo"
          defaultMessage="Repository"
        />
        <select
          className="block max-w-full"
          value={candidate?.id ?? ""}
          onChange={(e) => setId(e.target.value)}
        >
          <option value="">—</option>
          {repos.map((repo) => (
            <option key={repo.id} value={repo.id}>
              {repo.repository_full_name}
            </option>
          ))}
        </select>
      </label>
      {empty &&
        !search &&
        catalog.isFetchedAfterMount &&
        !catalog.isFetching &&
        !catalog.error &&
        !repos.length &&
        empty}
      {catalog.hasNextPage && (
        <WorkbenchButton
          disabled={catalog.isFetching}
          onClick={() => void catalog.fetchNextPage()}
        >
          <FormattedMessage
            id="defenseFactory.importTarget.moreRepos"
            defaultMessage="More repositories"
          />
        </WorkbenchButton>
      )}
      {(catalog.error || verified.error) && (
        <p role="alert">
          <FormattedMessage
            id="defenseFactory.importTarget.repoUnavailable"
            defaultMessage="Repository access could not be verified."
          />
        </p>
      )}
      {candidate &&
        verified.isFetchedAfterMount &&
        !verified.isFetching &&
        !verified.error &&
        verified.data?.id === id &&
        children({
          id,
          connector,
          name: verified.data.repository_full_name,
          defaultBranch: verified.data.default_branch,
        })}
    </div>
  );
}
