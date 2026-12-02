"""Filesystem policy tests for the private native delivery bundle."""
import json
import tempfile
import unittest
from pathlib import Path
from native_delivery import REQUIRED, IMAGE_ARCHIVE, seal, verify

COMMIT = "a" * 40
LOCK = {"schema": 1, "release": "2026", "scheme": "scheme-full",
        "imageId": "sha256:" + "b" * 64, "tlpdbSha256": "c" * 64, "versions": {}}


class DeliveryTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        for name in REQUIRED:
            p = self.root / name
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_bytes(b"fixture")
        (self.root / "environment.json").write_text(json.dumps(LOCK))
        self.acceptance = {"schema": 1, "candidate": LOCK, "compatibilityMatrix": "passed",
                           "eligibleForManualReview": True, "blockers": [], "activated": False}
        (self.root / "acceptance.json").write_text(json.dumps(self.acceptance))

    def seal(self):
        return seal(self.root, COMMIT, "12345")

    def test_roundtrip(self):
        manifest = self.seal()
        self.assertEqual(verify(self.root), manifest)
        self.assertEqual(manifest["sourceCommit"], COMMIT)
        self.assertEqual(manifest["imageId"], LOCK["imageId"])
        self.assertEqual(set(manifest["files"]), REQUIRED)
        with self.assertRaises(FileExistsError):
            self.seal()

    def test_modified_file(self):
        self.seal()
        (self.root / "site/latex.html").write_bytes(b"changed")
        with self.assertRaisesRegex(ValueError, "changed"):
            verify(self.root)

    def test_added_file(self):
        self.seal()
        (self.root / "extra.txt").write_text("extra")
        with self.assertRaisesRegex(ValueError, "changed"):
            verify(self.root)

    def test_missing_file(self):
        self.seal()
        (self.root / IMAGE_ARCHIVE).unlink()
        with self.assertRaisesRegex(ValueError, "Incomplete"):
            verify(self.root)

    def test_symlink_rejected(self):
        (self.root / "alias").symlink_to(self.root / "site", target_is_directory=True)
        with self.assertRaisesRegex(ValueError, "symlink"):
            self.seal()

    def test_review_required(self):
        for changes in ({"compatibilityMatrix": "not-run"}, {"eligibleForManualReview": False},
                        {"candidate": {**LOCK, "imageId": "sha256:" + "d" * 64}},
                        {"blockers": ["removed"]}, {"activated": True}):
            with self.subTest(changes=changes):
                (self.root / "acceptance.json").write_text(json.dumps({**self.acceptance, **changes}))
                with self.assertRaisesRegex(ValueError, "review"):
                    self.seal()

    def test_manifest_metadata(self):
        self.seal()
        p = self.root / "delivery.json"
        m = json.loads(p.read_text())
        m["imageId"] = "sha256:" + "d" * 64
        p.write_text(json.dumps(m))
        with self.assertRaisesRegex(ValueError, "changed"):
            verify(self.root)

    def test_empty_image_rejected(self):
        (self.root / IMAGE_ARCHIVE).write_bytes(b"")
        with self.assertRaisesRegex(ValueError, "Incomplete"):
            self.seal()


if __name__ == "__main__":
    unittest.main()
