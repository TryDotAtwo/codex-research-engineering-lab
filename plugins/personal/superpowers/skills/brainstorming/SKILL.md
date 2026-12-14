---
name: brainstorming
description: "Explore competing designs when the user requests options or the implementation depends on an unresolved product decision."
---

# Brainstorming

Reuse existing evidence for the requested result. If it suffices, run no new checks. Otherwise use the cheapest check that resolves the remaining question and stop once it does.

Inspect the supplied context first. If a design choice affects the result the user will receive, explain the trade-off and ask the one question that resolves it. When the request asks for implementation and a reversible assumption suffices, state the material assumption and implement. Write a spec when it is a deliverable or resolves a real dependency. Preserve explicitly requested design checkpoints.

When the user chooses the full upstream Superpowers workflow for this task, follow [the full procedure](full-workflow.md) and carry that choice into the downstream methods it invokes.
