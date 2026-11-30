# Evidence from component runs and negative controls

## Record what the executable exercises

- Pin the executable, source and object identities, effective environment, entry point, and arguments. List the real providers and each substituted constructor, callback, SDK method, or memory owner. For a source projection, keep the exact substitutions or removals and check that the tested bodies are unchanged. Tie each conclusion to the providers and paths that actually executed.
- Give each dependency excluded from the scenario a distinct fail-fast test marker. If it executes, stop the affected scenario and record the exact marker and call count. Verify the caller and selected provider. When practical, replace the reached test seam with the selected implementation and its required context, leaving other seams explicit. Use a narrow diagnostic run when it can distinguish the first unexpected call from later failures.

## Match the intended outcome

- Define the expected stage, event or result, side effects, and terminal status for each case before running it. A compile-failure control should match the diagnostic at the intended source location. A runtime control should reach the target operation and exhibit the intended failure. Record wrong exit codes, unrelated failures, and missing markers as separate, inconclusive results. Preserve successful controls with their own evidence.
- Capture structured events and diagnostics in separate streams when they use independent buffering. Keep the raw outputs and the channel identity. If old combined output needs normalization, document the exact transformation and compare the result with an independent expectation. Unexplained corruption makes the affected observations unusable.
- On Windows, verify that the process handle signaled before interpreting its final status. Preserve its original numeric value and the unsigned 32-bit representation. A resulting status can come from application exit, external termination, or an unhandled exception. For a user-mode fast fail, use the first exception parameter and the first available stack or phase to identify the cause. With no such evidence, report the failure stage as unknown. [Process exit status](https://learn.microsoft.com/en-us/windows/win32/api/processthreadsapi/nf-processthreadsapi-getexitcodeprocess) · [Microsoft fast-fail reference](https://learn.microsoft.com/en-us/cpp/intrinsics/fastfail?view=msvc-170)

## Check error preservation around new work

- Capture native status and meaningful thread-local error at the documented boundary. Additional allocation, locks, logging, cleanup, or constructor unwinding can change what the caller observes. Check successful and failing paths with a known initial error value. Exercise the affected allocation and destruction phases, and verify the primary failure and cleanup outcome independently. [GetLastError](https://learn.microsoft.com/en-us/windows/win32/api/errhandlingapi/nf-errhandlingapi-getlasterror)
