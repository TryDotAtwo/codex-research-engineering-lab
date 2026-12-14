---
name: design-gpu-beam-pipelines
description: Use when designing GPU frontier expansion, scorer-to-selection flow, accumulator/ring ownership, deduplication, top-k, multi-rank exchange, or persistent beam-search stages.
---

# Design GPU Beam Pipelines

Reuse existing evidence for the requested result. If it suffices, run no new checks. Otherwise use the cheapest check that resolves the remaining question and stop once it does.

Use `references/beam-pipeline-patterns.md` for design patterns. For CayleyPy/MultiGPUBeamSearch, use `references/cayleypy-stream-contract.md` for stage semantics, `references/beam-experiment-ledger.md` for a prior configuration, or `references/beam-failure-catalog.md` for a matching failure.

## Start with one expansion and its consumer

After fixing the exact search rules, map one parent, its moves and the emitted records to registers and lanes. Follow the [warp-to-frontier example](references/beam-pipeline-patterns.md#one-parent-through-the-warp). Derive the block exchange, rank-local layout and global buffer sizes from fields that survive. For TPU use the vector tile and actual layout constraints of the backend.

## Define Ownership

For every buffer and event state who allocates, writes, publishes, consumes, reuses, and frees it. Separate:

- outer candidate batch;
- inference microbatch;
- accumulator target;
- physical ring slots;
- final materialization chunk;
- exchange/history/solution buffers.

One counter must not silently control several physical resources.

## Pipeline Rules

- Let a slow scorer append many inference microbatches into a large accumulator.
- Use a small measured pool of physical ring slots for overlap; do not allocate one full slot per microtransaction.
- Keep threshold, compaction, sort/reduce, and global selection semantics explicit.
- Preserve original candidate identity through compaction.
- Avoid host readback and dynamic allocation in the depth loop.
- Treat the per-rank frontier size and global beam size as different metrics.

Use the available trace to locate the constrained stage. If two causes remain plausible, instrument the counter that distinguishes them, such as a slot wait, overflow, memory peak or rank imbalance.
