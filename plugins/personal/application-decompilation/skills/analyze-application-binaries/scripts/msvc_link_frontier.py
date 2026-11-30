"""Compare unresolved C and C++ linker symbols in complete MSVC logs."""

import argparse
import codecs
from collections import defaultdict
import json
from pathlib import Path
import re


DIAGNOSTIC_CODE = r"\bLNK([0-9]{4}):"
DIAGNOSTIC = re.compile(DIAGNOSTIC_CODE + r"[ \t]*(.*)", re.IGNORECASE)
DIAGNOSTIC_BYTES = re.compile(DIAGNOSTIC_CODE.encode("ascii"), re.IGNORECASE)
EXTERNAL = re.compile(
    r"(?:unresolved external symbol|(?P<ru>неразреш[её]нный внешний символ))\s+",
    re.IGNORECASE,
)
QUOTED = re.compile(r'^"([^"]+)"(?:\s+\(([^()\s]+)\))?')
IDENTIFIER = re.compile(r"[A-Za-z_?$@.][A-Za-z0-9_?$@.]*")
ERROR_SUFFIX = re.compile(
    r"\s*:\s*(?:(?:fatal\s+)?error|(?:неустранимая\s+)?ошибка)\s*$",
    re.IGNORECASE,
)
MSBUILD_PREFIX = re.compile(r"^\s*(\d+(?::\d+)?)>[ \t]*")
MSBUILD_PROJECT = re.compile(r"\s+\[([^\]\r\n]+\.[A-Za-z0-9]*proj)\]\s*$", re.IGNORECASE)


def log_lines(path, encoding, diagnostic_lines_only):
    content = path.read_bytes()
    if encoding is None:
        encoding = "utf-16" if content.startswith(
            (codecs.BOM_UTF16_LE, codecs.BOM_UTF16_BE)
        ) else "utf-8-sig"
    ascii_markers = "LNK2001:".encode(encoding).endswith(b"LNK2001:")
    if not diagnostic_lines_only or not ascii_markers:
        try:
            decoded = content.decode(encoding)
        except UnicodeDecodeError:
            if not ascii_markers:
                raise
        else:
            yield from enumerate(decoded.splitlines(), 1)
            return

    # Verbose progress may use a different encoding. Diagnostic rows still decode strictly.
    for number, raw_line in enumerate(content.splitlines(), 1):
        if DIAGNOSTIC_BYTES.search(raw_line):
            try:
                yield number, raw_line.decode(encoding)
            except UnicodeError as error:
                raise UnicodeError(f"{path}:{number}: {error}") from error


def declared_symbol(details):
    """Extract the missing symbol before the requester function, if present."""
    marker = EXTERNAL.search(details)
    if marker is None:
        return None
    body = details[marker.end():].strip()
    if not body:
        return None

    if body.startswith('"'):
        label = QUOTED.match(body)
        if label is None:
            return None
        name = label.group(2) or label.group(1)
    else:
        fields = body.split(maxsplit=1)
        name = fields[0]
        if marker.group("ru") and len(fields) == 1:
            name = name.removesuffix(".")

    return name if IDENTIFIER.fullmatch(name) else None


def analyze_log(path, encoding=None, diagnostic_lines_only=False):
    requesters = defaultdict(set)
    reference_count = 0
    unparsed = []
    summaries = []
    other_errors = defaultdict(list)
    project_labels = set()
    build_prefixes = set()

    for number, line in log_lines(path, encoding, diagnostic_lines_only):
        match = DIAGNOSTIC.search(line)
        if match is None:
            continue

        code, details = match.groups()
        requester = line[:match.start()]
        prefix = MSBUILD_PREFIX.match(requester)
        if prefix is not None:
            build_prefixes.add(prefix.group(1))
            requester = requester[prefix.end():]
        project = MSBUILD_PROJECT.search(details)
        if project is not None:
            project_labels.add(project.group(1))
            details = details[:project.start()]

        if code == "1120":
            counts = re.findall(r"\d+", details)
            summaries.append(int(counts[0]) if len(counts) == 1 else None)
        elif code in {"2001", "2019"}:
            reference_count += 1
            symbol = declared_symbol(details)
            if symbol is None:
                unparsed.append({"line": number, "text": line})
                continue
            requester = ERROR_SUFFIX.sub("", requester).strip()
            requesters[symbol].add(requester or "<unspecified>")
        elif 1000 <= int(code) < 3000:
            other_errors["LNK" + code].append(number)

    verified = (
        not unparsed
        and not other_errors
        and len(project_labels) <= 1
        and len(build_prefixes) <= 1
        and summaries == [len(requesters)]
    )
    return {
        "log": str(path),
        "reported_counts": summaries,
        "unresolved_references": reference_count,
        "unique_exact_symbols": len(requesters),
        "verified_against_lnk1120": verified,
        "unparsed_references": unparsed,
        "project_labels": sorted(project_labels),
        "build_prefixes": sorted(build_prefixes),
        "other_linker_error_lines": dict(other_errors),
        "requesters": {
            symbol: sorted(names) for symbol, names in sorted(requesters.items())
        },
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("baseline", type=Path)
    parser.add_argument("candidate", type=Path, nargs="?")
    parser.add_argument("--encoding", help="Override BOM-aware UTF-8/UTF-16 decoding")
    parser.add_argument(
        "--diagnostic-lines-only",
        action="store_true",
        help="Skip full-log decoding when linker diagnostic markers are ASCII-compatible",
    )
    args = parser.parse_args()
    paths = [args.baseline]
    if args.candidate is not None:
        paths.append(args.candidate)
    try:
        reports = [
            analyze_log(path, args.encoding, args.diagnostic_lines_only) for path in paths
        ]
    except (OSError, UnicodeError, LookupError) as error:
        parser.exit(2, f"{parser.prog}: {error}\n")

    result = {"reports": reports}
    verified = all(report["verified_against_lnk1120"] for report in reports)
    if verified and len(reports) == 2:
        baseline = reports[0]["requesters"]
        candidate = reports[1]["requesters"]
        before = set(baseline)
        after = set(candidate)
        retained = before & after
        requesters_changed = {}
        for symbol in sorted(retained):
            if baseline[symbol] != candidate[symbol]:
                old_requesters = set(baseline[symbol])
                new_requesters = set(candidate[symbol])
                requesters_changed[symbol] = {
                    "added": sorted(new_requesters - old_requesters),
                    "removed": sorted(old_requesters - new_requesters),
                }
        result["delta"] = {
            "resolved": sorted(before - after),
            "added": sorted(after - before),
            "retained_count": len(retained),
            "requesters_changed": requesters_changed,
        }
    print(json.dumps(result, indent=2))
    return 0 if verified else 1


if __name__ == "__main__":
    raise SystemExit(main())
