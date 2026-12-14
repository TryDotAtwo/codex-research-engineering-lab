# Codex Research & Engineering Lab

A plugin marketplace for people who use Codex to build software and do research. The collection grew out of GPU engineering. It now covers work from choosing an experiment or formalizing a proof to building an app and writing up results.

## Find a plugin by task

| What you want to do | Where to start |
| --- | --- |
| Split work between agents and choose a test that catches the failure you care about | [Agent Workflow](plugins/personal/agent-workflow/) |
| Build a web app and test its interface in a browser | [Build Web Apps](plugins/personal/build-web-apps/) |
| Profile a CUDA workload, tune beam search, or run an experiment on Kaggle, Molab, or a TPU | [GPU Engineering](plugins/personal/gpu-engineering/), [Beam Search](plugins/personal/beam-search/), [Compute Platforms](plugins/personal/compute-platforms/) |
| Choose a research direction, formalize a proof in Lean, or reason about shortest paths | [Research Methods](plugins/personal/research-methods/), [Lean](plugins/personal/lean/), [BFS](plugins/personal/bfs/) |
| Investigate a dataset and share the findings in a workbook or a slide deck | [Data Analytics](plugins/openai-curated-remote/data-analytics/), [Spreadsheets](plugins/openai-primary-runtime/spreadsheets/), [Presentations](plugins/openai-primary-runtime/presentations/) |
| Draft a scientific paper, edit a document, or compile LaTeX | [Scientific Writing](plugins/personal/scientific-writing/), [Documents](plugins/openai-primary-runtime/documents/), [LaTeX](plugins/openai-bundled/latex/) |

The [full marketplace catalog](.agents/plugins/marketplace.json) lists every installable plugin name and its package path.

## Install a plugin

To install Agent Workflow with the Codex CLI, add the marketplace and select the plugin.

```sh
codex plugin marketplace add TryDotAtwo/codex-research-engineering-lab
codex plugin add agent-workflow@codex-research-engineering-lab
```

Use the same `@codex-research-engineering-lab` suffix for other entries, such as `research-methods` or `gpu-engineering`. If you registered this marketplace under its former name, add it at the address above and use the new suffix for the plugins you want to install.

Each plugin's directory contains its manifest and any bundled skills or tools. Plugins that use external services or Codex platform features also require the corresponding connection, local tool, or runtime in your environment.

## What's in the snapshot

The December 14, 2026 update refreshes the personal plugins and retains the November 30 versions from other sources. The snapshot contains **72 marketplace entries** and **87 package variants** from seven sources. The marketplace selects one variant per plugin name, preferring explicitly enabled packages and then personal variants in a tie. The [package inventory](PLUGIN_INVENTORY.json) records every exported variant's source, version, path, and explicit enablement setting. A value of `null` for `enabled_in_config` means the source configuration had no explicit entry. Packages are kept under `plugins/<source>/<name>/` with their own manifests and license terms. Account credentials and connection settings are excluded.

To check a local copy against the [snapshot hashes](PLUGIN_FILES_SHA256.json), run `python scripts/verify_snapshot.py` from the repository root.
