---
name: benchmark-and-sweep-gpu-configs
description: Use when tuning GPU sweeps.
---

# Benchmark And Sweep GPU Configs

## Rules

- Fix workload, GPU, driver, CUDA Toolkit, clocks/power when possible, and build flags.
- Warm up graphs, libraries, and setup-heavy paths.
- Sweep one family at a time: batch, concurrency, shards, capacity, topology, or algorithm parameter.
- For domain-specific sweeps, load the corresponding plugin and keep this skill responsible for experimental hygiene.
- Measure isolated throughput and end-to-end critical path.
- Report useful work separately from hardware-equivalent or marketing-peak FLOP/s.
- Compare identical completed work. For partial layered runs, time only the
  common completed prefix and verify its layer counts. Check retained-state
  membership against an independent oracle where feasible, including duplicates
  across ranks.
- Record effective backend, rank count, and allocated geometry alongside
  requested settings. Report the exercised hardware and index boundary
  for each result.
- Record memory budget and failed OOM/crash/timeout rows.
- Identify the build inputs before compilation, including relevant dirty and
  untracked files. Link all rows using the same immutable build to one artifact
  record. For a transfer, mutable external libraries or uncertain binary identity,
  verify the executable and shared libraries actually loaded. Pin the workload
  once for the cohort; record any changed geometry or inputs on the affected row.
- Interleave repeated comparisons at fixed workload and geometry. Use a full
  factorial subset when two changes interact. Report each run and dispersion;
  a single sample supports an observation, not a default policy.
- In layered multi-GPU workloads, record completed layer counts, wall time,
  rank high-water marks and retries, payload/padding/metadata separately,
  and the slowest rank per layer. Distinguish measured link traffic from
  scheduled payload and requested/reserved memory from observed device use.

Useful columns: `config_id, gpu, arch, batch, concurrency, shards, memory_gib, stage_ms, wall_s, throughput, status, notes`.

Choose the fastest stable point with margin, not the fragile point that barely fits.
