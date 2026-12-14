---
name: work-with-kaggle
description: Use when the user asks Codex to work with Kaggle, kaggle.com, Kaggle notebooks/kernels/datasets, Kaggle CLI, 2xT4/H100 notebook validation, kernel push/status/output/downloads, or Kaggle run diagnostics. This includes requests like "запусти на кагле", "проверь Kaggle logs", "push kernel", "download Kaggle output", "сделай T4x2 notebook", "опубликуй notebook", or "watch Kaggle status".
---

# Work With Kaggle

Reuse existing evidence for the requested result. If it suffices, run no new checks. Otherwise use the cheapest check that resolves the remaining question and stop once it does.

Use this skill whenever the task involves Kaggle notebooks, kernels, datasets, or GPU validation runs.

## Project Memory First

Apply the repository's current instructions. For a known failure, use the matching run report or the owner's handoff. Consult project history for an unresolved project-specific decision.

## Safety And Scope

- Do not upload or publish current uncommitted source to a Kaggle dataset unless the user explicitly approves external export.
- Prefer GitHub-backed Kaggle source when the user has selected GitHub as source of truth.
- Do not push a public Kaggle notebook/kernel unless the user explicitly approves publication or public push.
- For a diagnosis-only request, identify the cause. When the task includes fixing it, change the owning notebook or source and exercise the failing path. Ask about a proposed change to search semantics when the existing request leaves that decision open.
- Do not revert unrelated local changes. Kaggle notebook edits often coexist with dirty source changes.
- For multi-rank validation, do not fake `WORLD_SIZE=2` on one GPU with both ranks on `LOCAL_RANK=0` unless the user explicitly approves that limited smoke. Real multi-rank validation should use real multi-GPU hardware such as Kaggle 2xT4.

## Kaggle CLI Workflow

Prefer Kaggle CLI for authenticated Kaggle work:

- Check metadata before pushing: `kaggle/kernel-metadata.json` or the selected push package metadata.
- Validate notebooks locally before push: JSON parse and Python AST parse for code cells.
- After a push, record the returned `owner/slug` and run version when
  available. Use that identifier for status, logs and outputs. If the returned
  slug differs from the metadata, correlate the returned version and submitted
  source before retrying the push. A normalized title can lead to a different
  slug.
- For a run you own, retain the requested outputs and the log needed to explain a failure. For a status lookup, report the observed version and state.
- If CLI network/proxy behavior is project-specific, inspect existing scripts/config and preserve local proxy-bypass behavior instead of switching tools silently.

When reporting command output to the user, summarize the important status/version/error lines. The user does not see raw command output.

## Provider Status And Verified Results

- Treat the terminal state, the test verdict, and the scientific or runtime
  acceptance criteria as separate checks. Some workers catch an exception,
  write a failure JSON and exit normally. Before using results downstream,
  match the exact kernel version and require the expected result schema and
  verdict, and inspect any failure or partial-output record for that version.
  Reuse an immutable run/output ID when it identifies the data consumed. Verify
  a digest if storage is mutable, a transfer is ambiguous or the consumer's
  contract names the exact bytes.
- For expected failures and regression tests, use one canonical saved test
  report or parse one raw test log. Check the process return code, named cases
  and their intended failure reasons. A live-log preview can repeat the saved
  log, and an import or stub failure only demonstrates that precondition.
- When a diagnostic is numerical, validate metric presence, domains and
  tolerances in the run's result. Use a separate receipt only if an existing
  consumer or the requested deliverable requires one.
- For an authorized large checkpoint export, prefer direct upload from the live
  notebook when it can reach the destination without displacing running work.
  A relay is useful while the source kernel is busy or lacks a direct route.
- When exporting verified evidence to a separate archive, freeze the exact
  input bytes and keep the expected manifest digest before uploading. If a
  write response is lost, look up that manifest in the likely committed
  revision and verify its referenced bytes. Retry only the unfinished phase
  with the same frozen input. Files edited meanwhile belong to a new manifest.

- If an acceptance or full archival inventory uses a latest-only endpoint,
  bracket the required listing with version metadata before and after collection.
  Paginate until the promised inventory is complete. A status-only query or
  retrieval of a known artifact needs only the relevant version and result. Reject a changed identity, ambiguous
  pages or an interrupted token chain. Bind required artifacts and executed
  source to that snapshot. Record omitted or unread inputs separately.
- A queued version may have no worker log. Preserve its identity and inspect
  provider state and relevant quota or service evidence before considering a
  retry. Apply running-job log inactivity rules only after confirmed startup.

## Notebook Preparation Rules

For solver notebooks in this project:

- Keep a first config cell with the main run parameters such as beam, depth, puzzle range, model weights URL/path, history mode, and torchrun topology.
- Keep build/checkouts and large transient trees under `/tmp` where possible. Use `/kaggle/working` for logs, CSVs, summaries, and final artifacts.
- Add a preflight cell for large runs: compute local/global beam, world size, shard capacity, Stream1/3/4 guards, static history RAM/disk budgets, and free disk under `/tmp` before clone/build/run.
- For static-hybrid history, reuse the job's private scratch path. Clean only regenerable history owned by that job after its readers have finished.
- For long multi-rank runs, stream selected rank logs live while writing full rank logs to disk. When resuming a notebook, check the
  executable and arguments used by the resume cell for the requested output.
  Confirm the first expected message when that phase starts in the normal run.
- Final cells should summarize results and produce user-useful CSV/PNG artifacts, for example solved counts and solution-length histograms.

## Torchrun And Multi-GPU Rules

- Independent single-process fixtures on two GPUs establish per-device
  behavior. To validate a distributed workload, exercise its actual inter-rank
  communication and record the rank-to-device mapping and result comparison.
- Torchrun notebooks should launch the existing binary/processes through explicit topology settings, not implicit GPU auto-detection.
- Expose `TORCHRUN_NPROC_PER_NODE`, `TORCHRUN_NNODES`, `TORCHRUN_NODE_RANK`, and rendezvous endpoint/port in config.
- Derive `WORLD_SIZE` from torchrun topology settings, not from `torch.cuda.device_count()` alone.
- For C++ multi-rank runs, torchrun or Python launchers should only start processes. C++ reads `RANK`, `LOCAL_RANK`, and `WORLD_SIZE`, calls `cudaSetDevice(LOCAL_RANK)`, and creates NCCL communicators itself.
- H100 and T4 notebooks may differ by CUDA architecture/build directory and hardware-specific config, but should otherwise stay comparable when the user asks for paired notebooks.

For cross-provider training comparisons, use matching timing intervals from the logs. If one rate includes writing checkpoints and the other measures only model updates, report each rate with its scope. Their ratio cannot isolate a hardware speed difference.

## Monitoring And Stop Rules

- A quiet log prompts a status and rank-log check. Builds, queued workers and redirected stdout can all be silent. Continue the existing run while the task's stop condition is unmet.
- Apply a silence timeout only when the current run's instructions or configuration specify one. For a diagnosed stall, preserve the evidence and follow the run's authorized recovery path. Coordinate with the owner before interrupting shared work.
- Preserve logs even when stopping: terminate gracefully when possible, then download output files.

## Failure Diagnosis Checklist

After a Kaggle failure, collect and scan:

- Kaggle worker status and kernel version
- notebook stdout tail
- rank logs under the notebook output directory
- result JSONL/CSV summaries
- GPU budget/preflight output
- explicit Kaggle messages such as disk quota failures

Common patterns in this project:

- `KernelWorkerStatus.ERROR` plus "more disk space than is available" usually means disk quota/static history arena pressure.
- `return_code=-9` can indicate host RAM OOM.
- `code=3002` / `STREAM_FATAL_STREAM3_DOUBLE_BUFFER_OVERFLOW` points to Stream3/Stream4/threshold/capacity flow diagnostics.
- `final selected count does not match score phase counts` points to final selection/histogram/exact-count mismatch.
- `cudaGraphInstantiate: out of memory` may require config-only headroom/shard-capacity changes before deeper code work.
- Silent output after build may simply mean rank stdout is redirected and live rank logging is disabled.

For a meaningful validation, sweep or failure, update its existing run record or supply the result and log link in the requested deliverable. A launch/status lookup needs only the run ID and state unless the project requires a report.

## Response Style

- Be explicit about whether you changed source code, notebook config only, or only launched/monitored a run.
- Include Kaggle kernel slug/version/status when known.
- Include exact local report/log paths in `test_results/`.
- Keep recommendations tied to evidence from logs, not guesses.
- Apply existing authorization for the specified source, audience and destination. Obtain permission when an export or public publication falls outside that scope.
