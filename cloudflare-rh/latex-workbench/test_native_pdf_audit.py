"""Publication preflight policy; Poppler output fixtures plus actual PDF CLI in CI."""
import hashlib
import io
import unittest
import subprocess
import tempfile
from pathlib import Path
from unittest.mock import patch
from native_pdf_audit import font_rows, publication_audit, automatic_pdf_preflight, ppm_pages, compare_pages, pdf_page_count, inspect_pdf_command

PDF = b"%PDF-1.7\n" + b" " * 100 + b"\n%%EOF\n"
HEADER = "name                                 type              encoding         emb sub uni object ID\n" + "-" * 100 + "\n"
FONT = "ABCDEF+FandolSong-Regular CID Type 0C Identity-H yes yes no 4 0\n"
MATH = "ABCDEF+Asana-Math CID Type 0C Identity-H yes yes yes 5 0\n"


class PublicationAuditTests(unittest.TestCase):
    def test_rows(self):
        rows = font_rows(HEADER + FONT + MATH)
        self.assertEqual(len(rows), 2)
        self.assertTrue(rows[0]["embedded"])
        self.assertFalse(rows[0]["explicitUnicodeMap"])
        self.assertTrue(rows[1]["explicitUnicodeMap"])
        with self.assertRaises(ValueError):
            font_rows(HEADER + "unrecognized\n")
        with self.assertRaises(ValueError):
            font_rows("invalid\n")

    def audit(self, *, fonts=FONT + MATH, text="中文 数学\n验收", **options):
        outputs = iter([b"Pages:           6\n", (HEADER + fonts).encode(), text.encode()])
        def inspect(args, **kwargs):
            self.assertGreater(kwargs["timeout"], 0)
            self.assertLessEqual(kwargs["timeout"], 90)
            kwargs["stdout"].write(next(outputs))
        with patch("native_pdf_audit.subprocess.run", side_effect=inspect) as run:
            report = publication_audit(PDF, **options)
        self.assertEqual(run.call_count, 3)
        self.assertTrue(all(call.kwargs["input"] == PDF for call in run.call_args_list))
        return report

    def test_cjk_extraction_and_embedding_are_independent(self):
        report = self.audit(expected_pages=6, markers=["中文数学验收"])
        self.assertTrue(report["passed"])
        self.assertEqual(report["fontsWithoutExplicitUnicodeMap"], 1)
        self.assertEqual(report["missingMarkerPositions"], [])
        strict = self.audit(require_unicode_maps=True)
        self.assertEqual(strict["blockers"], ["explicit-unicode-maps"])

    def test_missing_and_unembedded(self):
        report = self.audit(expected_pages=5, markers=["中文", "absent"],
                            fonts=FONT.replace("yes yes no", "no no no"))
        self.assertEqual(report["blockers"], ["page-count", "font-embedding", "text-markers"])
        self.assertEqual(report["missingMarkerPositions"], [2])
        self.assertFalse(report["passed"])
        self.assertEqual(self.audit(fonts="")["blockers"], ["font-embedding"])

    def test_invalid_input(self):
        for options in ({"expected_pages": 0}, {"expected_pages": True},
                        {"markers": [" "]}, {"markers": "a"}, {"markers": ["a"] * 65}):
            with self.subTest(options=options), self.assertRaises(ValueError):
                publication_audit(PDF, **options)
        with self.assertRaises(ValueError):
            publication_audit(b"not pdf")


class AutomaticPreflightTests(unittest.TestCase):
    def test_checked_and_nonembedded(self):
        for rows, expected in ((FONT + MATH, True), (FONT.replace("yes yes no", "no no no"), False), ("", False)):
            def inspect(args, **kwargs):
                self.assertEqual(kwargs["input"], PDF)
                self.assertLessEqual(kwargs["timeout"], 12)
                self.assertGreater(kwargs["timeout"], 0)
                kwargs["stdout"].write((("Pages: 6\n" if args[0] == "pdfinfo" else HEADER + rows)).encode())
            with self.subTest(rows=rows), tempfile.TemporaryDirectory() as d, \
                 patch("native_pdf_audit.subprocess.run", side_effect=inspect) as run:
                report = automatic_pdf_preflight(PDF, cwd=Path(d), env={})
                self.assertEqual(report["status"], "checked")
                self.assertEqual(report["pages"], 6)
                self.assertEqual(report["embeddingPassed"], expected)
                self.assertEqual([c.args[0] for c in run.call_args_list], [["pdfinfo", "-"], ["pdffonts", "-"]])
                self.assertEqual(list(Path(d).iterdir()), [])

    def test_unavailable_does_not_raise(self):
        for error, reason in ((FileNotFoundError("missing"), "tool-unavailable"),
                              (subprocess.CalledProcessError(1, ["pdfinfo"]), "tool-unavailable"),
                              (subprocess.TimeoutExpired(["pdfinfo"], 12), "timeout")):
            with self.subTest(reason=reason), tempfile.TemporaryDirectory() as d, \
                 patch("native_pdf_audit.subprocess.run", side_effect=error):
                report = automatic_pdf_preflight(PDF, cwd=Path(d), env={})
                self.assertEqual(report["status"], "unavailable")
                self.assertEqual(report["reason"], reason)
                self.assertEqual(list(Path(d).iterdir()), [])

    def test_invalid_and_oversized_output(self):
        for payload in (b"Pages: 0\n", b"Pages: 10001\n", b"x" * (1024 * 1024 + 1)):
            def inspect(args, **kwargs):
                kwargs["stdout"].write(payload)
            with self.subTest(size=len(payload)), tempfile.TemporaryDirectory() as d, \
                 patch("native_pdf_audit.subprocess.run", side_effect=inspect) as run:
                self.assertEqual(automatic_pdf_preflight(PDF, cwd=Path(d), env={})["reason"], "invalid-output")
                self.assertEqual(run.call_count, 1)


# Historical visual comparison tests, retained after module consolidation.
def page(width=2, height=1, rgb=b"\x00\x01\x02", comment=True):
    return (b"P6\n" + (b"# Image generated by GPL Ghostscript\n" if comment else b"")
            + f"{width} {height}\n255\n".encode("ascii") + rgb * (width * height))


class VisualTests(unittest.TestCase):
    def test_streaming_pages(self):
        rows = ppm_pages(io.BytesIO(page() + page(1, 2, b"\xff\x00\x01", False)))
        self.assertEqual(rows, [(2, 1, hashlib.sha256(b"\x00\x01\x02" * 2).hexdigest()),
                                (1, 2, hashlib.sha256(b"\xff\x00\x01" * 2).hexdigest())])

    def test_invalid_and_truncated(self):
        for data in (b"", b"P3\n", b"P6\n0 1\n255\n", b"P6\n2 1\n15\n", page()[:-1], page() + b"junk"):
            with self.subTest(data=data), self.assertRaises(ValueError):
                ppm_pages(io.BytesIO(data))

    def test_limits(self):
        with patch("native_pdf_audit.MAX_PAGES", 1), self.assertRaises(ValueError):
            ppm_pages(io.BytesIO(page() * 2))
        with patch("native_pdf_audit.MAX_PIXELS", 1), self.assertRaises(ValueError):
            ppm_pages(io.BytesIO(page()))
        with patch("native_pdf_audit.MAX_TOTAL_PIXELS", 3), self.assertRaises(ValueError):
            ppm_pages(io.BytesIO(page() * 2))

    def test_identical(self):
        rows = ppm_pages(io.BytesIO(page() * 3))
        result = compare_pages(rows, rows[:])
        self.assertTrue(result["sameRaster"])
        self.assertEqual(result["warm"], result["clean"])
        self.assertEqual(result["differentPages"], 0)
        self.assertEqual(result["firstDifferentPages"], [])

    def test_pixels_and_dimensions(self):
        rows = ppm_pages(io.BytesIO(page() * 3))
        other = ppm_pages(io.BytesIO(page() + page(2, 1, b"\xff\x00\x00") + page(1, 2)))
        result = compare_pages(rows, other)
        self.assertFalse(result["sameRaster"])
        self.assertEqual(result["firstDifferentPages"], [2, 3])
        self.assertEqual(result["differentPages"], 2)
        self.assertNotEqual(result["warm"]["sha256"], result["clean"]["sha256"])

    def test_missing_pages_and_bounded_report(self):
        rows = ppm_pages(io.BytesIO(page() * 30))
        result = compare_pages(rows, rows[:1])
        self.assertEqual(result["differentPages"], 29)
        self.assertEqual(result["firstDifferentPages"], list(range(2, 22)))
        self.assertEqual(result["warm"]["pages"], 30)
        self.assertEqual(result["clean"]["pages"], 1)



class SharedInspectionTests(unittest.TestCase):
    def test_page_counts(self):
        self.assertEqual(pdf_page_count("Pages: 10000\r\n"), 10000)
        for value in ("Pages: 0", "Pages: 10001", "Pages:\n6", "Pages: 123456789", "no page count"):
            with self.subTest(value=value), self.assertRaises(ValueError):
                pdf_page_count(value)

    def test_font_record_bounds(self):
        for row in (FONT.replace("4 0", "9007199254740992 0"),
                    FONT.replace("4 0", "4 65536"),
                    FONT.replace("ABCDEF+FandolSong-Regular", "x" * 513)):
            with self.subTest(row=row), self.assertRaises(ValueError):
                font_rows(HEADER + row)

    def test_spool_limits_and_shared_deadline(self):
        import time
        def oversized(args, **kwargs):
            kwargs["stdout"].write(b"x" * 33)
        with patch("native_pdf_audit.subprocess.run", side_effect=oversized) as run:
            with self.assertRaises(ValueError):
                inspect_pdf_command(["pdfinfo", "-"], PDF, 32, time.monotonic() + 10)
            with self.assertRaises(subprocess.TimeoutExpired):
                inspect_pdf_command(["pdfinfo", "-"], PDF, 32, time.monotonic() - 1)
            self.assertEqual(run.call_count, 1)

    def test_truncated_document(self):
        with patch("native_pdf_audit.subprocess.run") as run:
            with self.assertRaises(ValueError):
                publication_audit(PDF[:-7])
            run.assert_not_called()


if __name__ == "__main__":
    unittest.main()
