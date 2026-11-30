# Verifying a linked Windows build

## Run an ordinary diagnostic link

Reuse the project's ready command, tool environment and input record. Capture the actual exit and raw diagnostics. Compare the unresolved sets from complete comparable logs. Use archive traces for a concrete selection question and verify frozen inputs when the task requires exact restoration or reproduction.

## Freeze the build recipe

- Pick the actual target and the observable milestone. Record the source tree and generated inputs, compiler and linker identities, Windows SDK version and architecture, working directory, effective flags, response file, ordered inputs, and library search paths. Include explicit libraries and relevant default-library directives. Record reused objects and missing build rules. Use a fresh output directory and the same build entry point for each retry.
- Confirm the environment that launches the linker. Record toolchain initialization, the effective library paths, and where required SDK libraries resolve. Distinguish a process that never started, an input-open error such as LNK1181, a full unresolved-symbol report such as LNK1120, and a successful link with the expected fresh outputs. [Microsoft LNK1181 guidance](https://learn.microsoft.com/en-us/cpp/error-messages/tool-errors/linker-tools-error-lnk1181)

- For generated invocations, pass paths as arguments or through response files. Validate the final argument vector and the input paths before the run, especially generated shell jobs with Windows backslashes and spaces. Keep each compile and preprocess output identifiable in the build log or batch record. Use a separate step receipt when the restart or frozen-evidence contract needs one. After an interruption, keep completed steps whose commands, input hashes and output hashes still match. Verify a live process before waiting or retrying. A generated file, a stale state marker or a dependency report alone does not establish that the compiler succeeded.
- Compare the physical include paths, the active macro and pack state, and the preprocessed type across changed translation units. In MSVC, [source dependency JSON](https://learn.microsoft.com/en-us/cpp/build/reference/sourcedependencies?view=msvc-170) lists transitive headers and can still be produced for a failed compile. Verify compiler status and fresh object separately.

- Give recipe preparation, tool setup, tool start, terminal status and post-run artifact verification separate evidence. Check the exact executable used by the process and retain the raw diagnostic log. Launcher preconditions and status propagation must still operate when optional language assertions are disabled. A dry review, prepared output path, launch flag, or matching subset of environment fields cannot attest an actual process or final provider selection.


## Verify the archive and provider

1. Compare old and new member payloads by full archive path and hash, member offset and name, and payload hash. When a member changes, enumerate added and removed external definitions. Independently compare both COFF linker members with the eligible symbols and offsets, including required additions and removed entries. Verify ordering, valid offsets and indices, and retained archive precedence. Preserve deliberate alias, weak external, import-library, and COMDAT selection behavior. [PE/COFF archive format](https://learn.microsoft.com/en-us/windows/win32/debug/pe-format#archive-library-file-format) · [DUMPBIN /LINKERMEMBER](https://learn.microsoft.com/en-us/cpp/build/reference/linkermember?view=msvc-170)
2. Use a reference from a separate object to check a newly advertised symbol when practical. A symbol used only within the member may leave a missing index entry undetected. Detect competing providers across direct objects and archives together. Compare external symbol, section and relocations, applicable COMDAT rule, and ABI when more than one definition exists.
3. Observe the archive lookups and loads from the same invocation with `/VERBOSE:LIB` or suitable structured linker evidence. Match the selected symbol to the actual archive path, index entry, member offset, and payload hash. A textual requester label such as `output.obj` can refer to many inputs. Match the exact unresolved name to external references or relocations in the hash-identified objects, and keep ambiguous attribution explicit. [MSVC linker progress options](https://learn.microsoft.com/en-us/cpp/build/reference/verbose-print-progress-messages?view=msvc-170)

## Compare extraction order

Compare both the multiset and the ordered sequence of archive loads. Keep the exact symbol that triggered each load. One added direct object can change the order and trigger symbols even when the same member payloads load. If competing definitions were involved, compare the competing sections, relocations, and selection rules, then confirm the bound provider with map, symbols, or focused evidence from a comparable link where available. The archive trace alone records extraction and does not identify every final COMDAT choice. [PE/COFF section selection](https://learn.microsoft.com/en-us/windows/win32/debug/pe-format#comdat-sections-object-only)

The [archive comparison helper](../scripts/msvc_archive_selection.py) compares two already qualified receipts from the same scope.

    python scripts/msvc_archive_selection.py baseline-selection.json candidate-selection.json

Each receipt is a JSON object with a `loads` array in observed order. Every record needs `archive` (absolute Windows path), `archive_sha256`, `member_offset` (integer), `member_name`, `payload_sha256` and `found_symbol` (the literal trigger). Include the original one-based log `line` when available. Compare paths as recorded. Qualify the records against their logs and archive bytes first.

Review changed members, the first differing trace record and changes in trigger names or counts. An insertion or removal can shift later positions, so the position count measures differences at corresponding positions. Use actual competing providers to decide which order changes need follow-up.

For a rebuilt archive, first match its role in each ordered linker input list. Then pass the exact paths recorded in the receipts. Repeat the option for additional archive pairs.

    python scripts/msvc_archive_selection.py baseline-selection.json candidate-selection.json --compare-rebuilt-archive "C:\baseline\main.lib" "C:\candidate\main.lib"

The physical comparison stays intact. The additional `rebuilt_archive_comparison` looks at the ordered subsequence of the mapped archives. It compares member name and payload hash, counts repeated loads, and reports the first difference with the original receipt records. It also compares the ordered member names and exact triggers separately so a changed payload can be distinguished from a change in lookup behavior. This view excludes archive hash and header offset from matching and excludes loads from unmapped archives. Archive indices, relative order against omitted archives, and final symbol binding still need separate evidence.


## Integrate the connected component

- Build a dependency list from the actual caller to the requested outcome. Label missing definitions, missing index entries, ambiguous providers, and unresolved runtime contracts with different evidence and next checks. Use exact symbols and caller locations to compare runs. Added providers may expose real new dependencies, so prioritize the earliest reachable blocker.
- If a shared class, inline function, or ABI changes, identify all consumers and rebuild the affected closure with the effective headers and compiler flags. Verify preprocessed declarations and layout where relevant. Check repeated COMDAT definitions with comparable compiler options and observe the final selection. Link success alone cannot establish a consistent C++ definition across translation units.
- Keep component tests tied to their compiled inputs and record each substituted SDK, callback, or memory owner. Use a success case and a failure case that can reject an incorrect implementation. Before reporting a runnable build, verify the actual linker exit, expected fresh executable, entry point and dependency shape. Treat a real launch, interactive behavior, and cleanup as observations from the selected executable and environment.


## Preserve frozen build evidence

- Build an index of the frozen manifests and their referenced files before classifying intermediates. Explicit path and content hash references can protect files in external build trees, even when their names look temporary. Keep the manifest, bytes, and reconstruction dependencies required by the project. Use a verified reconstruction route only where the retention contract permits substitution.
- The [frozen manifest query](../scripts/frozen_manifest_refs.py) lists exact and descendant overlaps for explicit path/SHA-256 records nested in the supplied JSON documents. Pass absolute Windows target paths and repeat `--target` for a batch. It reads the manifests and writes its report to standard output.

    python scripts/frozen_manifest_refs.py freeze.json another-freeze.json --target "D:\builds\candidate" --target "D:\builds\old.obj"

- Exit 1 means an overlap was found. Exit 0 means no lexical overlap within the supplied manifests and supported records. Exit 2 means the input could not be qualified. A `json_pointer` locates each record, and null identifies the manifest file itself. The query does not follow referenced manifests, attest referenced bytes, infer implicit tree protection, or resolve hardlinks and reparse points. Confirm complete manifest coverage and native file identities separately before acting on cleanup candidates.
- When recovering a pinned file, record the expected identity and compare the complete hash after recovery and any lossless compression. Preserve missing rows and mismatches. Use physical file identity and allocated bytes for disk-space accounting when links, sparse files or compression are involved.

