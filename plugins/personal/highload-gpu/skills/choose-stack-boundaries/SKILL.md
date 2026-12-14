---
name: choose-stack-boundaries
description: Use when choosing GPU stack boundaries.
---

# Choose Stack Boundaries

Reuse existing evidence for the requested result. If it suffices, run no new checks. Otherwise use the cheapest check that resolves the remaining question and stop once it does.

Default split:

| Layer | Owner |
| --- | --- |
| Notebook, dashboard, CLI, torchrun launch | Python |
| Config schema, validation, logs, artifacts, services | Rust |
| Rank startup, CUDA/NCCL setup, memory planning, CPU hot paths | C++ |
| Kernels, graphs, CUB, CUTLASS, NCCL data plane | C++ + CUDA |

FFI defaults: PyO3 + maturin for Python/Rust, `cxx` for Rust/C++, C ABI + bindgen for narrow low-level APIs, and native C++/CUDA libraries for GPU work.

## Push Back

Do not implement per-element, per-shard, tensor-tile, CUDA-event, or rank-exchange loops in Python. Python launches and visualizes; native code computes and communicates.
