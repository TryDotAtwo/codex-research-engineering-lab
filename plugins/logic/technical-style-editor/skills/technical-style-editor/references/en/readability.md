# Sentence relationships and readability

Use this reference for dense wording, embedded explanations, or sentences with
several plausible readings. The examples below were written for this skill.

## Establish the intended meaning

Identify the subject, action, object, and conditions before rephrasing. Resolve
alternative readings from the source context. When context is insufficient, mark
the uncertainty instead of silently choosing a plausible interpretation.

## Keep the main relationship visible

Before:

> The request the queue the service created at startup received after signature validation is processed again.

After:

> The service created the queue at startup. After signature validation, the queue received the request. That request is processed again.

The revision separates two embedded relationships. It preserves event order and
the passive processing statement because the source does not name its actor.
For a smaller repair, restore “that” where it makes a clause boundary clear;
choose the amount of expansion the reader needs.

## Unpack noun stacks

Before:

> The client request retry rate limit configuration check passed.

After, if this is the relationship established by the source:

> The check confirmed that the limit on how often the client retries requests is configured correctly.

A limit on all requests would be a different claim. Determine what is limited
before editing. Preserve established multiword terms and identifiers; do not
replace one unclear stack with a newly coined compound label.

## Keep words that identify a relationship

Before:

> We verified the checker reported the bound was valid.

After:

> We verified that the checker reported that the bound was valid.

The additional markers expose the clauses. They do not strengthen the evidence:
verifying a report is not necessarily an independent proof of its claim.
Keep an optional word only where it helps; do not insert “that” everywhere.

## Replace opaque conversions and metaphors with established operations

Before:

> The worker dashboards the result.

After, if publication to a dashboard is the documented action:

> The worker publishes the result on the dashboard.

If the actual operation is creating a dashboard, that revision would be wrong.
Ask or inspect the source. The same applies to “the wrapper swallows the failure”:
determine whether it catches, logs, suppresses, or propagates the failure.
Keep familiar verbs such as “cache” and “index” when their meaning is established.

## Preserve scope while expanding

“For every i, there is a j” must not become “There is one j that works for all i.”
The latter requires a shared witness. Make the quantifier scope explicit.
“If validation succeeds, the request is processed” must not become two factual
assertions that validation succeeded and the request was processed.

After revising, compare the source's negation, quantifiers, conditions, tense,
and implementation status. Read from the start without using knowledge that the
document has not yet supplied. Keep added words when they resolve a relationship;
remove repetition that does not help the reader recover the meaning.

## Evidence and limits

Clark, Martin, and Mahowald, [*Why is AI-generated language so hard to understand?*](https://arxiv.org/html/2610.29162), arXiv:2610.29162v1, 21 October 2026, sections 3–4 and 7.

The paper studies English constructions and compression preferences. These
editing procedures are an application, not a tested intervention. The study uses
linguistic proxies; it does not establish the training history of every model or
validate these rules for Russian readers.

The bundled checker has neither a dependency parser nor a frequency model. Its
word-count threshold is a review prompt, not a replication of the paper. Do not
ban rare domain terms or passive voice, and do not use round-trip translation as
an automatic rewrite of a technical source.
