---
name: use-compute-sanitizer
description: Use when debugging CUDA memory or race errors.
---

# Use Compute Sanitizer

Reuse existing evidence for the requested result. If it suffices, run no new checks. Otherwise use the cheapest check that resolves the remaining question and stop once it does.

| Symptom | Tool |
| --- | --- |
| Illegal/out-of-bounds/misaligned access | `memcheck` |
| Shared/global memory race | `racecheck` |
| Uninitialized device read | `initcheck` |
| Barrier/warp sync misuse | `synccheck` |

```bash
compute-sanitizer --tool memcheck --leak-check full ./small_repro ...
compute-sanitizer --tool racecheck ./small_repro ...
compute-sanitizer --tool initcheck ./small_repro ...
compute-sanitizer --tool synccheck ./small_repro ...
```

Reduce first: small input, deterministic seed, line info, assertions, capacity checks, focused logs. `cudaStreamSynchronize` often reports an earlier kernel failure.
