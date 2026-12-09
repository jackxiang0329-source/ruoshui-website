"""Bounded native SyncTeX CLI queries; run only in the disposable offline container."""
import gzip
import hashlib
import io
import json
import math
from pathlib import Path
import posixpath
import re
import subprocess
import tempfile
import zipfile

MAX_RESULT = 124 * 1024 * 1024
MAX_SYNC = 24 * 1024 * 1024
MAX_PDF = 64 * 1024 * 1024
HEX = re.compile(r"[a-f0-9]{64}\Z")
SOURCE = re.compile(r"[A-Za-z0-9_.-]+(?:/[A-Za-z0-9_.-]+)*\Z")


def safe_source(path):
    return (isinstance(path, str) and len(path) <= 512 and SOURCE.fullmatch(path)
            and all(p not in (".", "..") and not p.endswith(".") for p in path.split("/")))


def source_aliases(raw, main, known):
    """Match only declared project paths in the main-directory compilation scope."""
    tags = {}
    roots = set()
    prefix = posixpath.dirname(main)
    relative_main = False
    # Native engines may introduce new input tags between page records.
    for match in re.finditer(r"^Input:([0-9]+):([^\r\n]+)\r?$", raw, re.M):
        m = match
        tag, path = m.groups()
        if len(tag) > 10 or len(path) > 2048 or any(ord(c) < 32 or ord(c) == 127 or c in ":\\"
                                                     for c in path):
            continue
        if tag in tags and tags[tag] != path:
            raise ValueError("Conflicting SyncTeX input tag")
        tags[tag] = path
        if len(tags) > 20000:
            raise ValueError("Too many SyncTeX input tags")
        normalized = posixpath.normpath(path)
        if normalized.startswith("/"):
            if normalized.endswith("/" + main) and ".." not in path.split("/"):
                if not any(p.lower().startswith("texmf") or p.lower() == "texlive"
                           for p in normalized.split("/")):
                    roots.add(normalized[:-len(main)])
        elif posixpath.normpath(posixpath.join(prefix, normalized)) == main:
            relative_main = True
    if len(roots) > 1 or not roots and not relative_main:
        raise ValueError("Cannot identify SyncTeX project root")
    root = next(iter(roots), None)
    aliases = {}
    for path in tags.values():
        normalized = posixpath.normpath(path)
        if normalized.startswith("/"):
            if root is None or not normalized.startswith(root):
                continue
            relative = normalized[len(root):]
        else:
            relative = posixpath.normpath(posixpath.join(prefix, normalized))
        if relative in known and safe_source(relative):
            aliases.setdefault(relative, set()).add(path)
    if main not in aliases:
        raise ValueError("Missing main input mapping")
    return aliases


def validate_sync_header(raw, engine):
    """Accept native PDF and the previously measured standard XeTeX XDV format.

    The original byte stream goes to libsynctex; do not transform coordinates.
    Only fixed field names are reported, never input paths or source text.
    """
    keys = ("SyncTeX Version", "Output", "Magnification", "Unit", "X Offset", "Y Offset")
    fields = {key: [] for key in keys}
    content = False
    for line in io.StringIO(raw, newline=None):
        line = line.rstrip("\n")
        if line == "Content:":
            content = True
            break
        key, sep, value = line.partition(":")
        if sep and key in fields and len(fields[key]) < 2:
            fields[key].append(value)
    if not content:
        raise ValueError("Unsupported native SyncTeX format: Content")
    expected = {"SyncTeX Version": "1", "Output": "pdf"}
    if engine == "xelatex" and fields["Output"] == ["xdv"]:
        expected.update({"Output": "xdv", "Magnification": "1000", "Unit": "1",
                         "X Offset": "4736287", "Y Offset": "4736287"})
    for key, value in expected.items():
        if fields[key] != [value]:
            raise ValueError("Unsupported native SyncTeX format: " + key)
    # Reject duplicate optional coordinate fields even in the existing PDF mode.
    for key in keys:
        if len(fields[key]) > 1:
            raise ValueError("Unsupported native SyncTeX format: " + key)
    return fields["Output"][0]


def read_snapshot(data, main, engine, expected_digest):
    if (not isinstance(data, bytes) or not 22 <= len(data) <= MAX_RESULT
            or not safe_source(main) or not main.endswith(".tex")
            or engine not in ("pdflatex", "xelatex", "lualatex")
            or not isinstance(expected_digest, str) or not HEX.fullmatch(expected_digest)):
        raise ValueError("Invalid SyncTeX snapshot identity")
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        infos = z.infolist()
        limits = {"result.json": 65536, "dependencies.json": 1024 * 1024,
                  "main.pdf": MAX_PDF, "main.synctex.gz": 16 * 1024 * 1024,
                  "main.log": 16 * 1024 * 1024, "build.log": 16 * 1024 * 1024,
                  "auxiliary.zip": 9 * 1024 * 1024}
        names = {i.filename for i in infos}
        if len(names) != len(infos) or not {"result.json", "dependencies.json", "main.pdf", "main.synctex.gz"} <= names:
            raise ValueError("Missing or duplicate SyncTeX snapshot members")
        if any(i.filename not in limits or i.file_size > limits[i.filename] or i.flag_bits & 1 for i in infos):
            raise ValueError("Invalid SyncTeX snapshot member")
        meta = json.loads(z.read("result.json"))
        deps = json.loads(z.read("dependencies.json"))
        if (meta.get("schema") != 2 or meta.get("main") != main or meta.get("engine") != engine
                or meta.get("projectSha256") != expected_digest or meta.get("status") not in ("compiled", "review")
                or meta.get("exitCode") != 0 or not all("TeX Live 2026" in str(meta.get("versions", {}).get(e, ""))
                    for e in ("pdflatex", "xelatex", "lualatex"))):
            raise ValueError("SyncTeX snapshot identity mismatch")
        pdf, sync = z.read("main.pdf"), z.read("main.synctex.gz")
        if (len(pdf) != meta.get("pdfBytes") or not pdf.startswith(b"%PDF-")
                or b"%%EOF" not in pdf[-2048:] or not sync.startswith(b"\x1f\x8b")):
            raise ValueError("Invalid PDF or SyncTeX bytes")
        entries = deps.get("entries")
        if not isinstance(entries, list) or len(entries) > 1024:
            raise ValueError("Invalid project dependency record")
        known = {row["path"] for row in entries if isinstance(row, dict)
                 and row.get("kind") == "project" and safe_source(row.get("path"))}
        if main not in known:
            raise ValueError("Main source not in project dependency record")
        with gzip.GzipFile(fileobj=io.BytesIO(sync)) as gz:
            decoded = gz.read(MAX_SYNC + 1)
        if len(decoded) > MAX_SYNC:
            raise ValueError("SyncTeX expansion limit exceeded")
        raw = decoded.decode("utf-8", "strict")
        validate_sync_header(raw, engine)
        return pdf, sync, source_aliases(raw, main, known)


def blocks(raw):
    rows, current = [], None
    for line in raw.splitlines():
        if line == "SyncTeX result begin":
            if current is not None:
                raise ValueError("Nested SyncTeX block")
            current = {}
        elif line == "SyncTeX result end":
            if current is None:
                raise ValueError("Unexpected SyncTeX block end")
            if current:
                rows.append(current)
            current = None
        elif current is not None and ":" in line:
            key, value = line.split(":", 1)
            if key in ("Page", "Input") and key in current:
                rows.append(current)
                current = {}
            current[key] = value
        if len(rows) > 256:
            raise ValueError("Too many SyncTeX matches")
    if current is not None:
        raise ValueError("Incomplete SyncTeX block")
    return rows


def coordinate(value):
    n = float(value)
    if not math.isfinite(n) or not 0 <= n <= 20000:
        raise ValueError("Invalid SyncTeX coordinate")
    return n


def query_snapshot(data, main, engine, digest, *, root, env, source=None, line=None,
                   page=None, x=None, y=None):
    pdf, sync, aliases = read_snapshot(data, main, engine, digest)
    forward = source is not None
    if forward:
        if (not safe_source(source) or type(line) is not int or not 1 <= line <= 1000000
                or any(v is not None for v in (page, x, y))):
            raise ValueError("Invalid forward query")
        if source not in aliases:
            raise ValueError("Source not mapped in compiled snapshot")
    elif (line is not None or type(page) is not int or not 1 <= page <= 10000
          or x is None or y is None):
        raise ValueError("Invalid reverse query")
    else:
        x, y = coordinate(x), coordinate(y)
    with tempfile.TemporaryDirectory(prefix="rhmath-sync-", dir=root) as temp:
        cwd = Path(temp)
        (cwd / "main.pdf").write_bytes(pdf)
        (cwd / "main.synctex.gz").write_bytes(sync)
        def run(args):
            with tempfile.TemporaryFile(dir=cwd) as out:
                subprocess.run(args, cwd=cwd, env=env, stdout=out, stderr=subprocess.DEVNULL,
                               stdin=subprocess.DEVNULL, timeout=10, check=True)
                if out.tell() > 1024 * 1024:
                    raise ValueError("SyncTeX query output exceeds limit")
                out.seek(0)
                return out.read().decode("utf-8", "strict")
        info = run(["pdfinfo", "main.pdf"])
        m = re.search(r"^Pages:\s+([0-9]+)\s*$", info, re.M)
        if not m or not 1 <= int(m.group(1)) <= 10000:
            raise ValueError("Invalid PDF page count")
        pages = int(m.group(1))
        hits = []
        if forward:
            candidates = sorted(aliases[source])
            if len(candidates) > 4:
                raise ValueError("Too many aliases for source")
            for alias in candidates:
                rows = blocks(run(["synctex", "view", "-i", f"{line}:1:{alias}", "-o", "main.pdf"]))
                for row in rows:
                    p = int(row["Page"])
                    if not 1 <= p <= pages:
                        continue
                    hit = {"page": p, "x": coordinate(row["x"]), "y": coordinate(row["y"])}
                    if hit not in hits:
                        hits.append(hit)
        else:
            if page > pages:
                raise ValueError("Page outside compiled PDF")
            # CLI may normalize aliases; only return a unique known project path.
            reverse = {}
            for relative, paths in aliases.items():
                for alias in paths:
                    reverse.setdefault(posixpath.normpath(alias), set()).add(relative)
            for row in blocks(run(["synctex", "edit", "-o", f"{page}:{x}:{y}:main.pdf"])):
                mapped = reverse.get(posixpath.normpath(row.get("Input", "")), set())
                if len(mapped) != 1:
                    continue
                number = int(row["Line"])
                if 1 <= number <= 1000000:
                    hit = {"source": next(iter(mapped)), "line": number}
                    if hit not in hits:
                        hits.append(hit)
        if len(hits) > 256:
            raise ValueError("Too many SyncTeX query hits")
    return {"schema": 1, "scope": "native-synctex-cli-query", "projectSha256": digest,
            "pdfSha256": hashlib.sha256(pdf).hexdigest(), "main": main, "engine": engine,
            "direction": "forward" if forward else "reverse", "pages": pages, "hits": hits}
