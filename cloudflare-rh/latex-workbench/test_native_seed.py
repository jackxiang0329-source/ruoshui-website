import hashlib
import io
import stat
import unittest
import warnings
import zipfile
from native_seed import eligible_changes, seed_from_result, seed_fingerprint


def archive(entries):
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w") as z:
        for name, data in entries:
            z.writestr(name, data)
    return out.getvalue()


def hashes(files):
    return {name: hashlib.sha256(data).hexdigest() for name, data in files.items()}


class SeedTests(unittest.TestCase):
    def test_change_gate(self):
        old = {"main.tex": b"old", "chapter.tex": b"old", "refs.bib": b"ref"}
        new = {**old, "chapter.tex": b"new"}
        self.assertTrue(eligible_changes(hashes(old), hashes(new), "main.tex", "xelatex"))
        for after, main, engine in [
            (old, "main.tex", "xelatex"),
            ({**new, "extra.tex": b"x"}, "main.tex", "xelatex"),
            ({**new, "refs.bib": b"new"}, "main.tex", "xelatex"),
            (new, "missing.tex", "xelatex"),
            (new, "main.tex", "latex-dvips"),
        ]:
            self.assertFalse(eligible_changes(hashes(old), hashes(after), main, engine))
        self.assertFalse(eligible_changes({"main.tex": "bad"}, {"main.tex": "0"*64}, "main.tex", "xelatex"))

    def test_seed_allowlist(self):
        paths = {"main.tex", "chapters/one.tex"}
        data = archive([("main.aux", b"a"), ("main.toc", b"t"), ("chapters/one.aux", b"c"),
                        ("main.bbl", b"b"), ("main.fdb_latexmk", b"f"),
                        ("../escape.aux", b"x"), ("removed.aux", b"x")])
        self.assertEqual(seed_from_result(data, paths, "main.tex"),
                         {"main.aux": b"a", "main.toc": b"t", "chapters/one.aux": b"c"})

    def test_seed_limits_and_types(self):
        link = zipfile.ZipInfo("main.aux")
        link.create_system = 3
        link.external_attr = (stat.S_IFLNK | 0o777) << 16
        with warnings.catch_warnings():
            warnings.simplefilter("ignore")
            for entries in [
                [("main.aux", b"a"), ("main.aux", b"b")],
                [("main.aux", b"x" * (2*1024*1024+1))],
                [(link, b"target")],
                [(f"{i}.aux", b"") for i in range(257)],
            ]:
                with self.assertRaises(ValueError):
                    seed_from_result(archive(entries), {"main.tex"}, "main.tex")
        with self.assertRaises(ValueError):
            seed_from_result(archive([("main.aux", b"x")]), {"main.tex", "main.aux"}, "main.tex")

    def test_fingerprint(self):
        seed = {"main.aux": b"a", "main.toc": b"b"}
        self.assertEqual(seed_fingerprint(seed), seed_fingerprint(dict(reversed(list(seed.items())))))
        self.assertNotEqual(seed_fingerprint(seed), seed_fingerprint({**seed, "main.aux": b"c"}))


if __name__ == "__main__":
    unittest.main()
