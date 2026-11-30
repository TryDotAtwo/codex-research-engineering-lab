# Validate a checkpoint in a native CNOT search consumer

## Bind the producer and consumer

- Pin the producer source and feature registry, training and search manifests,
  checkpoint hash, and consumer source/ABI. Keep the upstream loader, coverage
  checks, and model heads. Check the library, feature-plan geometry, and job
  fingerprints on all ranks before running a collective search. Source expected
  checkpoint and search-manifest hashes from the trusted producer or staging
  receipt. A hash discovered first on the test host checks consistency during
  that run. Tie the actual scorer's library, checkpoint, head and feature-plan
  fingerprints to each run's dispatch records and paired search result.
- Exercise the production handoff reader through the actual scorer restore using
  a fixture emitted by the pinned producer serializer. Verify receipt provenance
  against a trusted expected digest or artifact tuple, parse the verified manifest
  bytes, and compare the loaded scorer's metadata against the sealed selection.
  Pin producer and consumer builds separately. Report parser tests, CPU restore,
  and trained CUDA replay as distinct outcomes.
- When a campaign includes legacy and panel checkpoints, choose the native
  build and library for the manifest schema of each case. A shared C ABI
  version can expose distinct loaders. Exercise the library selected by the
  production launcher with one small restore fixture. Bind the result to
  the provider identity reported by the opened library.
- Keep checkpoint export and loading distinct from the search engine. Check
  the same-device, shape, dtype, stride, and lifetime contract at a borrowed
  tensor boundary. Preserve scores, action order, and precision across a port.
- In the MultiGPUBeamSearch integration, Qhat orders lower costs first,
  proposal orders higher logits first, and scalar V orders lower child scores
  first. Physical gates are directed in control-major off-diagonal order.
  Preserve the full-alphabet one-gate check before shortlisting and replay the
  returned construction word from identity to the original full matrix.

## Accept the complete path

- Check the Rust controller, checkpoint scorer, CUDA state-domain backend and
  NCCL transport as separate runtime choices. A strict acceptance test should
  verify the selected ABI and per-rank execution of the owned domain's relevant
  operations, such as expansion and full-matrix deduplication. Use a negative
  test with missing activation or an incompatible ABI. An isolated descriptor
  probe cannot establish which implementation ran the checkpoint search.

- Compare fixed one- and multi-step matrices with the same model, width,
  shortlist, and precision. Check score order, duplicate handling by full
  logical matrix, exact global winner count, history, and independent replay.
  Hash ownership does not imply matrix equality. If the verifier rescored
  children, compare the cutoff using those reference values and the agreed
  full-word tie rule. Sorting the reported scores independently checks
  selection given those scores. Use separated scores and exact ties in seeded
  fixtures. Report trained cutoffs that are ambiguous under the score tolerance.
- First verify that the installed package actually loads the checkpoint and
  exercises the intended scorer. Then compare the same run on one and two
  physical GPU ranks with the same input matrix, model, precision, head, width,
  and shortlist. Compare the global result and a saturated frontier against an
  independent oracle. Cross-check runtime work on each rank. Add uneven or empty
  local work and a rank-local error before payload or history broadcast. Keep
  route, hardware and test scope in the receipt.
- Bind the device in the launcher and read the observed UUID from the active
  CUDA context in the rank that uses it. The observer must leave the selected
  device unchanged. Compare the expected and observed UUIDs through the host
  control group before device exchange. Scope any captured observation to
  the run, process and device context. A wrong current ordinal and a changed
  context between calls must fail even if setting the expected ordinal would
  make the check pass.
- A symbol/import check or a Gloo control check establishes its own scope.
  Keep checkpoint execution, NCCL, and multi-node acceptance separate. A
  packet scorer or port that matches a bounded fixture establishes parity in
  that fixture. Claims about program length or speed require paired results.

Source references pinned when documenting this integration:

- [Checkpoint bridge and producer validation](https://github.com/TryDotAtwo/MultiGPUBeamSearch/blob/f986966dc11dedbae33d9494b611cf4dcf5f51de/integrations/cnot_scorer/README.md#L1-L48)
- [Distributed CNOT search semantics and acceptance](https://github.com/TryDotAtwo/MultiGPUBeamSearch/blob/f986966dc11dedbae33d9494b611cf4dcf5f51de/integrations/cayleypy_native/CNOT.md#L132-L169)
