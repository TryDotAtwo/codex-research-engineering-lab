# Set identities, multiplicities and equality

All families and sets here are finite.

## Decomposition of a layer

Let A_1,...,A_m be subsets of V and B subset V. Distributivity gives

(union_i A_i) minus B = union_i (A_i minus B).

If P_1,...,P_n partition V, then

(union_i A_i) minus B
= disjoint union_j ((union_i A_i) intersect P_j minus B).

Proof. Membership on either side means membership in some A_i and not in B. Every such vertex belongs to exactly one P_j. This proves both equality and disjointness.

Since Succ(union_i F_i)=union_i Succ(F_i), any decomposition F=union_i F_i gives

Succ(F) minus B = union_i (Succ(F_i) minus B).

The union on the right need not be disjoint. In the diamond s->a,s->b,a->t,b->t, the successor sets of {a} and {b} both contain t.

## Occurrences versus distinct elements

A finite multiset is a multiplicity function mu:V->nonnegative integers. Let

C=sum_v mu(v), and U={v:mu(v)>0}.

For any B subset V,

C=(C-|U|)+|U intersect B|+|U minus B|.

Proof. U is the disjoint union of U intersect B and U minus B. Add C-|U| to this cardinality identity. Also C-|U|=sum_{v in U}(mu(v)-1).

The term |U intersect B| counts distinct elements, not occurrences. Replacing it by sum_{v in U intersect B}mu(v) increases the right side by sum_{v in U intersect B}(mu(v)-1).

Union and minimum are idempotent: X union X=X, and min(a,a)=a. Addition of nonnegative integer multiplicities is not idempotent for a>0: a+a differs from a. Thus the support of a multiset determines existence but not multiplicity.

## Injectivity and images of sets

For a map f:V->K, the following are equivalent:

1. f is injective.
2. For all subsets X,Y of V, f(X)=f(Y) implies X=Y.

Proof. If f is injective, every image element identifies one original element. Conversely, if f(u)=f(v), then the images of {u} and {v} coincide, so condition 2 implies u=v.

The tuple (cardinality, sum, bitwise xor) is not injective on finite sets of nonnegative integers: {0,3} and {1,2} both have cardinality 2, sum 3 and xor 3.

The exact indexed BFS layers determine the distance function by delta(v)=d for v in F_d and infinity for vertices in no layer. Conversely, the distance function determines each F_d. Layer cardinalities alone do not: the graphs with sole edges s->a and s->b have the same layer cardinalities but different distance functions on the common vertex set {s,a,b}.

## Distributed publication of a layer

Let `F_d` be the exact frontier and `V_d` the set of states already
visited at depths at most `d`. Choose a single owner for each exact state.
The owner map induces disjoint sets `P_j`. At the layer boundary, owner `j`
publishes `(Succ(F_d) intersect P_j) minus (V_d intersect P_j)`.
This is a set difference. Its disjoint union over owners is exactly the next
frontier by the partition identity above. The argument needs complete delivery
and exactly one publication per retained state, including retries and spill.

A canonical encoding identifies a state. A routing hash can choose an owner for
that encoding, including when different states collide. For equality use the
canonical encoding, or an index proved injective on the closed storage domain.
Equality of ordinary hash values is insufficient. Change an active owner map
only when the affected visited/frontier state and outstanding work move across
the same synchronized boundary.

Use this bounded oracle when qualifying changes to distributed frontier membership, ownership or retry behavior. Reuse a passing result for the same tested implementation and fixture in progress reports.

For a bounded oracle, enumerate the graph independently and compare the
multiplicity of each canonical state in the combined outputs of all ranks at
every completed depth. Each expected state has multiplicity one. Include distinct
states with the same full hash at one owner, a different live owner or shard in
the same run, and a repeat of an already accepted state after retry. Under a
resource cutoff, check the exact completed prefix and the first unpublished
depth when the fixture determines it. Samples, counts and checksums can record
large-run evidence, but only full multiplicity comparison checks this oracle.
