import http.client
import pathlib
import tempfile
import threading
import unittest
from native_bridge import LocalServer, docker_args, docker_create_args, static_file, JobCancelled, JobState, LIVE_LIMIT, MAIN

IMAGE = "sha256:" + "a" * 64
TOKEN = "local-test-token"
BODY = b"PK\x03\x04" + b"x" * 40

class BridgeTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = pathlib.Path(self.temp.name).resolve()
        (self.root / "latex.html").write_text("RHMath", encoding="utf-8")
        (self.root / "secret.txt").write_text("secret", encoding="utf-8")
        self.calls = []
        self.server = LocalServer(self.root, 0, IMAGE, TOKEN, self.worker)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self.thread.join()
        self.temp.cleanup()

    def worker(self, image, engine, main, body, cancel):
        self.calls.append((image, engine, main, body))
        return BODY

    def request(self, method, path, **changes):
        headers = {"Host": self.server.host, "Origin": "http://" + self.server.host,
                   "Authorization": "Bearer " + TOKEN, "Content-Type": "application/zip",
                   "X-RHMath-Engine": "xelatex", "X-RHMath-Main": "main.tex", "X-RHMath-Job": "a" * 32}
        headers.update(changes)
        c = http.client.HTTPConnection("127.0.0.1", self.server.server_port, timeout=5)
        try:
            c.request(method, path, BODY if method == "POST" and path.endswith("/compile") else None, headers)
            r = c.getresponse()
            return r.status, r.read(), r.getheaders()
        finally:
            c.close()

    def test_native_request(self):
        status, content, _ = self.request("POST", "/rhmath-native/compile")
        self.assertEqual((status, content), (200, BODY))
        self.assertEqual(self.calls, [(IMAGE, "xelatex", "main.tex", BODY)])

    def test_cache_identity(self):
        import json
        status, raw, _ = self.request("POST", "/rhmath-native/cache-identity")
        self.assertEqual(status, 200)
        identity = json.loads(raw)
        self.assertEqual(identity, {"schema": 1, "instance": self.server.cache_instance,
                                    "imageId": IMAGE})
        self.assertEqual(self.request("POST", "/rhmath-native/cache-identity",
                         Authorization="Bearer wrong")[0], 403)
        self.assertEqual(self.request("POST", "/rhmath-native/cache-identity",
                         Origin="https://evil.test")[0], 403)
        self.assertEqual(self.request("POST", "/rhmath-native/compile",
                         **{"X-RHMath-Cache-Instance": "b" * 32})[0], 409)
        self.assertEqual(self.calls, [])
        self.assertEqual(self.request("POST", "/rhmath-native/compile",
                         **{"X-RHMath-Cache-Instance": identity["instance"]})[0], 200)
        self.server.cleanup_failed = True
        self.assertEqual(self.request("POST", "/rhmath-native/cache-identity")[0], 503)

    def test_security_rejections(self):
        for changes in [{"Host": "evil.test"}, {"Origin": "https://evil.test"},
                        {"Authorization": "Bearer wrong"}, {"Content-Type": "text/plain"},
                        {"Transfer-Encoding": "chunked"}, {"X-RHMath-Main": "../main.tex"},
                        {"X-RHMath-Engine": "--privileged"}, {"Content-Length": "999999999"}]:
            with self.subTest(changes=changes):
                self.assertIn(self.request("POST", "/rhmath-native/compile", **changes)[0], (400,403,413))
        self.assertEqual(self.calls, [])

    def test_busy(self):
        self.server.gate.acquire()
        try:
            self.assertEqual(self.request("POST", "/rhmath-native/compile")[0], 409)
        finally:
            self.server.gate.release()
        self.assertEqual(self.calls, [])

    def test_cancel_matching_job(self):
        started = threading.Event()
        def worker(image, engine, main, body, cancel):
            cancel.set_phase("running")
            cancel.append(b"Real test output")
            started.set()
            if cancel.wait(4):
                raise JobCancelled()
            return BODY
        self.server.worker = worker
        replies = []
        thread = threading.Thread(target=lambda: replies.append(self.request("POST", "/rhmath-native/compile")))
        thread.start()
        try:
            self.assertTrue(started.wait(2))
            import json
            status, body, _ = self.request("POST", "/rhmath-native/status")
            self.assertEqual(status, 200)
            self.assertEqual(json.loads(body)["log"], "Real test output")
            self.assertEqual(json.loads(body)["phase"], "running")
            self.assertEqual(self.request("POST", "/rhmath-native/status", Authorization="Bearer wrong")[0], 403)
            self.assertEqual(self.request("POST", "/rhmath-native/status", **{"X-RHMath-Job": "b" * 32})[0], 404)
            self.assertEqual(self.request("POST", "/rhmath-native/cancel", Authorization="Bearer wrong")[0], 403)
            self.assertEqual(self.request("POST", "/rhmath-native/cancel", **{"X-RHMath-Job": "b" * 32})[0], 404)
            self.assertEqual(self.request("POST", "/rhmath-native/cancel")[0], 202)
            thread.join(5)
            self.assertEqual(replies[0][0], 410)
            self.assertEqual(self.request("POST", "/rhmath-native/cancel")[0], 404)
        finally:
            thread.join(5)

    def test_live_log_bound(self):
        state = JobState()
        state.append(b"a" * LIVE_LIMIT)
        state.append(b"end")
        snapshot = state.snapshot()
        self.assertEqual(snapshot["receivedBytes"], LIVE_LIMIT + 3)
        self.assertTrue(snapshot["truncated"])
        self.assertEqual(len(snapshot["log"]), LIVE_LIMIT)
        self.assertTrue(snapshot["log"].endswith("end"))
        state.set()
        self.assertEqual(state.snapshot()["phase"], "cancelling")

    def test_static(self):
        self.assertEqual(self.request("GET", "/latex.html")[:2], (200, b"RHMath"))
        self.assertEqual(self.request("GET", "/secret.txt")[0], 404)
        self.assertEqual(self.request("GET", "/static/latex/../../secret.txt")[0], 404)
        self.assertEqual(self.request("GET", "/latex.html", Host="evil.test")[0], 403)
        self.assertNotIn("Access-Control-Allow-Origin", dict(self.request("GET", "/rhmath-native/health")[2]))

    def test_fixed_container(self):
        args = docker_args(IMAGE, "test", "xelatex", "main.tex")
        self.assertIn("--read-only", args)
        create = docker_create_args(IMAGE, "test", "latex-dvips", "main.tex")
        self.assertEqual(create[:2], ["docker", "create"])
        self.assertNotIn("--rm", create)
        self.assertIn("--read-only", create)
        self.assertIn("latex-dvips", create)
        self.assertIn("--network", args)
        self.assertIn("none", args)
        self.assertIn("--pull=never", args)
        self.assertNotIn("-v", args)
        self.assertNotIn("--privileged", args)
        with self.assertRaises(ValueError):
            docker_args(IMAGE, "test", "xelatex", "--privileged.tex")

class EnvironmentTests(unittest.TestCase):
    def setUp(self):
        self.report = {"schema": 1, "release": "2026", "scheme": "scheme-full",
                       "tlpdbSha256": "b" * 64,
                       "versions": {k: "TeX Live 2026" for k in ("pdflatex", "xelatex", "lualatex")}}

    def test_report_validation(self):
        from native_bridge import validate_environment_report
        self.assertEqual(validate_environment_report(self.report), self.report)
        for changes in ({"schema": True}, {"release": "2025"}, {"scheme": "scheme-small"},
                        {"tlpdbSha256": "bad"}, {"versions": {}}, {"unexpected": 1}):
            with self.subTest(changes=changes), self.assertRaises(ValueError):
                validate_environment_report({**self.report, **changes})

    def test_environment_command_and_cleanup(self):
        import json
        from unittest.mock import patch
        from native_bridge import native_environment_lock
        with patch("native_bridge.subprocess.check_output", return_value=json.dumps(self.report).encode()) as run, \
             patch("native_bridge.subprocess.run") as cleanup:
            self.assertEqual(native_environment_lock(IMAGE), {"imageId": IMAGE, **self.report})
            cmd = run.call_args.args[0]
            self.assertEqual(cmd[-2:], [IMAGE, "--environment-report"])
            self.assertIn("--pull=never", cmd)
            self.assertIn("--read-only", cmd)
            self.assertIn("--user", cmd)
            self.assertNotIn("-v", cmd)
            self.assertEqual(cleanup.call_args.args[0], ["docker", "rm", "-f", cmd[cmd.index("--name") + 1]])

    def test_lock_mismatch(self):
        import json
        from unittest.mock import patch
        from native_bridge import verify_native_environment
        lock = {"imageId": IMAGE, **self.report}
        with tempfile.TemporaryDirectory() as tmp:
            path = pathlib.Path(tmp) / "lock.json"
            path.write_text(json.dumps(lock))
            with patch("native_bridge.native_environment_lock", return_value=lock) as audit:
                verify_native_environment(IMAGE, path)
                with self.assertRaisesRegex(ValueError, "image ID"):
                    verify_native_environment("sha256:" + "c"*64, path)
                self.assertEqual(audit.call_count, 1)
            with patch("native_bridge.native_environment_lock",
                       return_value={**lock, "tlpdbSha256": "c"*64}):
                with self.assertRaisesRegex(ValueError, "differs"):
                    verify_native_environment(IMAGE, path)


class NestedMainPathTests(unittest.TestCase):
    def test_bounded_entry(self):
        for path in ("main.tex", "book/main.tex", "vol-1/chapter_2/main.tex",
                     "a"*240+"/main.tex", "/".join(["a"]*19+["main.tex"])):
            with self.subTest(path=path):
                self.assertIsNotNone(MAIN.fullmatch(path))
                self.assertIn(path, docker_args(IMAGE, "test", "xelatex", path))
        for path in ("/main.tex", "../main.tex", "book/../main.tex", "./main.tex",
                     "book//main.tex", "book./main.tex", "-book/main.tex", "book/-main.tex",
                     "book\\main.tex", "中文/main.tex", "book/main.tex\n",
                     "a"*241+"/main.tex", "/".join(["a"]*20+["main.tex"]),
                     "/".join(["a"*200]*3+["main.tex"])):
            with self.subTest(path=path):
                self.assertIsNone(MAIN.fullmatch(path))
                with self.assertRaises(ValueError):
                    docker_args(IMAGE, "test", "xelatex", path)


if __name__ == "__main__":
    unittest.main()
