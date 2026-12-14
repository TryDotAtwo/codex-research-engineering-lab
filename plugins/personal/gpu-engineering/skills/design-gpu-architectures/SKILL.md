---
name: design-gpu-architectures
description: Design or audit a complete CUDA/GPU execution architecture before implementation, including exact data layouts, buffer ownership and lifetimes, asynchronous jobs, CUDA Graph boundaries, bulk primitives, multi-GPU routing, capacity failures, and staged validation. Use for whole-system design; use a kernel or profiler skill for an isolated hot path.
---

# Design GPU Architectures

Reuse existing evidence for the requested result. If it suffices, run no new checks. Otherwise use the cheapest check that resolves the remaining question and stop once it does.

Build an architecture that can be implemented without inventing missing semantics. The result must be explicit about data, ownership, readiness, capacity, and evidence. Do not confuse a plausible proposal with an accepted design or an implemented system.

## Read The Relevant Guidance

- For a new system use [architecture-process.md](references/architecture-process.md). For layout or lifetime changes use [dataflow-and-memory.md](references/dataflow-and-memory.md).
- Use the affected checks in [audit-and-validation.md](references/audit-and-validation.md) for a bounded change. Use the applicable full-system checks when accepting a complete architecture.
- When producing a complete architecture document, use [architecture-spec-template.md](references/architecture-spec-template.md). Do not dump that full structure during a one-question design discussion.
- For large frontier, search, deduplication, or multi-stage streaming systems, also read [lessons-from-frontier-design.md](references/lessons-from-frontier-design.md).

## Establish The Mode

- When the user requests stepwise co-design, discuss the choices they reserved and keep that cadence. An ordinary implementation request delegates reversible layout and scheduling choices within the agreed semantics and resources.
- Reuse established design decisions and owner handoffs for unchanged boundaries. Reopen a boundary when its inputs, lifetime, capacity or acceptance criterion changes. Apply the audit to the affected interfaces and state which target behavior still needs measurement.
- Default user-facing discussion to concise answers. Put the complete architecture in an artifact when it is large.

## Core Workflow

1. Inspect the algorithm, current code, prior decisions, logs, target hardware, and correctness oracle. Treat prior assistant suggestions as proposals unless the user or current source of truth accepted them.
2. Freeze semantics before scheduling: exact output, approximation policy, duplicate identity, ordering, determinism, collision policy, termination, and failure behavior.
3. Name every unit of work and give its formula: logical element, model microbatch, producer slot, downstream batch, ring, shard job, rank-local frontier, global frontier, and finalization unit. Never let one name or counter silently mean two physical resources.
4. Design one producer-consumer boundary at a time. For every boundary define the representation, valid range, producer, publication event, consumer, reuse condition, and overflow behavior.
5. Derive the hot layout from one useful update. Assign inputs, current state, accumulators and outputs to lanes and register fragments. Follow one result into the next consumer. Then decide which values cross a warp, a block and a device. Use the [locality analysis](references/dataflow-and-memory.md#start-inside-one-warp) before fixing global buffers. Size persistent and scratch bytes from the surviving layout, including alignment, library storage, replication and buffering.
6. Map work to resources: dense algebra to tensor-core libraries; irregular transforms, sort, scan, select, and compaction to CUDA/CCCL; transfers to copy engines and NCCL. Overlap jobs only where their resource demands and dependencies permit it.
7. Define the readiness-driven job graph, its CUDA Graph templates, host/device dispatcher responsibilities, and the single point where a global barrier or finalization is semantically required.
8. Define rank ownership separately from local sharding. Group communication into contiguous destination ranges and make collective ordering and capacities explicit.
9. Audit the design, then implement it as dependency-ordered vertical slices. A slice is complete only when its own correctness oracle and target-relevant runtime gate pass.

## Device-Resident Component Boundaries

When translating a host-facing fixture to a device-to-device path, retain it as
one oracle. Compare the new chain with the fixture and an independent reference
without host synchronization or transfer between producer and consumer. Include
a sequence with changing inputs and explicit buffer reuse, and inspect the first
differing stage before testing the full workload.

Define allocator, device/context, logical span, alignment, aliasing, stream and
lifetime. At binding, distinguish a CUDA allocation range from a suballocator's
logical slice. If a created stream is required, explicitly exclude null, legacy
and per-thread default handles. Context lookup alone accepts special streams.
Enqueue reports submission. The owning runtime publishes state only after its
completion contract succeeds, and drains or invalidates a partial submission
before reusing or freeing buffers. See [CUDA stream semantics](https://docs.nvidia.com/cuda/cuda-runtime-api/stream-sync-behavior.html).

Budget verification inputs and outputs by actual bytes per step, window count
and simultaneous copies, even when device readback is a single status word.
For long traces, bound chunks and carry the exact runtime state and absolute
step identity across boundaries. Show measured device and host peaks on the
production shape. Measure diagnostic synchronization and normal execution
separately.

## Architecture records

- For a complete design, maintain consequential `confirmed`, `proposed`, `open`, and `rejected` decisions in its existing record. A local change can be documented with the changed interface and its check. Retain rejected designs when they constrain the current choice.
- Separate the desired architecture, current implementation, and measured runtime state.
- For every array or pool give type, shape, alignment, capacity, memory location, lifetime, writer, readers, valid-count source, readiness, reuse, and overflow contract.
- Prefer stable-address, preallocated hot paths. If the chosen profile forbids fallback or dynamic growth, fail loudly instead of silently truncating, reallocating, or switching algorithms.
- Reason from byte layout, bit fields, alignment, warp access, and memory transactions. Do not import CPU-style page lists, pointer-rich containers, or fine-grained random mutation without evidence.
- Preserve logical identity through filter, compact, sort, deduplication, routing, and materialization. Define deterministic tie-breaking.
- Never claim multi-GPU correctness from a one-GPU test, or performance from compilation and smoke tests.
- Check current official CUDA, CUTLASS, CCCL/CUB, and NCCL documentation for hardware- or version-sensitive claims.
