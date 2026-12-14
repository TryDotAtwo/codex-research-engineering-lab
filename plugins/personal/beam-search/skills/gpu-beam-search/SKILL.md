---
name: gpu-beam-search
description: Use when designing, implementing, tuning, debugging, or validating GPU beam search, frontier expansion, candidate selection, beam deduplication, BFS-touch solving, or collect-all solution pipelines.
---

# GpuBeamSearch

Reuse existing evidence for the requested result. If it suffices, run no new checks. Otherwise use the cheapest check that resolves the remaining question and stop once it does.

Router for the beam-search domain. For generic CUDA profiling or model execution, use the matching `gpu-engineering` skill when that stage is in scope.

## Route

- Stage ownership, accumulators, rings, selection, dedup, and multi-rank flow: `design-gpu-beam-pipelines`
- Beam width, batching, slots, shards, jobs, and profile sweeps: `tune-gpu-beam-profiles`
- Frontier/history/BFS/solution-capacity budgeting: `plan-beam-memory`
- Replay, first/collect semantics, reflection, and final acceptance: `validate-beam-search-results`
- CayleyPy/MultiGPUBeamSearch invariants: load `references/cayleypy-stream-contract.md`

## Domain Boundary

The model scorer is a replaceable producer. Use `gpu-engineering:benchmark-gpu-inference` for its inner execution and beam-search tuning for how the pipeline feeds and drains it. Keep platform session operations in the Kaggle, Molab, or HPC plugin.

Never change search semantics to improve a benchmark unless the user explicitly authorizes that algorithmic change.
