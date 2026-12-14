---
name: design-multigpu-systems
description: Use when scaling CUDA workloads across multiple GPUs, ranks, or nodes.
---

# Design Multi-GPU Systems

Reuse existing evidence for the requested result. If it suffices, run no new checks. Otherwise use the cheapest check that resolves the remaining question and stop once it does.

Use only when a workload needs multiple devices, ranks, or nodes. Keep domain algorithms in their dedicated plugins. Load `references/multigpu-patterns.md` for collective readiness, device-side queues, persistent communicator generations, and speculative owner updates.

## Core Rules

- Define rank/device ownership before writing kernels: inputs, outputs, scratch, streams, communicators, and host control state.
- Choose the split: data parallel, model/tensor parallel, pipeline parallel, task sharding, or replicated workers.
- Trace one output from the lane and warp to its final owner. Choose local coordinates and peer placement together. Compare distinct source tiles, traffic on the busiest link, work at the slowest rank and the peak live bytes on each GPU. A smaller edge cut can leave one rank overloaded.
- Distinguish overwriteable samples from exact contributions. An exact receiver consumes a complete reduction or every required item. Keep the slot generation, readiness and reuse events distinct. Release transmit storage after transfer completes and receive storage after its last consumer. A relay needs bounded credits, a progress argument and a measured benefit after charging its compute slot. Commit a layer only after all producers finish and contributions drain.
- Preallocate device memory, CUB temp, NCCL buffers, graph resources, and host pinned buffers before steady-state loops.
- Verify NCCL ordering is identical on all ranks and log rank/device/collective sequence numbers.
- Inspect topology, exchange volume, load balance, host launch serialization, and synchronization before changing kernels.
