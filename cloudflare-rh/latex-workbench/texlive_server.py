"""Read-only BusyTeX resource endpoint; serve a trusted, immutable texmf-dist only."""
import os
import hashlib
import json
import re
import stat
import sys
import threading
from pathlib import Path
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

MAX_FILE = 64 * 1024 * 1024
DIGEST_FILE_LIMIT = 2 * 1024 * 1024
FONT_INDEX_LINE_LIMIT = 16384
FONT_INDEX_FACE_LIMIT = 200000
STREAM_CHUNK = 65536
NAME = re.compile(r"[A-Za-z0-9][A-Za-z0-9._-]{0,239}\Z")
REQUEST = re.compile(r"/(?:(xe|pdf|lua)/)?([0-9]{1,3})/([A-Za-z0-9][A-Za-z0-9._-]{0,239})\Z")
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


ENGINE_TEX_ORDER = {
    "xe": ("xelatex", "latex", "xetex", "generic"),
    "pdf": ("latex", "generic"),
    "lua": ("lualatex", "latex", "luatex", "generic"),
}


def resource_rank(path, root, engine):
    parts = path.relative_to(root).parts
    order = ENGINE_TEX_ORDER.get(engine, ENGINE_TEX_ORDER["pdf"])
    if len(parts) > 2 and parts[0] == "tex":
        directory = parts[1]
        priority = order.index(directory) if directory in order else len(order) + (1 if directory.endswith("-dev") else 0)
        return (priority, parts)
    return (len(order) + 2, parts)


def build_index(root, collisions=None):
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
                key = name.lower()
                if key in index and collisions is not None:
                    collisions.setdefault(key, [index[key]]).append(path)
                index.setdefault(key, path)
    return index


def engine_index(index, collisions, root, engine):
    """Only override colliding TeX input files; this is not full kpathsea."""
    root = Path(root).resolve(strict=True)
    result = index.copy()
    for key, paths in collisions.items():
        if Path(key).suffix in FORMATS[26]:
            result[key] = min(paths, key=lambda path: resource_rank(path, root, engine))
    return result


def lookup(index, fmt, name):
    if not NAME.fullmatch(name) or name in (".", ".."):
        return None
    key = name.lower()
    if key in index:
        return index[key]
    return next((index[key + suffix] for suffix in FORMATS.get(fmt, ()) if key + suffix in index), None)


HEALTH_PATH = "/0/rhmath-health.json"
FANDOL = ("FandolSong-Regular.otf", "FandolSong-Bold.otf", "FandolHei-Regular.otf", "FandolHei-Bold.otf", "FandolKai-Regular.otf", "FandolFang-Regular.otf")
STYLES = ("Regular", "Bold", "Italic", "BoldItalic")
HEROS = tuple("texgyreheros-" + style.lower() + ".otf" for style in STYLES)
TERMES = tuple("texgyretermes-" + style.lower() + ".otf" for style in STYLES)
TERMES_X = tuple("TeXGyreTermesX-" + style + ".otf" for style in STYLES)
FONT_GROUPS = {"Fandol": FANDOL, "ElegantBook": TERMES_X + HEROS, "ElegantNote": TERMES + HEROS, "ElegantPaper": TERMES + HEROS}
REQUIRED = ("article.cls", "amsmath.sty", "ctexbook.cls", "ctexart.cls", "fontspec.sty", "xeCJK.sty", "luatexja.sty", "biblatex.sty", "makeidx.sty", "busytex-fontindex.txt")
# Index keys are case-normalized by build_index; preserve canonical filenames in diagnostics.
FONT_MAGIC = (b"OTTO", b"\x00\x01\x00\x00", b"ttcf", b"true")


def font_file_ok(path):
    if path is None:
        return False
    try:
        fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
        with os.fdopen(fd, "rb") as handle:
            info = os.fstat(handle.fileno())
            return stat.S_ISREG(info.st_mode) and 12 <= info.st_size <= MAX_FILE and handle.read(4) in FONT_MAGIC
    except OSError:
        return False


def open_resource(path):
    """Open a regular bounded file without following a final symlink or blocking on a FIFO."""
    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    try:
        info = os.fstat(fd)
        if not stat.S_ISREG(info.st_mode) or not 0 < info.st_size <= MAX_FILE:
            raise ValueError("Invalid resource file or size")
        return os.fdopen(fd, "rb"), info.st_size
    except BaseException:
        os.close(fd)
        raise


def font_catalog(path):
    names = set()
    faces = set()
    handle, size = open_resource(path)
    with handle:
        header = handle.readline(128)
        if header.strip() != b"busytex-fontindex 1":
            raise ValueError("Invalid BusyTeX font index header")
        consumed = len(header)
        while True:
            raw = handle.readline(FONT_INDEX_LINE_LIMIT + 1)
            if not raw:
                break
            consumed += len(raw)
            if len(raw) > FONT_INDEX_LINE_LIMIT or consumed > size:
                raise ValueError("Oversized BusyTeX font index record or changed file")
            fields = raw.decode("utf-8", errors="strict").rstrip("\r\n").split("\t")
            if len(fields) != 17 or not NAME.fullmatch(fields[0]) or not fields[2] or not fields[14]:
                raise ValueError("Invalid BusyTeX font index record")
            if not fields[1].isascii() or not fields[1].isdigit() or len(fields[1]) > 5:
                raise ValueError("Invalid font face number")
            key = (fields[0].lower(), int(fields[1]))
            if key in faces or len(faces) >= FONT_INDEX_FACE_LIMIT:
                raise ValueError("Duplicate or excessive font faces")
            faces.add(key)
            names.add(key[0])
        if consumed != size:
            raise ValueError("BusyTeX font index changed size")
    if not faces:
        raise ValueError("Empty BusyTeX font index")
    return names, len(faces)


def stream_resource(handle, output, size):
    """Send at most the advertised byte count; signal an incomplete response on truncation."""
    remaining = size
    while remaining:
        chunk = handle.read(min(STREAM_CHUNK, remaining))
        if not chunk:
            raise OSError("Resource truncated during transfer")
        output.write(chunk)
        remaining -= len(chunk)


def font_audit(index, names=None):
    report = {}
    for group, fonts in FONT_GROUPS.items():
        missing = [name for name in fonts if not font_file_ok(index.get(name.lower()))]
        unlisted = [] if names is None else [name for name in fonts if name not in missing and name.lower() not in names]
        report[group] = {"missing": missing, "unlisted": unlisted}
    return report


# 与 elegant-versions.json 中固定上游 Git blob 一致；不修改原版类文件。
ELEGANT_CLASSES = {
    "ElegantBook": ("elegantbook.cls", "2a763da7d4fc4237df0861c9803fcd37031125f1"),
    "ElegantNote": ("elegantnote.cls", "f1edb8d79916ce50418d3e600c94431e8eacd331"),
    "ElegantPaper": ("elegantpaper.cls", "5f9d78c2dd33e724789dc4411b95327bea4ea64a"),
}


def git_blob_id(path):
    if path is None:
        return None
    try:
        fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
        with os.fdopen(fd, "rb") as handle:
            info = os.fstat(handle.fileno())
            if not stat.S_ISREG(info.st_mode) or not 0 < info.st_size <= MAX_FILE:
                return None
            digest = hashlib.sha1(usedforsecurity=False)
            digest.update(f"blob {info.st_size}\0".encode("ascii"))
            remaining = info.st_size
            while remaining:
                data = handle.read(min(65536, remaining))
                if not data:
                    return None
                digest.update(data)
                remaining -= len(data)
            if handle.read(1):
                return None
            return digest.hexdigest()
    except OSError:
        return None


def elegant_audit(index, fonts, catalog_present):
    result = {}
    for group, (name, expected) in ELEGANT_CLASSES.items():
        actual = git_blob_id(index.get(name))
        status = "missing" if actual is None else "pinned" if actual == expected else "different"
        font_report = fonts[group]
        result[group] = {
            "classFile": name,
            "classStatus": status,
            "fontCatalogChecked": catalog_present,
            "resourcesReady": status == "pinned" and catalog_present and not font_report["missing"] and not font_report["unlisted"],
        }
    return result


def readiness(index, release_file, elegant_index=None):
    with open(release_file, "rb") as handle:
        line = handle.readline(512).decode("ascii", errors="replace").strip()
    if not re.fullmatch(r"TeX Live \(https://tug\.org/texlive\) version 2026", line):
        raise ValueError("TeX Live 2026 release marker required")
    missing = [name for name in REQUIRED if name.lower() not in index]
    if missing:
        raise ValueError("Missing required resources: " + ", ".join(missing))
    names, faces = font_catalog(index["busytex-fontindex.txt"])
    audit = font_audit(index, names)
    if audit["Fandol"]["missing"] or audit["Fandol"]["unlisted"]:
        raise ValueError("Fandol font files or index records missing: " + ", ".join(audit["Fandol"]["missing"] + audit["Fandol"]["unlisted"]))
    return {"protocol": 1, "release": 2026, "resources": len(index), "fontFaces": faces, "fonts": audit,
            "elegant": elegant_audit(index if elegant_index is None else elegant_index, audit, True)}


def elegant_status_header(health):
    """仅发布固定模板的有限状态，不暴露服务器路径或任意文件名。"""
    statuses = []
    for group in ELEGANT_CLASSES:
        item = health.get("elegant", {}).get(group, {})
        state = item.get("classStatus")
        if state not in ("missing", "different", "pinned"):
            return None
        if state == "pinned" and item.get("resourcesReady") is True:
            state = "pinned-ready"
        statuses.append(group + "=" + state)
    return ",".join(statuses)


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
            elegant_status = elegant_status_header(health)
            if elegant_status:
                self.send_header("X-RHMath-Elegant-Audit", elegant_status)
            if all(self.server.engine_indexes.get(engine) for engine in ENGINE_TEX_ORDER):
                self.send_header("X-RHMath-Engine-Routing", "1")
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            if send_body:
                self.wfile.write(body)
            return
        match = REQUEST.fullmatch(self.path)
        if not match:
            self.send_error(400)
            return
        engine = match[1]
        if engine is not None and not self.server.engine_indexes.get(engine):
            self.send_error(503)
            return
        index = self.server.engine_indexes[engine] if engine is not None else self.server.index
        path = lookup(index, int(match[2]), match[3])
        if path is None:
            self.send_error(404)
            return
        try:
            try:
                handle, size = open_resource(path)
            except (OSError, ValueError):
                self.send_error(404)
                return
            with handle:
                # Small resources are snapshotted once, so the advertised digest
                # describes exactly the bytes written to the connection. Large
                # fonts retain bounded streaming rather than doubling memory.
                body = None
                if size <= DIGEST_FILE_LIMIT:
                    body = handle.read(DIGEST_FILE_LIMIT + 1)
                    if len(body) != size:
                        self.send_error(503)
                        return
                self.send_response(200)
                self.send_header("Content-Type", "application/octet-stream")
                if body is not None:
                    self.send_header("X-RHMath-Resource-SHA256", hashlib.sha256(body).hexdigest())
                self.send_header("Content-Length", str(size))
                self.send_header("fileid", path.name)
                self.send_header("Cache-Control", "no-store")
                self.send_header("X-Content-Type-Options", "nosniff")
                self.end_headers()
                if send_body:
                    if body is not None:
                        self.wfile.write(body)
                    else:
                        stream_resource(handle, self.wfile, size)
        except (BrokenPipeError, ConnectionResetError, TimeoutError):
            return
        except OSError:
            self.close_connection = True


class ResourceServer(ThreadingHTTPServer):
    daemon_threads = True
    request_queue_size = 32

    def __init__(self, address, index, health=None, engine_indexes=None):
        self.index = index
        self.health = health
        self.engine_indexes = engine_indexes or {}
        self.slots = threading.BoundedSemaphore(16)
        super().__init__(address, ResourceHandler)

    def process_request(self, request, address):
        if not self.slots.acquire(blocking=False):
            self.shutdown_request(request)
            return
        try:
            request.settimeout(10)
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
    root = os.environ.get("TEXMF_ROOT", "/texmf")
    collisions = {}
    index = build_index(root, collisions)
    engine_indexes = {engine: engine_index(index, collisions, root, engine) for engine in ENGINE_TEX_ORDER}
    if sys.argv[1:] == ["--audit-fonts"]:
        names = font_catalog(index["busytex-fontindex.txt"])[0] if "busytex-fontindex.txt" in index else None
        audit = font_audit(index, names)
        print(json.dumps({"resources": len(index), "catalogPresent": names is not None, "fonts": audit,
                          "elegant": elegant_audit(engine_indexes["xe"], audit, names is not None)}, indent=2))
        raise SystemExit(0)
    if sys.argv[1:]:
        raise SystemExit("Unknown arguments")
    health = readiness(index, os.environ.get("TEXLIVE_RELEASE_FILE", "/release-texlive.txt"), engine_indexes["xe"])
    print(f"Indexed {len(index)} resource names", flush=True)
    with ResourceServer(("0.0.0.0", 8070), index, health, engine_indexes) as server:
        server.serve_forever()
