"""Read the official Kaggle API and maintain the QCC project research ledger."""

import argparse
import contextlib
import hashlib
import json
import os
from pathlib import Path
import re
import sys
import tempfile
import time
from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation


COMPETITION = "google-verifiable-quantum-circuit-compilation"
METRIC = "metric/google-quantum-ai-metric"
MARKER = ".agents/plugins/marketplace.json"
PROJECT = "2026-11-05/google-quantum-circuit-competition-research/qcc-watch"
VIEWS = {"dateRun": 60, "dateCreated": 25, "scoreDescending": 25}
REF = re.compile(r"[A-Za-z0-9_-]+/[A-Za-z0-9_-]+")
PAGE_NAMES = {"rules", "description", "evaluation", "timeline", "data-description", "prizes", "abstract", "domain context"}


def now():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def digest(text):
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def root_at(explicit):
    if explicit:
        choices = [Path(explicit)]
    else:
        choices = []
        if os.environ.get("QCC_WATCH_ROOT"):
            choices.append(Path(os.environ["QCC_WATCH_ROOT"]))
        for start in (Path.cwd(), Path(__file__).resolve().parent):
            for parent in (start, *start.parents):
                choices.extend([parent / "qcc-watch", parent])
        choices.append(Path.home() / "Documents" / "Codex" / PROJECT)
    for choice in choices:
        marker = choice / MARKER
        if marker.is_file() and read_json(marker).get("name") == "qcc-local":
            return choice.resolve()
    raise ValueError("Set --root to the qcc-watch marketplace directory or set QCC_WATCH_ROOT.")


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def write_atomic(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile("w", encoding="utf-8", newline="\n", dir=path.parent, delete=False) as f:
        tmp = Path(f.name)
        try:
            f.write(value)
        except BaseException:
            f.close()
            tmp.unlink(missing_ok=True)
            raise
    try:
        os.replace(tmp, path)
    finally:
        tmp.unlink(missing_ok=True)


@contextlib.contextmanager
def refresh_lock(root):
    """The OS releases this lock even if the process is killed."""
    path = root / "knowledge" / ".refresh.lock"
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("a+b") as handle:
        if os.name == "nt":
            import msvcrt
            if handle.tell() == 0:
                handle.write(b"\0")
                handle.flush()
            handle.seek(0)
            msvcrt.locking(handle.fileno(), msvcrt.LK_NBLCK, 1)
        else:
            import fcntl
            fcntl.flock(handle.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
        yield


def retry(operation):
    for attempt in range(3):
        try:
            return operation()
        except Exception as exc:
            status = getattr(getattr(exc, "response", None), "status_code", None) or getattr(exc, "status", None)
            if attempt == 2 or status in (400, 401, 403, 404):
                raise
            time.sleep(1 + 2 * attempt)


def kernel(api, ref):
    from kaggle.api.kaggle_api_extended import ApiGetKernelRequest
    if not REF.fullmatch(ref):
        raise ValueError(f"Invalid kernel ref {ref!r}")
    req = ApiGetKernelRequest()
    req.user_name, req.kernel_slug = ref.split("/")
    def fetch():
        with api.build_kaggle_client() as client:
            return client.kernels.kernels_api_client.get_kernel(req)
    obj = retry(fetch)
    meta = obj.metadata.to_dict(obj.metadata)
    if meta.get("isPrivate") is not False or meta.get("ref", "").casefold() != ref.casefold():
        raise ValueError(f"Public source identity could not be established for {ref}")
    source = obj.blob.source
    if not source or not meta.get("currentVersionNumber"):
        raise ValueError(f"No revision or source for {ref}")
    stamp = {
        "ref": ref,
        "version": meta["currentVersionNumber"],
        "source_sha256": digest(source),
        "title": meta.get("title", ""),
        "kernel_inputs": meta.get("kernelDataSources", []),
        "dataset_inputs": meta.get("datasetDataSources", []),
        "competition_inputs": meta.get("competitionDataSources", []),
        "url": "https://www.kaggle.com/code/" + ref,
    }
    return stamp, source


def cell_list(source):
    try:
        notebook = json.loads(source)
    except json.JSONDecodeError:
        return [("code", source)]
    if not isinstance(notebook, dict) or "cells" not in notebook:
        raise ValueError("Unrecognised notebook format")
    return [(cell.get("cell_type", ""), "".join(cell.get("source", ""))) for cell in notebook["cells"]]


def inspect_kernel(api, root, args):
    stamp, source = kernel(api, args.ref)
    cells = cell_list(source)
    print(json.dumps(stamp, ensure_ascii=False))
    for i, (kind, body) in enumerate(cells, 1):
        if args.cell and i not in args.cell:
            continue
        if args.cell:
            print(f"\n[{i} {kind}]")
            for line in body.splitlines():
                if len(line) > 600 or re.search(r"[A-Za-z0-9+/=]{80,}", line):
                    print("[long data line omitted]")
                else:
                    print(line)
        else:
            lines = [l.strip() for l in body.splitlines() if l.strip()]
            headings = [l for l in lines if l.startswith(("#", "def ", "class ")) and len(l) < 180]
            print(f"{i:3} {kind:8} {len(lines):5} lines  " + " | ".join(headings[:5])[:230])
    if args.save:
        path = root / ".cache" / "sources" / (args.ref.replace("/", "--") + f"-v{stamp['version']}-{stamp['source_sha256'][:12]}.txt")
        write_atomic(path, source)
        print(f"Source {path}")
    if args.log:
        log = retry(lambda: api.kernels_logs(args.ref)) or ""
        if log:
            logfile = root / ".cache" / "logs" / (args.ref.replace("/", "--") + "-" + digest(log)[:12] + ".log")
            write_atomic(logfile, log)
            print(f"Latest published session log {logfile} SHA-256 {digest(log)}. Compare member hashes to identify the run.")
        else:
            print("Kaggle returned no published session log.")


def pending(root, limit):
    inventory = read_json(root / "knowledge" / "inventory.json")
    reviews_path = root / "knowledge" / "reviews.json"
    reviews = read_json(reviews_path) if reviews_path.is_file() else {}
    items = inventory["notebooks"]
    latest = sorted(items, key=lambda ref: items[ref]["list_last_run"], reverse=True)
    changed = [r for r in latest if r in reviews and reviews[r]["list_last_run_reviewed"] != items[r]["list_last_run"]]
    fresh = [r for r in latest if r not in reviews]
    print(json.dumps({"snapshot_utc": inventory["checked_at_utc"], "reviewed_then_rerun": changed[:limit],
                      "unreviewed_count": len(fresh), "most_recent_unreviewed": fresh[:limit]}, indent=2))


def record_review(api, root, args):
    if not re.fullmatch(r"[a-fA-F0-9]{64}", args.sha):
        raise ValueError("Supply the full inspected SHA-256.")
    # The note must live in the project ledger, visible to the installed plugin.
    relative, _, anchor = args.note.partition("#")
    knowledge = (root / "knowledge").resolve()
    note = (knowledge / relative).resolve()
    if not note.is_relative_to(knowledge) or not note.is_file() or note.suffix != ".md":
        raise ValueError("Review must refer to an existing Markdown file inside knowledge/.")
    if anchor and not re.fullmatch(r"[\w-]+", anchor):
        raise ValueError("Invalid Markdown anchor")
    stamp, _ = kernel(api, args.ref)
    if stamp["source_sha256"] != args.sha.lower():
        raise ValueError("The public source changed since inspection. Review the newer revision.")
    with refresh_lock(root):
        inventory = read_json(knowledge / "inventory.json")
        row = inventory["notebooks"].get(args.ref)
        if not row:
            raise ValueError("Refresh the inventory until the ref is present before recording a review.")
        path = knowledge / "reviews.json"
        reviews = read_json(path) if path.is_file() else {}
        previous = reviews.get(args.ref, {})
        history = list(previous.get("history", []))
        if previous and previous["source_sha256"] != stamp["source_sha256"]:
            history.append({k: previous[k] for k in ("version", "source_sha256", "note", "reviewed_at_utc")})
        reviews[args.ref] = {**stamp, "list_last_run_reviewed": row["list_last_run"],
                             "note": args.note, "reviewed_at_utc": now(), "history": history}
        write_atomic(path, json.dumps(reviews, indent=2, sort_keys=True, ensure_ascii=False) + "\n")
    print(f"Recorded {args.ref} v{stamp['version']} {stamp['source_sha256']}")


def official_pages(api, root):
    rows = retry(lambda: api.competition_list_pages(COMPETITION))
    contents = {p.name: p.content.replace("\r\n", "\n") for p in rows if p.name and p.content}
    missing = PAGE_NAMES - {name.casefold() for name in contents}
    if missing:
        raise ValueError(f"Incomplete official pages: {sorted(missing)}")
    result = {}
    for name, content in contents.items():
        fingerprint = digest(content)
        target = root / ".cache" / "official" / (fingerprint + ".md")
        if not target.is_file():
            write_atomic(target, content)
        result[name] = fingerprint
    return result


def discussions(api, root):
    topics = retry(lambda: api.competition_list_topics(COMPETITION, sort_by="recent", page=1)).topics
    if not topics:
        raise ValueError("No discussion topics returned.")
    page = [t.to_dict(t) for t in topics]
    with refresh_lock(root):
        path = root / "knowledge" / "discussions.json"
        old = read_json(path).get("topics", {}) if path.exists() else {}
        by_id = dict(old)
        changed = []
        for t in page:
            key = str(t["id"])
            row = {k: t.get(k) for k in ("title", "lastCommentPostDate", "commentCount", "isSticky")}
            row["url"] = f"https://www.kaggle.com/competitions/{COMPETITION}/discussion/{key}"
            if old.get(key) != row:
                changed.append(key)
            by_id[key] = row
        write_atomic(path, json.dumps({"checked_at_utc": now(), "view": "recent, page 1",
                                      "topics": by_id}, indent=2, ensure_ascii=False, sort_keys=True) + "\n")
    print(json.dumps({"recent_count": len(page), "changed_topics": changed}))


def leaderboard(api, root, args):
    from kagglesdk.competitions.types.competition_api_service import ApiGetLeaderboardRequest

    rows = retry(lambda: api.competition_leaderboard_view(COMPETITION, page_size=5))
    if not rows:
        raise ValueError("The public leaderboard returned no rows.")
    items = [row.to_dict(row) for row in rows]
    snapshot = {"as_of_utc": now(), "source": f"https://www.kaggle.com/competitions/{COMPETITION}/leaderboard",
                "scope": "Kaggle public leaderboard API, first five rows in returned order", "rows": items}
    with refresh_lock(root):
        write_atomic(root / "knowledge" / "leaderboard-top.json", json.dumps(snapshot, ensure_ascii=False, indent=2) + "\n")
    lookup = {}
    if args.team:
        wanted = {name.strip().casefold(): name.strip() for name in args.team if name.strip()}
        if not wanted:
            raise ValueError("Supply at least one non-empty team name.")
        found = {}
        scanned = 0
        token = None
        with api.build_kaggle_client() as client:
            while wanted:
                request = ApiGetLeaderboardRequest()
                request.competition_name = COMPETITION
                request.page_size = 200
                request.page_token = token
                page = retry(lambda: client.competitions.competition_api_client.get_leaderboard(request))
                page_rows = page.submissions or []
                for offset, row in enumerate(page_rows, 1):
                    if row is None:
                        continue
                    data = row.to_dict(row)
                    key = str(data.get("teamName", "")).strip().casefold()
                    if key in wanted:
                        requested_name = wanted.pop(key)
                        found[requested_name] = {
                            "rank": scanned + offset,
                            "teamId": data.get("teamId"),
                            "teamName": data.get("teamName"),
                            "score": data.get("score"),
                            "submissionDate": data.get("submissionDate"),
                            "found": True,
                        }
                scanned += len(page_rows)
                token = page.next_page_token
                if not token:
                    break
        for requested_name in wanted.values():
            found[requested_name] = {"rank": None, "teamName": requested_name, "found": False}
        lookup = {"checked_at_utc": now(), "source": snapshot["source"],
                  "scope": "Paginated public team leaderboard; exact case-insensitive team-name match",
                  "scanned_rows": scanned, "teams": found}
        path = root / "knowledge" / "leaderboard-teams.json"
        with refresh_lock(root):
            previous = read_json(path) if path.is_file() else {}
            teams = dict(previous.get("teams", {}))
            teams.update(found)
            write_atomic(path, json.dumps({**lookup, "teams": teams}, ensure_ascii=False, indent=2) + "\n")
    score_lookup = {}
    if args.score:
        targets = {}
        for raw in args.score:
            try:
                target = Decimal(raw)
            except InvalidOperation as exc:
                raise ValueError(f"Invalid leaderboard score {raw!r}.") from exc
            if not target.is_finite():
                raise ValueError(f"Invalid leaderboard score {raw!r}.")
            targets[target] = format(target, "f")
        active = set(targets)
        matches = {key: [] for key in targets.values()}
        scanned = 0
        token = None
        with api.build_kaggle_client() as client:
            while active:
                request = ApiGetLeaderboardRequest()
                request.competition_name = COMPETITION
                request.page_size = 200
                request.page_token = token
                page = retry(lambda: client.competitions.competition_api_client.get_leaderboard(request))
                page_rows = page.submissions or []
                for offset, row in enumerate(page_rows, 1):
                    if row is None:
                        continue
                    data = row.to_dict(row)
                    try:
                        row_score = Decimal(str(data.get("score")))
                    except InvalidOperation:
                        continue
                    if row_score in active:
                        matches[targets[row_score]].append({
                            "rank": scanned + offset,
                            "teamId": data.get("teamId"),
                            "teamName": data.get("teamName"),
                            "score": data.get("score"),
                            "submissionDate": data.get("submissionDate"),
                        })
                scanned += len(page_rows)
                token = page.next_page_token
                last_row = next((row for row in reversed(page_rows) if row is not None), None)
                if last_row is None:
                    break
                last_score = Decimal(str(last_row.score))
                active = {target for target in active if last_score >= target}
                if not token:
                    break
        score_lookup = {"checked_at_utc": now(), "source": snapshot["source"],
                        "scope": "Paginated public leaderboard; exact decimal score matches",
                        "scanned_rows": scanned,
                        "scores": {key: {"rows": matches[key], "match_count": len(matches[key])}
                                   for key in targets.values()}}
        path = root / "knowledge" / "leaderboard-scores.json"
        with refresh_lock(root):
            previous = read_json(path) if path.is_file() else {}
            scores = dict(previous.get("scores", {}))
            for key, result in score_lookup["scores"].items():
                scores[key] = {**result, "checked_at_utc": score_lookup["checked_at_utc"],
                               "scanned_rows": scanned}
            write_atomic(path, json.dumps({**score_lookup, "scores": scores}, ensure_ascii=False, indent=2) + "\n")
    print(json.dumps({"public_leader": items[0]["teamName"], "score": items[0]["score"],
                      "as_of_utc": snapshot["as_of_utc"], "team_lookup": lookup,
                      "score_lookup": score_lookup}, ensure_ascii=False))


def refresh(api, root, args):
    with refresh_lock(root):
        path = root / "knowledge" / "inventory.json"
        old = read_json(path) if path.exists() else {}
        if args.max_age_hours and old:
            age = datetime.now(timezone.utc) - datetime.fromisoformat(old["checked_at_utc"])
            if 0 <= age.total_seconds() < args.max_age_hours * 3600 and old.get("page_count_limit_per_view", 0) >= args.pages:
                print(f"Using the complete snapshot from {old['checked_at_utc']}.")
                return
        records = dict(old.get("notebooks", {}))
        views = {}
        latest_runs = {}
        for order, size in VIEWS.items():
            refs = []
            for page in range(1, args.pages + 1):
                batch = retry(lambda: api.kernels_list(page=page, page_size=size, competition=COMPETITION, sort_by=order))
                if not batch and page == 1:
                    raise ValueError(f"Empty required view: {order}")
                for item in batch or []:
                    row = item.to_dict(item)
                    ref = row["ref"]
                    if not REF.fullmatch(ref):
                        raise ValueError(f"Unexpected ref {ref!r}")
                    run = row.get("lastRunTime")
                    if not run:
                        raise ValueError(f"Missing list timestamp for {ref}")
                    latest_runs[ref] = max(run, latest_runs.get(ref, ""))
                    records[ref] = {**records.get(ref, {}), "title": row["title"], "list_last_run": latest_runs[ref]}
                    refs.append(ref)
                if len(batch or []) < size:
                    break
            views[order] = list(dict.fromkeys(refs))
        pages = official_pages(api, root)
        metric, source = kernel(api, METRIC)
        metric_path = root / ".cache" / "official" / (metric["source_sha256"] + ".ipynb")
        if not metric_path.is_file():
            write_atomic(metric_path, source)
        prior = old.get("notebooks", {})
        added = sorted(set(latest_runs) - set(prior))
        rerun = sorted(ref for ref in latest_runs if ref in prior and prior[ref]["list_last_run"] != latest_runs[ref])
        old_pages = old.get("official_pages", {})
        changed_pages = sorted(n for n in set(pages) | set(old_pages) if pages.get(n) != old_pages.get(n))
        metric_changed = (old.get("official_metric", {}).get("source_sha256"), old.get("official_metric", {}).get("version")) != (metric["source_sha256"], metric["version"])
        at = now()
        delta = {"first_seen": added, "changed_run": rerun, "changed_pages": changed_pages, "metric_changed": metric_changed}
        if any(delta.values()):
            changes = {"checked_at_utc": at, **delta, "previous_pages": {n: old_pages.get(n) for n in changed_pages},
                       "pages": {n: pages.get(n) for n in changed_pages}, "metric": metric["source_sha256"]}
            record = json.dumps(changes, ensure_ascii=False, indent=2, sort_keys=True) + "\n"
            # Write the immutable change record first. A retried refresh can always recreate the index.
            change_path = root / "knowledge" / "changes" / (at.replace(":", "-") + "-" + digest(record)[:10] + ".json")
            write_atomic(change_path, record)
        output = {"schema": 1, "checked_at_utc": at, "competition": COMPETITION, "page_count_limit_per_view": args.pages,
                  "official_pages": pages, "official_metric": metric, "views": views, "notebooks": records}
        write_atomic(path, json.dumps(output, ensure_ascii=False, indent=2, sort_keys=True) + "\n")
        print(json.dumps({"checked_at_utc": at, "views": {k: len(v) for k,v in views.items()}, "distinct_seen": len(records),
                          **delta}, ensure_ascii=False, indent=2))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", help="qcc-watch marketplace directory, used for fresh project data")
    commands = parser.add_subparsers(dest="command", required=True)
    r = commands.add_parser("refresh", help="Refresh index and official rules/metric fingerprints")
    r.add_argument("--pages", type=int, default=1, choices=range(1, 11), metavar="1..10")
    r.add_argument("--max-age-hours", type=float, default=0, help="Reuse a complete snapshot younger than N hours")
    i = commands.add_parser("inspect", help="Show a public notebook as text; cell numbering starts at one")
    i.add_argument("ref")
    i.add_argument("--cell", type=int, nargs="+")
    i.add_argument("--save", action="store_true", help="Keep the unexecuted source in the local ignored cache")
    i.add_argument("--log", action="store_true", help="Save only the latest published session text log, if available")
    p = commands.add_parser("pending", help="List changed and unreviewed sources from the local index")
    p.add_argument("--limit", type=int, default=10)
    rv = commands.add_parser("record", help="Tie a written method review to the exact public source")
    rv.add_argument("ref")
    rv.add_argument("--sha", required=True, help="SHA-256 printed by inspect")
    rv.add_argument("--note", required=True, help="Markdown file relative to knowledge/, optionally with #anchor")
    commands.add_parser("discussions", help="Index recent public competition discussions, including sticky topics")
    lb = commands.add_parser("leaderboard", help="Capture the public leaderboard top five and optionally look up exact teams")
    lb.add_argument("--team", action="append", default=[], help="Look up an exact public team name; repeat to query several teams")
    lb.add_argument("--score", action="append", default=[], help="Collect every public leaderboard row with an exact score; repeat for additional scores")
    args = parser.parse_args()
    root = root_at(args.root)
    if args.command == "pending":
        pending(root, args.limit)
        return
    from kaggle.api.kaggle_api_extended import KaggleApi
    api = KaggleApi()
    api.authenticate()
    if args.command == "inspect":
        inspect_kernel(api, root, args)
    elif args.command == "record":
        record_review(api, root, args)
    elif args.command == "discussions":
        discussions(api, root)
    elif args.command == "leaderboard":
        leaderboard(api, root, args)
    else:
        refresh(api, root, args)


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        print(f"{type(error).__name__}: {error}", file=sys.stderr)
        sys.exit(1)
