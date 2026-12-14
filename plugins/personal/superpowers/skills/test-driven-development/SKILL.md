---
name: test-driven-development
description: "Use test-driven development when requested or when a failing example clarifies a changing behavior contract."
---

# Test Driven Development

Reuse existing evidence for the requested result. If it suffices, run no new checks. Otherwise use the cheapest check that resolves the remaining question and stop once it does.

Use an existing failing check if it captures the intended behavior. Otherwise add the smallest failing example that exposes the regression, implement the change and run it again. Expand coverage to affected callers when warranted. An established project test policy or a request for strict TDD determines the required checks.

When the user chooses the full upstream Superpowers workflow for this task, follow [the full procedure](full-workflow.md) and carry that choice into the downstream methods it invokes.
