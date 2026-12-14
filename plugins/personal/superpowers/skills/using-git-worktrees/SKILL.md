---
name: using-git-worktrees
description: "Isolate concurrent or conflicting Git changes in a worktree when they cannot safely share the current checkout."
---

# Using Git Worktrees

Reuse existing evidence for the requested result. If it suffices, run no new checks. Otherwise use the cheapest check that resolves the remaining question and stop once it does.

Check the current checkout, dirty state and ownership. Reuse the intended worktree when present. Create an isolated worktree for an actual conflict, explicit request or repository requirement. Follow the existing naming and location convention. Establish a baseline for the behavior that matters and distinguish unrelated existing failures. Preserve other owners' work.

When the user chooses the full upstream Superpowers workflow for this task, follow [the full procedure](full-workflow.md) and carry that choice into the downstream methods it invokes.
