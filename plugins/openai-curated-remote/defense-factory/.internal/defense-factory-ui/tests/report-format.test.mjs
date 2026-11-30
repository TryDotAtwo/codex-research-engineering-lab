import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { gzipSync } from "node:zlib";

import { detectReportFormat } from "../src/report-format.ts";

const endor = { uuid: "finding-1", spec: { level: "FINDING_LEVEL_HIGH" } };
const wiz = {
  id: "occ-1",
  name: "CVE-example",
  detailedName: "demo",
  vulnerableAsset: { id: "asset-1" },
};
const header = '"PROJECT_URL",PROBLEM_ID,"PROBLEM_TITLE",ASSET_FINDING_ID';
const limit = 32 * 1024 * 1024;

function detect(contents, maxBytes = limit) {
  return detectReportFormat(
    new File([contents], "misleading.sarif", { type: "text/plain" }),
    maxBytes,
  );
}

test("identifies Endor direct and complete list exports by content", async () => {
  for (const value of [
    endor,
    {
      uuid: "existing-story",
      spec: {},
      tenant_meta: { namespace: "example.team" },
    },
    { list: { objects: [endor], response: { next_page_token: "0" } } },
  ]) {
    assert.deepEqual(await detect(JSON.stringify(value)), {
      kind: "detected",
      format: "endor.findings_json.v1",
    });
  }
});

test("identifies Wiz Detailed JSON, JSONL, and gzip without a filename hint", async () => {
  const connection = {
    vulnerabilityFindings: { nodes: [wiz], pageInfo: { hasNextPage: false } },
  };
  for (const value of [wiz, [wiz], connection, { data: connection }]) {
    assert.deepEqual(await detect(JSON.stringify(value)), {
      kind: "detected",
      format: "wiz.vulnerability_json.v1",
    });
  }
  const lines = [wiz, { ...wiz, id: "occ-2" }]
    .map((v) => JSON.stringify(v))
    .join("\n");
  for (const bytes of [lines, gzipSync(lines)]) {
    assert.deepEqual(await detect(bytes), {
      kind: "detected",
      format: "wiz.vulnerability_json.v1",
    });
  }
});

test("accepts the Snyk Issues Detail header and rejects unrelated or duplicate columns", async () => {
  assert.deepEqual(
    await detect(
      "\uFEFF" +
        header +
        ',"multi\nline"\r\nproject,id,"line one\nline two",issue,extra',
    ),
    {
      kind: "detected",
      format: "snyk.issues_csv.v1",
    },
  );
  assert.equal(
    (await detect(header + '\r\n\r\nproject,id,"",issue\r\n')).kind,
    "detected",
  );
  for (const value of [
    "PROBLEM_TITLE,PROJECT_URL",
    header + ",PROBLEM_ID",
    header + ",",
    header + ',"bad quote',
    header + '\n""\n',
    header + '\n""',
    header + "\nproject,id",
    header + "\nproject,id,title,issue\n" + JSON.stringify(wiz),
    header + '\nproject,id,"unfinished,issue',
  ]) {
    assert.equal((await detect(value)).kind, "unsupported");
  }
});

test("retains package findings alongside unsupported network rows in a complete Wiz connection", async () => {
  const fixture = await readFile(
    new URL("./fixtures/wiz-package-and-network.json", import.meta.url),
    "utf8",
  );
  assert.deepEqual(await detect(fixture), {
    kind: "detected",
    format: "wiz.vulnerability_json.v1",
  });
  const rows = JSON.parse(fixture).data.vulnerabilityFindings.nodes;
  assert.equal((await detect(JSON.stringify(rows))).kind, "unsupported");
  assert.equal((await detect(JSON.stringify(rows[1]))).kind, "unsupported");
});

test("recognizes a complete Wiz connection with a row missing its occurrence ID", async () => {
  const { id: _id, ...missingId } = wiz;
  const connection = (nodes) => ({
    data: {
      vulnerabilityFindings: {
        nodes,
        pageInfo: { hasNextPage: false },
      },
    },
  });
  assert.deepEqual(await detect(JSON.stringify(connection([wiz, missingId]))), {
    kind: "detected",
    format: "wiz.vulnerability_json.v1",
  });
  for (const row of [
    { scannersRunStatuses: [], codeAnalyzerDetails: {} },
    { sastFindings: {} },
    endor,
    { ok: true, packageManager: "npm", vulnerabilities: [] },
    {
      format: "snyk-findings-export/v1",
      provider: "snyk",
      collection: { target: {} },
      findings: [],
    },
    { list: { objects: [endor] } },
  ]) {
    assert.notEqual(
      (await detect(JSON.stringify(connection([wiz, row])))).kind,
      "detected",
    );
  }
  assert.equal(
    (await detect(JSON.stringify([wiz, missingId]))).kind,
    "unsupported",
  );
});

test("withholds a format for mixed records, incomplete pages, or Wiz Raw Events", async () => {
  for (const value of [
    [endor, wiz],
    { ...endor, ...wiz },
    { list: { objects: [endor] }, vulnerabilityFindings: { nodes: [wiz] } },
  ]) {
    assert.equal((await detect(JSON.stringify(value))).kind, "ambiguous");
  }
  for (const value of [
    { list: { objects: [endor], response: { next_page_token: "more" } } },
    {
      data: {
        vulnerabilityFindings: {
          nodes: [wiz],
          pageInfo: { hasNextPage: true },
        },
      },
    },
    {
      data: { vulnerabilityFindings: { nodes: [wiz] } },
      errors: [{ message: "truncated" }],
    },
    { scannersRunStatuses: [], codeAnalyzerDetails: {} },
    { id: "generic-id" },
    { uuid: "repository", spec: { url: "example" } },
    [],
    {},
  ]) {
    const result = await detect(JSON.stringify(value));
    assert.equal(result.kind, "unsupported");
    assert.ok(result.reason);
  }
});

test("enforces the byte limit on original and expanded content", async () => {
  assert.equal((await detect(header, 4)).reason, "size");
  const bytes = gzipSync(JSON.stringify({ ...wiz, notes: "a".repeat(1024) }));
  assert.equal((await detect(bytes, bytes.length)).reason, "size");
  assert.equal((await detect(gzipSync(header))).kind, "unsupported");
});
