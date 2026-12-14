---
name: reason-about-gpu-throughput
description: Use when interpreting GPU TFLOP/s, utilization, rooflines, theoretical peak, isolated-kernel speed, useful throughput, or end-to-end performance claims.
---

# Reason About GPU Throughput

Reuse existing evidence for the requested result. If it suffices, run no new checks. Otherwise use the cheapest check that resolves the remaining question and stop once it does.

Do not optimize a ratio before defining its numerator and denominator.

For adaptive tuning windows, stalled optimization campaigns or feasibility
claims, read `references/optimization-stop-rules.md` before another experiment.

## Name Every Metric

- **Instruction/native throughput:** operations executed by the chosen hardware instruction.
- **Dense-equivalent throughput:** logical dense FLOPs divided by measured time; label sparsity or quantization multipliers.
- **Kernel throughput:** useful operations inside one measured kernel interval.
- **Stage throughput:** work completed by one pipeline stage including its transport and synchronization.
- **End-to-end throughput:** accepted application work divided by wall time.

Never present one as another. Theoretical peak is a ceiling for a compatible instruction mix, not an application result.

## Measurement Order

1. Reuse the run's build/artifact identifier and device record. Match the workload, precision, warmup and relevant clock or power settings. Add a digest when the executable's identity is ambiguous or the transfer contract requires it.
2. Use the correctness result that covers the executed build and inputs. Measure the boundary in the claim first.
3. To explain a gap, time the adjacent stage or inspect the counter that separates the live explanations. A kernel timing, an instruction microbenchmark and an end-to-end run answer different questions.

## Common Traps

For incremental deduplication/merge, derive the cost over the complete layer:
R scans of H historical records cost O(R*H), and rewriting a prefix growing by
b records per batch writes b*R*(R+1)/2 records. Sequential access can still lose
to an indexed lookup because it does much more total work. Measure the relevant
batch/history ratio, duplicate rate, index load factor, and memory footprint;
do not declare either sorted merging or random-access hashing universally best.

For GEMM pipelines, list padded instruction work, useful application work,
intermediate accumulators, epilogue traffic, and library-adapter copies. Occupied
tensor cores do not establish an end-to-end gain. Label static byte-pass counts
as logical traffic until hardware counters establish cache/DRAM behavior.

Attribute stalls using a matched search interval and critical-path timeline.
Summed CUDA API durations across threads/ranks can overlap and are not a
percentage of BFS wall time. A timeout is censored, not a measured runtime.

- Losing the fastest eligible incumbent while reporting incremental wins on a
  much slower prototype. Keep both comparisons visible with matched scope.
- Dead-code-eliminated MMA or output stores in an uninstrumented timing build.
- Equating no global stores, cache-sized allocation or ptxas spill counts with
  measured DRAM traffic. See
  `references/output-liveness-and-fusion-economics.md`.

- Counting two operations per FMA while comparing with a source that counts one.
- Applying sparse or low-precision marketing multipliers to dense useful work.
- Counting padded tiles or rejected candidates as useful work.
- Treating a short-window maximum as sustained performance.
- Assuming more concurrency improves throughput after occupancy, cache, or memory traffic saturates.
- Assuming a faster microkernel improves the critical path.

State uncertainty. A peak estimate can prioritize experiments; only target-hardware evidence can validate them.
