"""Bounded native SyncTeX query policy and real offline CLI fixture."""
import gzip
import hashlib
import io
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest
import zipfile

from native_sync_query import source_aliases, query_snapshot, read_snapshot, blocks, validate_sync_header

MAIN = "book/main.tex"
FIRST = "book/chapters/one.tex"
SECOND = "book/chapters/two.tex"
DIGEST = "a" * 64
PDF = b"%PDF-1.7\n" + b" " * 100 + b"\n%%EOF\n"
RAW = ("SyncTeX Version:1\nInput:1:/work/probe/book/./main.tex\n"
       "Input:2:/work/probe/book/./chapters/one.tex\nOutput:pdf\n"
       "Content:\n{1\n}1\nInput:3:/work/probe/book/./chapters/two.tex\n"
       "Input:4:/usr/share/texlive/texmf-dist/tex/latex/article.cls\n{2\n}2\n")


def result(pdf=PDF, raw=RAW, **changes):
    meta = {"schema": 2, "main": MAIN, "engine": "xelatex", "projectSha256": DIGEST,
            "status": "compiled", "exitCode": 0, "pdfBytes": len(pdf),
            "versions": {e: "TeX Live 2026" for e in ("pdflatex", "xelatex", "lualatex")}, **changes}
    deps = {"entries": [{"kind": "project", "path": p} for p in (MAIN, FIRST, SECOND)]}
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        for name, data in (("result.json", json.dumps(meta)), ("dependencies.json", json.dumps(deps)),
                           ("main.pdf", pdf), ("main.synctex.gz", gzip.compress(raw.encode()))):
            z.writestr(name, data)
    return out.getvalue()


class NativeQueryTests(unittest.TestCase):
    def test_interleaved_inputs(self):
        aliases = source_aliases(RAW, MAIN, {MAIN, FIRST, SECOND})
        self.assertEqual(set(aliases), {MAIN, FIRST, SECOND})
        self.assertEqual(aliases[SECOND], {"/work/probe/book/./chapters/two.tex"})
        self.assertNotIn("article.cls", aliases)
        for extra in ("Input:1:/work/other/book/main.tex\n",
                      "Input:9:/work/other/book/main.tex\n"):
            with self.assertRaises(ValueError):
                source_aliases(RAW + extra, MAIN, {MAIN, FIRST, SECOND})

    def test_snapshot_identity_and_format(self):
        pdf, _, aliases = read_snapshot(result(), MAIN, "xelatex", DIGEST)
        self.assertEqual(pdf, PDF)
        self.assertIn(SECOND, aliases)
        for archive in (result(projectSha256="b" * 64), result(status="failed"),
                        result(pdfBytes=1), result(raw=RAW.replace("Output:pdf", "Output:dvi"))):
            with self.assertRaises(ValueError):
                read_snapshot(archive, MAIN, "xelatex", DIGEST)
        with self.assertRaises(ValueError):
            read_snapshot(result(), MAIN, "latex-dvips", DIGEST)

    def test_standard_xdv_header_only_for_xelatex(self):
        raw = RAW.replace("Output:pdf", "Output:xdv\nMagnification:1000\nUnit:1\n"
                          "X Offset:4736287\nY Offset:4736287")
        pdf, sync, aliases = read_snapshot(result(raw=raw), MAIN, "xelatex", DIGEST)
        self.assertEqual(pdf, PDF)
        self.assertEqual(gzip.decompress(sync).decode(), raw)
        self.assertIn(SECOND, aliases)
        self.assertEqual(validate_sync_header(raw.replace("\n", "\r\n"), "xelatex"), "xdv")
        for engine in ("pdflatex", "lualatex"):
            with self.assertRaisesRegex(ValueError, "Output"):
                read_snapshot(result(raw=raw, engine=engine), MAIN, engine, DIGEST)
        for original, replacement in (
            ("Output:xdv", "Output:dvi"), ("Output:xdv", "Output:xdv\nOutput:xdv"),
            ("SyncTeX Version:1", "SyncTeX Version:2"), ("Unit:1", "Unit:2"),
            ("Magnification:1000", "Magnification:1200"),
            ("X Offset:4736287", "X Offset:0"), ("Y Offset:4736287", "Y Offset:4736288"),
            ("Y Offset:4736287\n", ""), ("Content:", "NotContent:"),
        ):
            with self.subTest(original=original, replacement=replacement), self.assertRaises(ValueError):
                read_snapshot(result(raw=raw.replace(original, replacement)), MAIN, "xelatex", DIGEST)
        with self.assertRaisesRegex(ValueError, "Output"):
            validate_sync_header(RAW.replace("Output:pdf\n", "") + "Output:pdf\n", "xelatex")
        with self.assertRaisesRegex(ValueError, "Unit"):
            validate_sync_header(RAW.replace("Content:", "Unit:1\nUnit:1\nContent:"), "pdflatex")

    def test_reject_invalid_queries(self):
        with tempfile.TemporaryDirectory() as d:
            for kwargs in ({"source": "../secret", "line": 1}, {"source": "article.cls", "line": 1},
                           {"source": FIRST, "line": 0}, {"source": FIRST, "line": 3, "page": 1},
                           {"page": 1, "x": float("nan"), "y": 0}, {"page": 0, "x": 1, "y": 1}):
                with self.subTest(kwargs=kwargs), self.assertRaises(ValueError):
                    query_snapshot(result(), MAIN, "xelatex", DIGEST, root=Path(d), env={}, **kwargs)

    def test_blocks(self):
        self.assertEqual(blocks("SyncTeX Warning: No tag\n"), [])
        self.assertEqual(blocks("SyncTeX result begin\nPage:1\nx:1\nPage:2\nx:2\nSyncTeX result end\n"),
                         [{"Page": "1", "x": "1"}, {"Page": "2", "x": "2"}])
        with self.assertRaises(ValueError):
            blocks("SyncTeX result begin\nPage:1\n")

    @unittest.skipUnless(all(shutil.which(x) for x in ("xelatex", "synctex", "pdfinfo")), "Native tools unavailable")
    def test_real_cli_round_trip(self):
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            book = root / "book"
            (book / "chapters").mkdir(parents=True)
            (book / "main.tex").write_text(
                "\\documentclass{article}\n\\begin{document}\n\\input{chapters/one}\n"
                "\\newpage\n\\input{chapters/two}\n\\end{document}\n", encoding="utf-8")
            for name in ("one", "two"):
                (book / "chapters" / (name + ".tex")).write_text(
                    "Chapter heading.\n\\par\nUnique " + name + " marker.\n", encoding="utf-8")
            env = {**os.environ, "openin_any": "p", "openout_any": "p"}
            subprocess.run(["xelatex", "-no-shell-escape", "-interaction=nonstopmode",
                            "-halt-on-error", "-synctex=1", "main.tex"], cwd=book,
                           env=env, stdout=subprocess.DEVNULL, timeout=60, check=True)
            pdf = (book / "main.pdf").read_bytes()
            raw = gzip.decompress((book / "main.synctex.gz").read_bytes()).decode()
            archive = result(pdf, raw)
            # Remove all original source files before calling the adapter.
            shutil.rmtree(book)
            for source, page in ((FIRST, 1), (SECOND, 2)):
                report = query_snapshot(archive, MAIN, "xelatex", DIGEST, root=root, env=env,
                                        source=source, line=3)
                self.assertEqual(report["pdfSha256"], hashlib.sha256(pdf).hexdigest())
                self.assertEqual(report["pages"], 2)
                hits = [h for h in report["hits"] if h["page"] == page]
                self.assertTrue(hits)
                reverse = query_snapshot(archive, MAIN, "xelatex", DIGEST, root=root, env=env,
                                         page=page, x=hits[0]["x"], y=hits[0]["y"])
                self.assertIn({"source": source, "line": 3}, reverse["hits"])
                self.assertNotIn(str(root), json.dumps(reverse))
            self.assertEqual(list(root.iterdir()), [])


    @unittest.skipUnless(all(shutil.which(x) for x in ("xelatex", "synctex", "pdfinfo")), "Native tools unavailable")
    def test_real_include_single_line_explicit_paragraph(self):
        # The private HTTPS browser uses \include and a single-line child.
        # Its paragraph must be terminated inside the child for a stable
        # source-line hit, rather than relying on the parent clearpage.
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            book = root / "book"
            (book / "chapters").mkdir(parents=True)
            (book / "main.tex").write_text(
                "\\documentclass{book}\n\\begin{document}\n\\include{chapters/one}\n"
                "\\include{chapters/two}\n\\end{document}\n", encoding="utf-8")
            for name in ("one", "two"):
                (book / "chapters" / (name + ".tex")).write_text(
                    "RHMathPrivateChapter" + name.title() + "\\par\n", encoding="utf-8")
            env = {**os.environ, "openin_any": "p", "openout_any": "p"}
            subprocess.run(["xelatex", "-no-shell-escape", "-interaction=nonstopmode",
                            "-halt-on-error", "-synctex=1", "main.tex"], cwd=book,
                           env=env, stdout=subprocess.DEVNULL, timeout=60, check=True)
            pdf = (book / "main.pdf").read_bytes()
            raw = gzip.decompress((book / "main.synctex.gz").read_bytes()).decode()
            archive = result(pdf, raw)
            shutil.rmtree(book)
            for source, page in ((FIRST, 1), (SECOND, 2)):
                report = query_snapshot(archive, MAIN, "xelatex", DIGEST, root=root, env=env,
                                        source=source, line=1)
                hits = [hit for hit in report["hits"] if hit["page"] == page]
                self.assertTrue(hits, (source, report))
                reverse = query_snapshot(archive, MAIN, "xelatex", DIGEST, root=root, env=env,
                                         page=page, x=hits[0]["x"], y=hits[0]["y"])
                self.assertIn({"source": source, "line": 1}, reverse["hits"])
            self.assertEqual(list(root.iterdir()), [])


if __name__ == "__main__":
    if "--require-native" in os.sys.argv:
        # The exact-image acceptance must not silently skip real CLI fixtures.
        suite = unittest.defaultTestLoader.loadTestsFromTestCase(NativeQueryTests)
        result = unittest.TextTestRunner(verbosity=2).run(suite)
        real_cases = {"test_real_cli_round_trip", "test_real_include_single_line_explicit_paragraph"}
        discovered = {case._testMethodName for case in unittest.defaultTestLoader.loadTestsFromTestCase(NativeQueryTests)}
        if not result.wasSuccessful() or result.skipped or not real_cases <= discovered or result.testsRun != len(discovered):
            raise SystemExit("Native SyncTeX contract incomplete or failed")
        print("PASS all native SyncTeX contracts including both real CLI fixtures")
    else:
        unittest.main()
