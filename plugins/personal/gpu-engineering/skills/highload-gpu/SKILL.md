---
name: highload-gpu
description: Use when solving general CUDA, GPU performance, GPU profiling, multi-GPU, NVIDIA-library, throughput-accounting, or Blackwell SM120 hardware tasks. Domain-specific beam-search and neural-inference work belongs in dedicated plugins.
---

# HighloadGpu

Reuse existing evidence for the requested result. If it suffices, run no new checks. Otherwise use the cheapest check that resolves the remaining question and stop once it does.

Router for general CUDA code-writing and high-performance GPU engineering. Default to a measured single-GPU hot path first. Keep domain algorithms in their dedicated plugins.

For a new hot path, establish the required result and then work outward from one lane and one warp. Use `write-cuda-hot-paths` for the register map, block resources and the first boundary that actually needs communication. Size persistent storage and multi-GPU transport from that design. A known capacity limit can eliminate a design early.

## Pick The Sub-Skill

- CUDA kernels, memory layout, CUTLASS/CUB, graphs, native hot paths: `write-cuda-hot-paths`
- Multi-GPU scaling, rank ownership, peer access, NCCL, overlap: `design-multigpu-systems`
- Python/Rust/C++/CUDA ownership boundaries: `choose-stack-boundaries`
- Peak-versus-useful throughput, rooflines, utilization claims: `reason-about-gpu-throughput`
- Blackwell compute capability 12.0 and RTX PRO 6000 tuning: `work-with-sm120-blackwell`
- GPU model, compute capability, CUDA/library docs: `use-nvidia-docs`
- Timeline/stream/NCCL/launch gaps: `use-nsight-systems`
- One-kernel bottleneck: `use-nsight-compute`
- Illegal access/race/init/sync bug: `use-compute-sanitizer`
- Batch/concurrency/shard sweeps: `benchmark-and-sweep-gpu-configs`
- Remote GPU evidence collection independent of platform: `profile-remote-gpu-runs`

## Defaults

- Python: wrappers, notebooks, dashboards, CLI/torchrun launch.
- Rust: safe config, validation, artifact/log tooling, host services.
- C++ + CUDA: CPU/GPU hot paths, kernels, CUDA Graphs, NCCL, CUTLASS, CUB/CCCL.

Check current NVIDIA docs before hardware-specific advice. Use existing correctness and profiler evidence to choose an experiment. Make reversible changes within scope and measure on the relevant target before claiming hardware performance.

For beam/frontier algorithms use `beam-search`. For MLP/Transformer execution, quantization or fused model kernels choose the corresponding inference skill in `gpu-engineering`. For notebook-session operations use the relevant platform plugin.
