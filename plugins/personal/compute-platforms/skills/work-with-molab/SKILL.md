---
name: work-with-molab
description: Use when connecting to, editing, executing, monitoring, recovering, or collecting artifacts from a Molab-hosted marimo notebook or GPU sandbox.
---

# Work With Molab

Reuse existing evidence for the requested result. If it suffices, run no new checks. Otherwise use the cheapest check that resolves the remaining question and stop once it does.

Use native pairing for live notebook work. Consult the reference for the operation at hand:

- `references/native-pair-and-lifecycle.md` for connection and transport diagnosis.
- `references/gpu-jobs-and-artifacts.md` for job ownership and output collection.
- `references/session-failure-chronology.md` for a failure matching a past incident.
- `references/foreground-experiment-runbook.md` for a long foreground run.
- `references/notebook-identity-and-partial-runs.md` for multiple notebook
  copies, browser recovery, competing scratch execution or incomplete results.
- `references/reproducible-build-recovery.md` before rebuilding a recovered session.
- `references/compact-notebook-bootstrap.md` when an old notebook fails at
  startup, has accumulated automatic heavy cells, or a fresh session needs recovery.

## Primary Path

1. Use the `marimo-pair` transport for the target notebook. Reuse a working connection established for this sandbox.
2. On a new connection use its `execute-code.sh` transport with the exact sandbox URL/token.
3. Verify a new pairing with a harmless probe and `mo.status.toast(...)`.
4. Check for an active owner before starting another job in that kernel.
5. Use scratchpad execution for probes and marimo code mode for durable cells.

Native pairing is the execution path. Use browser automation only to create or locate a session when pairing details are unavailable.

## Long Work

Keep long work attached to a foreground notebook cell and the foreground SSE request. A foreground subprocess inside that active cell is acceptable; a detached/background job that makes the notebook appear idle is not. Stream bounded progress and write a full log.

One heavy GPU job per sandbox. Do not run a known-hanging control first. A Python timeout or killed host process does not guarantee recovery from a wedged GPU kernel or broken barrier.

HTTP 410 ends that session. Preserve completed outputs and use the authorized notebook's supported Pair UI to reconnect or obtain a fresh session within the existing quota and budget. If access requires the user's interaction, ask for that action. Keep credentials in the transport.

## Boundaries

- Never expose the tokenized URL or auth token in cells, logs, commits, commentary, or final responses.
- Do not stop or interrupt existing work unless authorized.
- Do not bypass enforcement. Molab warns that non-interactive jobs and other prohibited use can terminate a notebook.
- Keep CUDA/model/search design in their domain plugins; this plugin owns Molab transport, lifecycle, storage, and execution discipline.

Report exactly what ran, what was only prepared, and which artifacts were verified.
