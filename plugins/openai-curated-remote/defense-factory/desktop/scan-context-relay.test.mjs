import assert from "node:assert/strict";
import { once } from "node:events";
import path from "node:path";
import { PassThrough } from "node:stream";
import { test } from "node:test";

import { relayScanContext } from "./scan-context-relay.mjs";

test("relays only successful scan context lookups with bundled skill paths", async () => {
  const input = new PassThrough();
  const output = new PassThrough();
  const server = { stdin: new PassThrough(), stdout: new PassThrough() };
  const root = path.resolve("bundled-plugin");
  const requests = [];
  const responses = [];
  server.stdin.on("data", (data) => requests.push(JSON.parse(data)));
  output.on("data", (data) => responses.push(JSON.parse(data)));
  const relaying = relayScanContext(input, output, server, root);
  const calls = ["standard", "diff", "deep", "invalid", "unrelated"];
  for (const mode of calls) {
    input.write(
      JSON.stringify({
        id: mode,
        method: "tools/call",
        params: {
          name:
            mode === "unrelated"
              ? "other-tool"
              : "get_codex_security_scan_context",
        },
      }) + "\n",
    );
  }
  const forwarded = once(server.stdin, "end");
  input.end();
  await forwarded;
  assert.deepEqual(
    requests.map(({ id }) => id),
    calls,
  );
  for (const mode of calls.toReversed()) {
    server.stdout.write(
      JSON.stringify({
        id: mode,
        result: {
          content: [],
          isError: mode === "invalid",
          structuredContent: {
            scan: { mode: mode === "unrelated" ? "deep" : mode },
          },
        },
      }) + "\n",
    );
  }
  server.stdout.end();
  await relaying;
  const resultFor = (id) =>
    responses.find((response) => response.id === id).result.structuredContent;
  for (const [mode, name] of [
    ["standard", "security-scan"],
    ["diff", "security-diff-scan"],
    ["deep", "deep-security-scan"],
  ]) {
    assert.deepEqual(resultFor(mode), {
      scan: { mode },
      daybreakWorkflow: {
        bundleRoot: root,
        skillPath: path.join(root, "skills", name, "SKILL.md"),
      },
    });
  }
  assert.deepEqual(resultFor("invalid"), { scan: { mode: "invalid" } });
  assert.deepEqual(resultFor("unrelated"), { scan: { mode: "deep" } });
});
