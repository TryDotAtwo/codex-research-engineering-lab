# Data release maintenance

For Data release, deploy, publish, or release-related push requests, read
[RELEASE.md](RELEASE.md) first and follow its build, package validation, remote
version check, and readiness steps. Preparation is mandatory. Keep the prepared
artifact and its validation evidence together; deploy those exact bytes.

When adding, changing, or retiring a standard chart component, run the
[template impact check](https://flow.apps.openai.org/code/openai/openai/blob/587b7da28929c2418d1a40df40070ec705de35a5/chatgpt/oai-maintained-plugins/plugins/data-analytics/skills/visualize-data/CHART_RELEASES.md#check-templates-that-consume-the-changed-charts)
as part of the chart task. Identify affected templates without waiting for a
reviewer to ask. Fix and verify required compatibility updates in the same
change. For optional migrations, name the templates and offer to implement
and verify the updates for the user.
