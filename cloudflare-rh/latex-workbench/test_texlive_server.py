"""Resource audit tests: synthetic fixtures test protocol, not actual TeX compilation."""
import tempfile
import threading
from urllib.request import urlopen, Request
from urllib.error import HTTPError
import unittest
from pathlib import Path
from texlive_server import FONT_GROUPS, FANDOL, REQUIRED, build_index, font_audit, font_catalog, readiness, engine_index, ResourceServer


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


    def test_engine_specific_duplicate_lookup(self):
        for name in ("cslatex", "generic", "latex", "latex-dev", "xelatex", "lualatex"):
            folder = self.root / "tex" / name
            folder.mkdir()
            (folder / "sample.sty").write_text(name, encoding="ascii")
        collisions = {}
        index = build_index(self.root, collisions)
        indexes = {engine: engine_index(index, collisions, self.root, engine) for engine in ("xe", "pdf", "lua")}
        with ResourceServer(("127.0.0.1", 0), index, engine_indexes=indexes) as server:
            thread = threading.Thread(target=server.serve_forever, daemon=True)
            thread.start()
            try:
                base = f"http://127.0.0.1:{server.server_port}"
                for engine, expected in (("xe", b"xelatex"), ("pdf", b"latex"), ("lua", b"lualatex")):
                    with urlopen(base + f"/{engine}/26/sample", timeout=5) as response:
                        self.assertEqual(response.read(), expected)
                        self.assertEqual(response.headers["fileid"], "sample.sty")
                with urlopen(base + "/26/sample.sty", timeout=5) as response:
                    self.assertEqual(response.read(), index["sample.sty"].read_bytes())
            finally:
                server.shutdown()
                thread.join(timeout=5)


    def test_engine_routing_preflight(self):
        index = build_index(self.root)
        health = readiness(index, self.release)
        for complete in (True, False):
            indexes = {engine: index for engine in (("xe", "pdf", "lua") if complete else ("xe",))}
            with ResourceServer(("127.0.0.1", 0), index, health, indexes) as server:
                thread = threading.Thread(target=server.serve_forever, daemon=True)
                thread.start()
                try:
                    base = f"http://127.0.0.1:{server.server_port}"
                    with urlopen(Request(base + "/0/rhmath-health.json", method="HEAD"), timeout=5) as response:
                        self.assertEqual(response.headers.get("X-RHMath-Engine-Routing"), "1" if complete else None)
                        self.assertEqual(response.read(), b"")
                    with urlopen(Request(base + "/xe/26/article.cls", method="HEAD"), timeout=5) as response:
                        self.assertEqual(response.headers.get("fileid"), "article.cls")
                        self.assertEqual(response.headers.get("Content-Type"), "application/octet-stream")
                        self.assertEqual(response.read(), b"")
                    if not complete:
                        with self.assertRaises(HTTPError) as cm:
                            urlopen(base + "/pdf/26/article.cls", timeout=5)
                        self.assertEqual(cm.exception.code, 503)
                    with urlopen(base + "/26/article.cls", timeout=5) as response:
                        self.assertEqual(response.read(), b"fixture")
                finally:
                    server.shutdown()
                    thread.join(timeout=5)


if __name__ == "__main__":
    unittest.main()
