---
name: plan-beam-memory
description: Use when sizing GPU/host/disk memory for beam frontier, capacities, shards, history, BFS-touch tables, solution collection, model workspace, or final exchange buffers.
---

# Plan Beam Memory

Reuse existing evidence for the requested result. If it suffices, run no new checks. Otherwise use the cheapest check that resolves the remaining question and stop once it does.

Build an exact `StaticMemoryPlan` before launching the production depth loop.

## Separate Budgets

- current and next frontier by rank;
- expanded candidates and metadata;
- scorer activations/workspace;
- accumulator and physical ring slots;
- sort/reduce/scan temporary storage;
- final materialization and rank exchange;
- BFS-touch tables;
- history records during device exchange, transfer to the host, and storage in RAM or on disk, using the byte size at each boundary;
- solved-result capacity and collect-all payloads;
- library/runtime reserve.

Use checked integer arithmetic and actual struct sizes/alignment. Compute the peak from buffers live together on each rank during a full-width input-to-output layer, including double buffering. Release selection scratch once the winners no longer depend on it. Reuse a parent slot only after its last local read or remote send has finished using it, or the consumer owns a separate copy. Preserve the old state if rollback still requires it. Gate both static allocation and non-static runtime reserve against real free memory.

For packed parent links, size the index for the largest addressable parent slot on any rank. Include the move and rank fields needed for replay and any reserved codes. Choose the narrowest supported format that fits. A single layout per run simplifies replay. If the layout changes by depth, keep the layout used to write each layer.

## Owner occupancy and exchange reserve

A balanced estimate such as ceil(K / (ranks * shards)) helps size the common
case. A bound for one owner shard needs an ownership or spill guarantee. For
A/B admission, budget actual residents plus the live local and incoming wave
in the same writable sibling. Keep padded transfer capacity separate. Under
skew or cutoff ties, use the exact retry/overflow path and reject publication
if room still cannot be made. Check that the normal search factory actually
consumes the resolved reserve and receive limit.

## Policy

- At very large beams, capacity scale can approach one only when measured overflow statistics and a safety margin support it.
- Do not buy safety by multiplying every buffer by the same factor.
- Measure BFS enumeration size; branching makes radius cost exponential and puzzle dependent.
- History and collect-all limits are user-visible semantics. Fail clearly instead of silently pruning or truncating.
- Report bytes/GiB by category and the largest sensitivity terms.
