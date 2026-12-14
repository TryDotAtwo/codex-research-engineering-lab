# Multi-GPU Patterns

## Design Pattern

- Use one owner and one writer per mutable buffer.
- Use double buffers or rings for producer/consumer overlap. Publish async state only after events or fences make writes visible.
- Avoid global barriers unless correctness requires a global count, threshold, rebalance, checkpoint, or collective.
- Prefer NCCL for collectives and GPU-to-GPU exchange. Verify collective ordering is identical on all ranks.
- Confirm topology: same node vs multi-node, PCIe/NVLink, peer access, NUMA, NIC binding, and container visibility.
- Overlap compute and communication only after the non-overlapped version is correct and measurable.

## Data-Parallel Training

- Give all ranks one logical batch definition, stable example positions, and one
  update boundary. With unequal local counts, reduce sums and divide by the global
  count for an equally weighted mean. With sample weights, reduce weighted sums
  and total weights. Reduce participation with OR using
  the actual gradient-bearing data and combine required validity votes before the
  update. Compare gradients, parameters, optimizer moments and step counters against
  a single-device reference. Test a rank with no contributing examples if supported.
- Account for gradient reduction, parameter broadcast and per-tensor copies
  separately. Check the actual peer/host path and peak memory on the heaviest input.
  Compare replicated optimizer state against a primary-owner design within that
  memory budget. Measure useful overlap on a timeline with both ranks active.
- Checkpoint the sampler, progress and numerical update contract alongside weights
  and moments. Test a fresh-process continuation against an uninterrupted run.
  Include audit, export, writes and retention in full-workload time and space.

## Startup, Failure, And Device-Side Exchange

Treat partial construction as part of the distributed protocol. Establish a
host control path with an explicit job deadline before GPU collectives or
large fallible allocations. Agree on the run/attempt, membership, rank/device
mapping, model/request identity, engine, capabilities, and protocol before
branching on local inputs or optional symbols. Audit every path for a common
collective order, including compatibility fallbacks and exceptions.

All ranks enter the same capability vote, even when a local symbol is missing.
Contribute a fixed-width capability record, use the common capability set to
select one route, and pass the selected route to execution. Keep collective
checks outside locally short-circuited conditions and avoid selecting again
in a fallback. Test missing symbols on each rank and retry a healthy job through
the same live group. Compare shared phase and outcome across rank receipts while
asserting intentionally different local inputs per rank.

Agree on the wire shape before comparing versioned metadata. For a fixed-size
gather, send a fixed-width digest of a canonical, versioned descriptor. Keep
the admitted library and its fingerprint together through execution. A second
load, hash, or buffer allocation can still fail locally after admission. Vote
on the result before any dependent collective. Exercise the actual distributed
entry point, including control-group creation, first use, and failure before
transport initialization.

A count exchange only establishes how many rows will arrive. Before payload,
validate descriptors and capacity on every rank, then agree that receive
storage, send packets, and streams are ready. Prefer reserved control buffers
and bounded host error records, even if the data plane is NCCL. Output
formatting and diagnostics must not prevent a rank from reporting local
failure. Do not allocate fresh GPU scratch to report a CUDA/OOM error.

Vote on a finished local result before each collective that consumes it.
Keep the diagnostic emitter rank-local and return any write error to the
enclosing stage's vote. A nested vote in a logger can meet a failed peer's
outer vote with the same wire shape and a different logical phase. Inject an
error before the emitter, compare the reported failure phase on every rank,
and retry through the same entry point.
A single stage may have several such boundaries. For example, prepare and
vote on the winner packet before redistribution, then do the same for
the statistics tensor before all-gather. During history reconstruction, vote
on the owner's lookup and copy before broadcasting the edge. Shared tests
should inject a rank-local failure at these boundaries on either rank and
verify that peers reach the same terminal state. Keep the host vote outside
the function that can enqueue the device collective.

Distinguish a recoverable rank-local error while all processes are alive
from a lost peer or poisoned communicator. For the latter the supervisor or
launcher owns the deadline and group termination, with NCCL async error polling
and the supported abort path where available. Ordinary RAII/graceful teardown
may wait for peers. Reuse a group only after confirming it is healthy.

Inject mismatched options/versions and a one-rank allocation or registration
failure in the actual runtime, including the interval between count and
payload. Check deadlines, peer exit, phase markers, cleanup, and whether a
subsequent independent job works. Also test empty payloads, delayed and lost
ranks, asymmetric counts, and slot reuse. Real Gloo processes can verify
control order. Physical NCCL tests cover the device data path and its failure
behavior.

For device-side NCCL or peer-memory protocols, list every rendezvous's team,
participation rule, visibility guarantees, and ordering relative to owner jobs
and buffer reuse. A peer payload can still use a whole-team barrier. Device-held
counts eliminate a host-size handshake only where runtime dispatch actually
uses them; they do not prove that routing, termination, or fatal votes are
host-independent. Confirm the complete path on a timeline.

A direct peer route must support the operations on every directed edge it
uses. CUDA peer load/store access and native system-scope atomics are
distinct capabilities. Also check the actual NCCL device communicator team,
rank mapping and registered window when they are part of the route. A
passing subgroup test covers that subgroup. Keep the requested rank set and
agree on the ordinary fallback or an explicit unsupported outcome before
launch. Use the version-matched NCCL device API documentation.

For bounded device queues, bind one publisher and one acknowledger per slot
stream unless the replacement protocol proves the same ordering. Release the
ready sequence after all payload writers have finished. Reuse the slot only
after the receiver has committed the work or retained an exact replay copy
and released the credit. A close marker carries a final sequence. Completion
requires draining to it and accounting for deferred work and unpublished
outputs. If stop and fatal outcomes may race, stop new work provisionally,
then collect terminal outcomes before publishing a resource result. A lost
peer needs the supervisor's escape path. Size persistent producer and
consumer grids so the roles needed for progress can run together.

## Counted exchange for owner-routed work

Size local work, each destination queue, and total receive staging from
their own bounds. Include skew and empty peers. Keep local payloads on
their device and route each remote record to its canonical owner. Local
shards control job size and concurrency within an owner.

Match two-sided NCCL sends and receives by epoch, peer, field, type, and
length. Skip zero payloads symmetrically and group operations that must
make progress together. Preserve the source cursor during queue-capacity
retries until work is accepted or durably staged. See the
[NCCL point-to-point API](https://docs.nvidia.com/deeplearning/nccl/user-guide/docs/api/p2p.html)
for matching and grouping requirements.

Compare fixed padded exchange with counted exchange at equal work.
Record useful remote records, scheduled padding, metadata, high-water
marks, and retries. Label hypothetical padding in counted mode as a
baseline estimate. Use hardware counters for physical link traffic.
Check count copies, waits, payload completion, and consumer readiness
on the timeline before claiming overlap.

For a scheduler that predicts transfer cost, associate each observed batch
with its source, destination and size. Use the elapsed time for comparable
batches on that route, or fit startup and per-byte costs from different sizes.
Adding a per-byte charge to a measured batch total counts transfer work twice.

## Distribution and rank-local capacity

- Define a canonical exact key, a deterministic owner map, and the storage
  address within an owner separately. A local 32-bit offset bounds entries
  per segment, while the number of segments and all global sums and offsets
  derive from checked wider arithmetic. An exact 2^32 slots requires a
  representable count and treatment of reserved sentinels.
- Full-domain owner balance does not imply balance of the active frontier or
  destination queue. Measure peak live rows and requested/reserved bytes by
  rank, source and destination counts, retries, and maximum layer time. Test
  structured skew as well as a dense graph. Balance must hold at the level
  of the resource that fails.
- A reversible bucket or page mapping can spread structured keys while
  retaining compact owner addresses. Account for partial final stripes and
  non-power-of-two rank counts and measure added exchange. Keep each map
  version immutable and coordinate a complete migration before switching.
  When considering a repeat migration, use fresh layers on the current map
  and the observed transfer cost for a comparable route and payload. Switch
  for speed only if the expected saving on the critical rank over the remaining
  work pays for the move and temporary storage fits.
- Separate capacity admission from throughput control. Bound production by
  validated queue and receive capacity. Recover a reduced batch after quiet
  epochs with rank agreement and hysteresis. Preserve work exactly across
  retries and record the effective ceiling per rank.
- Compare a balanced and a capacity-oriented profile with measured live
  storage, reusable scratch, and communication reserve. A capacity target
  must survive an actual near-limit distributed run or be labeled a projection.

- Rank a capacity improvement in the same logical scope as the active cap
  (for example per-bank or all visited). Keep raw storage bounds, effective
  rank limits, measured feasibility, and residual estimates distinct. After
  applying any smaller hard cap, a difference in unused storage alone
  cannot extend that scope. Refresh per-rank admission before applying a
  cached proposal; report whether performance was remeasured.
- For advisory profile caches, handle unreadable, malformed or unwritable
  entries without losing a valid measured result. A cache miss or write
  failure is separate from admission and native errors. An agreed, verified
  capacity stop can still have a valid completed prefix. Retain its distinct
  status and evidence alongside any timing comparison; a driver, protocol or
  collective failure supplies no such certificate.

## Persistent communicator generations

Quiesce locally, write rank results into the private attempt directory, and
report success or failure on the host control path. Authorize parking the
communicator only after all ranks agree on the generation and report success.
On any failure invalidate the whole generation. Publish success only after the
agreement. A supervisor still needs a bounded escape if a peer exits before it
can vote.

A rank leader can exit while a descendant still holds a port or device. Keep
ownership of the attempt's process group through cleanup. If its numeric ID
can be reused, terminate the owned group before releasing that identity.
An early leader exit with a child holding a socket tests this boundary.

Before any rank chooses between reuse and NCCL construction, reserve and
identify its local handle and agree on the branch across ranks. Bind reuse to
the communicator generation, ordered rank/device mapping, admitted runtime,
and transport. A partially cached or poisoned generation cannot join a fresh
collective. Fail the shared attempt before NCCL, or explicitly invalidate the
old generation and establish a fresh one across all ranks. Test a failure after
local output/quiescence, a missing cached handle on one rank, and the next
explicit job. Include warm repeats and a changed graph in a healthy group.

Keep transport smoke evidence distinct from workload/profile evidence. A
cached graph prefix covers only the effective geometry and mode it actually
ran, including explicit shard and exchange settings. Reusing the transport
test across requests does not certify a prefix or profile with changed geometry.

## Speculative owner updates and replay

Document the transition from vacant slot to pending claim to committed state.
Specify how readers recognize pending, how the exact state is made visible,
and which phase may free a failed claim. A lane that deferred behind a pending
claim may already have advanced its probe. Retiring or reusing that slot before
the entire concurrent probe phase drains can make one exact key occupy two
slots. Retire only the exact claim token at a safe stream/event boundary (or
prove an equivalent atomic protocol). Keep replay inputs leased until accepted
or transferred, and leave the failed attempt unpublished. Keep the ordinary
no-spill path free of extra synchronization where the existing phase boundary
already supplies the ordering.

For an exclusive-writer append path, prove the writable data and count ranges
are disjoint across owners, shards, and concurrent banks before launching.
Distinct keys can still overwrite each other when descriptors alias. Track
in-flight rank-wide reservations separately from rows available to read.
Publish the completed frontier only after writers and deferred work are done.

Use a deterministic device fixture to force pending, defer, capacity failure
and replay. Keep exact collisions in one owner and at least two active shards
or owners in a combined test when those cases matter. Record that the intended
schedule actually occurred and check the final multiplicities against an
independent oracle. CUDA sanitizer output supplements this test. It cannot
establish the algorithm's global uniqueness or absence of lost work. Measure
both isolated phases and whole workloads with matching artifacts, settings, and
hardware before attributing a throughput change to a kernel.

## Failure Smells

- Single-GPU passes but multi-GPU fails: suspect ownership, capacity per rank, stale state, or collective ordering.
- Silent stall: inspect rank logs and NCCL/stream progress before adding backpressure.
- Good single-GPU kernels but poor scaling: inspect exchange volume, load imbalance, host launch serialization, topology, and synchronization.
- Backpressure that hides overflow may mask the bug that larger GPU counts need to expose.
