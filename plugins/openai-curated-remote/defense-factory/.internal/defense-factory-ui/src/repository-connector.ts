import type {
  DefenseFactoryBootstrap,
  DefenseFactoryClient,
  DefenseFactoryResponse,
} from "./contract";

// Matches Codex's NEW_GITHUB_CONNECTOR_ID default in GithubConnectorPluginService.
export const PUBLIC_GITHUB_CONNECTOR_ID =
  "connector_76869538009648d5b282a4bb21c3d157";

export function getVerifiedRepositoryScanScope(
  repository: DefenseFactoryResponse<"github_get"> | undefined,
  repositoryId: string | undefined,
  repositoryUrl: string | undefined,
) {
  if (
    !repository ||
    repository.id !== repositoryId ||
    (repositoryUrl != null &&
      repository.clone_url.replace(/\.git$/, "") !==
        repositoryUrl.replace(/\.git$/, ""))
  ) {
    return null;
  }
  return {
    repoId: repository.id,
    repoUrl: repository.clone_url.replace(/\.git$/, ""),
    repoConnectorId: getGithubConnectorIdFromRepositoryId(repository.id),
  };
}

/** Qualified Cloud repository IDs carry their GitHub Enterprise connector. */
export function getGithubConnectorIdFromRepositoryId(
  repositoryId: string,
): string | null {
  const separator = repositoryId.indexOf(":");
  return repositoryId.startsWith("github-") && separator > "github-".length
    ? repositoryId.slice("github-".length, separator)
    : null;
}

/** History and schedules can carry a connector explicitly, including for older IDs. */
export function repositoryIdentityKey(id: string, connectorId?: string | null) {
  return JSON.stringify([
    connectorId ??
      getGithubConnectorIdFromRepositoryId(id) ??
      PUBLIC_GITHUB_CONNECTOR_ID,
    id,
  ]);
}

/** Never silently route a qualified Enterprise repository through another connection. */
export function getRepositoryConnection(
  cloud: DefenseFactoryBootstrap,
  repositoryId?: string | null,
): DefenseFactoryBootstrap["github"] {
  if (!repositoryId)
    return (
      cloud.githubConnections?.find(
        (connection) => connection.status === "connected",
      ) ?? cloud.github
    );
  const connectorId = getGithubConnectorIdFromRepositoryId(repositoryId);
  if (connectorId)
    return cloud.githubConnections?.find(
      (connection) => connection.connectorId === connectorId,
    );
  return cloud.githubConnections == null
    ? cloud.github
    : cloud.githubConnections.find((connection) => connection.isPublic);
}

/** Connection summaries are advisory; Codex authorizes each repository request. */
export function getRepositoryConnectionState(
  cloud: DefenseFactoryBootstrap,
  repositoryId?: string | null,
  configuredConnectorId?: string | null,
  requireConnection = false,
) {
  const requestedConnectorId =
    getGithubConnectorIdFromRepositoryId(repositoryId ?? "") ??
    configuredConnectorId ??
    // A public repository must not inherit an Enterprise-only workspace's default.
    (repositoryId ? PUBLIC_GITHUB_CONNECTOR_ID : cloud.githubConnectorIds?.[0]);
  const connection = requestedConnectorId
    ? cloud.githubConnections?.find(
        (item) => item.connectorId === requestedConnectorId,
      ) ??
      (cloud.github?.connectorId === requestedConnectorId
        ? cloud.github
        : undefined)
    : getRepositoryConnection(cloud, repositoryId);
  const connectorId = requestedConnectorId ?? connection?.connectorId;
  // Backend discovery can succeed even when optional host setup metadata is stale.
  const connectionStatus = cloud.githubConnectorIds?.includes(
    connectorId ?? PUBLIC_GITHUB_CONNECTOR_ID,
  )
    ? "connected"
    : connection?.status ?? "error";
  const status =
    requireConnection &&
    cloud.githubConnected === false &&
    connection?.status !== "disabled"
      ? "connect"
      : connectionStatus;
  const metadataUnavailable =
    cloud.githubConnections == null &&
    (!cloud.github || cloud.github.status === "error");

  return {
    connection,
    // An omitted connector uses Codex's public GitHub default. Keep an explicit
    // or repository-qualified Enterprise connector even when its summary fails.
    connectorId:
      connectorId ??
      (requireConnection && status === "connect"
        ? PUBLIC_GITHUB_CONNECTOR_ID
        : undefined),
    status,
    canQuery:
      (status === "connected" ||
        connection?.status === "error" ||
        metadataUnavailable) &&
      (!requireConnection ||
        cloud.githubConnected === true ||
        status === "connected"),
  };
}

export function matchesRepositoryEnvironment(
  environment: {
    repos: string[];
    github_connector_id?: string | null;
  },
  repositoryId: string,
  connectorId: string | undefined,
): boolean {
  const expectedConnector = connectorId || PUBLIC_GITHUB_CONNECTOR_ID;
  return (
    environment.repos.includes(repositoryId) &&
    // Only public GitHub environments may omit their connector.
    (environment.github_connector_id || PUBLIC_GITHUB_CONNECTOR_ID) ===
      expectedConnector
  );
}

export async function loadRepositoryEnvironments(
  client: DefenseFactoryClient,
  repositoryId: string,
  connectorId: string | undefined,
): Promise<DefenseFactoryResponse<"environments_list">> {
  const matching: DefenseFactoryResponse<"environments_list"> = [];
  let cursor: string | undefined;
  do {
    const page = await client.request({
      operation: "environments_search",
      // Search repository IDs before downloading pages; exact matching follows below.
      parameters: { query: { query: repositoryId, cursor, limit: 100 } },
    });
    matching.push(
      ...page.items.filter((environment) =>
        matchesRepositoryEnvironment(environment, repositoryId, connectorId),
      ),
    );
    cursor = page.cursor ?? undefined;
  } while (cursor);
  return matching;
}

export function selectedRepositoryEnvironmentId(
  environments: ReadonlyArray<{ id: string }> | undefined,
  ...preferredIds: Array<string | null | undefined>
): string | undefined {
  for (const id of preferredIds) {
    if (id && environments?.some((environment) => environment.id === id))
      return id;
  }
  // Summaries omit configuration details, so multiple choices need a selection.
  return environments?.length === 1 ? environments[0]?.id : undefined;
}

export function canSaveRepositoryEnvironment({
  environments,
  discoveryReady,
  selectedId,
  configuredId,
  canCreate,
}: {
  environments: ReadonlyArray<{ id: string }> | undefined;
  discoveryReady: boolean;
  selectedId: string | undefined;
  configuredId: string | null | undefined;
  canCreate: boolean;
}): boolean {
  // Pausing or editing monitoring must remain possible if its saved environment
  // is no longer visible. The server revalidates environment changes separately.
  if (configuredId && selectedId === configuredId) return true;
  if (!discoveryReady) return false;
  return selectedId
    ? environments?.some((environment) => environment.id === selectedId) ===
        true
    : canCreate && environments?.length === 0;
}

export type RepositoryEnvironmentConfigs = {
  environments: Array<{
    id: string;
    name: string;
    description?: string | null;
  }>;
  automatic_environment_id: string | null;
};

export async function loadRepositoryEnvironmentConfigs(
  client: DefenseFactoryClient,
  repositoryId: string,
): Promise<RepositoryEnvironmentConfigs> {
  const pages = await Promise.all(
    (["user", "workspace"] as const).map(async (scope) => {
      const matching: RepositoryEnvironmentConfigs["environments"] = [];
      let cursor: string | undefined;
      do {
        const page = await client.request({
          operation: "environment_configs_list",
          parameters: { query: { scope, cursor, limit: 100 } },
        });
        matching.push(
          ...page.data.filter((config) =>
            config.repository_ids.includes(repositoryId),
          ),
        );
        cursor = page.next_cursor ?? undefined;
      } while (cursor);
      return matching;
    }),
  );
  // Prefer personal matches, then workspace matches, preserving ASB catalog order.
  const environments = [
    ...new Map(pages.flat().map((config) => [config.id, config])).values(),
  ];
  return {
    environments,
    automatic_environment_id: environments[0]?.id ?? null,
  };
}
