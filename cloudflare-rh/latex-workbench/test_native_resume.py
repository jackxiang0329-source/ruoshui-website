"""Same-workspace admission and replacement; no container required."""
import hashlib
import os
from pathlib import Path
import tempfile
import unittest

from native_resume import inspect_tree, resume_sources, permitted_sources


def sha(data):
    return hashlib.sha256(data).hexdigest()


class ResumeTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        root = Path(self.temp.name)
        self.project, self.staged = root / "project", root / "staged"
        self.main = "book/main.tex"
        self.chapter = "book/chapter.tex"
        self.before = {self.main: sha(b"main"), self.chapter: sha(b"old")}
        for tree, content in ((self.project, b"old"), (self.staged, b"new")):
            (tree / "book").mkdir(parents=True)
            (tree / self.main).write_bytes(b"main")
            (tree / self.chapter).write_bytes(content)
        for suffix in (".pdf", ".aux", ".fls", ".fdb_latexmk"):
            (self.project / ("book/main" + suffix)).write_bytes(suffix.encode())

    def resume(self):
        return resume_sources(self.project, self.staged, self.before, self.main, "xelatex")

    def test_replacement_and_database_preservation(self):
        before_stat = (self.project / self.main).stat()
        result = self.resume()
        self.assertEqual(result, {"schema": 1, "changed": [self.chapter],
                                  "baselineDatabaseSha256": sha(b".fdb_latexmk")})
        self.assertEqual((self.project / self.chapter).read_bytes(), b"new")
        self.assertEqual((self.project / self.main).stat().st_ino, before_stat.st_ino)
        self.assertEqual((self.project / "book/main.fdb_latexmk").read_bytes(), b".fdb_latexmk")
        self.assertTrue((self.staged / self.main).exists())
        self.assertFalse((self.staged / self.chapter).exists())

    def test_modified_original_and_missing_database(self):
        (self.project / self.main).write_bytes(b"tampered")
        with self.assertRaisesRegex(ValueError, "modified original"):
            self.resume()
        self.assertEqual((self.project / self.chapter).read_bytes(), b"old")
        (self.project / self.main).write_bytes(b"main")
        (self.project / "book/main.fdb_latexmk").unlink()
        with self.assertRaisesRegex(ValueError, "lacks generated"):
            self.resume()

    def test_unexpected_state_and_links(self):
        for path, symlink in (("book/other.aux", False), ("book/main.xdv", True)):
            p = self.project / path
            if symlink:
                p.symlink_to(self.project / self.main)
            else:
                p.write_bytes(b"unexpected")
            with self.subTest(path=path), self.assertRaisesRegex(ValueError, "Unexpected persistent"):
                self.resume()
            p.unlink()
        os.link(self.project / self.main, self.project / "book/main.xdv")
        with self.assertRaisesRegex(ValueError, "Unexpected persistent"):
            self.resume()

    def test_staging_state_and_source_admission(self):
        (self.staged / "book/main.aux").write_bytes(b"untrusted")
        with self.assertRaisesRegex(ValueError, "Unexpected persistent"):
            self.resume()
        (self.staged / "book/main.aux").unlink()
        (self.staged / self.chapter).write_bytes(b"old")
        with self.assertRaisesRegex(ValueError, "Ineligible"):
            self.resume()
        for names in ([], ["../x.tex"], ["texmf/x.tex"], ["a.bib"], ["目录.tex"], ["/a.tex"]):
            self.assertFalse(permitted_sources(names))
        self.assertTrue(permitted_sources(["book/a.tex", "book/chapters/b.tex"]))


if __name__ == "__main__":
    unittest.main()
