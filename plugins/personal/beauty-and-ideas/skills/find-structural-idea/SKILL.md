---
name: find-structural-idea
description: Find a structural idea for a proof, algorithm or scientific model. Use when several lemmas circle the same fact, a recurring loss survives improvements, an analogy needs a concrete meaning, or the user wants a common argument across cases.
---

# Find a structural idea

Reuse existing evidence for the requested result. If it suffices, run no new checks. Otherwise use the cheapest check that resolves the remaining question and stop once it does.

Compress the current argument until you can see where the unwanted term first enters or which fact several lemmas keep rediscovering. Keep the allowed moves, their costs and the scope of the claim visible. Ask whether the loss comes from the problem or from a restriction the method imposed on itself.

Choose a language from a clue in the problem. A radix might come from how many distinct continuations one move permits. A logarithm might come from balancing two costs. A winding count might measure crossings of a cut. Derive the suspected mechanism for one legal move and use it to explain a second fact or predict a new one. Ask what the representation forgets. When it is meant to prove a lower bound, try to construct a cheaper admissible object with the same observed features. Its cost caps any bound that uses those features alone. To go further, find a feature that distinguishes the two. An exact formula for crossings helps with total length only once the other moves are accounted for. A suggestion from another field supplies a question you can pursue on your own.

When two stages already share a cost, look for the next boundary across which the same saving might extend. Inspect what a paid move changes besides its immediate target. Before adding lower bounds for two tasks, try a legal path that interleaves them. A shortest path for the whole problem can take a detour in one task that pays for part of the other. Justify the sum by bounding what each move can pay toward both. What could the next stage inherit, and where would it still exist after the stage boundary? Try an input on which the proposed reuse breaks. Its failure may tell you what must be carried, when it must be repaired, or which operation can pay for both jobs. If expensive repairs are rare, account for their frequency over the whole construction.

When a count is too large, read the problem backwards from the endpoint. If a route never uses a particular operation or resource, what must still look like the starting state? An old estimate may record how many resources are required and discard *which ones*. Keep their identities. Select targets that require them, exclude routes missing them, and check that the equivalences used for counting preserve that distinction. Compare the remaining routes with those same targets. A single unreachable target can already settle a threshold question.

Pursue at least three distinct structural ideas in parallel while the hypothesis remains open. Derive a consequence of each for the original problem. Replace any idea that goes 20 minutes of active work without proving the hypothesis or substantially advancing it. A new notation earns more time only if it resolves a major difficulty in the argument. Show the first consequence, then recover the original scope by a construction, a reduction with its cost, or a witness with the required quantifier. Distinguish a shorter proof of a known fact, a stronger bound, and a sharp result for a restricted model. Look for a further conclusion that already follows from what you proved.

[How the CNOT discoveries grew out of earlier moves](references/cnot-case.md)
