# Codex Security Cloud UI

This is the canonical UI source for the Sheep-backed CSC frontend. Follow
[the frontend Storybook requirements](../../../../../../api/sheep/packs/defense_factory/defense-factory-ui/AGENTS.md)
when changing this source. Use component stories for isolated states and Routes
stories for full-page validation. Use real components and mock responses that
faithfully match staging/production contracts. Add or update those stories in
the same PR as the UI change.
Do not add stories that differ only by light/dark theme: use Storybook's
**Host theme** toolbar control to verify both themes on the same story.
Theme-only stories add noise and unnecessary visual-test variance.

The Storybook package is `api/sheep/packs/defense_factory/defense-factory-ui` at
the repository root. Review the affected states through its hosted Chromatic
preview; do not create a separate copy of the UI for review.

## Review deployment compatibility

The CSC UI is bundled with Sheep/Flock, which deploys independently of Aardvark
API and `aardvark-worker`. Trace new operations, endpoints, request fields or
enum values, expected response fields, and queued work through the Sheep handler
to the API and any worker that must consume it.

Consider new UI/Sheep with the old API or worker and old or cached UI with the new
backend. Include mixed serving replicas and rollback; co-packaging UI and Sheep
handlers does not establish an atomic cutover. A shared PR, regenerated clients,
or Storybook/integration tests using all-new components do not prove rollout
compatibility.

Look for a dependency-first rollout, feature gate, capability check, or compatible
fallback before an action requiring new backend support is exposed. When
preparation and activation are split across stacked PRs, treat the stack as an
intentional rollout sequence: assume the author will fully roll out prerequisites
before merging the dependent PR. Do not block its review solely because those
prerequisites are not yet deployed.

Review findings should identify the user action, incompatible version
combination, and concrete failure, such as a missing endpoint, rejected request
value, or queued work with no compatible consumer. Distinguish missing deployment
evidence from demonstrated incompatibility, and accept effective existing
safeguards rather than flagging every combined API/UI PR.
