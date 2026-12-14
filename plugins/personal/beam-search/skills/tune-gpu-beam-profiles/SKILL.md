---
name: tune-gpu-beam-profiles
description: Use when tuning beam width, outer candidate batch, inference microbatch, accumulator chunks, ring slots, shards, concurrency, downstream job count, or automatic beam profiles.
---

# Tune GPU Beam Profiles

Reuse existing evidence for the requested result. If it suffices, run no new checks. Otherwise use the cheapest check that resolves the remaining question and stop once it does.

## Name Both Batch Levels

Never write only `B_MICRO` in analysis. Record:

- **outer candidate batch:** physical/logical scorer-to-pipeline transaction size;
- **model inference microbatch:** examples processed by one model forward.

For Piece Transformer, `B_MICRO`/outer batch and `BEAM_STREAM1_TRANSFORMER_MICRO`/model microbatch are distinct. A large outer slot can require many small Transformer forwards.

If a sparse layer takes time proportional to allocated capacity, count fully
masked scorer microbatches. Skip an empty forward only if no caller needs its outputs,
side effects or collective participation. Keep mixed batches and live row order intact.
Compare selected live candidates and their order on the same input, and time
the layer including mask checks and synchronization.

## Sweep Order

When an existing profile matches the hardware, model and workload, start with the measured bottleneck and reuse its verified settings. Use the full sequence when establishing a new profile. A targeted fix needs the affected stage and an end-to-end comparison adequate for the performance claim.

1. Freeze puzzle/input, model/head, precision, requested beam, depth, build, and hardware.
2. Tune model inference microbatch and scorer concurrency in isolation.
3. Choose accumulator size to reduce downstream jobs without exceeding memory or delaying overlap.
4. Sweep physical ring slots from two upward using queue-wait evidence.
5. When an owner bank is too small, compare a deeper bank with more shards at the same beam width. Account for the resulting ring count, exchange traffic and peak memory. If the trade-off could change the choice, time the feasible layouts on the same full-width layer.
6. Tune capacity margin, final materialization, history, BFS, and solution buffers separately.
7. Re-run the whole depth loop.

For profiles defined by the `depth_done=8` steady-state row, compare that same row. For another search, use its specified measurement boundary. A target near hundreds of downstream jobs, such as 400, is a hypothesis; choose by wall time and stalls.

## Profile Table

Key profiles by hardware, GPU count, model family, head/output dimension, precision, beam anchor, and search mode. For a user-requested beam choose the nearest compatible anchor, apply only required alignment, and preserve/report the requested and effective values.

Reject OOM, overflow, hidden truncation, unstable, and slower rows. Select the fastest stable row with measured memory margin.
