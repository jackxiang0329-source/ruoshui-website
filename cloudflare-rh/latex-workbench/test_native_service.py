import hashlib
import http.client
import json
import threading
import time
import unittest
from native_service import PrivateServer, PREFIX
from native_bridge import JobCancelled, CleanupFailed

ORIGIN = "https://latex.example.test"
TOKEN = "t" * 48
BODY = b"PK\x03\x04" + b"x" * 40


class ServiceTests(unittest.TestCase):
    def setUp(self):
        self.started = threading.Event()
        self.finish = threading.Event()
        self.server = PrivateServer(0, ORIGIN, "sha256:" + "a"*64, TOKEN, self.worker)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()

    def worker(self, image, engine, main, body, cancel):
        cancel.set_phase("running")
        cancel.append(b"actual worker log")
        self.started.set()
        while not self.finish.wait(.01):
            if cancel.is_set():
                raise JobCancelled()
        return BODY

    def tearDown(self):
        self.finish.set()
        self.server.shutdown()
        self.server.stop_jobs()
        self.server.server_close()
        self.thread.join(2)

    def request(self, action, body=None, **changes):
        headers = {"Host":"latex.example.test", "Origin":ORIGIN, "Authorization":"Bearer "+TOKEN,
                   "X-RHMath-Job":"a"*32, "X-RHMath-Engine":"xelatex",
                   "X-RHMath-Main":"main.tex", "Content-Type":"application/zip"}
        headers.update(changes)
        c = http.client.HTTPConnection("127.0.0.1", self.server.server_port, timeout=3)
        try:
            c.request("GET" if action=="health" else "POST", PREFIX+action,
                      BODY if action=="submit" and body is None else body, headers)
            r=c.getresponse()
            return r.status,r.read(),dict(r.getheaders())
        finally:
            c.close()

    def wait(self, status):
        for _ in range(100):
            code, raw, _ = self.request("status")
            if code==200 and json.loads(raw)["status"]==status:
                return
            time.sleep(.02)
        self.fail("job did not reach "+status)

    def test_lifecycle(self):
        self.assertEqual(self.request("health")[0],200)
        self.assertEqual(self.request("submit")[0],202)
        self.assertTrue(self.started.wait(2))
        self.assertEqual(self.request("submit")[0],409)
        self.assertEqual(self.request("result")[0],409)
        self.assertEqual(self.request("release")[0],409)
        self.assertEqual(json.loads(self.request("status")[1])["log"],"actual worker log")
        self.finish.set()
        self.wait("ready")
        self.assertEqual(self.request("result")[:2],(200,BODY))
        self.assertEqual(self.request("release")[0],200)
        self.assertEqual(self.request("result")[0],404)

    def test_auth_and_job_isolation(self):
        for changes in ({"Origin":"https://evil.test"},{"Host":"evil.test"},
                        {"Authorization":"Bearer wrong"},{"Transfer-Encoding":"chunked"},
                        {"X-RHMath-Main":"../main.tex"},{"X-RHMath-Engine":"--privileged"}):
            self.assertIn(self.request("submit",**changes)[0],(400,403))
        self.assertFalse(self.started.is_set())
        self.assertEqual(self.request("submit")[0],202)
        self.assertTrue(self.started.wait(2))
        self.assertEqual(self.request("status",**{"X-RHMath-Job":"b"*32})[0],404)
        self.assertEqual(self.request("cancel",Authorization="Bearer wrong")[0],403)
        self.assertEqual(self.request("cancel")[0],202)
        self.wait("cancelled")
        self.assertEqual(self.request("release")[0],200)

    def test_quarantine(self):
        def fail(*args):
            raise CleanupFailed()
        self.server.worker=fail
        self.assertEqual(self.request("submit")[0],202)
        self.wait("quarantined")
        self.assertEqual(self.request("release")[0],200)
        self.assertEqual(self.request("submit")[0],503)

    def test_normal_shutdown_cancels_active_job(self):
        self.assertEqual(self.request("submit")[0],202)
        self.assertTrue(self.started.wait(2))
        self.server.stop_jobs()
        self.wait("cancelled")
        self.assertEqual(self.request("release")[0],200)
        self.assertEqual(self.request("submit")[0],503)

    def test_authenticated_cache_identity(self):
        self.assertEqual(self.request("cache-identity", Authorization="Bearer wrong")[0], 403)
        self.assertEqual(self.request("cache-identity", Origin="https://evil.test")[0], 403)
        code, raw, headers = self.request("cache-identity")
        self.assertEqual(code, 200)
        self.assertEqual(headers["Cache-Control"], "no-store")
        identity = json.loads(raw)
        self.assertEqual(identity, {"schema": 1, "instance": self.server.cache_instance,
                                    "imageId": self.server.image})
        self.assertRegex(identity["instance"], r"^[a-f0-9]{32}$")
        old = identity["instance"]
        self.server.cache_instance = "f" * 32 if old != "f" * 32 else "e" * 32
        self.assertEqual(self.request("submit", **{"X-RHMath-Cache-Instance": old})[0], 409)
        self.assertFalse(self.started.is_set())
        self.assertEqual(self.request("submit", **{"X-RHMath-Cache-Instance": self.server.cache_instance})[0], 202)
        self.assertTrue(self.started.wait(2))
        self.assertEqual(self.request("cache-identity")[0], 409)
        self.finish.set()
        self.wait("ready")
        self.assertEqual(self.request("cache-identity")[0], 409)
        self.assertEqual(self.request("release")[0], 200)
        self.assertEqual(self.request("cache-identity")[0], 200)
        with self.server.lock:
            self.server.quarantined = True
        self.assertEqual(self.request("cache-identity")[0], 409)

    def test_ready_sync_query_exclusive_lifecycle(self):
        query = {"main": "main.tex", "engine": "xelatex", "projectSha256": "c" * 64,
                 "direction": "forward", "source": "main.tex", "line": 3}
        def request(**headers):
            return self.request("sync-query", json.dumps(query).encode(), **{"Content-Type": "application/json", **headers})
        entered, leave = threading.Event(), threading.Event()
        def worker(image, snapshot, received):
            self.assertEqual(snapshot, BODY)
            self.assertEqual(received, query)
            entered.set()
            if not leave.wait(3):
                raise RuntimeError("fixture timed out")
            return {"hits": [{"page": 1, "x": 20, "y": 30}]}
        self.server.query_worker = worker
        self.assertEqual(request(Authorization="Bearer wrong")[0], 403)
        self.assertEqual(request()[0], 404)
        self.assertEqual(self.request("submit")[0], 202)
        self.assertTrue(self.started.wait(2))
        self.assertEqual(request()[0], 409)
        self.finish.set()
        self.wait("ready")
        self.assertEqual(request(**{"X-RHMath-Job": "b" * 32})[0], 404)
        with self.server.lock:
            expires = self.server.current.expires
        responses = []
        thread = threading.Thread(target=lambda: responses.append(request()))
        thread.start()
        try:
            self.assertTrue(entered.wait(2))
            self.assertEqual(request()[0], 409)
            self.assertEqual(self.request("release")[0], 409)
            self.assertEqual(self.request("submit")[0], 409)
            self.assertEqual(self.request("result")[:2], (200, BODY))
            with self.server.lock:
                self.assertEqual(self.server.current.expires, expires)
                self.server.current.expires = time.monotonic() - 1
                self.server.prune()
                self.assertIsNotNone(self.server.current)
                self.server.current.expires = expires
        finally:
            leave.set()
            thread.join(4)
        self.assertEqual(responses[0][0], 200)
        self.assertTrue(self.server.query_done.is_set())
        with self.server.lock:
            self.assertEqual(self.server.current.expires, expires)
        self.assertEqual(self.request("release")[0], 200)
        self.assertEqual(request()[0], 404)

    def test_sync_query_rejects_bad_body_and_quarantines_cleanup_failure(self):
        query = {"main": "main.tex", "engine": "xelatex", "projectSha256": "c" * 64,
                 "direction": "reverse", "page": 1, "x": 1, "y": 1}
        def request(body):
            return self.request("sync-query", body, **{"Content-Type": "application/json"})
        for bad in (b"{}", b'{"main":"a","main":"b"}', b"x" * 4097,
                    json.dumps({**query, "page": True}).encode(),
                    json.dumps({**query, "x": float("nan")}).encode(),
                    json.dumps({**query, "source": "../secret"}).encode()):
            self.assertEqual(request(bad)[0], 400)
        self.assertEqual(self.request("submit")[0], 202)
        self.finish.set()
        self.wait("ready")
        def unavailable(*args):
            raise ValueError("private host detail")
        self.server.query_worker = unavailable
        code, raw, _ = request(json.dumps(query).encode())
        self.assertEqual(code, 422)
        self.assertNotIn(b"private host detail", raw)
        self.assertTrue(self.server.query_done.is_set())
        def failed_cleanup(*args):
            raise CleanupFailed()
        self.server.query_worker = failed_cleanup
        self.assertEqual(request(json.dumps(query).encode())[0], 503)
        self.assertTrue(self.server.quarantined)
        self.assertEqual(self.request("release")[0], 200)
        self.assertEqual(self.request("submit")[0], 503)

    def test_chunk_upload_lifecycle(self):
        digest = hashlib.sha256(BODY).hexdigest()
        meta = {"X-RHMath-Upload-Size": str(len(BODY)), "X-RHMath-Upload-Sha256": digest}
        commit = {"X-RHMath-Upload-Sha256": digest}
        wrong = {"X-RHMath-Job": "b"*32}
        self.assertEqual(self.request("upload-start", Authorization="Bearer wrong", **meta)[0], 403)
        self.assertEqual(self.request("upload-start", **meta)[0], 201)
        self.assertEqual(self.request("upload-start", **meta)[0], 200)
        self.assertEqual(self.request("upload-start", **meta, **wrong)[0], 409)
        self.assertEqual(self.request("upload-status", **wrong)[0], 404)
        self.assertEqual(self.request("submit")[0], 409)
        self.assertEqual(self.request("cache-identity")[0], 409)
        self.assertEqual(self.request("upload-commit", **commit)[0], 409)
        self.assertFalse(self.started.is_set())

        def send(offset, part, sha=None):
            return self.request("upload-chunk", body=part, **{
                "Content-Type": "application/octet-stream", "X-RHMath-Offset": str(offset),
                "X-RHMath-Chunk-Sha256": sha or hashlib.sha256(part).hexdigest()})
        first = BODY[:22]
        self.assertEqual(send(1, first)[0], 409)
        self.assertEqual(send(0, first, "0"*64)[0], 400)
        self.assertEqual(json.loads(send(0, first)[1])["offset"], 22)
        self.assertEqual(json.loads(send(0, first)[1])["offset"], 22)
        self.assertEqual(send(0, b"y"*22)[0], 409)
        self.assertEqual(json.loads(self.request("upload-status")[1])["offset"], 22)
        self.assertEqual(json.loads(send(22, BODY[22:])[1])["offset"], len(BODY))
        self.assertEqual(self.request("upload-commit", **{"X-RHMath-Upload-Sha256": "0"*64})[0], 409)
        self.assertEqual(self.request("upload-commit", **commit)[0], 202)
        self.assertTrue(self.started.wait(2))
        thread = self.server.worker_thread
        self.assertEqual(self.request("upload-commit", **commit)[0], 202)
        self.assertIs(self.server.worker_thread, thread)
        self.assertEqual(self.request("upload-abort")[0], 404)
        self.finish.set()
        self.wait("ready")
        self.assertEqual(self.request("upload-commit", **commit)[0], 202)
        self.assertEqual(self.request("result")[:2], (200, BODY))
        self.assertEqual(self.request("release")[0], 200)
        self.assertEqual(self.request("upload-commit", **commit)[0], 404)

    def test_chunk_abort_and_expiry(self):
        meta = {"X-RHMath-Upload-Size": str(len(BODY)),
                "X-RHMath-Upload-Sha256": hashlib.sha256(BODY).hexdigest()}
        self.assertEqual(self.request("upload-start", **meta)[0], 201)
        self.assertEqual(self.request("upload-abort", **{"X-RHMath-Job": "b"*32})[0], 404)
        self.assertEqual(self.request("upload-abort")[0], 200)
        self.assertEqual(self.request("upload-status")[0], 404)
        self.assertEqual(self.request("upload-start", **meta)[0], 201)
        with self.server.lock:
            self.server.upload.touched = time.monotonic() - 601
        self.assertEqual(self.request("upload-status")[0], 404)
        self.assertFalse(self.started.is_set())
        self.assertEqual(self.request("cache-identity")[0], 200)
        self.assertEqual(self.request("upload-start", **meta)[0], 201)
        self.server.stop_jobs()
        self.assertIsNone(self.server.upload)
        self.assertEqual(self.request("upload-start", **meta)[0], 503)

    def test_expiry(self):
        self.assertEqual(self.request("submit")[0],202)
        self.finish.set()
        self.wait("ready")
        with self.server.lock:
            self.server.current.expires=0
        self.assertEqual(self.request("result")[0],404)


if __name__=="__main__":
    unittest.main()
