# Exact ranks and permutation frontiers

## Domain, state identity, and storage rank

An exact storage rank is an injection on a declared domain that contains the
start and is closed under the generators. The size of that domain may exceed
the reachable orbit. For a dense bitmap, pay one bit per domain slot, rounded
per owner and per bitmap plane. Frontier payloads and communication scratch
are separate.

For positional permutation generators, connect each position to its image
under every generator. Each connected component preserves its own multiset
from the start. Rank the subwords within each component and combine their
ranks with checked mixed-radix arithmetic. This gives a smaller closed
product domain whenever the generators have multiple position components.
The actions on different components can be coupled. Closure and injectivity
justify the storage rank without any assumption that every point in the
product is reachable. See [Group actions and quotients](cayley.md) for the
component multiset formula and its hypotheses.

Build a deterministic descriptor with ordered positions, ordered local
symbols, multiplicities, and radices. Check each intermediate product
against the supported integer width. Verify rank/unrank, closure, the
largest index, and conversion between storage indices and public states.
Use a visited-state reference keyed by the original states on tractable cases.

## Child rank for an adjacent swap of distinct entries

Use zero-based positions and the lexicographic Lehmer digit
c_i = #{j > i : p_j < p_i}, with weight w_i = (n-1-i)!.
For an adjacent swap at i and i+1, let x = p_i and y = p_{i+1}.
All digits outside those positions are unchanged. The new digits are

- c'_i = c_{i+1} + [x < y]
- c'_{i+1} = c_i - [y < x]

Indeed the suffix after i+1 is identical and only the ordering of x and y
changes. Compute the parent digits once and replace the two weighted terms
using checked arithmetic. For i=0, i=n-2, every parent and every adjacent
swap in a small S_n, compare against a fresh independent rank. A general
positional generator or a multiset rank requires its own update proof.

## Exact distance for binary edge swaps

Suppose each unit-cost move swaps the endpoints of one edge in an undirected
position graph. Two binary states are mutually reachable exactly when each
connected component has the same number of ones in both states. Within each
component match surplus ones to missing ones at minimum total graph distance.
The sum is the exact distance.

Each swap moves at most one token by one edge, so every legal sequence
costs at least the minimum transport cost. For the converse, orient shortest paths of an
optimal matching as an integral flow. A positive-flow path from a surplus
to a deficit starts occupied and ends empty. Swap across any occupied-to-empty
edge of that path and subtract its unit of flow. The remaining flow has the
right balance for the new state. Repeat to obtain a shortest word in the
original swaps. The unit-cost assumption matters. If one move swaps two
disjoint edges at once, it can move two ones for the price of one.

## Canonical parents for the full adjacent-transposition graph

In the graph on distinct permutations with all adjacent swaps, relabel the
symbols in the order of the start. Relabeling commutes with positional swaps,
and the distance from the now-increasing start equals the inversion count.
A child's leftmost descent determines a unique parent of distance one less:
swap that descending pair. To enumerate children, consider increasing
adjacent pairs in a parent and emit a child exactly if the swapped pair is
the child's leftmost descent. This emits each non-root vertex once and
preserves exact BFS layers. It selects one shortest path per vertex; the
number of shortest paths and edges of the original graph require separate
computation.

Match the generator set and distinct-symbol preconditions before dispatch.
Cross-check complete state sets on small graphs and compare layer sizes
against the coefficients of product_{i=1..n}(1 + q + ... + q^(i-1)).
Layer counts alone can miss substitutions between states.

## Lower bounds for simultaneous frontier storage

Let F_d be the exact distance layer and F_{d,j} its intersection with owner j.
Fix the meaning of a resident row and the set A(d) of distinct layers whose full
payloads coexist at the same phase. For a representation with w bytes per
resident row, the payload lower bound at rank j at that phase is
w * sum_{i in A(d)} |F_{i,j}|. With a dense one-bit visited plane on local
domain D_j stored in 64-bit words, add 8 * ceil(|D_j|/64) for that plane.
For a fixed-size index record, add its cost for exactly the indexed live
rows. Take the maximum over phases for each rank. For equal rank budgets,
also examine the maximum over ranks. A global layer count divided by the
rank count provides an average, while placement determines feasibility.

For two simultaneously resident frontier banks use the maximum adjacent
sum, and for three use the maximum sum over three consecutive layers.
These are conditional lower bounds for that layout. If a schedule streams,
retires, or aliases banks before that coexistence, derive its actual live
sets. Include fragmentation, reserved segment capacity, directory growth
and communication/sort scratch separately when projecting allocations.
Measure actual GPU memory before claiming the graph fits.

For full S_n with adjacent swaps and distinct symbols, compute all layer
sizes by integer convolution of the factors 1 + q + ... + q^(i-1).
Check that the coefficients sum to n! and read both the peak and the
relevant consecutive-layer sum. For other generator sets, the domain size
can still be exact while these layer sizes are inapplicable. Treat a compact
representation as a capacity change only for buffers that store it
throughout their measured lifetime. A packed exchange record alone does
not reduce the storage occupied by an unpacked frontier.
