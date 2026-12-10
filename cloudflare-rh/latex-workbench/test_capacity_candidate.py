"""Synthetic artifact tests with the real Node WASM validator."""
import hashlib
from pathlib import Path
import subprocess
import tempfile
import unittest
from unittest.mock import patch

from capacity_candidate import candidate_identities, expected_runtime


def leb(number):
    result = []
    while True:
        part = number & 127
        number >>= 7
        result.append(part | (128 if number else 0))
        if not number:
            return bytes(result)


def wasm(maximum):
    payload = b"\x01\x01" + leb(1024) + leb(maximum)
    return b"\0asm\x01\0\0\0\x05" + leb(len(payload)) + payload


def meta(data):
    return {"bytes": len(data), "sha256": hashlib.sha256(data).hexdigest()}


class CapacityCandidateTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        self.base = {"busytex.js": meta(b"baseline"), "busytex.wasm": meta(wasm(9216))}
        self.pair = {"busytex.js": b"experimental JS fixture", "busytex.wasm": wasm(16384)}
        self.write_pair()

    def write_pair(self):
        for name, data in self.pair.items():
            (self.root / name).write_bytes(data)
        (self.root / "SHA256SUMS").write_text(
            "".join(meta(data)["sha256"] + "  " + name + "\n" for name, data in self.pair.items()), encoding="ascii")

    def test_candidate(self):
        self.assertEqual(candidate_identities(self.root, self.base), {n: meta(v) for n, v in self.pair.items()})

    def test_tampered_pair(self):
        (self.root / "busytex.js").write_bytes(b"tampered")
        with self.assertRaisesRegex(ValueError, "checksum mismatch"):
            candidate_identities(self.root, self.base)

    def test_baseline_reuse(self):
        self.pair["busytex.js"] = b"baseline"
        self.write_pair()
        with self.assertRaisesRegex(ValueError, "baseline reuse"):
            candidate_identities(self.root, self.base)

    def test_wrong_memory(self):
        self.pair["busytex.wasm"] = wasm(12288)
        self.write_pair()
        with self.assertRaises(subprocess.CalledProcessError):
            candidate_identities(self.root, self.base)

    def test_duplicate_checksum(self):
        p = self.root / "SHA256SUMS"
        p.write_text(p.read_text() + p.read_text())
        with self.assertRaisesRegex(ValueError, "checksum list"):
            candidate_identities(self.root, self.base)

    def test_unknown_path(self):
        p = self.root / "SHA256SUMS"
        p.write_text(p.read_text() + "a" * 64 + "  ../other.js\n")
        with self.assertRaisesRegex(ValueError, "checksum list"):
            candidate_identities(self.root, self.base)

    def test_symlink(self):
        p = self.root / "busytex.js"
        p.rename(self.root / "elsewhere.js")
        p.symlink_to(self.root / "elsewhere.js")
        with self.assertRaisesRegex(ValueError, "Invalid experimental artifact"):
            candidate_identities(self.root, self.base)

    def test_fixed_baseline(self):
        original = {**self.base, "texlive-extra.js": meta(b"fixed loader")}
        with patch("capacity_candidate.fixed_assets", return_value=original):
            self.assertEqual(expected_runtime(self.root, original, original.keys()),
                             {**original, **{n: meta(v) for n, v in self.pair.items()}})
            with self.assertRaisesRegex(ValueError, "committed fixed pins"):
                expected_runtime(self.root, {**original, "texlive-extra.js": meta(b"wrong")}, original.keys())


if __name__ == "__main__":
    unittest.main()
