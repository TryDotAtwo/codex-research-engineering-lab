from pathlib import Path
import hashlib
import json

root = Path(__file__).resolve().parent.parent
expected = json.loads((root / "PLUGIN_FILES_SHA256.json").read_text(encoding="utf-8"))
inventory = json.loads((root / "PLUGIN_INVENTORY.json").read_text(encoding="utf-8"))
market = json.loads((root / ".agents/plugins/marketplace.json").read_text(encoding="utf-8"))
actual_paths = {p.relative_to(root).as_posix() for p in (root / "plugins").rglob("*") if p.is_file()}
assert actual_paths == set(expected), f"Unexpected or missing files: {actual_paths ^ set(expected)}"
for rel, digest in expected.items():
    assert hashlib.sha256((root / rel).read_bytes()).hexdigest() == digest, rel
ids = set()
for entry in inventory["plugins"]:
    assert entry["id"] not in ids, entry["id"]
    ids.add(entry["id"])
    path = root / entry["path"]
    manifest = json.loads((path / ".codex-plugin/plugin.json").read_text(encoding="utf-8-sig"))
    assert manifest["name"] == entry["name"], entry["id"]
    assert sum(p.is_file() for p in path.rglob("*")) == entry["files"], entry["id"]
names = set()
for entry in market["plugins"]:
    assert entry["name"] not in names, entry["name"]
    names.add(entry["name"])
    path = root / entry["source"]["path"]
    assert path.resolve().is_relative_to(root.resolve())
    manifest = json.loads((path / ".codex-plugin/plugin.json").read_text(encoding="utf-8-sig"))
    assert manifest["name"] == entry["name"], entry["name"]
print(f"Verified {len(expected)} plugin files, {len(ids)} package variants and {len(names)} marketplace entries.")
