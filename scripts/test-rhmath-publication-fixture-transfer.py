"""Validate the exact synthetic browser downloads before isolated native verification."""
import hashlib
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


def verify(root):
    if not root.is_absolute() or not root.is_dir() or root.is_symlink():
        raise ValueError("Invalid browser fixture directory")
    expected = set(FILES) | {v[0] for v in FILES.values()}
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


if __name__ == "__main__":
    import sys
    if sys.argv[1:] == ["--self-test"]:
        unittest.main(argv=[sys.argv[0]])
    elif not sys.argv[1:]:
        print("PASS: verified exact browser download inventory and SHA-256 receipts:", verify(Path(os.environ["RHMATH_PUBLICATION_REFERENCE_INPUT"])), flush=True)
    else:
        raise SystemExit("Unsupported arguments")
