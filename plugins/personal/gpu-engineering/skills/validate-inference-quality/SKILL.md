---
name: validate-inference-quality
description: Use when comparing inference paths for numerical accuracy, ranking stability, task quality, or deterministic GPU replay and bitwise equality.
---

# Validate Inference Quality

Reuse existing evidence for the requested result. If it suffices, run no new checks. Otherwise use the cheapest check that resolves the remaining question and stop once it does.

## Reference Ladder

- original FP32 weights/execution as oracle where available;
- accepted FP16 implementation as production baseline;
- candidate fused or low-precision implementation.

Use exact model inputs, preprocessing, activation, mask, residual, normalization, and head semantics.

## Cheap Diagnostics

Start with the metric the consumer depends on, such as finite values and error tolerance, the chosen class or the selected top-k set. Add layer diagnostics or ranking metrics when needed to locate a mismatch.

Do not require bitwise state identity across precisions when the application accepts ranking variation. Conversely, good cosine similarity does not prove useful task quality.

## Deterministic Replay

Choose and record the comparison contract: application tolerance, exact
numeric values, or bitwise equality. For a byte-exact array check, verify
both outputs' declared shape, dtype and byte order. Compare bytes in the same
logical order without a dtype cast or signed-zero normalization. Enforce the
declared finite-value or NaN policy separately. Exercise the comparison with
an otherwise identical array whose zero sign bit is flipped.

When reusing a CUDA execution slot, run the same input before and after a
different input. Pin the executable, input/state, device and run identities.
Save artifacts or independent byte digests for both executions. An archive's
single output or a worker's equality flag alone cannot establish repeatability.
Report same-device repeatability, cross-device comparison and CPU/GPU errors
separately.

## Downstream Admission

If a production pipeline consumes a required admission receipt, exercise its normal preparation entry point and bind that receipt to the actual input. For exploratory comparisons, cite the existing scoped run and record the comparison directly. Add a worker manifest or admission subsystem only when the actual caller needs one. Verify the needed verdicts
individually; a CPU fixture, an old numeric comparison or an unavailable
archive has its own scope. Keep unavailable and mismatched archive outcomes
distinct. Exercise the actual entry point with acceptable, missing,
mismatched and wrong-version receipts. Keep the verifier and its tests
versioned with the receipts that refer to their exact bytes.

For a checked stateful runtime, exercise the normal stepping entry point and
every exposed stepping alias with a deliberately wrong reference. Bind the
reference to its mode, configuration, start step and state before launching
mutations. Check the complete mismatch tuple and keep the failed step
unpublished. Reject unsupported step ranges before launching work. Independently
decode persisted split/restore arrays and compare with the uninterrupted run,
including pending queues and a boundary-crossing case. File hashes attest the
transported bytes. Semantic equality requires the decoded comparison.

## Task-Level Quality

Define the metric the model serves: solve/decision success, replay validity, solution length, score, or another domain outcome. Run paired inputs and seeds:

1. 10–100 cases at cheap settings to build quality-versus-cost curves;
2. larger settings for candidates on the Pareto frontier;
3. report failures and distribution shifts, not only averages.

Promote only when the candidate materially improves the measured critical path and stays within the user-approved task-level quality boundary.
