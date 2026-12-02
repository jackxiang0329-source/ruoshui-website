"""Trusted-local RHMath native bridge. Never expose this listener via a proxy."""
import argparse
import hmac
import json
import mimetypes
from pathlib import Path
import re
import secrets
import subprocess
import tempfile
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit

MAX_INPUT = 22 * 1024 * 1024
MAX_OUTPUT = 114 * 1024 * 1024
ENGINES = {"pdflatex", "xelatex", "lualatex"}
MAIN = re.compile(r"[A-Za-z0-9_][A-Za-z0-9_.-]{0,230}\.tex\Z")
IMAGE = re.compile(r"sha256:[a-f0-9]{64}\Z")
API = "/rhmath-native/compile"


def valid_request(headers, host, token):
    return (headers.get("Host") == host
            and headers.get("Origin") == "http://" + host
            and hmac.compare_digest(headers.get("Authorization", "").encode("utf-8"),
                                    ("Bearer " + token).encode("ascii"))
            and headers.get("Content-Type") == "application/zip"
            and headers.get("Transfer-Encoding") is None)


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


def run_job(image, engine, main, body):
    name = "rhmath-native-" + secrets.token_hex(12)
    args = docker_args(image, name, engine, main)
    # No user supplied Docker flags, host mounts, environment variables, or shell.
    # Container resource limits bound normal worker output. Temporary files avoid
    # buffering Docker stderr or the entire result in Python during execution.
    with tempfile.TemporaryFile() as out, tempfile.TemporaryFile() as err:
        try:
            p = subprocess.run(args, input=body, stdout=out, stderr=err, timeout=780, check=False)
            if p.returncode:
                err.seek(0)
                raise RuntimeError("原生容器退出码 " + str(p.returncode) + "：" +
                                   err.read(1800).decode("utf-8", "replace"))
            if not 22 <= out.tell() <= MAX_OUTPUT:
                raise RuntimeError("原生结果体积异常")
            out.seek(0)
            result = out.read(MAX_OUTPUT + 1)
            if not result.startswith(b"PK\x03\x04"):
                raise RuntimeError("原生容器未返回 ZIP")
            return result
        finally:
            # Also clean up a container left running after a Docker client timeout.
            try:
                subprocess.run(["docker", "rm", "-f", name], stdout=subprocess.DEVNULL,
                               stderr=subprocess.DEVNULL, timeout=15, check=False)
            except (OSError, subprocess.TimeoutExpired):
                pass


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
        self.gate = threading.BoundedSemaphore(1)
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
            return self.reply(200, b'{"protocol":1,"mode":"trusted-local","release":"2026"}')
        target = static_file(self.server.root, path)
        if not target:
            return self.reject(404, "Not found")
        mime = "text/javascript" if target.suffix in (".mjs", ".js") else mimetypes.guess_type(target.name)[0] or "application/octet-stream"
        self.reply(200, target.read_bytes(), mime)

    do_HEAD = do_GET

    def do_POST(self):
        if self.path != API or not valid_request(self.headers, self.server.host, self.server.token):
            return self.reject(403, "Local origin and session token required")
        engine, main = self.headers.get("X-RHMath-Engine"), self.headers.get("X-RHMath-Main")
        if engine not in ENGINES or not MAIN.fullmatch(main or ""):
            return self.reject(400, "Invalid engine or main file")
        lengths = self.headers.get_all("Content-Length") or []
        if len(lengths) != 1 or not re.fullmatch(r"[0-9]{1,9}", lengths[0]) or not 22 <= int(lengths[0]) <= MAX_INPUT:
            return self.reject(413, "Invalid ZIP body length")
        if not self.server.gate.acquire(blocking=False):
            return self.reject(409, "Native compiler already busy")
        try:
            body = self.rfile.read(int(lengths[0]))
            if len(body) != int(lengths[0]) or not body.startswith(b"PK\x03\x04"):
                return self.reject(400, "Invalid ZIP body")
            result = self.server.worker(self.server.image, engine, main, body)
            self.reply(200, result, "application/zip")
        except (BrokenPipeError, ConnectionResetError):
            pass
        except Exception as exc:
            try:
                self.reject(500, str(exc)[:2000])
            except (BrokenPipeError, ConnectionResetError):
                pass
        finally:
            self.server.gate.release()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dist", required=True, type=Path)
    parser.add_argument("--port", type=int, default=4174)
    parser.add_argument("--image", default="rhmath-native-2026")
    args = parser.parse_args()
    root = args.dist.resolve(strict=True)
    if not (root / "latex.html").is_file() or not (root / "static/latex/workbench.js").is_file():
        parser.error("Use a trusted RHMath staged LaTeX build directory")
    if not 1024 <= args.port <= 65535 or not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._/:@-]{0,200}", args.image):
        parser.error("Invalid port or local image reference")
    image = subprocess.check_output(["docker", "image", "inspect", "--format", "{{.Id}}", args.image],
                                    timeout=15, text=True).strip()
    if not IMAGE.fullmatch(image):
        parser.error("Cannot resolve an immutable local image ID")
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
