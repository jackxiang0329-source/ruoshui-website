"""Private single-operator native compilation gateway; NOT a public multi-tenant sandbox.

Bind loopback only. Put behind a dedicated authenticated HTTPS reverse proxy.
No cookies, arbitrary CORS, host volumes, persistent projects or user commands.
"""
import argparse
import hmac
import json
import os
import re
import secrets
import stat
import signal
import subprocess
import sys
import threading
import tempfile
import time
from dataclasses import dataclass
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit
from native_bridge import (MAX_INPUT, MAX_OUTPUT, ENGINES, MAIN, IMAGE, JOB_ID,
                           JobState, JobCancelled, CleanupFailed, run_job,
                           resolve_image, verify_native_environment)

from native_upload import Upload, UploadConflict, CHUNK, SHA256
from native_sync_gateway import run_sync_query, query_options, MAX_QUERY

PREFIX = "/rhmath-private-native/"
TTL = 600
ORIGIN = re.compile(r"https://[a-z0-9](?:[a-z0-9.-]{0,251}[a-z0-9])?(?::[0-9]{1,5})?\Z")
TOKEN = re.compile(r"[A-Za-z0-9_-]{32,128}\Z")


@dataclass
class Job:
    id: str
    state: JobState
    phase: str = "active"
    result: bytes = None
    expires: float = 0
    upload_digest: str = None


class PrivateServer(ThreadingHTTPServer):
    daemon_threads = True
    request_queue_size = 8

    def __init__(self, port, origin, image, token, worker=run_job):
        if not ORIGIN.fullmatch(origin) or not IMAGE.fullmatch(image) or not TOKEN.fullmatch(token):
            raise ValueError("Invalid private service configuration")
        self.origin, self.host = origin, urlsplit(origin).netloc
        self.image, self.token, self.worker = image, token, worker
        self.cache_instance = secrets.token_hex(16)
        self.lock = threading.Lock()
        self.connections = threading.BoundedSemaphore(8)
        self.current = None
        self.upload = None
        self.quarantined = False
        self.stopping = False
        self.professional_enabled = False
        self.office_render_enabled = False
        self.selfie_model = ""
        self.portrait_model = ""
        self.portrait_sha256 = ""
        self.symbolic_enabled = False
        self.symbolic_lock = threading.Lock()
        self.worker_thread = None
        self.query_worker = run_sync_query
        self.query_done = threading.Event()
        self.query_done.set()
        super().__init__(("127.0.0.1", port), Handler)

    def process_request(self, request, address):
        if not self.connections.acquire(False):
            self.shutdown_request(request)
            return
        try:
            super().process_request(request, address)
        except BaseException:
            self.connections.release()
            raise

    def process_request_thread(self, request, address):
        try:
            super().process_request_thread(request, address)
        finally:
            self.connections.release()

    def prune(self):
        # Caller owns lock. Never expire a running container.
        if self.upload and self.upload.expired():
            self.upload = None
        if self.current and self.current.phase != "active" and self.query_done.is_set() and self.current.expires <= time.monotonic():
            self.current = None

    def service_actions(self):
        with self.lock:
            self.prune()

    def stop_jobs(self):
        with self.lock:
            self.stopping = True
            self.upload = None
            if self.current and self.current.phase == "active":
                self.current.state.set()
            thread = self.worker_thread
        if thread is not None:
            thread.join(timeout=850)
            if thread.is_alive():
                raise RuntimeError("Worker cleanup not confirmed; administrator inspection required")
        if not self.query_done.wait(timeout=115):
            raise RuntimeError("SyncTeX query cleanup not confirmed; administrator inspection required")
        if not self.symbolic_lock.acquire(timeout=190):
            raise RuntimeError("Private tool cleanup not confirmed; administrator inspection required")
        self.symbolic_lock.release()

    def execute(self, job, engine, main, body):
        phase, result = "failed", None
        try:
            data = self.worker(self.image, engine, main, body, job.state)
            if job.state.is_set():
                phase = "cancelled"
            elif isinstance(data, bytes) and 22 <= len(data) <= MAX_OUTPUT and data.startswith(b"PK\x03\x04"):
                phase, result = "ready", data
        except JobCancelled:
            phase = "cancelled"
        except CleanupFailed:
            with self.lock:
                self.quarantined = True
            phase = "quarantined"
        except Exception:
            # Do not leak host exception details. Bounded engine logs remain available.
            pass
        finally:
            with self.lock:
                job.phase, job.result, job.expires = phase, result, time.monotonic() + TTL


class Handler(BaseHTTPRequestHandler):
    def setup(self):
        super().setup()
        self.connection.settimeout(30)

    def log_message(self, *_):
        pass

    def single(self, key):
        values = self.headers.get_all(key) or []
        return values[0] if len(values) == 1 else None

    def reply(self, status, data, mime="application/json"):
        if not isinstance(data, bytes):
            data = json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Connection", "close")
        self.end_headers()
        self.close_connection = True
        try:
            self.wfile.write(data)
        except (OSError, TimeoutError):
            pass

    def do_GET(self):
        if self.path != PREFIX + "health" or self.single("Host") != self.server.host:
            return self.reply(404, {"error": "not found"})
        return self.reply(200, {"protocol": 1, "mode": "private-operator", "release": "2026", "chunkUpload": 1, "chunkLimit": CHUNK, "archiveLimit": MAX_INPUT, "readySyncQuery": 1})

    def do_POST(self):
        s = self.server
        auth = self.single("Authorization") or ""
        if (self.single("Host") != s.host or self.single("Origin") != s.origin or
                not hmac.compare_digest(auth.encode("utf-8"), ("Bearer " + s.token).encode("ascii")) or
                self.headers.get_all("Transfer-Encoding") is not None):
            return self.reply(403, {"error": "private authorization required"})
        action = self.path.removeprefix(PREFIX) if self.path.startswith(PREFIX) else ""
        if action in ("symbolic", "scientific"):
            return self.symbolic(scientific=action == "scientific")
        if action == "professional":
            return self.professional()
        if action == "cache-identity":
            if self.headers.get_all("Content-Length") not in (None, ["0"]):
                return self.reply(400, {"error": "unexpected body"})
            with s.lock:
                s.prune()
                if s.stopping or s.quarantined or s.current is not None or s.upload is not None:
                    response = (409, {"error": "service unavailable for reuse"})
                else:
                    response = (200, {"schema": 1, "instance": s.cache_instance, "imageId": s.image})
            return self.reply(*response)
        if action not in ("submit", "status", "result", "cancel", "release", "sync-query",
                          "upload-start", "upload-chunk", "upload-status", "upload-commit", "upload-abort"):
            return self.reply(404, {"error": "not found"})
        job_id = self.single("X-RHMath-Job") or ""
        if not JOB_ID.fullmatch(job_id):
            return self.reply(400, {"error": "invalid job ID"})
        if action.startswith("upload-"):
            return self.upload_action(action, job_id)
        if action == "submit":
            return self.submit(job_id)
        if action == "sync-query":
            return self.sync_query(job_id)
        if self.headers.get_all("Content-Length") not in (None, ["0"]):
            return self.reply(400, {"error": "unexpected body"})
        with s.lock:
            s.prune()
            job = s.current
            if job is None or job.id != job_id:
                response = (404, {"error": "job not found"})
            elif action == "status":
                response = (200, {"status": job.phase, **job.state.snapshot()})
            elif action == "cancel":
                if job.phase == "active":
                    job.state.set()
                    response = (202, {"status": "cancelling"})
                else:
                    response = (409, {"status": job.phase})
            elif action == "release":
                if job.phase == "active" or not s.query_done.is_set():
                    response = (409, {"error": "job or query active"})
                else:
                    s.current = None
                    response = (200, {"status": "released"})
            else:
                response = (200, job.result) if job.phase == "ready" else (409, {"status": job.phase})
        return self.reply(*response, mime="application/zip" if isinstance(response[1], bytes) else "application/json")

    def professional(self):
        s = self.server
        if not s.professional_enabled or s.stopping:
            return self.reply(503, {"error": "professional tools disabled"})
        length = self.single("Content-Length") or ""
        if self.single("Content-Type") != "application/json" or not re.fullmatch(r"[0-9]{1,7}", length) or not 1 <= int(length) <= 5600000:
            return self.reply(400, {"error": "invalid professional body"})
        if not s.symbolic_lock.acquire(False):
            return self.reply(409, {"error": "private computation busy"})
        try:
            raw = self.rfile.read(int(length))
            if len(raw) != int(length):
                return self.reply(408, {"error": "body interrupted"})
            with tempfile.TemporaryDirectory(prefix="rhmath-prof-gateway-") as tmp:
                output = Path(tmp) / "result.json"
                worker = Path(__file__).resolve().with_name("professional_worker.py")
                env = {"PATH": os.environ.get("PATH", "/usr/bin:/bin"), "HOME": os.path.expanduser("~"), "LANG": "C.UTF-8",
                       "RHMATH_ENABLE_OFFICE_RENDER": "1" if s.office_render_enabled else "0",
                       "RHMATH_SELFIE_MODEL": s.selfie_model,
                       "RHMATH_PORTRAIT_MODEL": s.portrait_model,
                       "RHMATH_PORTRAIT_SHA256": s.portrait_sha256,
                       "MINERU_MODEL_SOURCE": "local", "HF_HUB_OFFLINE": "1", "TRANSFORMERS_OFFLINE": "1",
                       "OPENBLAS_NUM_THREADS": "1", "OMP_NUM_THREADS": "1", "MKL_NUM_THREADS": "1"}
                proc = subprocess.Popen([sys.executable, "-I", "-B", str(worker), str(output)],
                                        stdin=subprocess.PIPE, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                                        cwd=tmp, env=env, start_new_session=True)
                try:
                    proc.communicate(raw, timeout=180)
                finally:
                    try:
                        os.killpg(proc.pid, signal.SIGKILL)
                    except ProcessLookupError:
                        pass
                    proc.wait()
                if proc.returncode != 0 or not output.is_file() or not 1 <= output.stat().st_size <= 11300000:
                    raise ValueError("professional result unavailable")
                data = output.read_bytes()
                result = json.loads(data)
                if not isinstance(result, dict) or "error" in result:
                    return self.reply(422, {"error": "professional tool unavailable or unsupported input"})
                return self.reply(200, data)
        except (ValueError, OSError, RecursionError, subprocess.SubprocessError):
            return self.reply(422, {"error": "professional tool failed or timed out"})
        finally:
            s.symbolic_lock.release()

    def symbolic(self, scientific=False):
        s = self.server
        if not s.symbolic_enabled or s.stopping:
            return self.reply(503, {"error": "symbolic service disabled"})
        length = self.single("Content-Length") or ""
        if self.single("Content-Type") != "application/json" or not re.fullmatch(r"[0-9]{1,4}", length) or not 1 <= int(length) <= 8192:
            return self.reply(400, {"error": "invalid symbolic body"})
        if not s.symbolic_lock.acquire(False):
            return self.reply(409, {"error": "symbolic worker busy"})
        try:
            raw = self.rfile.read(int(length))
            if len(raw) != int(length):
                return self.reply(408, {"error": "symbolic body interrupted"})
            task = json.loads(raw)
            if not isinstance(task, dict):
                raise ValueError("invalid compute task")
            plot = scientific and task.get("op") in ("plot_function", "plot_surface")
            worker = Path(__file__).resolve().with_name("plot_worker.py" if plot else "scientific_worker.py" if scientific else "symbolic_worker.py")
            proc = subprocess.run([sys.executable, "-I", "-B", str(worker)], input=raw,
                                  stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                                  timeout=15, check=True, cwd="/",
                                  env={"PATH": "/usr/bin:/bin", "LANG": "C.UTF-8", "OPENBLAS_NUM_THREADS": "1", "OMP_NUM_THREADS": "1", "MKL_NUM_THREADS": "1"})
            if not 1 <= len(proc.stdout) <= (710000 if plot else 32768):
                raise ValueError("invalid symbolic response")
            result = json.loads(proc.stdout)
            if not isinstance(result, dict) or "error" in result or result.get("engine") != ("Matplotlib" if plot else "SciPy" if scientific else "SymPy"):
                return self.reply(422, {"error": "symbolic computation unavailable"})
            return self.reply(200, proc.stdout)
        except (ValueError, OSError, RecursionError, subprocess.SubprocessError):
            return self.reply(422, {"error": "symbolic computation failed or timed out"})
        finally:
            s.symbolic_lock.release()

    def sync_query(self, job_id):
        s = self.server
        length = self.single("Content-Length") or ""
        if (self.single("Content-Type") != "application/json"
                or not re.fullmatch(r"[0-9]{1,4}", length)
                or not 1 <= int(length) <= MAX_QUERY):
            return self.reply(400, {"error": "invalid query body"})
        try:
            raw = self.rfile.read(int(length))
            if len(raw) != int(length):
                return self.reply(408, {"error": "query interrupted"})
            def unique(pairs):
                obj = dict(pairs)
                if len(obj) != len(pairs):
                    raise ValueError("duplicate query field")
                return obj
            request = json.loads(raw.decode("utf-8", "strict"), object_pairs_hook=unique)
            query_options(request)
        except (ValueError, TypeError, RecursionError):
            return self.reply(400, {"error": "invalid query"})
        except (OSError, TimeoutError):
            return self.reply(408, {"error": "query interrupted"})
        with s.lock:
            s.prune()
            job = s.current
            if s.stopping or s.quarantined:
                denied = (503, {"error": "service unavailable"})
            elif job is None or job.id != job_id:
                denied = (404, {"error": "job not found"})
            elif job.phase != "ready" or not s.query_done.is_set():
                denied = (409, {"error": "query requires an idle ready job"})
            else:
                denied = None
                s.query_done.clear()
        if denied:
            return self.reply(*denied)
        try:
            response = (200, s.query_worker(s.image, job.result, request))
        except CleanupFailed:
            with s.lock:
                s.quarantined = True
            response = (503, {"error": "query container cleanup unconfirmed"})
        except Exception:
            response = (422, {"error": "native query unavailable"})
        finally:
            with s.lock:
                # Do not extend the original result TTL.
                s.query_done.set()
        return self.reply(*response)

    def upload_action(self, action, job_id):
        s = self.server
        chunk = None
        if action == "upload-chunk":
            length = self.single("Content-Length") or ""
            offset = self.single("X-RHMath-Offset") or ""
            digest = self.single("X-RHMath-Chunk-Sha256") or ""
            if (self.single("Content-Type") != "application/octet-stream" or
                    not re.fullmatch(r"[0-9]{1,7}", length) or not 1 <= int(length) <= CHUNK or
                    not re.fullmatch(r"[0-9]{1,9}", offset) or not SHA256.fullmatch(digest)):
                return self.reply(400, {"error": "invalid chunk headers"})
            try:
                chunk = self.rfile.read(int(length))
            except (OSError, TimeoutError):
                return self.reply(408, {"error": "chunk interrupted"})
            if len(chunk) != int(length):
                return self.reply(408, {"error": "chunk incomplete"})
        elif self.headers.get_all("Content-Length") not in (None, ["0"]):
            return self.reply(400, {"error": "unexpected body"})
        with s.lock:
            s.prune()
            response = self.upload_locked(action, job_id, chunk)
        return self.reply(*response)

    def upload_locked(self, action, job_id, chunk):
        s = self.server
        upload = s.upload
        if action == "upload-start":
            engine = self.single("X-RHMath-Engine")
            main = self.single("X-RHMath-Main") or ""
            size = self.single("X-RHMath-Upload-Size") or ""
            digest = self.single("X-RHMath-Upload-Sha256") or ""
            if (engine not in ENGINES or not MAIN.fullmatch(main) or
                    not re.fullmatch(r"[0-9]{1,9}", size) or not 22 <= int(size) <= MAX_INPUT or
                    not SHA256.fullmatch(digest)):
                return 400, {"error": "invalid upload parameters"}
            if s.stopping or s.quarantined:
                return 503, {"error": "service unavailable"}
            if (self.headers.get_all("X-RHMath-Cache-Instance") is not None and
                    self.single("X-RHMath-Cache-Instance") != s.cache_instance):
                return 409, {"error": "service instance changed"}
            if s.current is not None:
                return 409, {"error": "another job exists"}
            if upload is not None:
                if upload.id == job_id and upload.matches(engine, main, int(size), digest):
                    return 200, upload.status()
                return 409, {"error": "another upload exists"}
            s.upload = Upload(job_id, engine, main, int(size), digest, MAX_INPUT)
            return 201, s.upload.status()
        # Commit acknowledgement may be lost after launch. The exact ID and
        # digest identify a previously committed staged upload, not a legacy job.
        if action == "upload-commit" and s.current is not None and s.current.id == job_id:
            digest = self.single("X-RHMath-Upload-Sha256") or ""
            if s.current.upload_digest == digest and SHA256.fullmatch(digest):
                return 202, {"status": "accepted", "job": job_id}
            return 409, {"error": "commit identity mismatch"}
        if upload is None or upload.id != job_id:
            return 404, {"error": "upload not found"}
        if action == "upload-status":
            return 200, upload.status()
        if action == "upload-abort":
            s.upload = None
            return 200, {"status": "aborted", "job": job_id}
        if s.stopping or s.quarantined or s.current is not None:
            return 503, {"error": "service unavailable"}
        try:
            if action == "upload-chunk":
                return 200, upload.append(int(self.single("X-RHMath-Offset")), chunk,
                                          self.single("X-RHMath-Chunk-Sha256"))
            if self.single("X-RHMath-Upload-Sha256") != upload.digest:
                return 409, {"error": "commit identity mismatch"}
            body = upload.finish()
        except UploadConflict as exc:
            return 409, {"error": str(exc), "offset": len(upload.data)}
        except ValueError as exc:
            return 400, {"error": str(exc)}
        job = Job(job_id, JobState(), upload_digest=upload.digest)
        thread = threading.Thread(target=s.execute, args=(job, upload.engine, upload.main, body), daemon=False)
        s.current = job
        try:
            thread.start()
        except RuntimeError:
            s.current = None
            return 503, {"error": "worker launch failed"}
        s.worker_thread = thread
        s.upload = None
        return 202, {"status": "accepted", "job": job_id}

    def submit(self, job_id):
        s = self.server
        engine, main = self.single("X-RHMath-Engine"), self.single("X-RHMath-Main") or ""
        length = self.single("Content-Length") or ""
        if engine not in ENGINES or not MAIN.fullmatch(main) or self.single("Content-Type") != "application/zip":
            return self.reply(400, {"error": "invalid compile parameters"})
        if not re.fullmatch(r"[0-9]{1,9}", length) or not 22 <= int(length) <= MAX_INPUT:
            return self.reply(413, {"error": "invalid archive size"})
        with s.lock:
            s.prune()
            if s.stopping or s.quarantined:
                denied = (503, {"error": "container cleanup unconfirmed"})
            elif (self.headers.get_all("X-RHMath-Cache-Instance") is not None and
                  self.single("X-RHMath-Cache-Instance") != s.cache_instance):
                denied = (409, {"error": "service instance changed; retry fresh"})
            elif s.current is not None or s.upload is not None:
                denied = (409, {"error": "another job exists; release or wait for expiry"})
            else:
                denied = None
                job = Job(job_id, JobState())
                s.current = job
        if denied:
            return self.reply(*denied)
        launched = False
        try:
            body = self.rfile.read(int(length))
            if len(body) != int(length) or not body.startswith(b"PK\x03\x04"):
                return self.reply(400, {"error": "invalid archive"})
            with s.lock:
                if s.stopping or job.state.is_set():
                    denied = True
                else:
                    denied = False
                    thread = threading.Thread(target=s.execute, args=(job, engine, main, body), daemon=False)
                    s.worker_thread = thread
                    thread.start()
                    launched = True
            if denied:
                return self.reply(410, {"error": "job cancelled before start"})
            return self.reply(202, {"status": "accepted", "job": job_id})
        except (OSError, TimeoutError):
            return self.reply(408, {"error": "upload interrupted"})
        finally:
            if not launched:
                with s.lock:
                    if s.current is job:
                        s.current = None


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--origin", required=True)
    p.add_argument("--token-file", required=True, type=Path)
    p.add_argument("--image", default="rhmath-native-2026")
    p.add_argument("--environment-lock", type=Path, help="Verify reviewed immutable environment before listening")
    p.add_argument("--port", type=int, default=4175)
    p.add_argument("--enable-symbolic", action="store_true", help="Enable bounded SymPy worker for the trusted operator; install sympy==1.14.0 first")
    p.add_argument("--enable-office-render", action="store_true", help="Opt in to LibreOffice rendering ONLY in an isolated trusted private service with network egress blocked")
    p.add_argument("--enable-professional", action="store_true", help="Enable optional trusted-operator Pandoc, OCR, SageMath, Lean and Plotly adapters")
    p.add_argument("--portrait-model", type=Path, help="Reviewed local ONNX probability-mask model; requires --enable-professional and SHA-256")
    p.add_argument("--portrait-model-sha256", default="", help="Expected lowercase SHA-256 of reviewed model")
    p.add_argument("--selfie-model", type=Path, help="Opt in to the fixed official MediaPipe selfie model with --enable-professional")
    a = p.parse_args()
    if a.selfie_model and (not a.enable_professional or not a.selfie_model.is_file()):
        p.error("Selfie model requires explicit professional opt-in and a local file")
    if a.portrait_model or a.portrait_model_sha256:
        import re
        if not a.enable_professional or not a.portrait_model or not re.fullmatch(r"[0-9a-f]{64}",a.portrait_model_sha256) or not a.portrait_model.is_file():
            p.error("Portrait model requires explicit professional opt-in, local file and SHA-256")
    st = a.token_file.stat()
    if not stat.S_ISREG(st.st_mode) or st.st_mode & 0o077 or st.st_uid != os.getuid() or st.st_size > 256:
        p.error("Token file must be private, owned by service user, and bounded")
    token = a.token_file.read_text(encoding="ascii").strip()
    image = resolve_image(a.image)
    if a.environment_lock:
        verify_native_environment(image, a.environment_lock)
    server = PrivateServer(a.port, a.origin, image, token)
    server.symbolic_enabled = a.enable_symbolic
    server.professional_enabled = a.enable_professional
    server.office_render_enabled = a.enable_professional and a.enable_office_render
    if a.selfie_model:
        server.selfie_model = str(a.selfie_model.resolve(strict=True))
    if a.portrait_model:
        server.portrait_model = str(a.portrait_model.resolve(strict=True))
        server.portrait_sha256 = a.portrait_model_sha256
    print("Private operator gateway on loopback; HTTPS proxy required.", flush=True)
    # Do not call shutdown() from the serve_forever thread's signal handler.
    def terminate(signum, frame):
        raise KeyboardInterrupt()
    signal.signal(signal.SIGTERM, terminate)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        try:
            server.stop_jobs()
        finally:
            server.server_close()


if __name__ == "__main__":
    main()
