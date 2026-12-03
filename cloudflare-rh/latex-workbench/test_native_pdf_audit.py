"""Publication preflight policy; Poppler output fixtures plus actual PDF CLI in CI."""
import unittest
from unittest.mock import patch
from native_pdf_audit import font_rows, publication_audit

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
        with patch("native_pdf_audit.subprocess.check_output", side_effect=[
                b"Pages:           6\n", (HEADER + fonts).encode(), text.encode()]) as run:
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


if __name__ == "__main__":
    unittest.main()
