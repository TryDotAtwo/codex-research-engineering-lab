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
- At first use of a host or after an environment change, capture GPU identity, compute capability, driver, toolkit, compiler, libraries and available RAM/disk. Reuse that host record on the same allocation. Record clock or power changes when relevant.
- Bind measurements to the executed build and workload. Within one immutable CI artifact, cite its run/artifact ID and existing build record; compute a binary digest when transferring the binary, tracking a mutable external install, or resolving ambiguous provenance. A mutable branch or bare source SHA does not identify the executed binary.
- If Nsight is unavailable, use internal timers, NVTX where possible, and structured JSONL logs.
- Put transient builds in approved scratch space. Keep final records in the project's authorized storage.
- Before a full CUDA build on a selected host, resolve the selected devices'
  compute capabilities and use targets supported by the pinned toolkit.
  Reuse an existing host record and a matching smoke when available. A short
  kernel call from the actual artifact detects missing device code that a
  library load or a topology query can miss.

For a fresh paid host, verify the source of the runtime image, toolchain and
non-public inputs before dispatch. Bind preflight and receipt to the actual
owned instance and its current rate. Reference the existing preflight for subsequent measurements on that same allocation; recheck any changed rate, deadline, process or owner. Carry the same absolute cost deadline
through provisioning, staging, execution and retrieval, with a separate
cleanup reserve. Plan an owner-scoped stop path for cancellation or runner
loss and verify provider readback. Account for storage or transfer charges
that can persist after compute stops. Use the provider's complete advertised
host/port pair for the chosen SSH route. Make phase bounds include retry
sleeps and the grace between TERM and KILL. Record any staged result left
on the host when retrieval cannot fit. Verify that a known owned resource
can still be stopped if the primary runner never publishes its preflight
outputs.

For a controller-managed rental whose cancellation or runner loss could exceed the authorized spend, use the established unattended stop mechanism. Reuse a verified provider-enforced deadline when its scope covers the instance and associated charges. For a new or changed external stop controller, check that the deadline for the intended lease remains armed after the launching process exits. For a GitHub controller, also verify deployment and event delivery. GitHub Actions schedule and workflow-run triggers require the
controller workflow on the default branch. Scheduled events can be delayed or
dropped, so exercise the runner-loss path and keep a deadline mechanism whose
timing fits the cleanup reserve.

When the remote run builds from a source bundle, reuse the existing staging result for the same input closure. For a changed packer or dependency closure, exercise the actual packer in a clean local or hosted CPU environment and check the source dependencies used
by each planned target, including vendored headers and workspace members.
Reject an archive missing a required file in a fixture. Keep dependency
coverage consistent across the remote payload, any wheel source bundle, and
the native build fingerprint. Check that a changed dependency invalidates
the cached binary. If a paid launch stalls or fails on a dependency download, stage the remaining runtime dependencies for that workload together before the next rental, or use a matching prebuilt image. Choose a transfer route that can handle the bundle size. On the host, resolve only dependencies that still depend on its environment.

For a new or changed transport, exercise result retrieval before paid compute. Reuse its passing fixture on the same transport and payload contract. Test successful and failed
remote commands with synthetic artifacts, including recovery of partial logs.
Execute the actual remote payload in a clean hosted CPU shell with the
transport's argument contract and stubbed GPU work. This covers missing remote
variables and the first receipt path. Close capture writers before validating
their output. Keep per-rank records authoritative and merged stderr diagnostic.
Keep an authenticated transfer channel usable until the artifact is retrieved,
even if the temporary credential has already been revoked.

## Timing Scope

Measure ordinary end-to-end time with production synchronization. Use CUDA events
or a timeline for stream/rank overlap. If a diagnostic synchronizes devices at
every stage, label its timings and keep them separate from throughput. Report
exclusive or inclusive intervals and count nested phases only once. State whether
data preparation, validation, checkpoint writes and evaluation were included.

## Forecasting a training run

Pin the model, device count, sampler and input distribution used for the pilot.
Use the same logical batches and optimizer path as production. Measure accepted
updates after warmup and include representative widths, expensive feature
contexts, and the last partial batch. Record per-device peak VRAM and the
compile, warmup, steady update, communication, and checkpoint-write costs.
Time a full epoch where affordable. For a bounded pilot, report the sampled
workload and uncertainty of the extrapolation.

Use stage durations that can be added without overlap. Put completed phases
in elapsed work. Forecast only future setup, training, checkpoint writes and
evaluation, with a separately named margin and cleanup reserve. Recompute
remaining work and budget after an approval or handoff wait. Separate the
measured wall and billed clocks, including charges that outlive computation.

For a training-quality curve, record checkpoint identity, accepted/rejected
updates, examples, evaluation scope and actual elapsed/billed amounts at each
point. For a run that needs to resume, save the latest training weights with optimizer state and data position independently of the validation-best checkpoint. Count updates along the restored model's history when reporting its training progress. Put projections and
their tariff date alongside measurements. A pilot establishes throughput on its
sampled workload. The required amount of training is determined by measured
checkpoint quality.

Bound discard-only optimizer work against the smallest measurement it
supports. When practical, collect throughput from early persisted segments.
Account for any discarded warmup, profiling or smoke updates in time and
spend, while keeping them out of the retained model's training progress.
Validate the spec and resource limits before executing a benchmark. Record
attempted and accepted updates and actual examples separately, including
rejections and partial batches. Preserve the last valid checkpoint and a
typed partial result when a limit interrupts the sweep.

Keep projected cost, reported charges and unused reserves distinct. Record
the actual active duration and GPU count. Reconcile attributed charges from
billing observations after a verified stop, allowing for billing lag and
storage. If spend cannot be attributed to the run or the invoice is pending,
keep that status alongside the quality result.

## Measuring data-parallel update cost

Inspect the actual transfer and parameter ownership path before choosing an
optimization. Separate per-rank feature/model work, backward, gradient
packing and transfer, reduction, optimizer work, and parameter sync. Compute
expected byte counts from the tensor dtype and extent. Check the observed
transfer route and peer-access support on the rented topology. Device labels
alone cannot establish concurrent rank work or direct GPU-to-GPU transfers.

Measure checkpoint serialization and durable writes through the production
resume path. A discard-only benchmark omits both. Pair its unprofiled wall
time with a phase trace, and use measured checkpoint latency and tail search
time in the end-to-end forecast. Recheck accepted work and numerical parity
after changes to accumulation order, communication or feature caching.

## Integration evidence

Tie each result to the executed source revision, selected backend and actual runtime call path. Configuration parsing, FFI declarations and initialization alone do not prove a backend executes the workload. Verify dispatch and report incomplete wiring explicitly.

Distinguish primitive correctness, full-workload correctness, sanitizer coverage and repeated end-to-end performance. Capture eligibility alone does not establish overlap: use a real workload timeline to inspect host readbacks, waits, launch gaps and collective stalls. Do not infer a CPU-free pipeline from removal of an individual wait or count upload.

Use concurrently available remote jobs for independent checks when authorized; do not duplicate active runs. For repeated timeouts, change the diagnostic hypothesis or add phase evidence before rerunning; keep unaffected validation moving.
