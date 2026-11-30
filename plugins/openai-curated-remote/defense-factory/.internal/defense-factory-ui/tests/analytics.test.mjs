import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

const source = new URL("./", import.meta.resolve("../src/analytics.ts"));
const events = [];
globalThis.cscEvents = events;
registerHooks({
  resolve(specifier, context, next) {
    if (context.parentURL?.startsWith(source.href)) {
      const stub =
        specifier === "./client"
          ? "export const logSecurityEvent = (event) => globalThis.cscEvents.push(event);"
          : specifier === "react-intl"
            ? "export const defineMessage = (value) => value; export const defineMessages = (value) => value;"
            : null;
      if (stub)
        return {
          url: `data:text/javascript,${encodeURIComponent(stub)}`,
          shortCircuit: true,
        };
      if (specifier.startsWith(".") && !specifier.endsWith(".ts")) {
        return next(`${specifier}.ts`, context);
      }
    }
    return next(specifier, context);
  },
});
const {
  findingFilterMetadata,
  logFindingFilters,
  logScanFilters,
  onboardingAttempt,
  completeOnboardingAttempt,
} = await import("../src/analytics.ts");

test("filter events retain remaining scope without exporting search or repository content", () => {
  events.length = 0;
  const previous =
    "?status=new&criticality=high&repo=private-repository&q=private+query";
  const next = "?status=new&repo=private-repository&q=private+query";
  logFindingFilters(previous, next, true);
  assert.deepEqual(events, [
    {
      name: "CodexSecurityFindingFiltersChanged",
      data: {
        statuses: ["new"],
        criticalities: [],
        selectedRepositoryCount: 1,
        allRepositoriesSelected: false,
        statusView: "custom",
        sort: ["sev_desc", "date_desc"],
        startAt: undefined,
        endAt: undefined,
        filterAction: "clear",
        keywordLength: 13,
        activeFilterCount: 3,
        source: undefined,
      },
    },
  ]);
  assert.ok(!JSON.stringify(events).includes("private"));
  assert.equal(
    findingFilterMetadata("?status=&source=pr_review").source,
    "pr_review",
  );
  logFindingFilters(next, next.slice(1) + "&cursor=second");
  assert.equal(events.length, 1);
  assert.equal(
    findingFilterMetadata("?sev=high,critical").criticalities.length,
    2,
  );
  logFindingFilters("?sev=high", "", true);
  assert.equal(events.length, 2);
  assert.equal(events[1].data.activeFilterCount, 0);
});

test("scan pagination is not a filter change and sorting records only changed names", () => {
  events.length = 0;
  const previous = new URLSearchParams(
    "scan_status=active&repo_id=repo-1&scan_cursor=first",
  );
  const next = new URLSearchParams(previous);
  next.set("scan_cursor", "second");
  logScanFilters(previous, next);
  assert.equal(events.length, 0);
  next.set("scan_sort", "source");
  next.set("scan_direction", "asc");
  logScanFilters(previous, next);
  assert.deepEqual(events[0].data.changedFilterNames, [
    "scan_sort",
    "scan_direction",
  ]);
  assert.equal(events[0].data.statusFilter, "active");
  assert.equal(events[0].data.repoId, "repo-1");
  assert.equal(events[0].data.sortDescending, false);
});

test("onboarding correlation survives remounts and module reloads without crossing identities", async () => {
  const stored = new Map();
  globalThis.sessionStorage = {
    getItem: (key) => stored.get(key) ?? null,
    setItem: (key, value) => stored.set(key, value),
  };
  const cloud = { accountId: "account-a", identity: { userId: "user-a" } };
  assert.equal(onboardingAttempt(cloud), undefined);
  const attempt = onboardingAttempt(cloud, true);
  assert.equal(onboardingAttempt(cloud, true).id, attempt.id);
  assert.equal(completeOnboardingAttempt(cloud), true);
  assert.equal(completeOnboardingAttempt(cloud), false);
  const reloaded = await import("../src/analytics.ts?reload");
  assert.deepEqual(reloaded.onboardingAttempt(cloud), {
    ...attempt,
    completed: true,
  });
  assert.equal(
    onboardingAttempt({ ...cloud, accountId: "account-b" }),
    undefined,
  );
  assert.equal(
    onboardingAttempt({ ...cloud, identity: { userId: "user-b" } }),
    undefined,
  );
});

test("unavailable or corrupt browser storage does not interrupt onboarding", () => {
  globalThis.sessionStorage = {
    getItem: () => "invalid-json",
    setItem: () => {
      throw new Error("denied");
    },
  };
  const cloud = { accountId: "storage-denied", identity: { userId: "user" } };
  const attempt = onboardingAttempt(cloud, true);
  assert.match(attempt.id, /^[0-9a-f-]{36}$/);
  assert.equal(onboardingAttempt(cloud).id, attempt.id);
});

test("fresh events require a capable host and never fall back to legacy names", async () => {
  const { securityEventForVersion } = await import(
    "../src/analytics-transport.ts"
  );
  const event = {
    name: "CodexSecuritySetupViewed",
    data: { onboardingFlowVersion: "1" },
  };
  for (const version of [0, 1, 2])
    assert.equal(securityEventForVersion(event, version), null);
  assert.equal(securityEventForVersion(event, 3), event);
  const billingEvent = {
    name: "CodexSecurityBillingOptInViewed",
    data: { consentState: "unanswered" },
  };
  for (const version of [1, 2, 3])
    assert.equal(securityEventForVersion(billingEvent, version), billingEvent);
});

test("filter metadata contains selected enums and dates without copying arbitrary URL content", () => {
  const data = findingFilterMetadata(
    "?status=new,private&sev=critical,private&sort=date_asc,private&start_at=2026-09-01&end_at=private&repo_id=repo-1,repo-2",
  );
  assert.deepEqual(data.statuses, ["new"]);
  assert.deepEqual(data.criticalities, ["critical"]);
  assert.deepEqual(data.sort, ["date_asc"]);
  assert.equal(data.startAt, "2026-09-01T00:00:00.000Z");
  assert.equal(data.endAt, undefined);
  assert.equal(data.selectedRepositoryCount, 2);
  assert.equal(data.allRepositoriesSelected, false);
  assert.ok(!JSON.stringify(data).includes("private"));
});
