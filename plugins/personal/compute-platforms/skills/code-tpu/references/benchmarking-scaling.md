# Benchmarking and scaling

Checked: 2026-08-31. This is a measurement protocol, not a fixed winning tile.
See [case studies](case-studies.md) for the shape-specific measurements.

## Make the comparison answer one question

First freeze the checkpoint and executed subgraph, input distribution, batch,
logical/storage shapes, precision, masks, parameter delivery and sharding.
Choose task-quality tolerances before ranking candidate speed. Record rejected
compiles, nonfinite outputs and failed numerical gates separately from accepted
timings; a rejected configuration has no execution latency.

Use two distinct comparisons:

- **Attribution:** identical BM/BK/BN and arithmetic, change only the boundary
  or scheduling decision. Cross Dense/LN implementations independently when
  identifying an operator's contribution.
- **Engineering selection:** each implementation's best passing configuration
  on the actual workload. Do not call a matched-tile experiment a proof that
  every implementation is optimally tuned.

Screen many candidates in one job, save incremental results, then promote a
small set to production batches and full-model/caller tests. Treat tiny
differences against repeat variation, not displayed decimal precision. Keep
JAX as the current reference when it wins the valid full-model comparison;
this does not establish a ceiling on future Pallas work.

## Timing scopes

For a runtime forecast, count cold startup once and extrapolate from representative warm steps at the requested workload. State which later phases could change the estimate. Extend the measurement only if that uncertainty could change the decision. A claim of actual completion needs a completed run.

For a development iteration record the run ID, command and result JSON. Time
the scope affected by the change; use the matching prior run for unchanged
controls. When handing a sole archive to another job or system, verify its
digest at the boundary and refer to that same artifact from later steps.

For a comparison spanning several scopes, distinguish: tracing/lowering/compile; placement/transfers; first
execution; warmed synchronized device execution; full model; actual chunked
caller; complete search depth. Synchronize all relevant output leaves before
stopping the timer, keep inputs device-resident for device-only timing, and
ensure the output depends on the timed work. A repeated constant input tests
that input distribution, not representative frontier quality.

Record samples, warmup/repeat counts, median and spread; interleave A/B order
when drift matters. Separate latency from throughput percentages:
`throughput = useful_states / elapsed_seconds`. Report padded work separately.
Use profiler traces of the composed caller to attribute stalls, transfers or
overlap; allocating two buffers or observing batch amortization is not proof
that all loads are hidden.
[JAX benchmarking](https://docs.jax.dev/en/latest/benchmarking.html),
[profiling](https://docs.jax.dev/en/latest/201/profiling.html).

## Verify trace coverage and sustained input

For a ring-based search, classify each timed depth by its input frontier and
ring count. An output can first fill the beam after a light input, so output
width cannot certify a sustained-depth sample. Report live candidates,
logical scorer slots, padded storage lanes and elapsed synchronized time
independently. Compare changes on the same warmed input, with several
untraced repetitions and a separate profiling run.

A profiler context and a complete host step do not certify a complete
device trace. Count the expected consumers and final publication region per
rank within each annotated window. If an exported viewer trace stops early,
check the native XPlane or collect a single warmed depth. Record the capture
request and verified coverage separately. Chrome Trace Event timestamp and
duration fields use microseconds. Calibrate with a synchronized wall timer
and avoid summing simultaneous devices or nested events. Distinguish host
wait, transfer issue and measured device work or measured bytes.
[Perfetto trace format](https://perfetto.dev/docs/getting-started/other-formats),
[XProf trace viewer](https://openxla.org/xprof/trace_viewer).

## Multi-device claims

For N devices, aggregate throughput `T_N`, and a matching one-device result
`T_1`, report `speedup = T_N/T_1`, `efficiency = T_N/(N*T_1)`.
State whether global work is fixed (strong scaling) or per-device work is
fixed (weak scaling). Distinguish independent shards, communication-inclusive
inference and complete search. Replicated weights and one shard per device do
not measure global selection, deduplication or inter-device transfer costs.

Keep an ordinary sharded JAX reference before custom remote DMA. Validate
collective ordering and completion/lifetimes independently of timing.
[shard_map](https://docs.jax.dev/en/latest/notebooks/shard_map.html),
[distributed Pallas](https://docs.jax.dev/en/latest/pallas/tpu/distributed.html).

Dense-equivalent FLOP counts are shape-derived conventions. Timing-derived
FLOP/s is not a counter measurement or utilization proof; any peak denominator
needs verified generation, precision, active units and source scope.

Check source order when replacing a custom exchange with a collective.
A circular offset wire and an absolute-rank gather can give the same sum.
A consumer that builds prefixes or routes records depends on the source
order. With four different count pairs, assert the complete ordered table
on every receiving rank and check that the resulting global ranges cover
each index exactly once. Confirm that results declared replicated by
`shard_map` agree across ranks before relying on a single replica.
[JAX all_gather](https://docs.jax.dev/en/latest/_autosummary/jax.lax.all_gather.html)

## Physical acceptance of a staged depth

Compare each observable at the stage that produces it. For a distributed beam
depth, record online admission and refresh reason by ring, final selection
after flush, response and history delivery, and the published depth. Exercise
overflow recovery with a deliberately pressured rank or shard and assert that
the capacity request actually fired. Also exercise a depth that only computes
its threshold at final flush. Read that threshold from the final stage.

Keep ordered output records and history, alongside per-rank expected and
observed counts or coverage marks for the two exchanges. Preserve the first
failed stage, epoch and rank before errors are aggregated. A valid selected
count can precede a failed exchange, and a skipped exchange can leave both
coverage checks red. A successful ring and a successful publication measure
different boundaries. Start timing comparisons after the relevant semantic
gate passes and keep compilation out of warmed runtime. If a trace shows that a storage or kernel change altered pruning or triggered a different recount, find the first differing decision. Recompute its threshold from the live score keys at that point, independently of the cached histogram. Even with identical final states and history, the layer time includes any change in search work.

When a composed depth drops valid records, preserve the physical boundary
input with its original mask, count, payload and score keys. Reuse it on
the same mesh with the same sharding, logical shards per rank, padded
segment capacity, bank size and aggregate receive limit. A reduced transport
probe can localize a failure. Use the ordinary caller for acceptance, with
an independent per-source, destination and shard record oracle at the first
bad boundary. Compare the instrumented and uninstrumented caller if the
probe changes compilation, aliasing or collective scheduling.

Run ordinary timings with summary output. Enable full frontier or history
capture for a correctness question and a short trace for an attribution
question. Keep either capture optional in the timing path. Measure host
launches, waits and scalar reads separately from payload and history transfer.
Time publication through the real completion boundary for end-to-end claims.
A compiled memory estimate, allocator high-water mark and hardware HBM
measurement answer different questions. Label each. Report useful and
padded work separately.
[JAX asynchronous dispatch](https://docs.jax.dev/en/latest/async_dispatch.html).

Before target allocation or compilation, run the host parser and oracle on
a real or producer-shaped artifact. Check array axes and row counts before
zipping identifiers with payloads. NumPy mixed advanced indices can move
the indexed axis to the front. Prefer explicitly taking from the intended
axis and assert the output shape with a non-square fixture and an empty
rank. Pin the complete effective snapshot, including overlays and runtime
modules, and retain a terminal report if the parser rejects an input.

Exercise the same host postprocessing that a successful hardware run
will reach. Use a small valid publication with real history pointers,
replay each path to its expected state bytes, then inject a bad target
or pointer to confirm that the validator rejects it. Check live masks
and decode typed status lanes on a saved packet from the real caller.
Save producer, device publication and host replay results as each completes.
On a time-limited TPU VM, copy each completed stage result to storage that
survives the lease before starting the next long stage. If the run ends
early, report the timings recovered and which output or replay checks finished.
After a validator-only failure, rerun that
validator against the saved artifacts before recompiling the device
stages. Log cache hits or misses for unchanged executables. When shipping a precompiled notebook, run its normal entry point in a fresh process with only the exported compilation cache available. Use cache hits on the requested workload to establish reuse for the runtime and topology exercised.
[JAX persistent compilation cache](https://docs.jax.dev/en/latest/persistent_compilation_cache.html).

Use one resolved per-run geometry through the launcher, device factories,
oracle and report. A cheap caller test with distinct live/padded, reserve and
chunk values catches a default overriding the planner. Check counters in
their actual units before compiling. To isolate an overflow refresh, set the
period above the maximum completed shard jobs in the fixture. For example,
20 rings with up to 64 jobs per ring need a period above 1,280. If invocation
state was shared, exercise a different size and a rejected run in the same
process to catch stale defaults.

For a claim about epoch reuse, use enough parents to trigger reuse and observe the consumer's result. Reuse saved packets to investigate host validation. A new width calls for a host check when it changes the indexing, capacity or wire assumptions used by that check.

## Kaggle and reproducibility

When Kaggle execution is in scope, pin the Git SHA in the launcher and include
it explicitly in JSON alongside runtime/device inventory, checkpoint hash,
input seed/hash/generator, shapes, tiles, flags and timing scope. Keep code in
Git; use the notebook as a reproducible bootstrap, not an unrecorded fork.

Respect the project's active-session policy; TPUBeamSearch uses one TPU session
at a time. Do not restart QUEUED/RUNNING jobs to poll them. Preserve full logs,
partial JSON and terminal status; fix a failed job only after identifying its
reproducible cause. Use configured networking without silently changing VPN or
proxy state. Retain privacy/redistribution review before publishing artifacts.

Treat a generic private-kernel `kernels.get` 403 as an ambiguous read failure,
not as terminal state. In Kaggle CLI 2.2.2 the session-output wrapper maps every
401/403 to the same wrong-slug/private explanation. First verify account quota,
exact owner/slug, the owner's kernel list and independent event/log endpoints.
Request the maximum supported output page, apply bounded read-only retries and
preserve any partial JSON/log/HLO/profile set. Never resubmit a kernel merely
because one status or output endpoint fails; disclose unrecovered diagnostics
instead of reconstructing them or changing system proxy/VPN state.
