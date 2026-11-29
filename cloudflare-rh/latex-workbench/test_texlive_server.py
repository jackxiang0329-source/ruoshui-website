"""Resource audit tests: synthetic fixtures test protocol, not actual TeX compilation."""
import tempfile
import unittest
from pathlib import Path
from texlive_server import FONT_GROUPS, FANDOL, REQUIRED, build_index, font_audit, font_catalog, readiness


def record(name, face=0):
    return "\t".join([name, str(face), "TestPS", "400", "5", "0", "1", "0", "0", "10", "0", "0", "0", "0", "Test Family", "Regular", "Test Full"]) + "\n"


class FontAuditTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        (self.root / "tex").mkdir()
        (self.root / "fonts").mkdir()
        for name in REQUIRED:
            if name != "busytex-fontindex.txt":
                (self.root / "tex" / name).write_text("fixture", encoding="utf-8")
        for name in FANDOL:
            (self.root / "fonts" / name).write_bytes(b"OTTO" + bytes(8))
        self.catalog = self.root / "busytex-fontindex.txt"
        self.catalog.write_text("busytex-fontindex 1\n" + "".join(map(record, FANDOL)), encoding="utf-8")
        self.release = self.root / "release-texlive.txt"
        self.release.write_text("TeX Live (https://tug.org/texlive) version 2026\n", encoding="utf-8")

    def check(self):
        return readiness(build_index(self.root), self.release)

    def test_healthy_and_optional_elegant(self):
        result = self.check()
        self.assertEqual(result["fontFaces"], 6)
        self.assertEqual(result["fonts"]["Fandol"], {"missing": [], "unlisted": []})
        for group in ("ElegantBook", "ElegantNote", "ElegantPaper"):
            self.assertEqual(result["fonts"][group]["missing"], list(FONT_GROUPS[group]))

    def test_missing_fandol(self):
        (self.root / "fonts" / FANDOL[0]).unlink()
        with self.assertRaisesRegex(ValueError, "Fandol"):
            self.check()

    def test_bad_font_magic(self):
        (self.root / "fonts" / FANDOL[0]).write_bytes(b"fake font data")
        with self.assertRaisesRegex(ValueError, "Fandol"):
            self.check()

    def test_unlisted_fandol(self):
        self.catalog.write_text("busytex-fontindex 1\n" + "".join(map(record, FANDOL[1:])), encoding="utf-8")
        with self.assertRaisesRegex(ValueError, "Fandol"):
            self.check()

    def test_bad_catalog(self):
        for body in ("bad\n", "busytex-fontindex 1\n", "busytex-fontindex 1\ninvalid\n", "busytex-fontindex 1\n" + record(FANDOL[0])*2):
            with self.subTest(body=body):
                self.catalog.write_text(body, encoding="utf-8")
                with self.assertRaises(ValueError):
                    font_catalog(self.catalog)

    def test_optional_present_but_unlisted(self):
        name = FONT_GROUPS["ElegantBook"][0]
        (self.root / "fonts" / name).write_bytes(b"OTTO" + bytes(8))
        result = self.check()["fonts"]["ElegantBook"]
        self.assertNotIn(name, result["missing"])
        self.assertIn(name, result["unlisted"])

    def test_wrong_release(self):
        self.release.write_text("TeX Live (https://tug.org/texlive) version 2025\n", encoding="utf-8")
        with self.assertRaisesRegex(ValueError, "2026"):
            self.check()


if __name__ == "__main__":
    unittest.main()
