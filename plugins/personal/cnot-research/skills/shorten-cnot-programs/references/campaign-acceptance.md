# CNOT training campaign acceptance

Use this alongside [native training and verification](native-training.md) for a
full-model run and for audits of the GitHub-hosted controller. Record the actual
workflow SHA and the remote executable identity. Later branch commits apply to a
future run.

## Prove a clean bootstrap

- In an empty run directory, establish the hardware, free-space reserve, pinned
  holdout revision and SQLite digest. Build the required release executables or
  resolve their exact pinned hashes before invoking them. A candidate dataset may
  be generated earlier. Seal its ready receipt after canonical Rust validation
  of the candidate bytes and the exposure boundary succeeds.
- Exercise the public supervisor entry point in CI with an empty target dir and
  a tiny fixture. Verify stage ordering and fail when a required binary or sealed
  receipt is missing. Test the release artifact names, paths and hashes. A test
  of individual helper functions covers those functions.
- Before large updates compare one-GPU and two-GPU steps on identical logical
  batches. Check selected candidates, loss, participation masks, gradient
  reductions, parameters and optimizer moments. Run the widest supported case
  on the actual two-GPU topology. Compare a fresh-process continuation with an
  uninterrupted reference, including sampler progress and the checkpoint digest.
- Record which acceptance claims actually passed: compile/schema, clean bootstrap, numerical parity, throughput, campaign completion, scientific quality or resource cleanup. One existing run report may carry several independent verdicts. Produce separate files only for the consumers that read them; cite the workflow/job and applicable verdict on handoff.

For a cross-repository consumer, bind the producer's dataset, checkpoint and
panel to the pinned artifact once per handoff. Internal stages on that exact
immutable artifact can reference its verified identity. Keep evidence for each
distinct acceptance check and verify any replaced or mutable input on use.

## Keep the resource identity across runs

- Bind a stable, authorized instance identity and a per-attempt ownership claim.
  After a run-specific rename and stop, a retry still resolves the same existing
  instance and disk. A missing or ambiguous existing target closes admission.
  Treat creating another target as a separate authorized operation.
- Serialize all start-capable workflows that can claim this target. Verify actual
  state and the same ID after start or stop. An observation loop makes GET calls
  only. Check the deadline again before any mutation. A finalizer must recover
  a claim even when start exits before exporting outputs. A historical label
  requires further evidence of current ownership before stop.
- Report meaningful phase changes, measured progress and terminal state. Poll
  using one read-only controller or dispatch path. Keep periodic observations
  out of feature-branch history. When a transitional state outlasts its deadline,
  record the terminal wait outcome and verify resource state separately.
- Classify the bounded pilot and full run independently. Keep the cap, scope of
  earlier charges, and a reserve for storage, transfer, next poll and stop.
  `insufficient_remaining_budget` describes a projected total with prior
  spending. Anchor the performance clock at campaign start and reconcile billing
  against the observed billable activation and invoice baseline. Recalculate
  remaining work, time, and cost when authorizing the full run, including time
  spent waiting for the decision. Keep detailed accounting on approved storage.

## Price a replacement before changing resources

- Check inventory, configuration and market pricing separately. Accept a market
  quote only after identifying the requested disk size in the search request
  and matching it to the intended create request. In the Vast CLI, select the
  pricing allocation with `--storage`. In the search API, supply the numeric
  `allocated_storage` request property. A returned host `disk_space` is a
  capacity field. The response need not echo the requested allocation.
- Normalize offer and instance cost fields by endpoint and units. A market
  `storage_cost` can be USD per GB-month. Running total rates and stopped disk
  rates need separate checks so the same running storage is not added twice and
  retired disks or detached volumes are not missed. Reserve transfer, activation,
  polling, and stop. Calculate the bounded pilot and campaign separately.
- Include driver, GPU memory, minimum lease duration and the disk size actually
  needed by the run. Re-read the chosen offer, ownership and invoices before
  any authorized create, then verify the returned instance ID, disk and rates.
  Use the same launch ownership lock for rebuild and training, where both can
  claim one target. Recover ambiguous create by its unique claim and confirmed
  ID. Keep the quote path unable to create, attach, start, stop, or delete.
- The official market search is a read-only operation described as POST. Keep
  GET-only resource observations separate when reporting the HTTP boundary.
  Exercise the pricing adapter with the provider's response shape, including
  responses with no allocation echo, odd host capacity, rate unit mismatches,
  absent prices, a short lease and an expired offer. Then confirm one redacted
  live query. An offer quote supplies financial evidence for the stated scope.
  It does not authorize a rental.

[Search API fields and method](https://docs.vast.ai/api-reference/search/search-offers)
[CLI storage pricing option](https://docs.vast.ai/cli/reference/search-offers)

## Cover the actual data and workload

- Freeze the train, dev and test identities and profile bytes before comparison.
  Record per-width feature availability for the actual inputs. Distinguish a
  computed zero, missing context, mathematical inapplicability, unsupported
  runtime and a resource limit. Audit how those reasons enter the model.
  Preserve the original model and all input slots.
- Measure the accepted-work rate on production batches. A short pilot needs
  coverage of the width mix, expensive contexts, late-partial batches, and both
  ranks. Include cold setup, checkpoint export and write, validation, and paired
  search in the campaign forecast. Where affordable, use a full epoch or sample
  across the frozen schedule and report the estimate with its measured scope.
- Evaluate the four-candidate Bellman rule against full legal enumeration on an
  affordable fixed cohort. Record the fraction containing an exact minimizer,
  the gap in cost plus child value, and the downstream search result. A change
  to that selection rule is an experiment with its own fingerprint.

## Accept search quality

- Select settings on dev and lock the final test panel before tuning. Use the
  same immutable cases, original orientation, alphabet, physical cost,
  expansion/width/depth budgets and scorer precision for each comparator.
  Record a stable case ID and independently replay every accepted solution.
- Set a threshold before collecting results. Check solved-to-unsolved transitions
  and paired cost on the cases the baseline solved. Require a useful baseline
  cohort and report all failures in the denominator. Report per-width changes and
  any ties. An all-unsolved cohort is inconclusive.
- Write the comparison result before emitting quality `passed`. An evaluation
  process can succeed with regressed solutions. Exercise loss of a previously
  solved case, more expensive words, both sides unsolved, malformed/reordered
  case IDs, and valid passing data in tests. Keep raw results private.

## Measure quality against training cost

- Treat hardware, run length, and spending as recorded experiment inputs and
  operational authorizations. Set the experimental question and quality rule
  independently. Pick several increasing checkpoints by accepted updates and
  examples consumed. Continue from verified resumes. Select a stopping point
  on dev and bind its exact checkpoint, dataset, scorer, and search plan before
  the single locked test comparison.
- A deterministic control that consumes only packed states must not require
  trained weights, feature execution, or CUDA initialization. Give it its own
  dataset-only execution path with the same sealed cohort and search geometry.
  Time CPU and GPU backends separately and distinguish equal-search-budget
  quality from fixed-time quality.
- Freeze separate length and coverage criteria. A length gain can occur at
  unchanged coverage, including a baseline at 100% solved. Report it on paired
  replayed words. A coverage gain must state how common-solve lengths and lost
  cases are handled. Exact ties establish parity. Emit the actual metric and
  threshold that passed, and test all these cases before collecting results.
- Report measured checkpoint cost, quality, and useful work on each hardware
  configuration. Include all preparation, validation, evaluation and storage
  charges. Record extrapolations and the tariff date separately. If none of
  the tested checkpoints meets the frozen rule, record the measured range and
  the cost of reaching it.

### Exercise the actual consumer and the admitted run

- Respect the release checks declared by the paid workflow. When reusable
  jobs check out the same immutable revision, use the workflow's job
  dependencies to enforce their results. Reuse a result for the inputs it
  tested. Run the affected check when its code, build inputs, data, or
  execution contract changes. Record physical CUDA results separately.
- Validate the measurement specification before device setup, profiling, or
  optimizer work. Include discarded benchmark updates, repeated process
  setup, resume verification and search evaluation in time and cost to each
  point. Choose the profiling scope against the first useful measurement and
  show separately whether pilot work advanced a saved checkpoint.
- Bind the selected checkpoint, sealed dataset, ordered roots, and effective
  search budget once for a shared immutable panel snapshot. Exercise the
  installed beam entry point with the snapshot it will actually receive.
  A resolver unit test and a fixed small-panel smoke cover their own paths.
  Carry a nonqualifying or incomplete locked-test outcome through to the
  final status.
- Finalize cost independently of quality and stop verification. Reconcile
  actual charges to the campaign after the verified stop and billing lag. Keep
  provider totals, reserves and private measurement details on approved storage.
  Report projected or pending cost explicitly until attribution is verified.

#### Follow-up at producer eafc0f8 and consumer cc800843

The producer validates the measurement specification before building the
dataset and schedules a 32-attempt pilot. The paid workflow uses three job
dependencies directly. The consumer GPU launcher passes a resolved panel
snapshot to its ranks. In installed-wheel CI, the CPU panel endpoint passed.
The following permutation inference-policy step failed. The PyO3 source
registered backend selection, while the fixture also required a typed plan
export. Verify the changed installation contract in the affected lane.
Keep the passing panel observation, the policy failure, and unmeasured physical
GPU behavior visible. The controller still leaves attributed cost pending.

[Installed-wheel stages](https://github.com/TryDotAtwo/MultiGPUBeamSearch/actions/runs/45010951872)
[Expected export](https://github.com/TryDotAtwo/MultiGPUBeamSearch/blob/cc800843e11369f862286397cfeff8ddc272b78f/integrations/cayleypy_native/tests/installed_inference_backend_policy.py#L10-L19)
[Actual export](https://github.com/TryDotAtwo/MultiGPUBeamSearch/blob/cc800843e11369f862286397cfeff8ddc272b78f/rust/beam-python/src/inference_backend.rs#L6-L18)

#### Evidence from the initial 2026-11-22 audit

At producer revision `5dc9482` the source checks passed. The paid workflow
required this check only after the Rust runtime and CUDA build moved to
separate workflows. The compiled Rust CPU fixture passed on `4e293f8b`.
The producer implemented an independent Hamming control and a four-checkpoint
dev sweep. Its code schedules a 500-attempt discard-only pilot before validating the
spec for a sweep capped at 512 attempts. The stop controller verified resource
state and checked projected budget without producing an attributed campaign
invoice. At consumer revision `5adedf8`, CPU compilation of a pinned bridge
and synthetic receipt validation passed. The public verifier still took a
manifest and built-in cases directly. These receipts establish source or CPU
results. Physical GPU and a measured learning curve remain pending.

[Paid admission at 5dc9482](https://github.com/TryDotAtwo/cnot-neural-synth-frontier6/blob/5dc94822c3878db01642170ed90b09c30bc03afb/.github/workflows/vast-full-training.yml#L19-L59)
[Source checks](https://github.com/TryDotAtwo/cnot-neural-synth-frontier6/actions/runs/44962634322)
[Compiled CPU runtime](https://github.com/TryDotAtwo/cnot-neural-synth-frontier6/actions/runs/44931980625)
[Compiled adapter and synthetic receipt](https://github.com/TryDotAtwo/MultiGPUBeamSearch/actions/runs/44966934961)

### Audit at 146fccd

Source/controller tests and CUDA build/link passed. The CPU-tensor runtime step
failed, so that same job skipped its fresh-process resume and profile checks.
No physical GPU run follows from the build. The supervisor still selected a
single final 250,000-attempt checkpoint in the legacy 48-hour workflow. Its
quality gate required a solved-rate gain even for shorter paired words. The
CPU Hamming path constructed a CUDA model and restored a checkpoint before
dispatching the control. These are scoped source findings.

[CI job results](https://github.com/TryDotAtwo/cnot-neural-synth-frontier6/actions/runs/44912340789)
[Coverage and length decision](https://github.com/TryDotAtwo/cnot-neural-synth-frontier6/blob/146fccd051c2d75fb280b3141ce747c918108a9a/.github/scripts/run_full_training.py#L567-L604)
[Search control dispatch](https://github.com/TryDotAtwo/cnot-neural-synth-frontier6/blob/146fccd051c2d75fb280b3141ce747c918108a9a/native/src/run_config/execution/search.rs#L59-L95)
[Single-checkpoint selection](https://github.com/TryDotAtwo/cnot-neural-synth-frontier6/blob/146fccd051c2d75fb280b3141ce747c918108a9a/.github/scripts/run_full_training.py#L1966-L2008)

## Source audit on 2026-11-21

At `d8e005d55baf99d6bc9f3d57584c510cd974a696`, the source CI passed.
The supervisor executes `cnot103-validate-data` before building the clean
release target. It records a baseline and final dev search, then sets quality
`passed` without comparing their metrics. The active workflow was pinned to
`1b0067b5b1c4c551aeb91f2cae50f1b10d08d4a9` with the same supervisor source.
Its bootstrap was waiting on the existing instance. The GET-only receipt
showed `loading`, pilot admission `within_cap`, and full-run admission
`insufficient_remaining_budget`. These receipts cover source CI and inventory.
[Supervisor order and quality decision](https://github.com/TryDotAtwo/cnot-neural-synth-frontier6/blob/d8e005d55baf99d6bc9f3d57584c510cd974a696/.github/scripts/run_full_training.py#L1195-L1276)
[Source CI](https://github.com/TryDotAtwo/cnot-neural-synth-frontier6/actions/runs/44878085715)
[GET-only check](https://github.com/TryDotAtwo/cnot-neural-synth-frontier6/actions/runs/44878085689)

### Follow-up at 7d13353

The clean CPU validator and paired locked-test report were added. Manifest
checks on `124e0d23e6483032044fb994b3ec039992cc9264` passed. Those checks do
not exercise the CUDA beam or target-GPU training. The replacement quote path
and the current campaign still need the following checks.

- The offer adapter requested `allocated_storage=64` as a CLI filter, then
  inferred the quoted disk from response fields. Use the provider's pricing
  argument and retain the allocation with the quote. Distinguish available
  host capacity from the priced disk.
- Search set beam width 32 and an expansion cap of 16. The runtime charges a
  whole frontier before testing it for the goal. A full layer after the root
  exhausts the expansion budget at once. Choose a demonstrated comparison
  budget on dev, exercise goal recognition at the cap and reject an
  inconclusive baseline before authorizing the full training phase.
- The data-parallel trainer sends a flat FP32 gradient to the primary rank and
  copies updated parameters to the replica each step. It can approach 1.02 GiB
  of logical transfers per update at 136,421,807 FP32 parameters. This is a
  source-derived payload estimate. Measure the topology and timings separately.

[Manifest, controller and CPU loader CI](https://github.com/TryDotAtwo/cnot-neural-synth-frontier6/actions/runs/44891972966)
[Offer adapter](https://github.com/TryDotAtwo/cnot-neural-synth-frontier6/blob/7d133533b8197de6360b8e7f1aec700d8bc40cfe/.github/scripts/vast_rent_rebuild_dataset.py#L257-L264)
[Beam terminal ordering](https://github.com/TryDotAtwo/cnot-neural-synth-frontier6/blob/7d133533b8197de6360b8e7f1aec700d8bc40cfe/native/src/device_search/runtime.rs#L165-L177)
[Data-parallel update](https://github.com/TryDotAtwo/cnot-neural-synth-frontier6/blob/7d133533b8197de6360b8e7f1aec700d8bc40cfe/native/src/nn_training/trainer/device/data_parallel.rs#L139-L172)

### Follow-up at 993993c

The replacement market quote now sends numeric `allocated_storage: 64` in
the read-only provider search body and checks host disk capacity separately.
The quote workflow reported `empty_market` for the strict campaign search at
that snapshot. Both cost envelopes were computed from the same offer cohort,
including the full lease-duration requirement. This receipt provides no separate
evidence about shorter pilot-only offers.

The v13 runtime accounts for the entire live parent frontier before its exact
one-CNOT completion test. This test appends a move and can bypass the neural
shortlist. The pinned reference suite compares 209 cases, including words,
terminal statuses and expansion counts. Under this contract a beam width of
32 with an expansion cap of 16 cannot visit a saturated second parent layer.
Calibrate width, depth and expansion cap together on dev. For a single root,
`1 + (D - 1) * B` covers the parent layers for up to `D` moves at width `B`.
Keep the v13 ordering for those comparisons. Any version with a different
accounting rule needs a separate acceptance suite and workload measurement.

The first new compiled validation lane failed before a passing Rust/CUDA check.
Keep CPU/controller results and compiled checks distinct. Separate container
pull, startup, build and test diagnostics before attributing the failure.

[Allocation request](https://github.com/TryDotAtwo/cnot-neural-synth-frontier6/blob/993993c4903dd6fcff00ae0b02f17201cca3f5db/.github/scripts/vast_rent_rebuild_dataset.py#L136-L154)
[Market quote receipt](https://github.com/TryDotAtwo/cnot-neural-synth-frontier6/actions/runs/44897863031)
[One-CNOT completion](https://github.com/TryDotAtwo/cnot-neural-synth-frontier6/blob/993993c4903dd6fcff00ae0b02f17201cca3f5db/native/src/device_search/frontier.rs#L35-L70)
[Parent accounting](https://github.com/TryDotAtwo/cnot-neural-synth-frontier6/blob/993993c4903dd6fcff00ae0b02f17201cca3f5db/native/src/device_search/runtime.rs#L165-L177)
[Pinned v13 reference comparisons](https://github.com/TryDotAtwo/cnot-neural-synth-frontier6/blob/993993c4903dd6fcff00ae0b02f17201cca3f5db/native/tests/cuda_neural_beam.rs#L235-L289)
[First compiled validation run](https://github.com/TryDotAtwo/cnot-neural-synth-frontier6/actions/runs/44899927360)
