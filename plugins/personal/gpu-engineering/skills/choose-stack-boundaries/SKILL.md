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

## Separate Request, Preparation, and Execution

When Rust owns the runtime, keep Python as the public adapter and treat the
Rust session as the owner of rank supervision, reusable plans, cancellation,
and terminal results. C++ owns device contexts, model handles, streams, events,
graphs, NCCL, and launch ordering inside a compute stage. Use a coarse,
versioned ABI with explicit capabilities, data lifetimes, and error propagation.

When cancellation can race with preparation or backend handoff, give one
owner the decision to accept cancellation or transfer the request. Once it
accepts cancellation, preparation must finish without launching ranks or a
fallback. After handoff, report the receiving backend's actual cancellation
capability.

Represent user choices, resolved capacities, and process launch identity as
different types. For example, a requested width can be `Exact(u64)` or
`AutoMax`, while the admitted logical width and physical capacities are
integers. Serialize the request through the actual installed binding and keep
its old wire version readable where compatibility is required. Keep start
states, per-job output locations, and deadlines out of the reusable resource
identity. Key reusable resources on the validated model, geometry, device
placement, resolved plan, runtime/ABI, and relevant launch settings.

Resolve the backend and its derived limits into one typed plan. Pass that
plan to runner preparation and record its values in runtime metadata. Test
that the installed public preparation path uses the selected backend and
limits. Enter compatibility resolution when the newer interface is absent
and propagate a rejection from an available implementation.

Classify source builds, verified prepared bundles, and external executables
before launch. Choose a compatible route before creating rank processes.
Key build artifacts by their inputs and validate the worker/library pair
separately, so an unchanged device build can coexist with a new worker.
Transport one typed terminal result. Reserve text-log parsing for adapters to
older executables that expose only text.

## Push Back

Do not implement per-element, per-shard, tensor-tile, CUDA-event, or rank-exchange loops in Python. Python launches and visualizes; native code computes and communicates.

The implementation language is not the synchronization contract: Rust/C++ can
serialize the same pipeline through host-returned counts, blocking wrappers,
or per-shard launch decisions. Audit callers through the FFI boundary.

When adopting a library or database, check whether its real API accepts
device-held valid counts, stable borrowed buffers, caller-provided scratch and
streams, and explicit completion events. Include adapter copies, pool reserve,
reset/rebuild cost, and result materialization in the comparison. A fixed memory
pool does not by itself establish allocation-free execution or stable addresses.
Prefer the smallest suitable primitive; judge it by matched end-to-end semantics
and measurements, not by a database/library label.
