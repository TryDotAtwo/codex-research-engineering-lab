"""Compare ordered, physically qualified MSVC archive extraction receipts."""

import argparse
import json
import re
import sys
from collections import Counter, defaultdict
from dataclasses import asdict, dataclass
from itertools import zip_longest
from pathlib import Path, PureWindowsPath


SHA256 = re.compile(r"[0-9a-fA-F]{64}")


@dataclass(frozen=True)
class Member:
    archive: str
    archive_sha256: str
    member_offset: int
    member_name: str
    payload_sha256: str


@dataclass(frozen=True)
class ArchiveLoad:
    member: Member
    found_symbol: str
    line: int | None


def read_loads(path):
    document = json.loads(path.read_text(encoding="utf-8-sig"))
    if not isinstance(document, dict) or not isinstance(document.get("loads"), list):
        raise ValueError(f"{path}: expected an object with an ordered 'loads' array")

    loads = []
    last_line = 0
    for number, row in enumerate(document["loads"], 1):
        if not isinstance(row, dict):
            raise ValueError(f"{path}: load {number} must be an object")
        try:
            for key in ("archive", "member_name", "found_symbol"):
                if not isinstance(row.get(key), str) or not row[key].strip():
                    raise ValueError(f"missing or empty {key}")
            if not PureWindowsPath(row["archive"]).is_absolute():
                raise ValueError("archive must be an absolute Windows path")
            for key in ("archive_sha256", "payload_sha256"):
                if not isinstance(row.get(key), str) or not SHA256.fullmatch(row[key]):
                    raise ValueError(f"invalid {key}")
            offset = row.get("member_offset")
            if type(offset) is not int or offset < 0:
                raise ValueError("member_offset must be a nonnegative integer")
            line = row.get("line")
            if line is not None:
                if type(line) is not int or line <= last_line:
                    raise ValueError("log lines must be positive and strictly increasing")
                last_line = line
        except ValueError as error:
            raise ValueError(f"{path}: load {number}: {error}") from error

        member = Member(
            row["archive"],
            row["archive_sha256"].upper(),
            offset,
            row["member_name"],
            row["payload_sha256"].upper(),
        )
        loads.append(ArchiveLoad(member, row["found_symbol"], line))
    return loads


def triggers_by_member(loads):
    triggers = defaultdict(Counter)
    for load in loads:
        triggers[load.member][load.found_symbol] += 1
    return triggers


def describe_load(load):
    if load is None:
        return None
    return {**asdict(load.member), "found_symbol": load.found_symbol, "line": load.line}


def compare(before, after):
    old_members = [load.member for load in before]
    new_members = [load.member for load in after]
    removed = Counter(old_members) - Counter(new_members)
    added = Counter(new_members) - Counter(old_members)
    old_triggers = triggers_by_member(before)
    new_triggers = triggers_by_member(after)
    changed_triggers = [
        {
            **asdict(member),
            "before": dict(old_triggers[member]),
            "after": dict(new_triggers[member]),
        }
        for member in old_triggers
        if member in new_triggers and old_triggers[member] != new_triggers[member]
    ]

    first_difference = None
    different_positions = 0
    for index, (old, new) in enumerate(zip_longest(before, after), 1):
        same_member = old is not None and new is not None and old.member == new.member
        if not same_member:
            different_positions += 1
        if first_difference is None and (not same_member or old.found_symbol != new.found_symbol):
            first_difference = {
                "position": index,
                "before": describe_load(old),
                "after": describe_load(new),
            }

    return {
        "before_loads": len(before),
        "after_loads": len(after),
        "same_physical_member_multiset": not (removed or added),
        "same_physical_member_sequence": different_positions == 0,
        "different_member_positions": different_positions,
        "same_ordered_member_and_trigger_trace": first_difference is None,
        "first_trace_difference": first_difference,
        "removed_members": [{**asdict(member), "loads": count} for member, count in removed.items()],
        "added_members": [{**asdict(member), "loads": count} for member, count in added.items()],
        "members_with_different_trigger_counts": changed_triggers,
    }


def mapped_loads(loads, archive_paths, receipt_role):
    selected = []
    archive_hashes = defaultdict(set)
    for load in loads:
        if load.member.archive in archive_paths:
            selected.append(load)
            archive_hashes[load.member.archive].add(load.member.archive_sha256)
    for path in archive_paths:
        hashes = archive_hashes[path]
        if not hashes:
            raise ValueError(f"{receipt_role} receipt has no loads for mapped archive {path}")
        if len(hashes) != 1:
            raise ValueError(f"{receipt_role} receipt has multiple hashes for mapped archive {path}")
    return selected


def mapped_trace(loads, archive_paths, include_payload):
    return [
        (
            archive_paths[load.member.archive],
            load.member.member_name,
            load.member.payload_sha256 if include_payload else load.found_symbol,
        )
        for load in loads
    ]


def first_mapped_difference(before_keys, after_keys, before_loads, after_loads):
    for index, (old_key, new_key) in enumerate(zip_longest(before_keys, after_keys)):
        if old_key != new_key:
            return {
                "position": index + 1,
                "before": describe_load(before_loads[index] if old_key is not None else None),
                "after": describe_load(after_loads[index] if new_key is not None else None),
            }
    return None


def describe_payload_counts(counts):
    return [
        {
            "candidate_archive": archive,
            "member_name": name,
            "payload_sha256": payload,
            "loads": count,
        }
        for (archive, name, payload), count in counts.items()
    ]


def compare_rebuilt_archives(before, after, pairs):
    before_paths = dict(pairs)
    after_paths = {new: new for _, new in pairs}
    if len(before_paths) != len(pairs) or len(after_paths) != len(pairs):
        raise ValueError("rebuilt archive mapping must be one-to-one")

    before_loads = mapped_loads(before, before_paths, "baseline")
    after_loads = mapped_loads(after, after_paths, "candidate")
    old_payloads = mapped_trace(before_loads, before_paths, include_payload=True)
    new_payloads = mapped_trace(after_loads, after_paths, include_payload=True)
    old_counts = Counter(old_payloads)
    new_counts = Counter(new_payloads)
    first_payload_difference = first_mapped_difference(
        old_payloads, new_payloads, before_loads, after_loads
    )
    first_named_trigger_difference = first_mapped_difference(
        mapped_trace(before_loads, before_paths, include_payload=False),
        mapped_trace(after_loads, after_paths, include_payload=False),
        before_loads,
        after_loads,
    )
    return {
        "archive_pairs": [{"before": old, "after": new} for old, new in pairs],
        "before_loads": len(before_loads),
        "after_loads": len(after_loads),
        "same_payload_multiset": old_counts == new_counts,
        "same_payload_sequence": first_payload_difference is None,
        "first_payload_difference": first_payload_difference,
        "removed_payloads": describe_payload_counts(old_counts - new_counts),
        "added_payloads": describe_payload_counts(new_counts - old_counts),
        "same_named_member_and_trigger_sequence": first_named_trigger_difference is None,
        "first_named_trigger_difference": first_named_trigger_difference,
    }



def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("before", type=Path, help="baseline archive extraction receipt")
    parser.add_argument("after", type=Path, help="candidate archive extraction receipt")
    parser.add_argument(
        "--compare-rebuilt-archive",
        action="append",
        nargs=2,
        metavar=("BASELINE_ARCHIVE", "CANDIDATE_ARCHIVE"),
        help="also compare payloads and named extraction triggers for this explicit archive pair",
    )
    options = parser.parse_args()
    try:
        before = read_loads(options.before)
        after = read_loads(options.after)
        report = compare(before, after)
        if options.compare_rebuilt_archive:
            report["rebuilt_archive_comparison"] = compare_rebuilt_archives(
                before, after, options.compare_rebuilt_archive
            )
    except (OSError, ValueError) as error:
        parser.exit(2, f"{error}\n")
    json.dump(report, sys.stdout, indent=2)
    print()


if __name__ == "__main__":
    main()
