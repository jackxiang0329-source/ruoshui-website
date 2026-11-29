"""Read-only BusyTeX resource endpoint; serve a trusted, immutable texmf-dist only."""
import os
import json
import re
import stat
import shutil
import threading
from pathlib import Path
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

MAX_FILE = 64 * 1024 * 1024
NAME = re.compile(r"[A-Za-z0-9][A-Za-z0-9._-]{0,239}\Z")
REQUEST = re.compile(r"/([0-9]{1,3})/([A-Za-z0-9][A-Za-z0-9._-]{0,239})\Z")
FORMATS = {
    3: (".tfm",), 4: (".afm",), 6: (".bib",), 7: (".bst",),
    8: (".cnf",), 10: (".fmt",), 11: (".map",), 13: (".mf",),
    16: (".mp",), 20: (".ofm", ".tfm"), 23: (".ovf", ".vf"),
    26: (".tex", ".sty", ".cls", ".fd", ".def", ".cfg", ".ltx", ".ldf", ".clo", ".bbx", ".cbx", ".lbx", ".dbx"),
    30: (".pro",), 32: (".pfa", ".pfb"), 33: (".vf",), 35: (".ist",),
    36: (".ttf", ".ttc", ".dfont"), 44: (".enc",), 46: (".sfd",),
    47: (".otf", ".otc"), 50: (".lua",), 51: (".lua", ".luc", ".luatex", ".texlua", ".tlu"),
    52: (".fea",), 53: (".cid", ".cidmap"), 54: (".mlbib", ".bib"), 55: (".mlbst", ".bst"),
}


def build_index(root):
    root = Path(root).resolve(strict=True)
    if not root.is_dir() or not (root / "tex").is_dir() or not (root / "fonts").is_dir():
        raise ValueError("Mount a complete, trusted texmf-dist tree")
    index = {}
    for directory, dirs, names in os.walk(root, followlinks=False):
        dirs[:] = sorted(d for d in dirs if d not in ("doc", "source") and not (Path(directory) / d).is_symlink())
        for name in sorted(names):
            path = Path(directory) / name
            if not NAME.fullmatch(name) or path.is_symlink():
                continue
            info = path.stat()
            if stat.S_ISREG(info.st_mode) and 0 < info.st_size <= MAX_FILE:
                index.setdefault(name.lower(), path)
    return index


def lookup(index, fmt, name):
    if not NAME.fullmatch(name) or name in (".", ".."):
        return None
    key = name.lower()
    if key in index:
        return index[key]
    return next((index[key + suffix] for suffix in FORMATS.get(fmt, ()) if key + suffix in index), None)


HEALTH_PATH = "/0/rhmath-health.json"
REQUIRED = ("article.cls", "amsmath.sty", "ctexbook.cls", "fontspec.sty", "biblatex.sty", "fandolsong-regular.otf", "busytex-fontindex.txt")


def readiness(index, release_file):
    with open(release_file, "rb") as handle:
        line = handle.readline(512).decode("ascii", errors="replace").strip()
    if not re.fullmatch(r"TeX Live \(https://tug\.org/texlive\) version 2026", line):
        raise ValueError("TeX Live 2026 release marker required")
    missing = [name for name in REQUIRED if name not in index]
    if missing:
        raise ValueError("Missing required resources: " + ", ".join(missing))
    with index["busytex-fontindex.txt"].open("rb") as handle:
        if handle.readline(128).strip() != b"busytex-fontindex 1" or not handle.readline(4096).strip():
            raise ValueError("Invalid or empty BusyTeX font index")
    return {"protocol": 1, "release": 2026, "resources": len(index)}


class ResourceHandler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass  # Avoid retaining manuscript-related lookup names.

    def do_GET(self):
        self.serve_resource(True)

    def do_HEAD(self):
        self.serve_resource(False)

    def serve_resource(self, send_body):
        if self.path == HEALTH_PATH:
            health = self.server.health
            if health is None:
                self.send_error(503)
                return
            body = json.dumps(health, separators=(",", ":")).encode("ascii")
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("X-RHMath-TexLive", "2026")
            self.send_header("X-RHMath-Resource-Protocol", "1")
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            if send_body:
                self.wfile.write(body)
            return
        match = REQUEST.fullmatch(self.path)
        if not match:
            self.send_error(400)
            return
        path = lookup(self.server.index, int(match[1]), match[2])
        if path is None:
            self.send_error(404)
            return
        try:
            fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
            with os.fdopen(fd, "rb") as handle:
                info = os.fstat(handle.fileno())
                if not stat.S_ISREG(info.st_mode) or not 0 < info.st_size <= MAX_FILE:
                    self.send_error(404)
                    return
                self.send_response(200)
                self.send_header("Content-Type", "application/octet-stream")
                self.send_header("Content-Length", str(info.st_size))
                self.send_header("fileid", path.name)
                self.send_header("Cache-Control", "no-store")
                self.send_header("X-Content-Type-Options", "nosniff")
                self.end_headers()
                if send_body:
                    shutil.copyfileobj(handle, self.wfile, 65536)
        except (BrokenPipeError, ConnectionResetError, TimeoutError):
            return
        except OSError:
            self.close_connection = True


class ResourceServer(ThreadingHTTPServer):
    daemon_threads = True
    request_queue_size = 32

    def __init__(self, address, index, health=None):
        self.index = index
        self.health = health
        self.slots = threading.BoundedSemaphore(16)
        super().__init__(address, ResourceHandler)

    def process_request(self, request, address):
        if not self.slots.acquire(blocking=False):
            self.shutdown_request(request)
            return
        request.settimeout(10)
        try:
            super().process_request(request, address)
        except BaseException:
            self.slots.release()
            raise

    def process_request_thread(self, request, address):
        try:
            super().process_request_thread(request, address)
        finally:
            self.slots.release()


if __name__ == "__main__":
    index = build_index(os.environ.get("TEXMF_ROOT", "/texmf"))
    health = readiness(index, os.environ.get("TEXLIVE_RELEASE_FILE", "/release-texlive.txt"))
    print(f"Indexed {len(index)} resource names", flush=True)
    with ResourceServer(("0.0.0.0", 8070), index, health) as server:
        server.serve_forever()
