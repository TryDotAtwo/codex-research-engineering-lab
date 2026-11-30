import assert from "node:assert/strict";
import test from "node:test";
import { formatCanonicalFindingReport } from "../src/canonical-finding-report.ts";

const finding = {
  id: "acf_example",
  repo_id: "repo",
  title: "Canonical title",
  summary: "Current canonical summary",
  severity: { level: "high", rationale: "Canonical rationale" },
  status: "fixed",
  version: 4,
  updated_at: "2026-10-17T00:00:00Z",
  resolution_reason: "Verified fix",
  resolution_set_by_email: null,
  locations: [{ path: "src/a.ts", start_line: 0, end_line: 2 }],
  remediation: "Validate input",
  source: {
    kind: "commit_scan",
    commit_scan: { finding_version: 2, content_digest: "digest" },
  },
};
test("serializes current canonical state independently of original report fields", () => {
  const report = formatCanonicalFindingReport({
    ...finding,
    representative_finding: {
      title: "Old title",
      status: "new",
      summary: "Raw report must not leak",
    },
  });
  assert.match(report, /Canonical title/);
  assert.match(report, /Status: fixed/);
  assert.match(report, /Canonical record version: 4/);
  assert.match(report, /src\/a.ts:0-2/);
  assert.match(report, /Verified fix/);
  assert.doesNotMatch(report, /Old title|Raw report must not leak|Status: new/);
});
test("labels observation references without claiming historical report availability", () => {
  const report = formatCanonicalFindingReport(finding);
  assert.match(report, /Representative observation reference/);
  assert.match(report, /not a copy of the original evidence/);
  assert.match(report, /"finding_version": 2/);
  assert.match(report, /"content_digest": "digest"/);
});
test("omits unavailable evidence and optional metadata without losing canonical identity", () => {
  const report = formatCanonicalFindingReport({
    ...finding,
    title: null,
    summary: null,
    source: null,
    locations: [],
    remediation: null,
    version: undefined,
    resolution_reason: null,
    severity: { level: "medium" },
  });
  assert.match(report, /Untitled finding/);
  assert.match(report, /Canonical ID: acf_example/);
  assert.doesNotMatch(
    report,
    /undefined|null|Representative observation|Canonical record version|## Summary/,
  );
});
