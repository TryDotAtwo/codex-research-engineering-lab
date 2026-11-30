# Native CNOT CUDA training and verification

Use this reference for `cnot103-train`, `cnot103-benchmark`, `cnot103-coverage`,
and `cnot103-search`. Resolve the current source, data and selected runtime before
using the dated findings. The Rust/CUDA path has its own contracts and receipts.
Read [campaign acceptance](campaign-acceptance.md) for clean bootstrap, paid
run ownership, runtime forecasts, and the paired search quality gate.

## Freeze data and configuration

- Bind the code revision, ordered train dataset and SHA, holdout repository,
  revision and bytes SHA, feature profile path/revision/SHA, model, ordered legal
  actions and costs, objective, sampler and logical batch. A filename found in a
  directory or a nonempty source URL establishes discovery. Verify the exact
  payload or the documented transformation from the pinned source.
- The train generator and Rust loader must agree on exclusion of holdout states
  and their prescribed symmetry views, including the one-CNOT train boundary.
  A legal single CNOT changes one target row by XOR with a different legal source
  row. Group exclusion keys by width/alphabet and compare any indexed check to
  exhaustive legal moves, including states with more than one word per row.
  Refill rejected rows reproducibly and finalize the ready receipt after Rust
  validation and digest verification. Record dataset-builder and holdout revisions
  as independent fields. A replayed reduction word establishes an upper bound.
- Run the same typed CPU preflight used by device setup on the actual manifest.
  Check that contextual alphabets match legal actions and costs. Confirm feature
  and width applicability. The Python profile diagnostic can succeed as a job
  while reporting a rejected candidate. Require the positive result for admission.

## Features and Bellman

- In `v25`, keep every input slot, including the required computed matrix A01.
  H07 is a post-forward diagnostic. Optional computed values retain `Computed`,
  including a true zero. Sanitize unavailable values before projection and retain
  the learned reason signal for `Inapplicable`, `Unsupported`, or `ResourceLimit`.
  Record counts and timings by feature, width, and root/child/holdout role. Test
  status and value parity across chunk sizes when changing cache or memory policy.
  Keep missing contexts explicit. C10 depends on its alphabet and selected gates,
  D05 needs one physical block, and D08 can exceed a state-specific pattern limit.
- The full Bellman backup is the minimum over all legal primitive actions.
  A Qhat shortlist is an approximate backup. Preserve V(I)=0 and gradients through
  the parent and selected child. On a bounded fixed cohort measure whether the
  shortlist contains a minimizer and the gap in cost plus child value. Pair dev
  comparisons at a fixed search budget, report solve rate and verified word lengths,
  and hold test for the fixed configuration. Compare actual search work and replay
  each reported word in the original state convention.
- The optimizer group participation mask follows the gradient-bearing parent and
  selected child, including the winning row's status and valid group-token mask.
  A group from a losing row can spuriously enable weight decay and moment updates
  if activity is reduced before selection. Cover winner kept/replaced across chunks
  and compare an actual optimizer update with the group available only to a loser.
  Bind optimizer/mask semantics to checkpoint compatibility whenever they change.

## Qualify and size a run

1. Compare one GPU and several GPUs on the same logical batch when measuring
   scaling. Check candidates, loss, gradients, parameter participation and
   optimizer state. Probe the widest supported state and its feature contexts.
2. Test resuming in a fresh process. Check sampler position, accepted versus
   attempted/rejected steps and numerics against continuous execution. Pin the
   batch and step semantics. Estimate storage from weights, optimizer tensors
   and the growing audit. Bound retention and reserve room for an atomic write.
3. Measure checkpoints at increasing accepted-work budgets. Record cold setup,
   data and feature preparation, model forward/backward, communication and
   AdamW, checkpoint writes, search evaluation, and per-device peak VRAM.
   Use ordinary wall time and stream timelines to see overlap. A discard
   benchmark excludes checkpoint writes. Keep measured progress separate from
   projections, and select the run length on dev under a predeclared quality
   rule. See [campaign acceptance](campaign-acceptance.md).
4. Report quality and costs on the measured range, including the paid resource
   lifetime and the observed final state. A successful stop request may precede
   the final provider state. Keep data and results in authorized storage.

The retained historical campaign recipe used 2×RTX 3060, 8 structural blocks,
136,421,807 parameters, 102 inputs, and 14 widths up to n=144. At batch four,
100 epochs of 10,000 rows represent 250,000 attempts. Four candidates per row
give 40,000 child scores per epoch versus 50,296,490 for full enumeration
under that recipe. Its historical 48-hour target allowed 0.6912 seconds per attempt before setup and evaluation. Treat those counts as a workload example. Current device
choice, run length and cost are decided from measured quality and timings.

## Observed source and CI evidence

- At `349e0f0e714cf9c68804580816b75d7e327122aa`, the CUDA-feature job built the
  tools and ran eight manifest tests and two CPU winner-packet regressions.
  The run and commit links below give the exact build identity.
  [CUDA-feature job](https://github.com/TryDotAtwo/cnot-neural-synth-frontier6/actions/runs/44722898265/job/136242890611)
- The public Hugging Face diagnostics on `f6bfe0ff510a068d7e2a0269b329dda7fdf44da5`
  and `f48cd3262c17ceab38633b4919569c3d4a6e6460` both reported
  `candidate_rejected_profile_schema`. Training admission on that profile requires
  a positive validator result. These checks cover build and diagnostic behavior.
  [First diagnostic](https://github.com/TryDotAtwo/cnot-neural-synth-frontier6/actions/runs/44729571798/job/136265559441),
  [follow-up diagnostic](https://github.com/TryDotAtwo/cnot-neural-synth-frontier6/actions/runs/44730438858/job/136268501139).
- [Pinned native training plan](https://github.com/TryDotAtwo/cnot-neural-synth-frontier6/blob/f6bfe0ff510a068d7e2a0269b329dda7fdf44da5/docs/superpowers/plans/2026-11-19-full-feature-2x3060.md)
