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

if __name__ == "__main__":
    unittest.main()
