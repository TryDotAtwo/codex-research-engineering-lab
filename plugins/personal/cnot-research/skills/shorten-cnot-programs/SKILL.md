---
name: shorten-cnot-programs
description: Use when improving this project's shared-basis CNOT synthesizer, auditing or profiling the Rust/CUDA trainer, training or evaluating a full-matrix transformer or action head, generating random walks and diffusion features, comparing verified program lengths, testing proposed CNOT diameter witnesses, or validating its pinned checkpoint in a native CNOT search consumer.
---

# Shorten CNOT programs

Reuse existing evidence for the requested result. If it suffices, run no new checks. Otherwise use the cheapest check that resolves the remaining question and stop once it does.

## Start with evidence

Identify the active source revision and runtime path. For the Rust/CUDA
`cnot103-*` tools, start with [native training](references/native-training.md),
which covers frozen data, v25 features, sampled Bellman, and two-GPU validation.
For a consumer-only review, start with [checkpoint consumer](references/checkpoint-consumer.md)
and the supplied producer and consumer pins. The steps below cover the archived
stage17/Python producer.

1. Locate `synthesis-methods/01_shared_basis_stage17/improved` under the supplied
   project root. Do not assume cwd is the plugin folder or hardcode a username.
2. Read [contracts](references/contracts.md) and [experiment ledger](references/experiments.md).
3. For an audit or when reusing an archived claim on another revision, run
   `python <plugin-root>/scripts/check_evidence.py --project <project-root>`.
   Reuse a matching result for the same snapshot. Inspect changed inputs before
   reusing the associated conclusion. Preserve the current source.
4. Read [implementation plan](references/implementation-plan.md) for current work.
   Inspect processes/run files before launching any training; never duplicate an
   existing run. Respect the user's current scope and compute authorization.

## Route to the relevant knowledge

| Work | Read |
|---|---|
| Basis compiler, stages 17–31, symmetries | [Methods](references/methods.md) |
| Native CUDA trainer, feature availability, frozen data, 2-GPU runs | [Native training](references/native-training.md) |
| Transformer, Bellman gradient, replay, action approximation | [Learning](references/learning.md) |
| Random walks from I and location in the group | [Diffusion](references/diffusion.md) |
| Reproduce or audit a result | [Runbook](references/runbook.md), [source map](references/source-map.md) |
| Explore new synthesis ideas | Use `research-methods:choose-research-path`. Pursue at least three distinct ideas in parallel. Replace any idea after 20 minutes of active work without a proof or a major advance toward the target hypothesis. |
| Implement a selected improvement | [Plan](references/implementation-plan.md) |
| Validate a pinned checkpoint in a native search consumer | [Checkpoint consumer](references/checkpoint-consumer.md) |

## Non-negotiable mathematical meaning

- State is the complete invertible GF(2) matrix. CNOT(c,t) means row_t ^= row_c.
- Every reported encoder word must map I to the original M exactly. A reduction
  M→I must be reversed to obtain the encoder. Record n, M hash, conventions.
- Known program lengths, including reversed random walks, are upper bounds.
  Exact labels require BFS or a proved matching lower bound. Never restore the
  invalid certificate-suffix distance ranking (`basis_rank_weight`).
- When carrying a synthesis insight over to the worst-case diameter D(n), state the bridge. For a proposed witness at distance greater than r, first look for an existing circuit of length at most r for that target or a cost-preserving relabeling. Such a circuit rules out the witness. For a general change of basis, include the cost of implementing the transformation and its inverse before using the bound. An upper bound on the diameter needs a construction for every target in the stated gate model. For a lower bound, a counting argument can restrict both sides to targets whose every circuit must satisfy the same gate-role condition. A strict deficit at radius r gives a target at distance at least r+1.
- Preserve exact V(I)=0, full-matrix inputs and gradients through both sides of
  the selected Bellman branch. Full local backup is not enumeration of GL(n,2).
- Paid basis preparation/core/uncompute, neural scalar field, action proposal,
  and Hamming control are different mechanisms. Attribute improvements separately.
- No code, chains, data or training labels from the Kelipaev archive. Use the
  original nine stage17 target files for held-out testing, not training. Other
  targets require independently established allowed provenance.
- No wall-clock cutoff hidden in teacher helpers. Finite update/depth/width
  budgets remain explicit. Preserve old sources/results; create new run dirs.

## Before claiming progress

Report complete verified lengths, solved fraction/failure reason, search budget,
runtime and training cost. Compare same matrices and conventions. A lower loss,
active gradient, improved training goal, or faster action head is not evidence
of shorter held-out programs. Report inactive macro constraints and failed
ablations explicitly. Best-known verified program remains the incumbent.

Snapshot status: paid-basis/local-window compiler shortened own programs;
whole-matrix neural models have not beaten the Hamming controls on the measured
larger targets. The first paired diffusion-feature test tied on HGP13/25/34;
heat-on large test gave HGP58=234 vs Hamming159; BB72 failed at depth480 for both.
Heat-off large test remains pending. Read the ledger before quoting these numbers.

## Maintain the knowledge

For newly verified experiments, add a dated experiment row with
source/checkpoint/data hashes, full-word verification and explicit evidence limits.
Keep historical negative results. Update the source manifest using the project
packaging script and validate the plugin. Do not silently turn proposed work into
completed work or modify unrelated personal memories.
