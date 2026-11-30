# Beam Search Failure Catalog

## Memory and capacity

### StaticMemoryPlan rejects before launch

This is a safety result, not an arbitrary notebook failure. The exact plan can include frontier, capacity, sort/reduce scratch, history, exchange, solved snapshots and non-static reserve. If the plan reports required bytes above available device bytes, change configuration or data lifetime; do not bypass the gate.

### Capacity is not beam width alone

Large `capacity_scale` wastes VRAM. A scale close to 1 may be valid for a large stable frontier only after exact shard fit, overflow and memory-margin checks. Stream3 batch must fit the computed shard capacity.

### Silent truncation is forbidden

First-solution and collect-all modes have different result volumes. Fixed solution capacity must fail explicitly on overflow or spill to a designed bounded store. Never present a truncated solution set as “all.”

## Batch/ring coupling

**Symptom:** increasing accumulation creates tens or hundreds of full physical buffers and OOMs.

**Cause:** one setting controls logical accumulation and physical ring allocation.

**Fix:** accumulate many inference microbatches into a few reusable physical buffers. Track logical chunks, physical ring slots and graph-template window separately.

## Final phase coupling

**Symptom:** a larger Stream3 accumulator unexpectedly inflates final exchange/history buffers.

**Cause:** final materialization chunk is derived from Stream3 batch.

**Fix:** use an independent bounded final materialization setting. Treat changes as configuration-only only when no CUDA semantics or dataflow changed.

## Two-bank and multi-rank acceptance traps

- For a minimizing beam of 3, let A contain `x:1, y:2` and B contain
  `x:1, z:3`. Counting before the A/B deduplication picks cutoff 2 and can
  leave only 2 unique records. The correct cutoff is 3. Also test a tie with
  different parent/move provenance and a tied boundary spanning ranks.
- Large volumes and healthy ring flags do not prove that online capacity
  refresh fired. In a separate pressure fixture, force local plus incoming
  admission to exceed available room in the same bank. Assert request reason
  2, the exact replacement threshold, enough room after the flush, and no
  partial append if the reserve still fails.
- Compare an online threshold with an online refresh oracle, and a final
  threshold with a post-flush oracle. For final publication, independently
  check the ordered selected records and exactly-once coverage of state and
  history slots on every destination. Keep per-rank expected and observed
  coverage and the first failing stage. Two final coverage flags can both
  be consequences of an earlier failure.

### Empty first shard hides a nonempty peer segment

A peer's received count and a destination's partition counts have different
axes. Use the peer count to skip empty segments. Verify the sum over all
logical shards against the peer count, then check the exact append per shard
before dirty publication. Reading the first shard count as the segment total
can discard the whole segment with every error flag clear.

Use a fixture with a true empty peer, a nonempty peer with all records in
higher shards, and a nonempty peer with shard 0 occupied. Check exact records
and provenance, including destination, source, score and parent/move, in the
expected accumulators. A single-shard fixture makes shard 0 equal the total
and cannot exercise this failure.

### Error summaries carry a no-error index

Decode each control by its ABI. A count/index summary declares success
with `error_count=0` and `first_error=UINT32_MAX`. A whole-array
truthiness check rejects successful ranks. Check the count lane for
failure, keep the first index for diagnosis, and exercise both
`[0, UINT32_MAX]` and `[1, 0]` through the actual report reader.
Keep this decoder scoped to count/index summaries.

### A live score key is outside the histogram domain

For prequantized replay, validate each logical live key against
`0 <= key < bins` at admission. Padding uses a separate validity
mask and may carry an out-of-domain sentinel. A producer can copy
an out-of-range key into a live record while the consumer histogram
silently excludes it. Test both endpoints, the first invalid key,
and the padding sentinel in live and inactive lanes. A detected
live violation should retain the first bad identity and prevent
partial ring admission.

### A late receive failure leaves local writes committed

Distinguish source padding, true maximum live source count, aggregate
receive limit and the available space in one A/B sibling. Derive one
immutable plan and pass its effective receive limit to both the
reservation and the collector. Unless routing has a proved tighter
bound, a receiver may get all live records from every other source.
A limit sized for a trace establishes acceptance only for that trace.

Check atomicity at the round boundary. A remote collector can return its
input unchanged on overflow while that input already contains local
writes. A healthy peer can also start S4 before another peer reports
failure. Where failure must be atomic, validate count lanes, sum the
peer counts, check partition totals and reserve local plus incoming before
committing the ring. Agree on a common result before bank writes, or
keep bounded private deltas until agreement. Preserve source order,
A/B winner rules and the exact pressure threshold protocol.

Test the aggregate limit and limit plus one with a nonempty local
partition, an empty peer, a healthy peer and a deliberately overloaded
owner. Compare bank bytes and active controls at the corresponding
transaction boundary. Keep prior committed work and any request-2 flush
separate. Check S4 jobs, publication and clean recovery in the same
session.

### A uniform destination test rejects a correct odd-width beam

Derive each destination count from the donor's global index mapping.
For floor(i * ranks / K), K=4097 over four ranks gives
[1025, 1024, 1024, 1024]. Before an accelerator run, test the actual
validator with both divisible and non-divisible K and corrupt one
destination or history pointer. Capture device output before host
assertions. A one-ring publication at large K and subsequent multi-ring
consumption of that frontier establish different boundaries.

## Misleading job-count optimization

Reducing jobs is useful only if exact depth time improves. A target such as 400 Stream3 jobs is a scheduling heuristic. Always compare the same `depth_done=8` frontier and report Stream1/ring, Stream3 and Stream4 job counts together.

## Per-rank versus global metrics

**Symptom:** frontier appears half the requested beam.

**Cause:** rank log is local.

**Fix:** record world size, rank and global aggregate. A local frontier must not be compared directly to a global request.

## BFS touch-neighborhood memory

For the observed cuckoo representation:

```text
slot_count = bucket_count * bucket_size
device_bytes = slot_count * (4-byte occupancy + 16-byte Hash128)
```

Bucket count may grow to the next power of two or retry at a larger size. Use runtime `solved_neighborhood_device_bytes`, entries and bucket count; radius alone cannot provide an exact GiB figure across puzzles.

## Wrong acceptance evidence

- `RUNNING` is not success.
- one rank returning zero is not two-rank proof.
- build/AST success is not solve proof.
- a fast depth before frontier saturation is not steady-state performance.
- an isolated scorer win is not beam-pipeline speedup.
- a replay-valid path is required; length and orientation must be checked under the intended original/reflected contract.

## Debug procedure

1. Save exact config and selected profile.
2. Confirm real GPU count and rank/device mapping.
3. Inspect StaticMemoryPlan and capacity fit.
4. Capture per-depth frontier, threshold, jobs, overflow and high-water memory.
5. Download both rank logs and output artifacts.
6. Replay every accepted solution on CPU.
7. Compare exact terminal depth rows before changing architecture.
