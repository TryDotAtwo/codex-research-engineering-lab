# Optimization decision gates

Before another experiment, maintain a ledger of the fastest eligible incumbent,
rejected variants, exact workload, output contract, and evidence needed to reopen
each rejected route. A recovered session is not new evidence for a rejected kernel.

## Comparable measurements

Freeze useful FLOPs, shape, input/output precision, observable outputs, concurrency,
warmup, compiler and binary. Aggregate throughput of two concurrent requests is
not single-request latency. Dividing elapsed time by request count is amortization.
An output-free or fixed-input ablation is not an application replacement.

Distinguish theoretical peak, achieved synthetic throughput and validated stage
throughput. An achieved synthetic rate is neither a universal ceiling nor a
physical lower bound on latency. Enlarged/padded/sparse physical FLOPs must not
inflate the useful numerator.

## Quantitative feasibility

For target speedup S, an infinitely accelerated fraction must be at least 1-1/S.
Use a matched critical-path profile to estimate that fraction; never subtract
unrelated microbenchmarks from whole-model timings. For concurrent stages use the
critical path, not a blind sum of overlapping durations.

Global addresses do not imply DRAM misses. Cache-sized allocation does not prove
L2 residency. Bytes/bandwidth estimates are conditional bounds, not measured
recoverable stalls. Fusion can lose more to spills, barriers, occupancy and
repeated short-reduction setup than it saves in transport.

## Qualify an adaptive tuning window

An equal initial prefix can validate parity and estimate startup cost while
missing the sustained operating regime. Publish the deepest common completed
work, accepted states (or useful records), and rank pressure for that window.
Use elapsed time from an identical substantial interval, including the
throughput-defining phase when it is within scope. Record observed operating
regimes by effective batch, queue occupancy, retries or spill, warmed
communication and the bottleneck rank. Requested parameters alone do not
establish the steady geometry. Keep startup, admission, probe and application
times separate. A censored probe contributes only its validated completed work.

Under a shared tuning deadline, allow for measured startup and enough useful work to compare a candidate with its reference. If the full set cannot fit, compare fewer candidates or reuse compatible warm workers when the target is warm execution. If no comparison finishes, keep the fallback and report that the relative speed is unknown.

For a ranked geometry change, use the same candidate work, live storage
constraints, artifact, topology and warmed transport. Vary queue width,
active lanes and retry recovery separately, or cross them in a small
factorial design. Interleave repeat order when run order or warming could
change the outcome. Confirm the winning early profile at a representative
heavy phase before generalizing; a non-destructive replay can isolate a
stage, and still needs end-to-end validation for a production speed claim.

## Stop or continue

Continue only with a named, measurable bottleneck and a falsifiable change large
enough to close the relevant gap. Predeclare a bounded experiment budget and an
improvement threshold; do not invent a universal percentage.

Report separately: (1) this candidate lost, (2) this engineering route has no
supported next change, (3) a physical impossibility was established. Neither (1)
nor (2) proves (3). User-desired throughput is a target, not evidence it is feasible.
Retain the fastest quality-validated implementation when a speculative route loses.
