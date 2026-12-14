# Coordinates and packed layers

## Preserve the graph

Let a label g specify a deterministic unit step T_g. Require an encoding E with a left inverse D on every reachable vertex, and a compiled step U_g with U_g(E(x)) = E(T_g(x)). Induction on words then preserves every labeled walk. Injectivity preserves equality, so first discovery and every distance layer agree. A placement hash alone cannot serve as E. For partial actions also preserve exactly where each label is enabled.

A set-valued traversal can union repeated destinations and discard self-loops. Enumeration of labeled words needs their multiplicity, original labels and lengths, including self-loops. Treat discovery, shortest witnesses and all words as distinct output contracts.

## Smallest affine hull for a fixed representation

Suppose all steps are x ↦ L_g x + t_g over the same prime field and o is the start. Initialize W with the span of d_g = T_g(o) − o. Insert only independent residuals by field elimination. Queue a copy of each inserted vector v and insert L_g v for every g until the queue is empty. Applying (L_g − I)v works too because v already belongs to W. An unfinished closure cannot restrict the search domain.

For the forward orbit R let V = span{y − o | y in R}. Every d_g belongs to V and L_g(y − o) = T_g(y) − T_g(o) belongs to V. Hence W ⊆ V. Conversely o + W contains o and is invariant under every T_g. Induction gives R ⊆ o + W, proving W = V. This is minimal within this affine model.

With basis columns B for W and left inverse P, use z = P(x − o), x = o + Bz and z' = M_g z + c_g. Check PB = I, BM_g = L_g B and Bc_g = d_g. Evaluate all labels, including those with d_g = 0. For a target outside the search, check the decoding round trip before accepting its code. Membership in the hull alone does not establish reachability.

For dimension r the hull has p^r positions. A cyclic shift of 100 over the binary field visits three points in a plane of four. Pure translations spanning W reach all p^r points because repeated addition realizes every field coefficient. A general affine step need not do so. Check ID and byte arithmetic before dense allocation. A multiword exact key can remain valid when a scalar rank overflows.

For a finite local action suspected to be affine, use f(0) and f(e_i) − f(0) as candidates. Prove the identity symbolically or on the complete local domain. Early layers alone cannot certify it. Coupled phases of prime period p can use this construction when every label acts on the certified phase set. For odd p, (a,b,c) ↦ (a+1,b+1,c+1) and (a,b,c) ↦ (a,−b,−c) from zero reach exactly b=c. Conjugation supplies the second translation (1,−1,−1). The reflection fixes the start yet is essential.

## Matrix actions

For X ↦ G X, independent columns Y₀ of X₀ give X₀ = Y₀ C and every successor satisfies X = Y C, Y' = G Y. The original columns recover Y. With invertible X₀ one may instead start at identity via Y = X X₀⁻¹. Prove the orientation and arithmetic of the actual action. Signed integer wrap before reduction preserves parity, but for odd primes require a proof such as a bound excluding overflow. Composite moduli require their own ring argument.

For simultaneous upper triangular actions from identity, store the upper triangle. With unit diagonal store the strict upper triangle. A common unitriangular basis can be found from V₀ = 0 and Vᵢ₊₁ = {v | (G − I)v ∈ Vᵢ for every G}. If this reaches the entire space, extend bases along the flag and check the conjugated matrices. For G = I + a Eᵢⱼ with i < j, add a times row j to row i. In UT(3,2) write (x₁₂,x₂₃,x₁₃) = (a,b,c). The two adjacent generators act by (a+1,b,c+b) and (a,b+1,c). Constant XOR deltas would miss the third coordinate.

## Exact packing of a layer

For reachability let F be the current layer and S all vertices reached through it. Compute F' = (union of T_g(F)) minus S. Every producer reads the same F. Finalize only after every contribution is accounted for. A mailbox that keeps only the last unsummed contribution can lose vertices.

For XOR moves represent the rank by (owner, tile, lane, bit). Two moves use the same source tile for each destination tile exactly when their XOR difference lies in the span of the lane and bit coordinates. This follows by projection to (owner, tile). For a general inverse affine step, a whole output tile reads one input tile if its upper rows vanish on the low-coordinate subspace. One input word per output word additionally requires the corresponding word condition. Check these statements in the selected basis.

Let P_h permute a bit plane by XOR with h. If the required moves form the entire affine class a + span(h₁,…,hₖ), start with Y = P_a F and successively replace Y by Y OR P_h Y for each basis direction h. Induction doubles the covered translations at each independent direction. Applying this recurrence to an arbitrary generator list can introduce longer words into one BFS layer. For an arbitrary list, union separate images of the original F.
