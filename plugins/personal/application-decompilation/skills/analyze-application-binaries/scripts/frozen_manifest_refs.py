"""Find lexical overlaps with explicit path/SHA-256 records in Windows build manifests."""

import argparse
import hashlib
import json
import re
import sys
from pathlib import Path, PureWindowsPath


SHA256 = re.compile(r"[0-9a-fA-F]{64}")
INVALID_COMPONENT = re.compile(r'[<>:"|?*\x00-\x1f]')


def windows_path(value):
    if not isinstance(value, str) or not value:
        raise ValueError("expected a nonempty Windows path")
    path = value.replace("/", "\\")
    if path.startswith("\\\\.\\"):
        raise ValueError(f"device paths are outside the audit scope: {value!r}")
    if path[:8].upper() == "\\\\?\\UNC\\":
        path = "\\\\" + path[8:]
    elif path.startswith("\\\\?\\"):
        path = path[4:]
    parsed = PureWindowsPath(path)
    if not parsed.is_absolute():
        raise ValueError(f"expected an absolute Windows path: {value!r}")
    if any(INVALID_COMPONENT.search(part) or part.endswith((" ", "."))
           for part in parsed.parts[1:]):
        raise ValueError(f"ambiguous or unsupported Windows path: {value!r}")
    return parsed


def unique_object(pairs):
    obj = {}
    for key, value in pairs:
        if key in obj:
            raise ValueError(f"duplicate JSON key {key!r}")
        obj[key] = value
    return obj


def find_refs(value, location=""):
    if isinstance(value, dict):
        if "path" in value and "sha256" in value:
            try:
                path = windows_path(value["path"])
                digest = value["sha256"]
                if not isinstance(digest, str) or not SHA256.fullmatch(digest):
                    raise ValueError("expected a 64-digit SHA-256")
            except ValueError as error:
                raise ValueError(f"{location or '/'}: {error}") from error
            yield path, value["path"], digest.upper(), location
        for key, child in value.items():
            escaped_key = key.replace("~", "~0").replace("/", "~1")
            yield from find_refs(child, f"{location}/{escaped_key}")
    elif isinstance(value, list):
        for index, child in enumerate(value):
            yield from find_refs(child, f"{location}/{index}")


def read_manifest(source):
    try:
        raw = source.read_bytes()
        refs = list(find_refs(json.loads(raw, object_pairs_hook=unique_object)))
        if not refs:
            raise ValueError("no explicit path/SHA-256 records")
    except (OSError, ValueError, RecursionError) as error:
        raise ValueError(f"{source}: {error}") from error
    return refs, hashlib.sha256(raw).hexdigest().upper()


def audit(sources, raw_targets):
    targets = {windows_path(target): {"target": target, "references": []}
               for target in raw_targets}
    if len(targets) != len(raw_targets):
        raise ValueError("duplicate target after lexical Windows path normalization")

    manifests = []
    for source in sources:
        refs, digest = read_manifest(source)
        source_text = str(source.resolve())
        manifests.append({"path": source_text, "sha256": digest, "reference_records": len(refs)})
        refs.append((windows_path(source_text), source_text, digest, None))
        for protected, recorded_path, expected_hash, location in refs:
            for ancestor in (protected, *protected.parents):
                if ancestor in targets:
                    targets[ancestor]["references"].append({
                        "manifest": source_text,
                        "json_pointer": location,
                        "path": recorded_path,
                        "sha256": expected_hash,
                    })

    return {
        "scope": "Lexical overlaps with explicit path/SHA-256 records in supplied manifests",
        "manifests": manifests,
        "targets": list(targets.values()),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("manifests", type=Path, nargs="+", help="JSON manifests to inspect")
    parser.add_argument("--target", action="append", required=True, metavar="WINDOWS_PATH",
                        help="absolute file or directory path to check, repeatable")
    options = parser.parse_args()
    try:
        report = audit(options.manifests, options.target)
    except (OSError, ValueError, RuntimeError) as error:
        parser.exit(2, f"{error}\n")
    json.dump(report, sys.stdout, indent=2)
    print()
    return int(any(target["references"] for target in report["targets"]))


if __name__ == "__main__":
    sys.exit(main())

