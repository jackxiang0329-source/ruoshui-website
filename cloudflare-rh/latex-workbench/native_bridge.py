"""Trusted-local RHMath native bridge. Never expose this listener via a proxy."""
import argparse
import hmac
import json
import mimetypes
import os
from pathlib import Path
import re
import secrets
import subprocess
import tempfile
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit

MAX_INPUT = 22 * 1024 * 1024
MAX_OUTPUT = 124 * 1024 * 1024
ENGINES = {"pdflatex", "xelatex", "lualatex", "latex-dvips"}
# Same ASCII relative entry policy as browser nativeMainPath; bounded header.
MAIN = re.compile(r"(?=.{1,512}\Z)(?:[A-Za-z0-9_](?:[A-Za-z0-9_.-]{0,238}[A-Za-z0-9_-])?/){0,19}[A-Za-z0-9_][A-Za-z0-9_.-]{0,230}\.tex\Z")
IMAGE = re.compile(r"sha256:[a-f0-9]{64}\Z")
API = "/rhmath-native/compile"
JOB_ID = re.compile(r"[a-f0-9]{32}\Z")
CANCEL = "/rhmath-native/cancel"
STATUS = "/rhmath-native/status"
LIVE_LIMIT = 32768


def authorized(headers, host, token):
    return (headers.get("Host") == host
            and headers.get("Origin") == "http://" + host
            and hmac.compare_digest(headers.get("Authorization", "").encode("utf-8"),
                                    ("Bearer " + token).encode("ascii"))
            and headers.get("Transfer-Encoding") is None)


def valid_request(headers, host, token):
    return authorized(headers, host, token) and headers.get("Content-Type") == "application/zip"


class JobCancelled(Exception):
    pass


class CleanupFailed(Exception):
    pass


class JobState(threading.Event):
    def __init__(self):
        super().__init__()
        self.log_lock = threading.Lock()
        self.tail = bytearray()
        self.received = 0
        self.phase = "receiving"

    def append(self, data):
        with self.log_lock:
            self.received += len(data)
            self.tail.extend(data)
            if len(self.tail) > LIVE_LIMIT:
                del self.tail[:-LIVE_LIMIT]

    def snapshot(self):
        with self.log_lock:
            return {"phase": "cancelling" if self.is_set() else self.phase,
                    "receivedBytes": self.received, "truncated": self.received > len(self.tail),
                    "log": bytes(self.tail).decode("utf-8", "replace")}

    def set_phase(self, value):
        with self.log_lock:
            self.phase = value


def drain_stderr(pipe, state):
    try:
        with pipe:
            while chunk := pipe.read1(8192):
                state.append(chunk)
    except OSError:
        pass


def docker_args(image, name, engine, main):
    if not IMAGE.fullmatch(image) or engine not in ENGINES or not MAIN.fullmatch(main):
        raise ValueError("Invalid native compile parameters")
    return ["docker", "run", "--rm", "-i", "--pull=never", "--name", name,
            "--network", "none", "--read-only", "--cap-drop", "ALL",
            "--security-opt", "no-new-privileges", "--pids-limit", "128",
            "--memory", "3g", "--cpus", "2", "--user", "65534:65534",
            "--tmpfs", "/work:rw,nosuid,nodev,noexec,size=1g,mode=1777",
            "--tmpfs", "/tmp:rw,nosuid,nodev,noexec,size=256m,mode=1777",
            "--tmpfs", "/biber-cache:rw,nosuid,nodev,exec,size=512m,mode=1777",
            image, "--engine", engine, "--main", main, "--timeout", "600"]


def validate_environment_report(report):
    if (not isinstance(report, dict) or set(report) !=
            {"schema", "release", "scheme", "tlpdbSha256", "versions"}
            or type(report["schema"]) is not int or report["schema"] != 1
            or report["release"] != "2026" or report["scheme"] != "scheme-full"
            or not isinstance(report["tlpdbSha256"], str)
            or not re.fullmatch(r"[a-f0-9]{64}", report["tlpdbSha256"])):
        raise ValueError("Invalid native environment report")
    versions = report["versions"]
    if (not isinstance(versions, dict) or not 3 <= len(versions) <= 64
            or any(not isinstance(k, str) or not re.fullmatch(r"[A-Za-z0-9_-]{1,64}", k)
                   or not isinstance(v, str) or not 1 <= len(v) <= 300
                   or any(ord(c) < 32 for c in v) for k, v in versions.items())
            or not all(re.search(r"\bTeX Live 2026\b", versions.get(k, ""))
                       for k in ("pdflatex", "xelatex", "lualatex"))):
        raise ValueError("Invalid native environment tool versions")
    return report


def resolve_image(reference):
    if not isinstance(reference, str) or not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._/:@-]{0,200}", reference):
        raise ValueError("Invalid local image reference")
    image = subprocess.check_output(["docker", "image", "inspect", "--format", "{{.Id}}", reference],
                                    timeout=15, text=True).strip()
    if not IMAGE.fullmatch(image):
        raise ValueError("Cannot resolve an immutable local image ID")
    return image


def native_environment_lock(image):
    # Same offline, non-root limits as compilation; no project input or host mounts.
    command = docker_args(image, "rhmath-env-" + secrets.token_hex(12), "pdflatex", "main.tex")
    name = command[command.index("--name") + 1]
    command[-6:] = ["--environment-report"]
    try:
        raw = subprocess.check_output(command, stdin=subprocess.DEVNULL, timeout=240)
        if len(raw) > 65536:
            raise ValueError("Oversized native environment report")
        report = validate_environment_report(json.loads(raw))
        return {"imageId": image, **report}
    finally:
        subprocess.run(["docker", "rm", "-f", name], stdout=subprocess.DEVNULL,
                       stderr=subprocess.DEVNULL, timeout=20, check=False)


def verify_native_environment(image, path):
    # Administrator-owned lock, never an uploaded project file.
    with path.open("rb") as stream:
        raw = stream.read(65537)
    if len(raw) > 65536:
        raise ValueError("Oversized native environment lock")
    expected = json.loads(raw)
    if not isinstance(expected, dict) or expected.get("imageId") != image:
        raise ValueError("Native image ID does not match the administrator lock")
    validate_environment_report({k: v for k, v in expected.items() if k != "imageId"})
    if native_environment_lock(image) != expected:
        raise ValueError("Native environment differs from the administrator lock")


def docker_create_args(image, name, engine, main):
    # Explicit cleanup is the single owner of container removal; --rm would
    # race the final docker rm and falsely quarantine a successful bridge.
    run = docker_args(image, name, engine, main)
    return ["docker", "create", *run[3:]]


def run_job(image, engine, main, body, cancel):
    name = "rhmath-native-" + secrets.token_hex(12)
    # Create first, then start. Cancellation during create is checked before
    # start; remove the named container only after the attached client exits.
    create = docker_create_args(image, name, engine, main)
    created = False
    attempted = False
    try:
        if cancel.is_set():
            raise JobCancelled()
        attempted = True
        cancel.set_phase("creating")
        result = subprocess.run(create, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                                timeout=45, check=False)
        if result.returncode:
            raise RuntimeError("Docker create failed: " + result.stderr[:1800].decode("utf-8", "replace"))
        created = True
        if cancel.is_set():
            raise JobCancelled()
        with tempfile.TemporaryFile() as inp, tempfile.TemporaryFile() as out:
            inp.write(body)
            inp.seek(0)
            cancel.set_phase("running")
            p = subprocess.Popen(["docker", "start", "-a", "-i", name], stdin=inp, stdout=out, stderr=subprocess.PIPE)
            reader = threading.Thread(target=drain_stderr, args=(p.stderr, cancel), daemon=True)
            reader.start()
            deadline = time.monotonic() + 780
            try:
                while p.poll() is None:
                    if cancel.wait(0.2):
                        raise JobCancelled()
                    if time.monotonic() >= deadline:
                        raise RuntimeError("Native job timed out")
                    if os.fstat(out.fileno()).st_size > MAX_OUTPUT:
                        raise RuntimeError("Native result exceeds output limit")
                if cancel.is_set():
                    raise JobCancelled()
                reader.join(timeout=3)
                if p.returncode:
                    raise RuntimeError("原生容器退出码 " + str(p.returncode) + "：" +
                                       cancel.snapshot()["log"][-1800:])
                if not 22 <= out.tell() <= MAX_OUTPUT:
                    raise RuntimeError("原生结果体积异常")
                out.seek(0)
                result = out.read(MAX_OUTPUT + 1)
                if not result.startswith(b"PK\x03\x04"):
                    raise RuntimeError("原生容器未返回 ZIP")
                return result
            finally:
                if p.poll() is None:
                    p.kill()
                    p.wait(timeout=10)
                reader.join(timeout=3)
    finally:
        cancel.set_phase("cleaning")
        if attempted:
            try:
                removal = subprocess.run(["docker", "rm", "-f", name], stdout=subprocess.PIPE,
                                         stderr=subprocess.PIPE, timeout=20, check=False)
                if removal.returncode and (created or b"No such container" not in removal.stderr):
                    raise CleanupFailed("无法确认容器已清理；请管理员核对 Docker 后重启本机服务。")
            except (OSError, subprocess.TimeoutExpired) as exc:
                raise CleanupFailed("容器清理失败；请管理员核对 Docker 后重启本机服务。") from exc


def static_file(root, path):
    if path == "/":
        path = "/latex.html"
    if path != "/latex.html" and not path.startswith(("/static/latex/", "/static/pdf/", "/latex/examples/")):
        return None
    if "%" in path or "\\" in path or any(p in ("", ".", "..") for p in path[1:].split("/")):
        return None
    target = root.joinpath(*path[1:].split("/"))
    if not target.is_file() or target.resolve() != target or root not in target.parents:
        return None
    return target


class LocalServer(ThreadingHTTPServer):
    daemon_threads = True
    request_queue_size = 8

    def __init__(self, root, port, image, token, worker=run_job):
        self.root, self.image, self.token, self.worker = root, image, token, worker
        self.cache_instance = secrets.token_hex(16)
        self.gate = threading.BoundedSemaphore(1)
        self.job_lock = threading.Lock()
        self.current = None
        self.cleanup_failed = False
        self.connections = threading.BoundedSemaphore(12)
        super().__init__(("127.0.0.1", port), Handler)
        self.host = "127.0.0.1:" + str(self.server_port)

    def process_request(self, request, address):
        if not self.connections.acquire(blocking=False):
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


class Handler(BaseHTTPRequestHandler):
    def setup(self):
        super().setup()
        self.connection.settimeout(30)

    def log_message(self, *_):
        pass  # No project names, tokens or source bodies in access logs.

    def reply(self, status, data, mime="application/json"):
        self.send_response(status)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Connection", "close")
        self.end_headers()
        self.close_connection = True
        if self.command != "HEAD":
            self.wfile.write(data)

    def reject(self, status, message):
        self.reply(status, json.dumps({"error": message}, ensure_ascii=False).encode("utf-8"))

    def do_GET(self):
        if self.headers.get("Host") != self.server.host:
            return self.reject(403, "Invalid local host")
        path = urlsplit(self.path).path
        if path == "/rhmath-native/health":
            return self.reply(200, b'{"protocol":1,"mode":"trusted-local","release":"2026","cancel":true,"liveLog":true}')
        target = static_file(self.server.root, path)
        if not target:
            return self.reject(404, "Not found")
        mime = "text/javascript" if target.suffix in (".mjs", ".js") else mimetypes.guess_type(target.name)[0] or "application/octet-stream"
        self.reply(200, target.read_bytes(), mime)

    do_HEAD = do_GET

    def do_POST(self):
        if self.path == "/rhmath-native/cache-identity":
            if not authorized(self.headers, self.server.host, self.server.token) or self.headers.get_all("Content-Length") not in (None, ["0"]):
                return self.reject(403, "Local origin and session token required")
            if self.server.cleanup_failed:
                return self.reject(503, "Previous container cleanup unconfirmed")
            return self.reply(200, json.dumps({"schema": 1, "instance": self.server.cache_instance,
                                               "imageId": self.server.image}).encode("ascii"))
        if self.path in (CANCEL, STATUS):
            if not authorized(self.headers, self.server.host, self.server.token) or self.headers.get_all("Content-Length") not in (None, ["0"]):
                return self.reject(403, "Local origin and session token required")
            job_id = self.headers.get("X-RHMath-Job", "")
            if not JOB_ID.fullmatch(job_id):
                return self.reject(400, "Invalid job ID")
            with self.server.job_lock:
                current = self.server.current
                accepted = current is not None and current[0] == job_id
                if accepted:
                    if self.path == CANCEL:
                        current[1].set()
                    else:
                        snapshot = current[1].snapshot()
            if not accepted:
                return self.reject(404, "No matching active job")
            if self.path == STATUS:
                return self.reply(200, json.dumps(snapshot, ensure_ascii=False).encode("utf-8"))
            return self.reply(202, b'{"status":"cancelling"}')
        if self.path != API or not valid_request(self.headers, self.server.host, self.server.token):
            return self.reject(403, "Local origin and session token required")
        identities = self.headers.get_all("X-RHMath-Cache-Instance")
        if identities is not None and identities != [self.server.cache_instance]:
            return self.reject(409, "Native cache instance changed; retry with fresh identity")
        engine, main = self.headers.get("X-RHMath-Engine"), self.headers.get("X-RHMath-Main")
        if engine not in ENGINES or not MAIN.fullmatch(main or ""):
            return self.reject(400, "Invalid engine or main file")
        lengths = self.headers.get_all("Content-Length") or []
        if len(lengths) != 1 or not re.fullmatch(r"[0-9]{1,9}", lengths[0]) or not 22 <= int(lengths[0]) <= MAX_INPUT:
            return self.reject(413, "Invalid ZIP body length")
        job_id = self.headers.get("X-RHMath-Job", "")
        if not JOB_ID.fullmatch(job_id):
            return self.reject(400, "Invalid job ID")
        if not self.server.gate.acquire(blocking=False):
            return self.reject(409, "Native compiler already busy")
        # Recheck only after holding the gate: an earlier job may have failed
        # its cleanup immediately before releasing the gate.
        if self.server.cleanup_failed:
            self.server.gate.release()
            return self.reject(503, "Previous container cleanup unconfirmed; administrator intervention required")
        cancel = JobState()
        with self.server.job_lock:
            self.server.current = (job_id, cancel)
        try:
            body = self.rfile.read(int(lengths[0]))
            if len(body) != int(lengths[0]) or not body.startswith(b"PK\x03\x04"):
                return self.reject(400, "Invalid ZIP body")
            if cancel.is_set():
                raise JobCancelled()
            result = self.server.worker(self.server.image, engine, main, body, cancel)
            if cancel.is_set():
                raise JobCancelled()
            self.reply(200, result, "application/zip")
        except JobCancelled:
            try:
                self.reject(410, "Native job cancelled and container cleaned")
            except (BrokenPipeError, ConnectionResetError):
                pass
        except CleanupFailed as exc:
            self.server.cleanup_failed = True
            self.reject(503, str(exc))
        except (BrokenPipeError, ConnectionResetError):
            pass
        except Exception as exc:
            try:
                self.reject(500, str(exc)[:2000])
            except (BrokenPipeError, ConnectionResetError):
                pass
        finally:
            with self.server.job_lock:
                self.server.current = None
            self.server.gate.release()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dist", required=True, type=Path)
    parser.add_argument("--port", type=int, default=4174)
    parser.add_argument("--image", default="rhmath-native-2026")
    parser.add_argument("--environment-lock", type=Path, help="Verify reviewed immutable environment before listening")
    args = parser.parse_args()
    root = args.dist.resolve(strict=True)
    if not (root / "latex.html").is_file() or not (root / "static/latex/workbench.js").is_file():
        parser.error("Use a trusted RHMath staged LaTeX build directory")
    if not 1024 <= args.port <= 65535 or not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._/:@-]{0,200}", args.image):
        parser.error("Invalid port or local image reference")
    image = resolve_image(args.image)
    if args.environment_lock:
        verify_native_environment(image, args.environment_lock)
    token = secrets.token_urlsafe(32)
    server = LocalServer(root, args.port, image, token)
    print("Trusted local only: http://" + server.host + "/latex.html", flush=True)
    print("Native session token (do not share): " + token, flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
