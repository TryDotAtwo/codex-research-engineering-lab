# CayleyPy / MultiGPUBeamSearch Stream Contract

Use this reference only for the CayleyPy-style pipeline.

## Current Invariants

- `State128` logical bytes are `v[0..119]`; padding is `v[120..127]`.
- Persistent frontier padding is zero.
- `FinalResponse` may temporarily store `target_local_idx` in `v[120..123]`.
- `Hash128` is one logical 128-bit key `{lo, hi}`.
- `CandidateMeta` remains 32 bytes and 32-byte aligned.
- Stream 3 payload ID is the original candidate ID, not the compact index.
- Stream 4 uses threshold + compact + fixed-temp CUB sort/reduce + compact.
- Stream 4 does not use hash-table dedup, shard top-k, or a semantic shard cap.

## Stream Boundaries

- Stream 1 expands/scores candidates and may fill one outer slot through many model microbatches.
- Stream 3 consumes logical accumulators in bulk; its job count is a tuning signal, not a semantic target.
- Stream 4 performs global threshold/unique/selection work without weakening the global beam.
- Final materialization and Stream 5 exchange use separately bounded buffers.

## Two-bank admission and final selection

In the pinned multi-rank CUDA dispatcher, the collective request takes the
maximum reason across ranks: 0 for no refresh, 1 for ordinary refresh, 2 for
capacity pressure. Reason 2 takes the exact two-bank pressure path. Before
Stream 3 appends, establish one writable bank per affected shard with room for
the local batch plus the aggregate incoming slot. Recheck after a pressure
flush and fail explicitly if it still cannot fit. Ranks with no local work
still participate in admission and exchange. Keep wire, live and padded
capacities explicit when translating this bound to new hardware.
[CUDA request and admission](https://github.com/TryDotAtwo/MultiGPUBeamSearch/blob/14ed310060999295b8e1068f2c7901200793589e/cuda/dispatcher.cu#L3300-L3415)

Drain writers and deduplicate the logical union of A and B in each shard
before computing the exact final global cutoff. The pinned CUDA duplicate
winner is the minimum tuple `(score_key, parent_idx, route_packed)` for each
`Hash128`. Count candidates below and equal to the cutoff over that same
unique population. Fill the remaining cutoff ties in the donor's order and
verify ordered state and parent/move records after redistribution.
[CUDA final union](https://github.com/TryDotAtwo/MultiGPUBeamSearch/blob/14ed310060999295b8e1068f2c7901200793589e/cuda/dispatcher.cu#L4397-L4432),
[duplicate winner](https://github.com/TryDotAtwo/MultiGPUBeamSearch/blob/14ed310060999295b8e1068f2c7901200793589e/cuda/stream4.cu#L25-L43)

At CUDA revision `3afd74a`, `BEAM_FINAL_BIRTH_PLACEMENT=1` changes where already selected winners are materialized. Each birth rank retains as many winners as its destination quota allows. Only its surplus requires full states on another rank. Balanced birth counts can therefore yield zero remote full-state responses while requests and history still have their own routes. Record history at the assigned destination slot with the original logical parent and move. For in-place writes, apply the [parent-buffer lifetime rules](../../plan-beam-memory/SKILL.md#separate-budgets). Physical slot numbers can differ between placement policies. The full-state count alone cannot predict elapsed time.
[CUDA final placement planner](https://github.com/TryDotAtwo/MultiGPUBeamSearch/blob/3afd74a7354c0922546bbf9c2582063db5e14529/src/final_placement.hpp) · [Dispatcher call](https://github.com/TryDotAtwo/MultiGPUBeamSearch/blob/3afd74a7354c0922546bbf9c2582063db5e14529/cuda/dispatcher.cu#L5063-L5093)

Distinguish host control, bulk payload and durable history. At this pin,
request agreement includes a small device-to-host copy and a stream wait.
Candidate payloads are exchanged device-side. Compare the readback size,
frequency and blocking on the new backend on the composed pipeline.

Architecture changes require explicit approval when the project owner reserves the beam-search algorithm boundary.
