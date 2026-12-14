---
name: systematic-debugging
description: "Diagnose an unexplained failure, performance regression or intermittent result by testing competing causes."
---

# Systematic Debugging

Reuse existing evidence for the requested result. If it suffices, run no new checks. Otherwise use the cheapest check that resolves the remaining question and stop once it does.

Start with the observed symptom, failing command, relevant trace or prior reproduction. Select the smallest observation that distinguishes the leading causes. If the cause and fix are already apparent, make the focused change and exercise the original path. For intermittent or coupled failures, instrument the boundary and keep the reproduction conditions with the result.

When the user chooses the full upstream Superpowers workflow for this task, follow [the full procedure](full-workflow.md) and carry that choice into the downstream methods it invokes.
