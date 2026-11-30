import assert from "node:assert/strict";
import test from "node:test";

import { loadRepositoryMonitoring } from "../src/continuous-scan-configuration.ts";
import {
  getMonitoringHistoryDays,
  reconcileMonitoringLookback,
} from "../src/monitoring-history-options.ts";

const repositoryId = "github-44644725";
const query = {
  repo_id: repositoryId,
  scan_type: "continuous_scan",
  limit: 1,
};
const configuration = {
  id: "configuration-1",
  owner_id: "owner-1",
  scan_input: { repo_id: repositoryId, state: "disabled", lookback_days: 14 },
  permissions: { can_write: false },
};

function clientReturning(...responses) {
  const requests = [];
  return {
    requests,
    request: async (request) => {
      requests.push(request);
      assert.ok(responses.length > 0, "unexpected additional request");
      const response = responses.shift();
      if (response instanceof Error) throw response;
      return response;
    },
  };
}

test("an active configuration avoids a deleted lookup and preserves quota", async () => {
  const current = { items: [configuration], quota_used: 2 };
  const client = clientReturning(current);
  assert.deepEqual(await loadRepositoryMonitoring(client, repositoryId, true), {
    ...current,
    deletedConfiguration: null,
  });
  assert.deepEqual(client.requests, [
    { operation: "monitoring_list", parameters: { query } },
  ]);
});

test("a deleted configuration is found in the same repository scope without changing its settings or permissions", async () => {
  const client = clientReturning(
    { items: [], quota_used: 2 },
    { items: [configuration], quota_used: 0 },
  );
  const result = await loadRepositoryMonitoring(client, repositoryId, true);
  assert.equal(result.deletedConfiguration, configuration);
  assert.equal(result.quota_used, 2);
  assert.deepEqual(client.requests, [
    { operation: "monitoring_list", parameters: { query } },
    {
      operation: "monitoring_list",
      parameters: { query: { ...query, recently_deleted: true } },
    },
  ]);
});

test("one-time scan lookup does not fetch deleted continuous configurations", async () => {
  const client = clientReturning({ items: [], quota_used: 0 });
  const result = await loadRepositoryMonitoring(client, repositoryId, false);
  assert.equal(result.deletedConfiguration, null);
  assert.equal(client.requests.length, 1);
});

test("a repository with no active or deleted configuration remains available for creation", async () => {
  const client = clientReturning({ items: [], quota_used: 0 }, { items: [] });
  const result = await loadRepositoryMonitoring(client, repositoryId, true);
  assert.deepEqual(result.items, []);
  assert.equal(result.deletedConfiguration, null);
  assert.equal(client.requests.length, 2);
});

test("a deleted configuration from another repository is not offered for recovery", async () => {
  const client = clientReturning(
    { items: [] },
    { items: [{ ...configuration, scan_input: { repo_id: "github-other" } }] },
  );
  const result = await loadRepositoryMonitoring(client, repositoryId, true);
  assert.equal(result.deletedConfiguration, null);
});

test("a failed deleted lookup is not treated as permission to create", async () => {
  const error = new Error("deleted configurations could not be loaded");
  const client = clientReturning({ items: [] }, error);
  await assert.rejects(
    loadRepositoryMonitoring(client, repositoryId, true),
    (actual) => actual === error,
  );
});

test("a creation draft falls back to one week when Earliest becomes unavailable", () => {
  const days = getMonitoringHistoryDays(
    { count: -1, lookbackDays: 30, lookbackDaysOptions: [7, 14, 30] },
    7,
  );
  assert.equal(reconcileMonitoringLookback(null, days, false, 7), 7);
});

test("a creation draft falls back to one week when its numeric option is removed", () => {
  const days = getMonitoringHistoryDays(
    { count: -1, lookbackDays: 30, lookbackDaysOptions: [7, 14, 30] },
    7,
  );
  assert.equal(reconcileMonitoringLookback(60, days, false, 7), 7);
});

test("selectable draft cutoffs survive an options refresh", () => {
  const days = getMonitoringHistoryDays(
    { count: -1, lookbackDays: -1, lookbackDaysOptions: [7, 14, 30] },
    7,
  );
  assert.equal(reconcileMonitoringLookback(14, days, true, 7), 14);
  assert.equal(reconcileMonitoringLookback(null, days, true, 7), null);
});

test("saved cutoffs remain selectable alongside the configured history presets", () => {
  const limits = {
    count: -1,
    lookbackDays: 30,
    lookbackDaysOptions: [14, 7, 14],
  };
  const days = getMonitoringHistoryDays(limits, 45);
  assert.deepEqual(days, [7, 14, 30, 45]);
  assert.equal(reconcileMonitoringLookback(45, days, true, 7), 45);
  assert.equal(
    reconcileMonitoringLookback(
      null,
      getMonitoringHistoryDays(limits, null),
      true,
      7,
    ),
    null,
  );
});

test("a finite history setting is an option rather than a cap on the one-week default", () => {
  const days = getMonitoringHistoryDays(
    { count: -1, lookbackDays: 3, lookbackDaysOptions: [3] },
    7,
  );
  assert.deepEqual(days, [3, 7]);
  assert.equal(reconcileMonitoringLookback(7, days, false, 7), 7);
});
