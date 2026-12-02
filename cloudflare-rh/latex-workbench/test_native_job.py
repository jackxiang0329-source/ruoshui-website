"""Pure ZIP validation tests; these do not invoke the native compiler."""
import io
import pathlib
import stat
import tempfile
import unittest
import zipfile
from native_job import unpack_project, safe_path, read_regular

def bundle(entries):
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w") as z:
        for name, content in entries:
            z.writestr(name, content)
    return out.getvalue()

class JobTests(unittest.TestCase):
    def unpack(self, entries, main="main.tex"):
        with tempfile.TemporaryDirectory() as directory:
            return unpack_project(bundle(entries), pathlib.Path(directory), main).read_bytes()

    def test_valid(self):
        self.assertEqual(self.unpack([("book/main.tex", b"test"), ("book/章节.tex", b"x")], "book/main.tex"), b"test")

    def test_paths(self):
        for name in ("../main.tex", "/main.tex", "a/../b", "a\\b", "a//b", "a\x00b", "C:/a", "a/.", "a/ "):
            with self.subTest(name=name), self.assertRaises(ValueError):
                safe_path(name)

    def test_duplicate(self):
        with self.assertRaises(ValueError):
            self.unpack([("main.tex", b"a"), ("main.tex", b"b")])

    def test_symlink(self):
        entry = zipfile.ZipInfo("evil.tex")
        entry.create_system = 3
        entry.external_attr = (stat.S_IFLNK | 0o777) << 16
        with self.assertRaises(ValueError):
            self.unpack([("main.tex", b"a"), (entry, b"/etc/passwd")])

    def test_conflict(self):
        for entries in ([("a", b"a"), ("a/b", b"b")], [("a/b", b"b"), ("a", b"a")]):
            with self.assertRaises(ValueError):
                self.unpack([("main.tex", b"a"), *entries])

    def test_stale_outputs(self):
        for name in ("main.pdf", "main.aux", "main.log", "main.fdb_latexmk", "main.synctex.gz"):
            with self.assertRaises(ValueError):
                self.unpack([("main.tex", b"a"), (name, b"old")])

    def test_missing(self):
        with self.assertRaises(ValueError):
            self.unpack([("other.tex", b"x")])

    def test_read_regular(self):
        with tempfile.TemporaryDirectory() as d:
            p = pathlib.Path(d) / "a"
            p.write_bytes(b"123")
            self.assertEqual(read_regular(p, 3), b"123")
            with self.assertRaises(ValueError):
                read_regular(p, 2)
            s = pathlib.Path(d) / "symlink"
            s.symlink_to(p)
            with self.assertRaises(OSError):
                read_regular(s, 10)

if __name__ == "__main__":
    unittest.main()
