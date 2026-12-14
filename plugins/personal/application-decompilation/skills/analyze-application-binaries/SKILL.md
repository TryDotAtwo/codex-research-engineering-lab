---
name: analyze-application-binaries
description: Decompile and analyze authorized application binaries for maintenance, migration, and compatibility. Use when checking function boundaries, reconstructing native or managed interfaces, comparing a rebuild with a reference binary, diagnosing linker failures, or validating recovered behavior.
---

# Analyze application binaries

Reuse existing evidence for the requested result. If it suffices, run no new checks. Otherwise use the cheapest check that resolves the remaining question and stop once it does.

Start with the requested outcome and one connected part of the application. Pick an entry point, the state it must reach, and the evidence that will show it reached that state. Useful boundaries include initialization through the first usable window and opening a resource through its final release.

## Establish the reference

- Pin the input by hash. Record its format, architecture, build identity, loader and addressing convention. Make sure all disassembly, pseudocode, symbols, and traces refer to that input.
- Use the [decompilation workflow](references/decompilation-workflow.md) to choose a tool, check function boundaries and actual control flow, recover types and calling conventions, and corroborate the result. Start at verified entries and imports. Treat inferred prototypes and indirect targets as hypotheses until the instructions and their callers support them.
- Record the contract at the boundary. Include inputs, outputs and error reporting, memory and resource effects, ownership, callback lifetime, and the paths exercised by normal and failing calls. Put architecture-specific details in an adapter when integrating the component into maintainable code.

## Verify build composition

- Trace each source provider through its compile rule, object, and the actual selected link input or archive member. Check ABI, duplicate definitions, default libraries, and required dependencies. Build the declared target in a fresh output directory when claiming a reproducible rebuild.
- Compare equivalent target configurations. When link roots change, tie added and resolved dependencies to their actual callers and providers. Prioritize the earliest reachable gap on the requested path. For Windows, follow [linked build verification](references/windows-linked-build.md) for reproducible inputs, archive indexes, and selected providers.

- Before pruning outputs, use [frozen build evidence](references/windows-linked-build.md#preserve-frozen-build-evidence) to find manifest references beyond the build tree and qualify what must be retained.

## Verify behavior at the requested boundary

- Batch related changes around the chosen outcome. Use small checks that exercise the affected contract, including failure and teardown paths. Run an integrated scenario when the whole component meets its prerequisites and the artifact covers the requested path. Honor the requested test cadence and session constraints.
- Use [native Windows evidence](references/windows-native.md) for output parameters, resource ownership, failure tests, and MSVC unresolved-symbol logs. Pin each result to the artifact and environment. State the strongest established result explicitly, such as matching instructions and relocations for a function, a full link, component behavior, or an integrated user scenario. A fixture or alternate entry point covers only the path exercised. Preserve inputs, expected observations, actual effects, and the first divergence.
- When a harness substitutes dependencies or uses a negative control, follow [runtime evidence](references/runtime-evidence.md) for reachability, expected failure, and native error preservation.
- For UI tests, drive input after the relevant state is observed and use timeouts as deadlines. If the desktop mode must stay unchanged, check that the real graphics path enforces the allowed mode during creation, reset, and fallback before launching on that desktop. Record the mode before, during, and after the scenario.
- Report the exact boundary reached and the first remaining gap. For maintenance updates on the same pinned build, cite the existing build record and the new LINK or scenario result. Put the input identities and command in the build record once. A distinct build or a recovery claim must identify its own artifacts.
