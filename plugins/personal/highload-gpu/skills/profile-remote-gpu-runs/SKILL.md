---
name: profile-remote-gpu-runs
description: Use when collecting reproducible GPU performance evidence on remote hardware without taking ownership of a platform-specific notebook or job lifecycle.
---

# Profile Remote GPU Runs

Reuse existing evidence for the requested result. If it suffices, run no new checks. Otherwise use the cheapest check that resolves the remaining question and stop once it does.

## Routing

Use the platform plugin for login, session lifecycle, uploads, execution, persistence, and downloads. Use HighloadGpu only for architecture and profiling decisions.

## Rules

- Do not interrupt production/no-timeout runs unless asked.
- Probe `nvidia-smi`, RAM, disk, CUDA Toolkit, compiler, and packages.
- Record exact GPU product, compute capability, driver, runtime, toolkit, library commits, build flags, binary hash, clocks/power state when visible, and workload fingerprint.
- If Nsight is unavailable, use internal timers, NVTX where possible, and structured JSONL logs.
- Keep transient build/checkouts in temp; save final logs/CSVs/PNGs to output and project `test_results/`.
- Verify arch flags from docs/environment.
