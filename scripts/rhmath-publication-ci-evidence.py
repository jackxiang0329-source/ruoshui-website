"""Bind synthetic, actual browser-downloaded publication files to a single CI checkout."""
import hashlib
import json
import os
from pathlib import Path
import re
import sys
import tempfile
from types import MappingProxyType

LIMITS = MappingProxyType({
    "rhmath-publication-reference-fixture.txt": 80 * 1024,
    "sha256.txt": 128,
    **{f"research-report.{ext}": limit for ext, limit in (
        ("tex", 1024 * 1024), ("zip", 20 * 1024 * 1024),
        ("docx", 20 * 1024 * 1024), ("xlsx", 20 * 1024 * 1024),
        ("pptx", 20 * 1024 * 1024))},
    **{f"{ext}-sha256.txt": 128 for ext in ("tex", "zip", "docx", "xlsx", "pptx")},
})
MANIFEST = "ci-evidence.json"

def need(ok, message):
    if not ok:
        raise ValueError(message)

def identity():
    value = {key: os.environ[key] for key in ("GITHUB_SHA", "GITHUB_RUN_ID", "GITHUB_RUN_ATTEMPT")}
    need(re.fullmatch(r"[0-9a-f]{40}", value["GITHUB_SHA"]) and
         all(re.fullmatch(r"[1-9][0-9]*", value[k]) for k in ("GITHUB_RUN_ID", "GITHUB_RUN_ATTEMPT")),
         "Invalid workflow identity")
    return value

def read_bounded(path, limit):
    need(not path.is_symlink() and path.is_file() and 0 < path.stat().st_size <= limit,
         "Invalid evidence file: " + path.name)
    data = path.read_bytes()
    need(0 < len(data) <= limit, "Evidence size changed: " + path.name)
    return data

def inspect(root, expected_identity, sealed):
    need(root.is_absolute() and root.is_dir() and not root.is_symlink(), "Invalid evidence directory")
    need({p.name for p in root.iterdir()} == set(LIMITS) | ({MANIFEST} if sealed else set()),
         "Unexpected or missing evidence files")
    rows = {}
    for name, limit in LIMITS.items():
        data = read_bounded(root / name, limit)
        rows[name] = {"bytes": len(data), "sha256": hashlib.sha256(data).hexdigest()}
    for name in ("rhmath-publication-reference-fixture.txt", *("research-report." + ext for ext in ("tex", "zip", "docx", "xlsx", "pptx"))):
        digest_name = "sha256.txt" if name.endswith("fixture.txt") else name.rsplit(".", 1)[1] + "-sha256.txt"
        need(read_bounded(root / digest_name, 128).decode("ascii").strip() == rows[name]["sha256"],
             "Original browser digest mismatch: " + name)
    return {"schema": "rhmath-publication-ci-evidence/1", "identity": expected_identity, "files": rows}

def seal(root, expected_identity):
    result = inspect(root, expected_identity, False)
    with (root / MANIFEST).open("x", encoding="utf-8") as handle:
        json.dump(result, handle, sort_keys=True, indent=2)
    return result

def verify(root, expected_identity):
    actual = inspect(root, expected_identity, True)
    declared = json.loads(read_bounded(root / MANIFEST, 16 * 1024))
    need(actual == declared, "CI identity or evidence manifest mismatch")
    return actual

def self_test():
    who = {"GITHUB_SHA": "a" * 40, "GITHUB_RUN_ID": "1", "GITHUB_RUN_ATTEMPT": "1"}
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        for name in LIMITS:
            if name.endswith("sha256.txt"):
                continue
            raw = name.encode()
            (root / name).write_bytes(raw)
            digest_name = "sha256.txt" if name.endswith("fixture.txt") else name.rsplit(".", 1)[1] + "-sha256.txt"
            (root / digest_name).write_text(hashlib.sha256(raw).hexdigest(), encoding="ascii")
        expected = seal(root, who)
        need(verify(root, who) == expected, "Roundtrip failed")
        def rejects(fn):
            try:
                fn()
            except (ValueError, OSError):
                return
            raise AssertionError("Tampered evidence accepted")
        rejects(lambda: verify(root, {**who, "GITHUB_RUN_ATTEMPT": "2"}))
        path = root / "research-report.tex"
        raw = path.read_bytes()
        path.write_bytes(raw + b" ")
        rejects(lambda: verify(root, who))
        path.write_bytes(raw)
        (root / "extra.txt").write_text("unexpected")
        rejects(lambda: verify(root, who))
        (root / "extra.txt").unlink()
        path.unlink()
        rejects(lambda: verify(root, who))
        path.write_bytes(raw)
        need(verify(root, who) == expected, "Restored evidence failed")
    print("PASS: same-run evidence identity, exact files, digests and tamper rejection")

if __name__ == "__main__":
    if len(sys.argv) != 2 or sys.argv[1] not in ("seal", "verify", "self-test"):
        raise SystemExit("Usage: rhmath-publication-ci-evidence.py seal|verify|self-test")
    if sys.argv[1] == "self-test":
        self_test()
    else:
        result = (seal if sys.argv[1] == "seal" else verify)(Path(os.environ["RHMATH_PUBLICATION_REFERENCE_INPUT"]), identity())
        print("PASS: publication CI evidence", result["identity"], len(result["files"]), "files")
