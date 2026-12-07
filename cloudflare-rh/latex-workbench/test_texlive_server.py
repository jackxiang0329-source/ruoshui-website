"""Resource audit tests: synthetic fixtures test protocol, not actual TeX compilation."""
import tempfile
import json
import hashlib
import io
from unittest.mock import patch
import threading
from urllib.request import urlopen, Request
from urllib.error import HTTPError
import unittest
from pathlib import Path
from texlive_server import FONT_GROUPS, FANDOL, REQUIRED, ELEGANT_CLASSES, git_blob_id, elegant_audit, elegant_status_header, build_index, font_audit, font_catalog, readiness, engine_index, ResourceServer, stream_resource, FONT_INDEX_LINE_LIMIT, DIGEST_FILE_LIMIT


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

    def test_elegant_pins_match_manifest(self):
        manifest = json.loads(Path(__file__).with_name("elegant-versions.json").read_text(encoding="utf-8"))
        self.assertEqual(ELEGANT_CLASSES, {t["name"]: (t["classFile"], t["classBlob"]) for t in manifest["templates"]})

    def test_class_blob_hash_and_optional_elegant(self):
        name = ELEGANT_CLASSES["ElegantBook"][0]
        path = self.root / "tex" / name
        self.assertIsNone(git_blob_id(None))
        self.assertEqual(self.check()["elegant"]["ElegantBook"]["classStatus"], "missing")
        body = b"synthetic class fixture\n"
        path.write_bytes(body)
        expected = hashlib.sha1(f"blob {len(body)}\0".encode("ascii") + body, usedforsecurity=False).hexdigest()
        self.assertEqual(git_blob_id(path), expected)
        self.assertEqual(self.check()["elegant"]["ElegantBook"]["classStatus"], "different")
        self.assertFalse(self.check()["elegant"]["ElegantBook"]["resourcesReady"])
        with patch.dict(ELEGANT_CLASSES, {"ElegantBook": (name, expected)}):
            audit = self.check()["elegant"]["ElegantBook"]
            self.assertEqual(audit["classStatus"], "pinned")
            self.assertFalse(audit["resourcesReady"])
            for font in FONT_GROUPS["ElegantBook"]:
                (self.root / "fonts" / font).write_bytes(b"OTTO" + bytes(8))
            all_fonts = FANDOL + FONT_GROUPS["ElegantBook"]
            self.catalog.write_text("busytex-fontindex 1\n" + "".join(map(record, all_fonts)), encoding="utf-8")
            self.assertTrue(self.check()["elegant"]["ElegantBook"]["resourcesReady"])
            self.assertFalse(elegant_audit(build_index(self.root), font_audit(build_index(self.root)), False)["ElegantBook"]["resourcesReady"])
        path.write_bytes(b"")
        self.assertIsNone(git_blob_id(path))

    def test_elegant_audit_uses_xe_route(self):
        for folder in ("latex", "xelatex"):
            directory = self.root / "tex" / folder
            directory.mkdir()
            (directory / "elegantbook.cls").write_text(folder, encoding="ascii")
        collisions = {}
        index = build_index(self.root, collisions)
        xe_index = engine_index(index, collisions, self.root, "xe")
        expected = git_blob_id(xe_index["elegantbook.cls"])
        with patch.dict(ELEGANT_CLASSES, {"ElegantBook": ("elegantbook.cls", expected)}):
            self.assertEqual(readiness(index, self.release, xe_index)["elegant"]["ElegantBook"]["classStatus"], "pinned")
            self.assertEqual(readiness(index, self.release)["elegant"]["ElegantBook"]["classStatus"], "different")

    def test_elegant_header_states(self):
        health = self.check()
        self.assertEqual(elegant_status_header(health), "ElegantBook=missing,ElegantNote=missing,ElegantPaper=missing")
        health["elegant"]["ElegantBook"] = {"classStatus": "pinned", "resourcesReady": True}
        health["elegant"]["ElegantNote"] = {"classStatus": "pinned", "resourcesReady": False}
        health["elegant"]["ElegantPaper"] = {"classStatus": "different", "resourcesReady": True}
        self.assertEqual(elegant_status_header(health), "ElegantBook=pinned-ready,ElegantNote=pinned,ElegantPaper=different")
        self.assertIsNone(elegant_status_header({}))
        health["elegant"]["ElegantPaper"]["classStatus"] = "invalid\nheader"
        self.assertIsNone(elegant_status_header(health))

    def test_publication_requirements(self):
        for name in ("amsmath.sty", "ctexart.cls", "xeCJK.sty", "luatexja.sty", "biblatex.sty", "makeidx.sty"):
            path = self.root / "tex" / name
            original = path.read_bytes()
            with self.subTest(name=name):
                path.unlink()
                try:
                    with self.assertRaisesRegex(ValueError, name):
                        self.check()
                finally:
                    path.write_bytes(original)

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

    def test_catalog_bounded_bytes_and_regular_file(self):
        self.catalog.write_bytes(b"busytex-fontindex 1\n" + b"x" * (FONT_INDEX_LINE_LIMIT + 1))
        with self.assertRaisesRegex(ValueError, "Oversized"):
            font_catalog(self.catalog)
        self.catalog.write_bytes(b"busytex-fontindex 1\n\xff\n")
        with self.assertRaises(UnicodeDecodeError):
            font_catalog(self.catalog)
        self.catalog.unlink()
        self.catalog.symlink_to(self.release)
        with self.assertRaises(OSError):
            font_catalog(self.catalog)
        self.catalog.unlink()
        self.catalog.mkdir()
        with self.assertRaises(ValueError):
            font_catalog(self.catalog)

    def test_stream_respects_declared_length(self):
        output = io.BytesIO()
        stream_resource(io.BytesIO(b"abcdef"), output, 3)
        self.assertEqual(output.getvalue(), b"abc")
        with self.assertRaisesRegex(OSError, "truncated"):
            stream_resource(io.BytesIO(b"x"), io.BytesIO(), 2)

    def test_resource_file_http_bounds(self):
        payload = b"a" * (DIGEST_FILE_LIMIT + 1)
        path = self.root / "fonts" / "large.otf"
        path.write_bytes(payload)
        index = build_index(self.root)
        with ResourceServer(("127.0.0.1", 0), index) as server:
            thread = threading.Thread(target=server.serve_forever, daemon=True)
            thread.start()
            try:
                url = f"http://127.0.0.1:{server.server_port}/47/large.otf"
                with urlopen(Request(url, method="HEAD"), timeout=5) as response:
                    self.assertEqual(int(response.headers["Content-Length"]), len(payload))
                    self.assertIsNone(response.headers.get("X-RHMath-Resource-SHA256"))
                    self.assertEqual(response.read(), b"")
                with urlopen(url, timeout=5) as response:
                    self.assertEqual(response.read(), payload)
                path.unlink()
                path.symlink_to(self.release)
                with self.assertRaises(HTTPError) as cm:
                    urlopen(url, timeout=5)
                self.assertEqual(cm.exception.code, 404)
            finally:
                server.shutdown()
                thread.join(timeout=5)

    def test_socket_setup_failure_releases_slot(self):
        with ResourceServer(("127.0.0.1", 0), {}) as server:
            class FailedSocket:
                def settimeout(self, value):
                    raise OSError("socket setup failed")
            for _ in range(20):
                with self.assertRaisesRegex(OSError, "socket setup failed"):
                    server.process_request(FailedSocket(), ("127.0.0.1", 1))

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
                        self.assertEqual(response.headers["X-RHMath-Resource-SHA256"], hashlib.sha256(expected).hexdigest())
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
                        self.assertEqual(response.headers.get("X-RHMath-Elegant-Audit"), "ElegantBook=missing,ElegantNote=missing,ElegantPaper=missing")
                        self.assertEqual(response.read(), b"")
                    with urlopen(Request(base + "/xe/26/article.cls", method="HEAD"), timeout=5) as response:
                        self.assertEqual(response.headers.get("fileid"), "article.cls")
                        self.assertEqual(response.headers.get("Content-Type"), "application/octet-stream")
                        self.assertEqual(response.headers.get("X-RHMath-Resource-SHA256"), hashlib.sha256(b"fixture").hexdigest())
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
