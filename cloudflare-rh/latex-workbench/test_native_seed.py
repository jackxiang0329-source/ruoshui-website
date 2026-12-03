import hashlib
import io
import stat
import unittest
import warnings
import zipfile
from native_seed import eligible_changes, seed_from_result, seed_fingerprint, prefix_seed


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

    def test_prefix_seed_preserves_document_order(self):
        main = "book/main.tex"
        old = hashes({main: b"main", "book/z.tex": b"z", "book/a.tex": b"a",
                      "book/m.tex": b"m", "book/refs.bib": b"refs"})
        seed = {"book/main.aux": b"\\relax\n\\@input{z.aux}\n\\@input{a.aux}\n\\@input{m.aux}\n",
                "book/z.aux": b"z aux", "book/a.aux": b"a aux", "book/m.aux": b"m aux",
                "book/main.toc": b"toc", "book/main.lof": b"lof"}
        edited = {**old, "book/m.tex": "f" * 64}
        selected, report = prefix_seed(seed, old, edited, main, "xelatex")
        self.assertEqual(selected, {"book/z.aux": b"z aux", "book/a.aux": b"a aux"})
        self.assertEqual(report["retained"], ["book/z.aux", "book/a.aux"])
        self.assertEqual(report["discarded"], ["book/m.aux", "book/main.aux", "book/main.lof", "book/main.toc"])
        self.assertEqual(report["reason"], "unchanged-prefix")
        selected, report = prefix_seed(seed, old, {**edited, "book/a.tex": "e" * 64}, main, "xelatex")
        self.assertEqual(set(selected), {"book/z.aux"})
        selected, report = prefix_seed(seed, old, {**edited, "book/z.tex": "e" * 64}, main, "xelatex")
        self.assertEqual(selected, {})
        self.assertEqual(report["reason"], "first-chapter-changed")
        selected, report = prefix_seed(seed, old, {**edited, main: "e" * 64}, main, "xelatex")
        self.assertEqual(selected, {})
        self.assertEqual(report["reason"], "main-changed")

    def test_prefix_seed_fails_closed(self):
        main = "main.tex"
        old = hashes({main: b"main", "a.tex": b"a", "b.tex": b"b", "inline.tex": b"inline"})
        new = {**old, "b.tex": "f" * 64}
        seed = {"main.aux": b"\\@input{a.aux}\n\\@input{b.aux}\n",
                "a.aux": b"a aux", "b.aux": b"b aux"}
        cases = [
            ({k: v for k, v in seed.items() if k != "main.aux"}, new, "main-aux-missing"),
            ({**seed, "main.aux": b"\\@input{a.aux}\n\\@input{a.aux}\n"}, new, "ambiguous-include-order"),
            ({**seed, "main.aux": b"\\@input{../a.aux}\n\\@input{b.aux}\n"}, new, "ambiguous-include-order"),
            ({**seed, "main.aux": b"\\@input{a.aux} % comment\n\\@input{b.aux}\n"}, new, "ambiguous-include-order"),
            ({**seed, "a.aux": b"\\@input{nested.aux}"}, new, "nested-aux-input"),
            (seed, {**new, "inline.tex": "e" * 64}, "unmapped-source-change"),
            ({**seed, "inline.aux": b"orphan"}, new, "ambiguous-include-order"),
        ]
        for candidate, edited, reason in cases:
            with self.subTest(reason=reason):
                selected, report = prefix_seed(candidate, old, edited, main, "xelatex")
                self.assertEqual(selected, {})
                self.assertEqual(report["reason"], reason)
                self.assertEqual(report["discarded"], sorted(candidate))
        with self.assertRaises(ValueError):
            prefix_seed(seed, old, {**new, "added.tex": "f" * 64}, main, "xelatex")

    def test_fingerprint(self):
        seed = {"main.aux": b"a", "main.toc": b"b"}
        self.assertEqual(seed_fingerprint(seed), seed_fingerprint(dict(reversed(list(seed.items())))))
        self.assertNotEqual(seed_fingerprint(seed), seed_fingerprint({**seed, "main.aux": b"c"}))


if __name__ == "__main__":
    unittest.main()
