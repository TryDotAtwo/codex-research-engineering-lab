import assert from "node:assert/strict";
import test from "node:test";

import {
  getRepositoryConnectionState,
  getVerifiedRepositoryScanScope,
  matchesRepositoryEnvironment,
} from "../src/repository-connector.ts";

import {
  getDiscoveryConnectorIds,
  loadRepositoryCatalogPage,
  mergeRepositoryCatalogPages,
  RepositoryCatalogError,
  scanRepositoryOptions,
} from "../src/repository-catalog.ts";

const repository = {
  id: "github-44644725",
  clone_url: "https://github.com/openai/dockers.git",
};

test("an accessible repository supplies a scan scope without monitoring or previous runs", () => {
  assert.deepEqual(
    getVerifiedRepositoryScanScope(
      repository,
      repository.id,
      "https://github.com/openai/dockers",
    ),
    {
      repoId: repository.id,
      repoUrl: "https://github.com/openai/dockers",
      repoConnectorId: null,
    },
  );
});

test("URL hints cannot establish a scope without a verified repository", () => {
  assert.equal(
    getVerifiedRepositoryScanScope(
      undefined,
      repository.id,
      "https://github.com/openai/dockers",
    ),
    null,
  );
});

test("a repository response from another route or URL cannot establish the requested scope", () => {
  assert.equal(
    getVerifiedRepositoryScanScope(
      repository,
      "github-other",
      repository.clone_url,
    ),
    null,
  );
  assert.equal(
    getVerifiedRepositoryScanScope(
      repository,
      repository.id,
      "https://github.com/openai/other",
    ),
    null,
  );
});

test("Enterprise repository scopes preserve the connector-qualified identity", () => {
  const enterprise = {
    id: "github-connector-enterprise:44644725",
    clone_url: "https://example.ghe.com/openai/dockers.git",
  };
  assert.deepEqual(
    getVerifiedRepositoryScanScope(
      enterprise,
      enterprise.id,
      enterprise.clone_url,
    ),
    {
      repoId: enterprise.id,
      repoUrl: "https://example.ghe.com/openai/dockers",
      repoConnectorId: "connector-enterprise",
    },
  );
});

const publicConnectorId = "connector_76869538009648d5b282a4bb21c3d157";
const enterpriseConnectorId = "connector-enterprise";
const publicConnection = {
  connectorId: publicConnectorId,
  status: "connected",
  reconnect: false,
  label: "GitHub",
  isPublic: true,
};
const enterpriseConnection = {
  ...publicConnection,
  connectorId: enterpriseConnectorId,
  label: "GitHub Enterprise",
  isPublic: false,
};

test("repository selection routes public and Enterprise repositories without a provider selection", () => {
  const cloud = {
    github: enterpriseConnection,
    githubConnections: [publicConnection, enterpriseConnection],
    githubConnectorIds: [enterpriseConnectorId, publicConnectorId],
  };
  const enterprise = getRepositoryConnectionState(
    cloud,
    "github-connector-enterprise:44644725",
  );
  assert.equal(enterprise.connectorId, enterpriseConnectorId);
  assert.equal(enterprise.canQuery, true);
  const publicRepository = getRepositoryConnectionState(cloud, repository.id);
  assert.equal(publicRepository.connectorId, publicConnectorId);
  assert.equal(publicRepository.canQuery, true);
});

test("saved settings retain their connector while a qualified repository takes precedence", () => {
  const cloud = {
    github: enterpriseConnection,
    githubConnections: [publicConnection, enterpriseConnection],
  };
  assert.equal(
    getRepositoryConnectionState(
      cloud,
      "github-connector-enterprise:44644725",
      publicConnectorId,
    ).connectorId,
    enterpriseConnectorId,
  );
  assert.equal(
    getRepositoryConnectionState(cloud, repository.id, enterpriseConnectorId)
      .connectorId,
    enterpriseConnectorId,
  );
  assert.equal(
    getRepositoryConnectionState(cloud, repository.id).connectorId,
    publicConnectorId,
  );
});

test("a public repository never inherits an Enterprise default when host metadata is absent", () => {
  const result = getRepositoryConnectionState(
    {
      github: enterpriseConnection,
      githubConnectorIds: [enterpriseConnectorId],
    },
    repository.id,
  );
  assert.equal(result.connectorId, publicConnectorId);
  assert.notEqual(result.connection?.connectorId, enterpriseConnectorId);
});

test("backend connection discovery permits reads when optional host summaries are stale", () => {
  for (const requireConnection of [false, true]) {
    const result = getRepositoryConnectionState(
      {
        githubConnected: true,
        githubConnections: [{ ...enterpriseConnection, status: "connect" }],
        githubConnectorIds: [enterpriseConnectorId],
      },
      "github-connector-enterprise:44644725",
      undefined,
      requireConnection,
    );
    assert.equal(result.status, "connected");
    assert.equal(result.canQuery, true);
    assert.equal(result.connectorId, enterpriseConnectorId);
  }
});

test("metadata errors retain the explicitly qualified connector for API authorization", () => {
  const result = getRepositoryConnectionState(
    { githubConnections: [{ ...enterpriseConnection, status: "error" }] },
    "github-connector-enterprise:44644725",
  );
  assert.equal(result.status, "error");
  assert.equal(result.canQuery, true);
  assert.equal(result.connectorId, enterpriseConnectorId);
});

test("repository environment selection never crosses GitHub hosts", () => {
  const enterpriseRepository = "github-connector-enterprise:44644725";
  assert.equal(
    matchesRepositoryEnvironment(
      {
        repos: [enterpriseRepository],
        github_connector_id: enterpriseConnectorId,
      },
      enterpriseRepository,
      enterpriseConnectorId,
    ),
    true,
  );
  assert.equal(
    matchesRepositoryEnvironment(
      { repos: [enterpriseRepository] },
      enterpriseRepository,
      enterpriseConnectorId,
    ),
    false,
  );
  assert.equal(
    matchesRepositoryEnvironment(
      { repos: [repository.id] },
      repository.id,
      publicConnectorId,
    ),
    true,
  );
});

test("repository discovery includes connected providers rather than every available provider", () => {
  assert.deepEqual(
    getDiscoveryConnectorIds({
      github: { ...enterpriseConnection, status: "connect" },
      githubConnections: [
        publicConnection,
        { ...enterpriseConnection, status: "connect" },
        {
          ...enterpriseConnection,
          connectorId: "disabled",
          status: "disabled",
        },
      ],
    }),
    [publicConnectorId],
  );
  assert.deepEqual(
    getDiscoveryConnectorIds({
      githubConnections: [publicConnection],
      githubConnectorIds: [
        enterpriseConnectorId,
        publicConnectorId,
        enterpriseConnectorId,
      ],
    }),
    [publicConnectorId, enterpriseConnectorId].sort(),
  );
});

test("unavailable connection discovery differs from a successful empty result", () => {
  assert.deepEqual(
    getDiscoveryConnectorIds({
      githubConnectorIds: [],
      githubConnections: [publicConnection],
    }),
    [],
  );
  assert.deepEqual(
    getDiscoveryConnectorIds({
      githubConnectorIds: null,
      githubConnections: [publicConnection],
    }),
    [publicConnectorId],
  );
  assert.deepEqual(getDiscoveryConnectorIds({ githubConnected: false }), []);
  assert.deepEqual(getDiscoveryConnectorIds({}), [undefined]);
  assert.deepEqual(
    getDiscoveryConnectorIds({
      githubConnections: [{ ...enterpriseConnection, status: "error" }],
    }),
    [enterpriseConnectorId],
  );
  assert.deepEqual(getDiscoveryConnectorIds({ githubConnections: [] }), []);
});

const initialSources = [
  { connectorId: publicConnectorId, page: 1 },
  { connectorId: enterpriseConnectorId, page: 1 },
];
const enterpriseRepository = {
  ...repository,
  id: "github-connector-enterprise:44644725",
  clone_url: "https://example.ghe.com/openai/dockers.git",
};

function catalogClient(respond) {
  const requests = [];
  return {
    requests,
    request: async (request) => {
      requests.push(request);
      return respond(request.parameters.query, request.operation);
    },
  };
}

test("repository search fans out with the same query and each provider's own page", async () => {
  const sources = [initialSources[0], { ...initialSources[1], page: 3 }];
  const client = catalogClient(({ connector_id }) => ({
    repositories: [
      connector_id === publicConnectorId ? repository : enterpriseRepository,
    ],
  }));
  const result = await loadRepositoryCatalogPage(
    client,
    sources,
    "openai/dockers",
  );
  assert.deepEqual(
    client.requests,
    sources.map(({ connectorId, page }) => ({
      operation: "github_search",
      parameters: {
        query: {
          query: "openai/dockers",
          connector_id: connectorId,
          page,
          limit: 50,
        },
      },
    })),
  );
  assert.deepEqual(
    result.repositories.map((item) => item.id),
    [repository.id, enterpriseRepository.id],
  );
  assert.deepEqual(result.nextPage, []);
});

test("pasted GitHub repository URLs use the existing authorized repository search", async () => {
  for (const search of [
    "https://github.com/openai/dockers",
    "https://github.com/openai/dockers/",
    "  https://github.com/openai/dockers.git/  ",
  ]) {
    const client = catalogClient(({ query }) => ({
      repositories: query === "openai/dockers" ? [repository] : [],
    }));
    const result = await loadRepositoryCatalogPage(
      client,
      initialSources,
      search,
    );
    assert.deepEqual(result.repositories, [repository]);
    assert.deepEqual(
      client.requests.map(({ parameters }) => parameters.query.connector_id),
      initialSources.map(({ connectorId }) => connectorId),
    );
  }
});

test("repository search preserves names, GitHub expressions, and unsupported URLs", async () => {
  for (const search of [
    "dockers",
    "openai/dockers",
    "dockers in:name",
    "repo:openai/dockers",
    "https://github.com/openai/dockers in:readme",
    "https://example.com/openai/dockers",
    "https://github.com.example.com/openai/dockers",
    "https://github.com/openai/dockers/issues",
  ]) {
    const client = catalogClient(() => ({ repositories: [] }));
    await loadRepositoryCatalogPage(client, [initialSources[0]], search);
    assert.equal(client.requests[0].parameters.query.query, search);
  }
});

test("provider pagination uses the raw response size and stops each exhausted provider independently", async () => {
  const client = catalogClient(({ connector_id, page }) => ({
    repositories:
      connector_id === publicConnectorId && page === 1
        ? Array.from({ length: 50 }, () => repository)
        : [enterpriseRepository],
  }));
  const first = await loadRepositoryCatalogPage(client, initialSources, "");
  assert.deepEqual(first.repositories, [repository, enterpriseRepository]);
  assert.deepEqual(first.nextPage, [
    { connectorId: publicConnectorId, page: 2 },
  ]);
  assert.deepEqual(client.requests[0], {
    operation: "github_repositories",
    parameters: {
      query: { connector_id: publicConnectorId, page: 1, per_page: 50 },
    },
  });
  const second = await loadRepositoryCatalogPage(client, first.nextPage, "");
  assert.deepEqual(second.nextPage, []);
  assert.equal(client.requests.length, 3);
  assert.equal(
    client.requests[2].parameters.query.connector_id,
    publicConnectorId,
  );
  assert.equal(client.requests[2].parameters.query.page, 2);
});

test("combined pages deduplicate full repository IDs while keeping matching numeric IDs on separate hosts", () => {
  const page = (repositories) => ({
    repositories,
    nextPage: [],
    failedConnections: [],
  });
  assert.deepEqual(
    mergeRepositoryCatalogPages([
      page([repository, enterpriseRepository]),
      page([
        repository,
        enterpriseRepository,
        { ...repository, id: "github-99" },
      ]),
    ]).map((item) => item.id),
    [repository.id, enterpriseRepository.id, "github-99"],
  );
});

test("one provider failure leaves healthy repositories visible and can recover on a fresh read", async () => {
  const failure = new Error("Enterprise temporarily unavailable");
  let failEnterprise = true;
  const client = catalogClient(({ connector_id }) => {
    if (connector_id === enterpriseConnectorId && failEnterprise) throw failure;
    return {
      repositories: [
        connector_id === publicConnectorId ? repository : enterpriseRepository,
      ],
    };
  });
  const first = await loadRepositoryCatalogPage(client, initialSources, "");
  assert.deepEqual(first.repositories, [repository]);
  assert.deepEqual(first.failedConnections, [
    { connectorId: enterpriseConnectorId, error: failure },
  ]);
  assert.deepEqual(first.nextPage, []);
  failEnterprise = false;
  const retried = await loadRepositoryCatalogPage(client, initialSources, "");
  assert.deepEqual(retried.repositories, [repository, enterpriseRepository]);
  assert.deepEqual(retried.failedConnections, []);
});

test("all provider failures reject instead of appearing to be an empty repository catalog", async () => {
  const firstFailure = new Error("Public GitHub temporarily unavailable");
  const client = catalogClient(({ connector_id }) => {
    throw connector_id === publicConnectorId
      ? firstFailure
      : new Error("Enterprise temporarily unavailable");
  });
  await assert.rejects(
    loadRepositoryCatalogPage(client, initialSources, ""),
    (error) => {
      assert.ok(error instanceof RepositoryCatalogError);
      assert.equal(error.cause, firstFailure);
      assert.deepEqual(
        error.failedConnections.map(({ connectorId }) => connectorId),
        initialSources.map(({ connectorId }) => connectorId),
      );
      return true;
    },
  );
});

test("scan search ranks name matches across pages and excludes metadata-only hits", () => {
  const repo = (name) => ({
    ...repository,
    id: name,
    repository_full_name: name,
  });
  const first = {
    repositories: [
      repo("openai/codex-security-gold-evaluator"),
      repo("openai/my-promptfoo"),
      repo("openai/promptfoo-tools"),
    ],
  };
  const second = {
    repositories: [repo("other/promptfoo"), repo("promptfoo/scripts")],
  };
  const offPage = repo("selected/promptfoo");
  const matches = (pages) =>
    scanRepositoryOptions(
      mergeRepositoryCatalogPages(pages),
      offPage,
      " PromptFoo ",
      false,
      "en",
    )
      .options.filter((option) => Number.isFinite(option.rank))
      .map((option) => option.label);
  assert.deepEqual(matches([first]), [
    "openai/promptfoo-tools",
    "openai/my-promptfoo",
  ]);
  assert.deepEqual(matches([first, second]), [
    "other/promptfoo",
    "openai/promptfoo-tools",
    "openai/my-promptfoo",
    "promptfoo/scripts",
  ]);
});

test("a qualified scan search shows only the exact repository once it is loaded", () => {
  const repos = ["other/openai", "openai/openai-tools", "openai/openai"].map(
    (name) => ({ ...repository, id: name, repository_full_name: name }),
  );
  const matches = (loaded, search) =>
    scanRepositoryOptions(loaded, undefined, search, false, "en")
      .options.filter((option) => Number.isFinite(option.rank))
      .map((option) => option.label);
  for (const search of [
    "OpenAI/OpenAI",
    "https://github.com/OpenAI/OpenAI/",
    "https://github.com/OpenAI/OpenAI.git",
  ]) {
    assert.deepEqual(
      matches(
        [
          ...repos.slice(0, 2),
          { ...repository, repository_full_name: "openai/unrelated" },
        ],
        search,
      ),
      ["openai/openai-tools"],
    );
    assert.deepEqual(matches(repos, search), ["openai/openai"]);
  }
});

test("explicit GitHub searches retain provider results", () => {
  const hits = [{ ...repository, repository_full_name: "openai/dockers" }];
  for (const term of ["dockers in:name", "repo:openai/dockers"]) {
    assert.equal(
      scanRepositoryOptions(hits, undefined, term, false, "en").options[0].rank,
      0,
    );
  }
});
