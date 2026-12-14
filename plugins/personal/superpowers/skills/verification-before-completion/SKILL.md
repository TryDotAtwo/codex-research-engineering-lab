---
name: verification-before-completion
description: "Assess whether existing or new evidence supports a consequential completion, correctness or acceptance claim."
---

# Verification Before Completion

Reuse existing evidence for the requested result. If it suffices, run no new checks. Otherwise use the cheapest check that resolves the remaining question and stop once it does.

Match the claim to its target and criterion. Use an existing CI result or a trusted owner's report when the checked behavior and relevant inputs still match the claim. An unrelated commit leaves that evidence valid. Match an exact revision when the release or acceptance contract requires it. Identify a missing check, changed dependency, contradictory evidence or a newly integrated boundary and test that gap. Distinguish an agent's observation from your own run, and a proxy result from official acceptance. Report the actual unknown if the required evidence cannot be obtained.

When the user chooses the full upstream Superpowers workflow for this task, follow [the full procedure](full-workflow.md) and carry that choice into the downstream methods it invokes.
