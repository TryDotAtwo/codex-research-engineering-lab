---
name: benchmark-and-sweep-gpu-configs
description: Use when tuning GPU sweeps.
---

# Benchmark And Sweep GPU Configs

Reuse existing evidence for the requested result. If it suffices, run no new checks. Otherwise use the cheapest check that resolves the remaining question and stop once it does.

## Rules

- Fix workload, GPU, driver, CUDA Toolkit, clocks/power when possible, and build flags.
- Warm up graphs, libraries, and setup-heavy paths.
- Sweep one family at a time: batch, concurrency, shards, capacity, topology, or algorithm parameter.
- For domain-specific sweeps, load the corresponding plugin and keep this skill responsible for experimental hygiene.
- Measure isolated throughput and end-to-end critical path.
- Report useful work separately from hardware-equivalent or marketing-peak FLOP/s.
- Compare throughput on the same completed work and verify layer counts. A
  partial reference can also settle a wall-time comparison. With the same
  workload and timing boundaries, a valid full run that finishes sooner than
  the reference took to complete a measured prefix beats that attempt.
  The timeout setting alone gives no such bound. For peak memory, compare
  the common prefix. If only whole-run peaks exist and memory decides the
  ranking, measure the finalists at the common depth or leave it open.
  Check retained-state membership against an independent oracle where
  feasible, including duplicates across ranks.
- Record effective backend, rank count, and allocated geometry alongside
  requested settings. Report the exercised hardware and index boundary
  for each result.
- Record memory budget and failed OOM/crash/timeout rows.
- Identify the build inputs before compilation, including relevant dirty and
  untracked files. Link all rows using the same immutable build to one artifact
  record. For a transfer, mutable external libraries or uncertain binary identity,
  verify the executable and shared libraries actually loaded. Pin the workload
  once for the cohort; record any changed geometry or inputs on the affected row.
- Start with an existing matched comparison or one pair at fixed workload. Repeat or interleave if uncertainty could change the choice or the study requires a distribution. For end-to-end comparisons of production modes, hold the requested inputs fixed and allow each mode to derive its own queue or batch geometry. Attribute the result to the whole mode. To isolate a kernel effect, match the actual geometry too. Test combinations when a plausible interaction could reverse the choice. Report the scope of the observations and any measured dispersion.
- In layered multi-GPU workloads, record completed layer counts, wall time,
  rank high-water marks and retries, payload/padding/metadata separately,
  and the slowest rank per layer. Distinguish measured link traffic from
  scheduled payload and requested/reserved memory from observed device use.

Useful columns: `config_id, gpu, arch, batch, concurrency, shards, memory_gib, stage_ms, wall_s, throughput, status, notes`.

Choose the fastest stable point with margin, not the fragile point that barely fits.
