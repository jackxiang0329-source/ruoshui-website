import hashlib
import contextlib
import importlib.util
import io
import json
import pathlib
import tempfile
import unittest
from unittest.mock import patch, Mock

path = pathlib.Path(__file__).resolve().parents[1] / "cloudflare-rh/public/gameanything-native-handoff.py"
spec = importlib.util.spec_from_file_location("handoff", path)
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)
BASE = dict(schema=mod.SCHEMA, title="测试工程", kind="memory", game="minecraft", mode="native", goal="只在本机测试")

class HandoffTests(unittest.TestCase):
    def test_validation(self):
        for game in mod.GAMES:
            self.assertEqual(mod.validate(dict(BASE, game=game))["game"], game)
        for patch_data in (dict(game="constructor"), dict(mode="cloud"), dict(game="sims4", mode="lab"), dict(game="nms", mode="lab"), dict(title="a\nb"), dict(key="secret"), dict(goal=" "), dict(title=123)):
            with self.subTest(patch=patch_data), self.assertRaises(ValueError):
                mod.validate(dict(BASE, **patch_data))

    def test_argument_boundary(self):
        p = dict(BASE, title="--help; echo hello", goal="DO NOT SEND")
        argv = mod.command("/fake/gameanything", p)
        self.assertEqual(argv[3], "--title=--help; echo hello")
        self.assertNotIn(p["goal"], " ".join(argv))
        self.assertEqual(argv[:3], ["/fake/gameanything", "project", "new"])

    def test_execution(self):
        with tempfile.TemporaryDirectory() as directory:
            f = pathlib.Path(directory) / "handoff.json"
            f.write_text(json.dumps(BASE), encoding="utf-8")
            with patch.object(mod.shutil, "which", return_value="/fake/gameanything"), patch.object(mod.sys, "platform", "linux"), patch.object(mod.subprocess, "run", return_value=Mock(returncode=0)) as run, patch("builtins.input", return_value="NO") as confirm, contextlib.redirect_stdout(io.StringIO()):
                self.assertEqual(mod.main([str(f)]), 0)
                run.assert_not_called()
                self.assertEqual(mod.main([str(f), "--create"]), 0)
                run.assert_not_called()
                confirm.return_value = "CREATE"
                self.assertEqual(mod.main([str(f), "--create"]), 0)
                run.assert_called_once_with(mod.command("/fake/gameanything", BASE), shell=False, check=False, timeout=60)
                run.return_value.returncode = 1
                with contextlib.redirect_stderr(io.StringIO()):
                    self.assertEqual(mod.main([str(f), "--create"]), 1)
            f.write_bytes(b"x" * (mod.LIMIT + 1))
            with self.assertRaises(ValueError):
                mod.read_manifest(f)

    def test_receipt(self):
        with tempfile.TemporaryDirectory() as directory:
            p = pathlib.Path(directory) / "receipt.json"
            digest = "a" * 64
            with patch.object(mod.subprocess, "run", return_value=Mock(returncode=0)) as run:
                self.assertEqual(mod.execute("/fake/gameanything", BASE, digest, p), 0)
                receipt = json.loads(p.read_text(encoding="utf-8"))
                self.assertEqual(receipt["manifest_sha256"], digest)
                self.assertEqual(receipt["status"], "cli_exit_zero")
                self.assertEqual(receipt["returncode"], 0)
                self.assertNotIn("goal", receipt)
                self.assertNotIn("title", receipt)
                with self.assertRaises(FileExistsError):
                    mod.execute("/fake/gameanything", BASE, digest, p)
                run.assert_called_once()
            with patch.object(mod.subprocess, "run", return_value=Mock(returncode=3)):
                p = pathlib.Path(directory) / "nonzero.json"
                self.assertEqual(mod.execute("/fake/gameanything", BASE, digest, p), 3)
                self.assertEqual(json.loads(p.read_text())["status"], "cli_exit_nonzero")
            with patch.object(mod.subprocess, "run", side_effect=mod.subprocess.TimeoutExpired("cli", 60)):
                p = pathlib.Path(directory) / "timeout.json"
                with self.assertRaises(mod.subprocess.TimeoutExpired):
                    mod.execute("/fake/gameanything", BASE, digest, p)
                self.assertEqual(json.loads(p.read_text())["status"], "unknown")
            f = pathlib.Path(directory) / "manifest.json"
            raw = json.dumps(BASE, ensure_ascii=False).encode("utf-8")
            f.write_bytes(raw)
            self.assertEqual(mod.read_manifest_with_digest(f), (BASE, hashlib.sha256(raw).hexdigest()))

if __name__ == "__main__":
    unittest.main()
