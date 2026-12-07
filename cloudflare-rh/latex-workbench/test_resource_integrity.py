import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from resource_integrity import snapshot, write_snapshot, verify_snapshot


class ResourceIntegrityTests(unittest.TestCase):
    def test_exact_transfer_and_engine_collisions(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory) / "texmf-dist"
            (root / "fonts").mkdir(parents=True)
            for kind in ("latex", "xelatex", "lualatex"):
                path = root / "tex" / kind / "sample.sty"
                path.parent.mkdir(parents=True)
                path.write_bytes(kind.encode("ascii"))
            release = Path(directory) / "release-texlive.txt"
            release.write_bytes(b"TeX Live (https://tug.org/texlive) version 2026\n")
            manifest = Path(directory) / "resource-integrity.json"
            # Readiness has independent real resource tests; only bypass it for this tiny tree.
            with patch("resource_integrity.readiness"):
                report = write_snapshot(root, release, manifest)
                self.assertEqual(len(report["files"]), 3)
                self.assertEqual(len({report["routes"][e]["sha256"] for e in ("pdf", "xe", "lua")}), 3)
                self.assertEqual(verify_snapshot(root, release, manifest), report)
                with self.assertRaises(FileExistsError):
                    write_snapshot(root, release, manifest)
                original = root / "tex" / "xelatex" / "sample.sty"
                original.write_bytes(b"XelAtEx")
                with self.assertRaisesRegex(ValueError, "integrity mismatch"):
                    verify_snapshot(root, release, manifest)
                original.write_bytes(b"xelatex")
                extra = root / "fonts" / "new.otf"
                extra.write_bytes(b"OTTOtest")
                with self.assertRaisesRegex(ValueError, "integrity mismatch"):
                    verify_snapshot(root, release, manifest)
                extra.unlink()
                release.write_bytes(b"changed")
                with self.assertRaisesRegex(ValueError, "integrity mismatch"):
                    verify_snapshot(root, release, manifest)
                release.write_bytes(b"TeX Live (https://tug.org/texlive) version 2026\n")
                original.unlink()
                original.symlink_to(root / "tex" / "latex" / "sample.sty")
                with self.assertRaisesRegex(ValueError, "integrity mismatch"):
                    verify_snapshot(root, release, manifest)
                original.unlink()
                original.write_bytes(b"xelatex")
                self.assertEqual(verify_snapshot(root, release, manifest), report)
                with patch("resource_integrity.MAX_TOTAL_BYTES", 1), self.assertRaisesRegex(ValueError, "byte budget"):
                    snapshot(root, release)


if __name__ == "__main__":
    unittest.main()
