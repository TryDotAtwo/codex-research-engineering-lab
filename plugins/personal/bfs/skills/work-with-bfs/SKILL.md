---
name: work-with-bfs
description: Use when reasoning mathematically about breadth-first search (BFS), exact distance layers, reachability, shortest paths and their counts, reverse balls, Cayley or Schreier graphs, graph quotients, exact rank encodings, affine orbit compression, or bit-parallel decompositions of a BFS layer.
---

# Mathematics of BFS

Reuse existing evidence for the requested result. If it suffices, run no new checks. Otherwise use the cheapest check that resolves the remaining question and stop once it does.

A mathematical reference: definitions, propositions with explicit hypotheses, proofs and counterexamples. The subject is the graph defined by those hypotheses.

Unless a section states otherwise, the graph is finite and directed, every edge has cost one, distances to unreachable vertices are infinity, and all sets and equalities are exact.

Read the references relevant to the mathematical question:

| Topic | Reference |
|---|---|
| Distance layers, reachability, walks, shortest paths and canonical words | [Definitions and layers](references/semantics.md) |
| Reverse distance, two balls, first intersection and weighted-distance recurrence | [Balls and distance bounds](references/variants.md) |
| Cayley/Schreier graphs, equivalent generators, cosets and quotient distances | [Group actions and quotients](references/cayley.md) |
| Exact ranks, binary swap distance, adjacent-swap frontiers and frontier storage bounds | [Permutation frontiers](references/permutation-frontiers.md) |
| Invariant affine coordinates, matrix and phase actions, exact word and tile permutations | [Coordinates and packed layers](references/coordinates-and-packed-layers.md) |
| Unions, distributed owner partitions, multiplicities and injectivity | [Set identities](references/identities.md) |
| Comparing reported layers with a conjecture, path bounds and distance certificates | [Distance certificates](references/certificates.md) |

Apply each proposition only under its stated hypotheses. The proofs are ordinary mathematical arguments, not machine-checked formal proofs.
