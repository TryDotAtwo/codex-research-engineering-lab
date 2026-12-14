---
name: write-cuda-hot-paths
description: Use when writing or optimizing CUDA kernels, memory layouts, and GPU hot paths.
---

# Write CUDA Hot Paths

Reuse existing evidence for the requested result. If it suffices, run no new checks. Otherwise use the cheapest check that resolves the remaining question and stop once it does.

Primary skill for CUDA code-writing. Hot paths are fixed-capacity, allocation-free, profiler-driven, and explicit about layout, alignment, ownership, and synchronization.

## Workflow

1. State shapes, precision, target GPU, correctness oracle, and measured bottleneck.
2. [Map one update from registers outward](references/warp-locality.md). Determine the lane and warp mapping, live register budget and actual cross-warp fields before designing shared tiles. Then work through block residency, inter-block exchange, read-only reuse and global traffic.
3. Choose a library or custom kernel that preserves this layout and the required semantics. Check the limiting resource on the compiled path and time useful work through the affected consumer.

## Rules

- Allocate device memory, library temp, NCCL buffers, and graph resources before repeated loops.
- Use explicit capacity guards; fail loudly on overflow.
- Keep CPU readback out of the steady-state path.
- Use CUDA Graphs for repeated launch templates; keep dynamic dispatch on host.
- Add static asserts for cross-kernel metadata size/alignment.
- Store only downstream-needed data; avoid materializing large intermediates when compact keys, indices, or reductions are enough.

## Bitmaps and indexed frontiers

For an indexed frontier, derive the address of the source bit read by each output lane. Consider a basis that lets several transitions reuse one aligned load. The [packed frontier example](references/packed-frontiers.md) covers exact warp permutations, mixed local and remote CSR rows, and the distinction between an exclusive pull word and a contended push update.

## Library Defaults

CUTLASS/cuBLAS for GEMM/tensor-core kernels; CUB/CCCL for sort/reduce/scan/select; NCCL for GPU exchange/collectives; CUDA Runtime/Driver APIs for memory, streams, events, graphs, devices, and peer access.

For contention on an exact bitmap or hash table, use the [grouped updates
reference](references/warp-grouped-updates.md) to compare lane, warp, and
bounded batch paths on the same input and memory budget.

## Avoid

Dynamic `cudaMalloc`, Python data-plane loops, fine-grained atomics when partition/sort/scan works, custom sort before checking CUB/CCCL, and synchronization that hides ownership bugs.
