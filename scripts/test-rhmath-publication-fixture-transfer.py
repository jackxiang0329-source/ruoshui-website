"""Validate the exact synthetic browser downloads before isolated native verification."""
import hashlib
import json
import os
from pathlib import Path
import re
import tempfile
import unittest

FILES = {"rhmath-publication-reference-fixture.txt": ("sha256.txt", 80 * 1024),
         "research-report.tex": ("tex-sha256.txt", 1024 * 1024),
         "research-report.zip": ("zip-sha256.txt", 2 * 1024 * 1024),
         "research-report.docx": ("docx-sha256.txt", 8 * 1024 * 1024),
         "research-report.xlsx": ("xlsx-sha256.txt", 8 * 1024 * 1024),
         "research-report.pptx": ("pptx-sha256.txt", 8 * 1024 * 1024)}


MANIFEST = "ci-evidence.json"


def verify(root, *, sealed=False):
    if not root.is_absolute() or not root.is_dir() or root.is_symlink():
        raise ValueError("Invalid browser fixture directory")
    expected = set(FILES) | {v[0] for v in FILES.values()} | ({MANIFEST} if sealed else set())
    if {p.name for p in root.iterdir()} != expected:
        raise ValueError("Browser fixture inventory differs from expected downloads")
    for name, (receipt, maximum) in FILES.items():
        p, h = root / name, root / receipt
        if any(x.is_symlink() or not x.is_file() for x in (p, h)):
            raise ValueError("Fixture must consist of regular files")
        if not 0 < p.stat().st_size <= maximum or h.stat().st_size != 65:
            raise ValueError("Invalid fixture length: " + name)
        digest = h.read_bytes()
        if re.fullmatch(rb"[0-9a-f]{64}\n", digest) is None:
            raise ValueError("Invalid digest receipt: " + name)
        if hashlib.sha256(p.read_bytes()).hexdigest().encode() + b"\n" != digest:
            raise ValueError("Browser fixture digest mismatch: " + name)
    return len(FILES)


def identity(env=os.environ):
    value = {k: env.get(k, "") for k in ("GITHUB_SHA", "GITHUB_RUN_ID", "GITHUB_RUN_ATTEMPT")}
    if not re.fullmatch(r"[0-9a-f]{40}", value["GITHUB_SHA"]) or not all(re.fullmatch(r"[1-9][0-9]*", value[k]) for k in ("GITHUB_RUN_ID", "GITHUB_RUN_ATTEMPT")):
        raise ValueError("Invalid workflow identity")
    return value


def evidence(root, who, *, sealed=False):
    verify(root, sealed=sealed)
    names = set(FILES) | {v[0] for v in FILES.values()}
    rows = {}
    for name in sorted(names):
        raw = (root / name).read_bytes()
        rows[name] = {"bytes": len(raw), "sha256": hashlib.sha256(raw).hexdigest()}
    return {"schema": "rhmath-publication-ci-evidence/1", "identity": who, "files": rows}


def seal(root, who):
    report = evidence(root, who)
    with (root / MANIFEST).open("x", encoding="utf-8") as handle:
        json.dump(report, handle, sort_keys=True, indent=2)
    return report


def verify_sealed(root, who):
    report = evidence(root, who, sealed=True)
    path = root / MANIFEST
    if path.is_symlink() or not path.is_file() or not 0 < path.stat().st_size <= 16384:
        raise ValueError("Invalid evidence manifest")
    if json.loads(path.read_text(encoding="utf-8")) != report:
        raise ValueError("CI identity or evidence manifest mismatch")
    return report


class TransferTests(unittest.TestCase):
    def test_inventory_and_digest(self):
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            for name, (receipt, _) in FILES.items():
                raw = name.encode()
                (root / name).write_bytes(raw)
                (root / receipt).write_bytes(hashlib.sha256(raw).hexdigest().encode() + b"\n")
            self.assertEqual(verify(root), 6)
            p = root / "research-report.docx"
            original = p.read_bytes()
            p.write_bytes(b"changed")
            with self.assertRaisesRegex(ValueError, "digest mismatch"):
                verify(root)
            p.write_bytes(original)
            (root / "extra").touch()
            with self.assertRaisesRegex(ValueError, "inventory"):
                verify(root)
            (root / "extra").unlink()
            h = root / "docx-sha256.txt"
            receipt = h.read_bytes()
            h.unlink()
            with self.assertRaisesRegex(ValueError, "inventory"):
                verify(root)
            h.write_bytes(receipt)
            p.unlink()
            p.symlink_to(h)
            with self.assertRaisesRegex(ValueError, "regular files"):
                verify(root)


    def test_run_identity_and_tamper(self):
        who = identity({"GITHUB_SHA": "a" * 40, "GITHUB_RUN_ID": "123", "GITHUB_RUN_ATTEMPT": "1"})
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            for name, (receipt, _) in FILES.items():
                raw = name.encode()
                (root / name).write_bytes(raw)
                (root / receipt).write_bytes(hashlib.sha256(raw).hexdigest().encode() + b"\n")
            report = seal(root, who)
            self.assertEqual(verify_sealed(root, who), report)
            for key, value in [("GITHUB_SHA", "b" * 40), ("GITHUB_RUN_ID", "124"), ("GITHUB_RUN_ATTEMPT", "2")]:
                with self.assertRaisesRegex(ValueError, "identity"):
                    verify_sealed(root, {**who, key: value})
            # Changing both a download and its receipt must not bypass the seal.
            name = "research-report.tex"
            (root / name).write_bytes(b"changed")
            (root / FILES[name][0]).write_bytes(hashlib.sha256(b"changed").hexdigest().encode() + b"\n")
            with self.assertRaisesRegex(ValueError, "manifest mismatch"):
                verify_sealed(root, who)

    def test_invalid_identity(self):
        valid = {"GITHUB_SHA": "a" * 40, "GITHUB_RUN_ID": "123", "GITHUB_RUN_ATTEMPT": "1"}
        for key, value in [("GITHUB_SHA", "bad"), ("GITHUB_RUN_ID", "0"), ("GITHUB_RUN_ATTEMPT", "")]:
            with self.assertRaisesRegex(ValueError, "identity"):
                identity({**valid, key: value})


if __name__ == "__main__":
    import sys
    if sys.argv[1:] == ["--self-test"]:
        unittest.main(argv=[sys.argv[0]])
    elif sys.argv[1:] == ["--seal"]:
        report = seal(Path(os.environ["RHMATH_PUBLICATION_REFERENCE_OUTPUT"]), identity())
        print("PASS: sealed browser evidence", report["identity"], flush=True)
    elif not sys.argv[1:]:
        report = verify_sealed(Path(os.environ["RHMATH_PUBLICATION_REFERENCE_INPUT"]), identity())
        print("PASS: verified sealed browser evidence", report["identity"], len(report["files"]), "files", flush=True)
    else:
        raise SystemExit("Unsupported arguments")
