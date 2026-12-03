"""Private ready-job query launcher policy (no Docker required)."""
import json
import subprocess
import unittest
from unittest.mock import patch
from native_bridge import CleanupFailed
from native_sync_gateway import query_options, run_sync_query

IMAGE = "sha256:" + "a" * 64
BODY = b"PK\x03\x04" + b"x" * 40
FORWARD = {"main": "book/main.tex", "engine": "xelatex", "projectSha256": "b" * 64,
           "direction": "forward", "source": "book/chapters/one.tex", "line": 3}
REVERSE = {k: v for k, v in FORWARD.items() if k not in ("source", "line")}
REVERSE.update(direction="reverse", page=1, x=42.5, y=51)


class GatewayTests(unittest.TestCase):
    def test_query_options(self):
        engine, main, options = query_options(FORWARD)
        self.assertEqual((engine, main), ("xelatex", "book/main.tex"))
        self.assertEqual(options, ["--sync-query", "--sync-project-sha256", "b" * 64,
                                   "--sync-source", "book/chapters/one.tex", "--sync-line", "3"])
        self.assertEqual(query_options(REVERSE)[2][-6:],
                         ["--sync-page", "1", "--sync-x", "42.5", "--sync-y", "51"])
        for bad in ({**FORWARD, "source": "../secret"}, {**FORWARD, "line": True},
                    {**FORWARD, "main": "../main.tex"}, {**FORWARD, "engine": "latex-dvips"},
                    {**FORWARD, "command": "echo"}, {**FORWARD, "projectSha256": "x" * 64},
                    {**REVERSE, "page": 0}, {**REVERSE, "x": float("nan")},
                    {**REVERSE, "y": float("inf")}, {**REVERSE, "x": -1}):
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                query_options(bad)

    def test_fixed_container_and_cleanup(self):
        def run(args, **kwargs):
            if args[:2] == ["docker", "start"]:
                self.assertEqual(kwargs["stdin"].read(), BODY)
                kwargs["stdout"].write(b'{"hits":[]}')
            return subprocess.CompletedProcess(args, 0, stderr=b"")
        with patch("native_sync_gateway.subprocess.run", side_effect=run) as call:
            self.assertEqual(run_sync_query(IMAGE, BODY, FORWARD), {"hits": []})
        create, start, remove = [c.args[0] for c in call.call_args_list]
        self.assertEqual(create[:2], ["docker", "create"])
        self.assertEqual(create[create.index("--network") + 1], "none")
        self.assertIn("--read-only", create)
        self.assertEqual(create[create.index("--user") + 1], "65534:65534")
        self.assertEqual(create[-2:], ["--sync-line", "3"])
        self.assertEqual(start[-1], remove[-1])
        self.assertEqual(remove[:3], ["docker", "rm", "-f"])

    def test_cleanup_on_timeout_and_quarantine(self):
        for cleanup_code in (0, 1):
            def run(args, **kwargs):
                if args[:2] == ["docker", "start"]:
                    raise subprocess.TimeoutExpired(args, 65)
                return subprocess.CompletedProcess(args, cleanup_code if args[:2] == ["docker", "rm"] else 0,
                                                   stderr=b"fixture")
            with self.subTest(cleanup_code=cleanup_code), patch("native_sync_gateway.subprocess.run", side_effect=run) as call:
                with self.assertRaises(CleanupFailed if cleanup_code else subprocess.TimeoutExpired):
                    run_sync_query(IMAGE, BODY, REVERSE)
                self.assertEqual(call.call_args.args[0][:3], ["docker", "rm", "-f"])

    def test_bad_container_output_is_rejected(self):
        for payload in (b"", b"[]", b"x" * 65537):
            def run(args, **kwargs):
                if args[:2] == ["docker", "start"]:
                    kwargs["stdout"].write(payload)
                return subprocess.CompletedProcess(args, 0, stderr=b"")
            with self.subTest(size=len(payload)), patch("native_sync_gateway.subprocess.run", side_effect=run) as call:
                with self.assertRaises(ValueError):
                    run_sync_query(IMAGE, BODY, FORWARD)
                self.assertEqual(call.call_args.args[0][:3], ["docker", "rm", "-f"])


if __name__ == "__main__":
    unittest.main()
