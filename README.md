# Codex Plugin Lab

Snapshot of the Codex plugins present on 2026-11-30. The previous collection has been replaced by the current local plugin packages. The snapshot contains **85 package variants** and **70 distinct marketplace entries**.

Packages are stored under `plugins/<source>/<name>/`; their manifests, skills, assets and runtime files are retained. Variants with the same name are kept separately:

- `logic`: 2
- `openai-bundled`: 7
- `openai-curated`: 13
- `openai-curated-remote`: 28
- `openai-primary-runtime`: 5
- `personal`: 29
- `qcc-local`: 1

The root [marketplace](.agents/plugins/marketplace.json) selects one package for each name. An explicitly enabled package takes precedence; ties prefer personal packages, then the remaining sources as recorded in the inventory. Other variants remain in `plugins/` and are described in [PLUGIN_INVENTORY.json](PLUGIN_INVENTORY.json). The `enabled_in_config` flag reflects explicit local Codex configuration only: `null` means no explicit entry, not that a plugin is disabled. Configured plugins for which no cached package was available are listed separately in that inventory.

Use the repository as a Codex marketplace in the usual way. A marketplace entry makes the files available for installation; it does not reproduce account connections, access tokens, app-service backends or built-in Codex runtime services. Some plugins require those services or external dependencies. Disabled and cached packages are included for a faithful inventory, but are not thereby enabled in Codex.

Package licenses are recorded in their own manifests and included license files. Personal, third-party and platform packages retain their original ownership and terms; no single repository-wide license is asserted for every package. Generated Python caches, transient installation/backup folders and the duplicate `latest` alias are excluded. Authentication settings and account credentials are not exported.

`PLUGIN_FILES_SHA256.json` records the byte-level SHA-256 of every exported plugin file. Run `python scripts/verify_snapshot.py` from the repository root to verify the inventory, hashes and marketplace paths.
