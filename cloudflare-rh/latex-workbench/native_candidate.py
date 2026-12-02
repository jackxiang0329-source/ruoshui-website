"""Review a candidate immutable TeX Live image; never activate or delete it."""
import argparse
import json
import re
import subprocess
import sys
from pathlib import Path

from native_bridge import resolve_image, native_environment_lock
from native_environment import native_package_catalog

ROOT = Path(__file__).resolve().parent
REQUIRED = {"amsmath", "ctex", "fontspec", "unicode-math", "biblatex", "pgf",
            "latexmk", "scheme-full"}


def package_map(report, lock):
    if (report.get("schema") != 1 or report.get("release") != "2026"
            or report.get("scheme") != "scheme-full"
            or report.get("imageId") != lock["imageId"]
            or report.get("tlpdbSha256") != lock["tlpdbSha256"]):
        raise ValueError("Catalog does not match environment lock")
    rows = report.get("packages")
    if not isinstance(rows, list) or not 1 <= len(rows) <= 32768:
        raise ValueError("Invalid package catalog size")
    result = {}
    for row in rows:
        if (not isinstance(row, dict) or not isinstance(row.get("name"), str)
                or not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_.+-]{0,127}", row["name"])
                or row["name"] in result or type(row.get("revision")) is not int
                or not 0 <= row["revision"] <= 999999999
                or not isinstance(row.get("category"), str)
                or not re.fullmatch(r"[A-Za-z][A-Za-z0-9_-]{0,31}", row["category"])):
            raise ValueError("Invalid installed package record")
        result[row["name"]] = (row["revision"], row["category"])
    if not REQUIRED <= result.keys() or result["scheme-full"][1] != "Scheme":
        raise ValueError("Required installation records missing")
    return result


def compare_packages(old, new):
    changes = {k: [] for k in ("added", "removed", "updated", "downgraded", "categoryChanged")}
    for name in sorted(old.keys() | new.keys()):
        a, b = old.get(name), new.get(name)
        if a is None:
            changes["added"].append(name)
        elif b is None:
            changes["removed"].append(name)
        else:
            if b[0] > a[0]:
                changes["updated"].append(name)
            elif b[0] < a[0]:
                changes["downgraded"].append(name)
            if a[1] != b[1]:
                changes["categoryChanged"].append(name)
    return changes


def review_candidate(previous, candidate, run_matrix):
    old_lock = native_environment_lock(previous)
    new_lock = native_environment_lock(candidate)
    old = package_map(native_package_catalog(previous), old_lock)
    new = package_map(native_package_catalog(candidate), new_lock)
    changes = compare_packages(old, new)
    blockers = [k for k in ("removed", "downgraded", "categoryChanged") if changes[k]]
    matrix = "not-run"
    if run_matrix and not blockers:
        subprocess.run([sys.executable, "-u", str(ROOT / "test-native-compatibility.py"),
                        "--image", candidate], check=True, timeout=7200,
                       stdout=sys.stderr, stderr=sys.stderr)
        matrix = "passed"
        # Recheck the exact environments after testing. Never certify a tag.
        if native_environment_lock(candidate) != new_lock or native_environment_lock(previous) != old_lock:
            raise ValueError("Environment changed during candidate review")
    return {"schema": 1, "previous": old_lock, "candidate": new_lock,
            "changes": {k: {"count": len(v), "names": v[:100],
                           "omitted": max(0, len(v) - 100)} for k, v in changes.items()},
            "blockers": blockers, "compatibilityMatrix": matrix,
            "eligibleForManualReview": matrix == "passed" and not blockers,
            "activated": False}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--previous", required=True, help="Retained local rollback image")
    parser.add_argument("--candidate", required=True, help="New local candidate image")
    parser.add_argument("--run-matrix", action="store_true", help="Run actual compatibility matrix")
    args = parser.parse_args()
    report = review_candidate(resolve_image(args.previous), resolve_image(args.candidate), args.run_matrix)
    print(json.dumps(report, ensure_ascii=False, indent=2, sort_keys=True))
    if report["blockers"]:
        return 2
    if not report["eligibleForManualReview"]:
        return 3
    return 0


if __name__ == "__main__":
    sys.exit(main())
