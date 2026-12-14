---
name: validate-beam-search-results
description: Use when validating GPU beam-search correctness, first-solution versus collect-all behavior, reflection, BFS-touch solutions, multi-rank output, replay validity, or solution-length quality.
---

# Validate Beam Search Results

Reuse existing evidence for the requested result. If it suffices, run no new checks. Otherwise use the cheapest check that resolves the remaining question and stop once it does.

Use the affected case for a development change and the full set of relevant
layers for a release or joint acceptance claim. Reuse upstream results on the
same pinned inputs and executable for unaffected checks. Repeat the dependent
checks after a change to geometry, semantics, build or device path.

## Validation layers

1. **Structural** — check expected hardware, requested and effective ranks, beam width and capacities. Check for fatal errors, OOM and overflow.
2. **Depth flow:** frontier sizes, per-stage jobs, thresholds, rank exchange, and exact final depth row are coherent.
3. **Semantic:** every reported move sequence replays from initial to target under the puzzle rules.
4. **Mode:** first-solution stops according to contract; collect-all preserves every available solution up to the explicit capacity without silent truncation.
5. **Quality** — compare paired states with the reference at the same declared search budget. Include every matched case in solve rate. Compare verified lengths on jointly solved cases.

Reflection/orientation and BFS-touch must be recorded with the final orientation and touch radius. Validate transformed solutions in the original puzzle frame.

Report logical expansions or scorer evaluations and physical scorer slots
separately. Fixed-shape padding can cost work after the logical terminal layer.
Check actual stopping behavior and record the stopping reason in timing reports.

When loss improves but solves stall, compare the scorers on the same recorded candidate stream with the original order and deduplication. On layers where pruning occurs, check whether a best reference child survives the actual cutoff. Use each scorer's own search at the agreed budget to establish solve rate and replay-valid solution quality.

For a failing real search, include an exact underfilled layer with known legal
children and no intended pruning. Verify that each valid unique child reaches
its owning shard and final frontier. A full final beam at later depths can
hide earlier loss. Record an exhausted search or depth limit with zero
solutions separately from a returned path that fails replay.

For published history, check three coordinates independently. The source rank
and its local parent index identify the previous state. The hash owner is
set during routing. The final destination rank and index come from
redistribution. Recompute the owner from Hash128 when the fixture includes
the hash contract. Replay each parent and move into its actual published
slot. Include a case where hash owner and publication rank differ.

Replay tests membership of each published state in its reachable set.
For an underfilled layer with no intentional loss, independently generate
and deduplicate every eligible child of the previous frontier and compare
sets for equality. A saturated layer requires the real ordered selection
oracle, including cross-source ties and duplicate provenance.

Report selected-state overlap separately from selected winning
provenance and ordered publication agreement. Equal-key duplicates
can preserve a state while changing its source, parent or move. Apply
source-ring dedup, owner-shard A/B dedup and the reference traversal of
the cutoff ties before reporting downstream parity. A flat-ID tie
rule is useful as a separately labeled diagnostic.

A robust cutoff certifies beam membership. Certify reference order inside the
beam separately, using disjoint score intervals for each comparison or a proven
exact tie with the deterministic tie-break. Verify exact ordering for the
scores actually submitted to selection. Include a fixture whose retained scores
can invert within tolerance and a boundary tie with a nearby ambiguous outsider.

## Comparative quality gates

Freeze the acceptance cohort, state orientation, legal cost and threshold
before tuning. Use dev to choose settings and the held-out panel to evaluate
the locked configuration. Record each scorer and backend. Compare quality at
matched logical search budgets and compare systems at fixed wall time in a
separate experiment.

Bind each stable case ID to its panel index and input state. The cohort
declaration has a fixed order. Result rows can arrive in any order if the
reader pairs by validated identity. Reject missing or duplicate IDs, mismatched
inputs and an altered cohort declaration. Independently replay each accepted
solution in the original state convention and verify the physical move cost.

Report lost baseline solves and paired physical-cost deltas. Keep every fixed
case in the solve-rate denominator. Declare separate criteria for shorter
words at preserved coverage and greater coverage with bounded cost on common
solves. Include the all-solved baseline and an unchanged solve rate with shorter
words in acceptance tests. A tie is parity. An all-unsolved or otherwise
insufficient baseline makes the paired length comparison inconclusive.

## Verify the effective depth and expansion budget

Trace a saturated beam before choosing a quality cohort. Some schedulers admit
or reject a whole live frontier against the remaining expansion budget. With
beam width `B`, a full second layer needs `1 + B` parent expansions. A larger
nominal depth limit still leaves that layer unreachable when the expansion cap
is smaller. Record reached depth, per-layer expansions, retained states, the
terminal reason, and physical scorer slots when calibrating on dev.

Distinguish recognizing a terminal state already reached from finding a one-move
completion. A search may charge each visited parent before testing for an exact
one-move completion. Confirm whether that completion adds one move to the word
and whether it bypasses scorer shortlisting. Pin the terminal policy with the
comparator geometry. For a policy that charges every parent before a one-move
test, `1 + (D - 1) * B` covers `D` opportunities from a single root with width
`B`. An alternative ordering changes the counted work and can change results at
the cap.

Test identity, exact depth, completion outside the shortlist, and both sides of
the expansion cutoff against an independent reference. Compare status, replayed
word and counters on the existing pinned inputs before changing a compatibility
path. Version deliberate semantic changes. Require a useful comparator and
matched search budgets on dev before a full paid run.

## Acceptance Across Execution Paths

- Run public entry points through the installed wheel from outside the checkout with source imports disabled. Verify the native extension, worker, and dispatch branch used. An import, version query, protocol probe, or successful compilation covers that operation only.
- Exercise at least one real public search call and repeat it with the same session. When supported, cover a verified prepared/external runner and an automatic beam-width request such as `"max"`. Test the real compiled extension at the serialization boundary, even when the worker is a CPU fixture. A stubbed extension cannot catch host/Rust wire-type mismatches.
- Compare matched inputs, scorer weights, precision, search mode, rank layout, and logical width. Include exact or odd beam sizes, equal scores, duplicates in separate buffers or ranks, empty and partial batches, history reconstruction, and the first step after reused setup. Use independent replay and check the exact global cutoff after deduplication.
- Record source/CPU, real Gloo ranks, installed-wheel execution, physical GPU/NCCL, and multi-node execution as separate evidence. A workflow can succeed after skipping device work. Inspect the GPU step and per-rank receipts and record the tested commit, backend and device topology. Label skipped and untested modes explicitly.

When the state format supports several words per row, exercise a boundary
case through its normal writer, snapshot reader and search entry. Derive the
packed length from the row count and words per row, and check lane bounds at
decoding. A direct replay-helper test covers only the last part of that path.

For distributed search, bind the ordered generators and their move IDs at
graph load. Bind the effective start and target after overrides, when ranks
receive the request. In a reused session this can happen after startup. Exercise
equal-shaped jobs that differ in move order or start, and a matching request
that should succeed. Reuse existing agreement on immutable graph data.

Within one CI run, results can reference a single immutable panel artifact.
Bind its identity at ingestion. The training result, search manifest, receipt
and locked comparison may reference the same validated panel and parsed data.
Check the binding again when crossing a repository or artifact boundary, or
when a stage supplies different panel content. Continue to check distinct
run, source, case, topology, result and ordered survivor identities as required.

For externally trained scorers, run the installed verifier with the producer's
receipt through the same entry point that the device job will use. Resolve
and validate it before constructing the scorer, and check through the real
input callback that it passes the sealed cases in manifest order. Verify the
producer source and ABI, checkpoint and dataset identities, each case's
packed state and width, and the actual search geometry and terminal policy.
Reject a budget the runtime cannot honor. If an expansion cap is redundant,
prove that bound for the precise preset and test the transition where it
becomes active. Keep a direct-manifest smoke fixture separate from the
producer-panel acceptance. Test an omitted or mismatched receipt through the
public entry point as well as testing the parser itself.

When multiple ranks on one host use a verified immutable panel, give them
the same resolved descriptor. Allow a small descriptor check at process
load. Repeated parsing and hashing of the full input is unnecessary in
this scope. Keep a flag-only check and execution on the same argument
normalization path so that they exercise the same launch contract.

Reuse a built wheel for independent installed checks where their inputs
match. If the panel endpoint passes and a later backend-policy check fails,
retain both outcomes and rerun the affected behavior on the fixed artifact.
Keep a cheap installed capability check for newly exposed interfaces. A
previous failed build is diagnostic evidence. Avoid using cached failure as a
verdict on a new CI run. Cache build inputs or reusable artifacts instead.

For a physical acceptance fixture, require a saturated layer with
`eligible_distinct > requested_width` and the exact global cutoff after deduplication.
Use actual per-rank device, worker and work records. For multiple devices,
require the expected distinct ranks and work on the tested layer. Replay with
an independent implementation of the moves. A solved fixture with a beam
large enough to hold its whole frontier covers the search path and reuse only.

Verify the observed controller, scorer, device backend and transport separately.
Require route markers from the actual search on each rank for any claimed
implementation. Treat an isolated primitive probe, an environment flag and a
worker count as evidence of their respective scope. Keep any compatibility
route visible in reports and add a missing-capability case for strict acceptance.

Use the existing public search assertion or worker result when it settles acceptance. For a verdict spanning independent runs, associate each required case with its actual backend, participating ranks and observed output once. Reuse that association when assembling the report. If the validator or its input contract changes, exercise the affected case with a producer-shaped result. A successful CNOT run covers only its own search path.

Use cheap 10–100-state small-beam cohorts for regression curves, then a few large-beam/deep confirmations. Preserve all configs, seeds, puzzle IDs, logs, and artifacts needed to reproduce the comparison.
