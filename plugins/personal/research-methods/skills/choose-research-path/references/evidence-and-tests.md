# Evidence status and discriminating tests

## Evidence status belongs to claims

Always distinguish the decisive claims, rather than applying one flattering status to the whole project. Use compact labels in ordinary language or the following vocabulary:

| Status | What it licenses | What to retain |
|---|---|---|
| proved / derivation checked | A conclusion follows under stated assumptions | The exact statement, assumptions, proof/checker and limits of the verification |
| finite checked | Enumerated or tested instances passed | Range, completeness, exactness, verifier, and any search exclusions |
| empirically supported | A claim has support under a specified design | Data origin, regime, uncertainty, alternatives and controls |
| contradicted / counterexample | A specific implication fails in the checked scope | Exact violated claim and the validity of the counterexample or measurement |
| conjectural | A proposed property remains unestablished | Supporting clues and the missing implication |
| heuristic preference | Taste, familiarity, simplicity, or an expected payoff guided attention | The property admired, with no promotion to proof or data |
| unknown / unassessed | The evidence is absent, inaccessible, or not yet inspected | What is needed to settle it |

Attach provenance as needed: **supplied/reported**, **inspected**, **reproduced**, or **independently checked**. For example: “evidence_status: reported finite checks through n=8; tree theorem reported proved; general claim conjectural; induction step unverified.” Supplied scenario facts are not experiments you performed. A planned check remains planned.

“Proved” is not a universal blessing. A formally verified theorem may have the wrong specification, an unfulfilled hypothesis, or a trust-boundary gap. An empirical model may predict accurately without identifying its physical mechanism.

## Proof and counterexample

Write the exact quantifiers and dependencies. In H ⇒ P, the proof of the implication does not establish H. A proof for a subclass does not establish the general case without a justified transfer.

For a suspect bridge, look for the smallest instance where its assumptions break: an articulation point after deletion, a degenerate parameter, a singular limit, a boundary condition, or an omitted orbit. First establish whether this refutes the theorem, only the proof step, or only the implementation.

For computational work, separate generator, certificate, checker, exhaustive coverage, and connection to the intended proposition. A small independent checker can establish a certificate while the generator remains opaque. A list of successful search results is not automatically a complete search or a universal proof.

## Audit a projected cost bound

For a witness w on a reduced instance, write the lifted cost as cost(w) + lift_cost(w). Prove that for each original input x, one witness has lifted cost at most the proposed bound B(x). A bound on the attained reduced minimum controls cost(w) for a minimizing witness. To use it in the original bound, prove the lifting estimate for that witness or bound the cost of a witness in the class where the lift works. Preserve the actual initial state, including a cursor or frame when present, and the exact target. Account for each original operation and justify any reserve shared by multiple charges.

For an integral universal bound B + C, lowering C by one requires ruling out equality at B + C on every input under the certified baseline. A sharper formula for the cost of a fixed witness leaves the all-input selection step open. If an example refutes a sufficient test, record the failed implication and identify which information the test discarded.

When audits disagree, match their statements, hypotheses, and source revisions. Carry later corrections through the dependencies they affect. Cite a disputed step by file and equation so a correction reaches the right claim.

## Preserve the continuation interface

If two partial solutions produce the same projected result, identify the state the unchanged continuation actually sees. Do not keep the cheaper prefix merely because its projected output agrees. To discard one prefix for every continuation, show that the retained prefix can reach each outgoing interface of the discarded one for no more cost and then reuse its continuation. If the interface itself admits paid movement, compare after including the cheapest such movement. With a fixed continuation, test that specific suffix instead of requiring universal dominance.

For a regression, keep the start and projected prefix fixed and choose two legal suffixes. In a three-generator graph route with two commuting swaps, one suffix gives costs 16 and 18 for the two orders, while a different suffix gives 16 and 14. The two words reach the same literal endpoint within each comparison. A preferred order independent of the continuation loses in one of them.

## Surrogate minima and budget tests

When a witness has cost `Q + 2G`, optimizing `Q` alone can select the wrong witness. For example, `(Q,G) = (38,5)` costs 48 and `(40,3)` costs 46. Check `ΔQ + 2ΔG`, including near-minimizers of `Q`. If `Q*` is a lower bound on `Q` and `G ≥ 0`, a strict improvement below budget `U` can only come from `Q − Q* < U − Q*`. This restriction leaves the full-price comparison to prove.

Before counting a discount from an auxiliary upper bound `B`, check that the same valid witness or certified average satisfies the original target after the discount. For integer cost and a target of `U − 1`, a new real upper bound `B − δ` must be strictly below `U`. Where useful, include an independently checked example where the cheaper mandatory cost gives the more expensive completed witness.

## Keep equality witnesses compatible

Attach each equality consequence to its witness and secondary selection rule. A primary minimum can have distinct witnesses that minimize and maximize the secondary cost. Keep separate conclusions unless a common optimizer is proved to exist. A repair sequence can transfer facts if it records the exact change in every budget component and preserves the quantity used by the next argument.

For a local repair, close the new witness under its own zero-cost rules before charging an access step. Replay only the prefix that uses unchanged rules. Check the first paid step against the new closure, and use one negative control where the preceding budget missed a strict gain. Purchases shared inside one replay may be charged once there. Alternative completed witnesses each carry their own execution cost.

## Integer budgets and moving boundaries

When a repair moves the boundary or changes the reference frame, derive the net credit for the new witness. Carry the gross credit, the newly incurred losses, and the paid endpoint terms through the same identity. A lower bound on gross credit in the old frame gives no lower bound on net credit in the new one without a transfer lemma. Use a negative control that isolates the charge introduced by the move.

For a strict improvement of an integer upper bound U, derive the residue of each fully paid witness from its own invariants. A witness with known parity has a smallest possible price at or above U. Compare a weighted upper bound to the weighted sum of these floors. Apply any proved savings to the witness that realizes them. Combine charges or savings counted in different frames only after proving disjointness on a common witness or applying one common averaging rule to every term.

## Reconcile counts that share events

When two costs use some of the same events, identify the common events and their signed contributions to each local balance. Remove the common events before bounding the remaining flow. The absolute net flow and its parity can give a strict integer saving that a maximum of the gross counts discards.

When a certificate allows a choice of representatives, prove that all low-credit representatives can be omitted together within its actual allowance. Bound the total use of each retained item by its credit and carry the unused credit forward. For a change of integer lift, check an instance where eliminating a paid surcharge is exactly offset by added mandatory movement.

## Empirical falsification

A failed prediction implicates the hypothesis together with auxiliary assumptions, calibration, and design. Test plausible shared artifacts when they could explain the result; do not indefinitely demand unspecified confounds to protect a favorite model. A constrained repair must make new risky predictions and disclose its extra assumptions. Independent fitted constants for every observation can remove predictive content.

An alternative fitting better does not uniquely establish it. Consider third mechanisms, nuisance effects, and observationally equivalent parameterizations. State whether the goal is accurate prediction, discrimination among a fixed candidate set, or causal/mechanistic identification; the same evidence can be sufficient for one and insufficient for another.

## Design the discriminator

A useful plan specifies:
- the alternatives and their different predicted observations or proof consequences
- the measurement, instance, intervention, or artifact that exposes that difference
- noise, nuisance, selection, and scope conditions under which the difference is detectable
- outcome branches: which claim is weakened, what remains unresolved, and what work follows

Possible designs include a minimal counterexample, boundary case, invariant check, negative control, perturbation, intervention, ablation, matched baseline, held-out data, alternative implementation, or an exact resource lower bound. Select by the question, not by dramatic presentation.

Structural equivalence is stronger than low statistical power. If the candidates predict exactly the same observable, improved precision or more of that observable cannot separate them. Change the observable or the scientific claim. Near-equivalence may instead require a calibrated power or sensitivity analysis.

## What “independent” means here

Identify the actual source of separation:
- logical: different lemma or checker, without reusing the disputed inference
- statistical: genuinely held-out units, avoiding leakage and dependent pseudo-replication
- instrumental: different measurement channel, with shared confounds considered
- implementation: distinct implementation/specification audits, not merely rerunning the same binary
- social: review without the desired answer, while recognizing shared assumptions

Do not infer independence merely from two agent names, two libraries, two machines, or two plots. If independence cannot be established, retain the evidence with a narrower description.
