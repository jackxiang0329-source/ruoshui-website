"""Private ready-job query launcher. Never expose this to unauthenticated users."""
import json
import math
import re
import secrets
import subprocess
import tempfile

from native_bridge import docker_create_args, MAIN, CleanupFailed, MAX_OUTPUT
from native_sync_query import safe_source

MAX_QUERY = 4096
MAX_REPLY = 65536


def query_options(request):
    if not isinstance(request, dict):
        raise ValueError("Invalid SyncTeX query")
    required = {"main", "engine", "projectSha256", "direction"}
    direction = request.get("direction")
    extra = {"source", "line"} if direction == "forward" else {"page", "x", "y"} if direction == "reverse" else None
    if extra is None or set(request) != required | extra:
        raise ValueError("Invalid SyncTeX query fields")
    main, engine, digest = (request[k] for k in ("main", "engine", "projectSha256"))
    if (not isinstance(main, str) or not MAIN.fullmatch(main)
            or engine not in ("pdflatex", "xelatex", "lualatex")
            or not isinstance(digest, str) or not re.fullmatch(r"[a-f0-9]{64}", digest)):
        raise ValueError("Invalid SyncTeX query identity")
    args = ["--sync-query", "--sync-project-sha256", digest]
    if direction == "forward":
        source, line = request["source"], request["line"]
        if not safe_source(source) or type(line) is not int or not 1 <= line <= 1000000:
            raise ValueError("Invalid forward query")
        args += ["--sync-source", source, "--sync-line", str(line)]
    else:
        page, x, y = (request[k] for k in ("page", "x", "y"))
        if (type(page) is not int or not 1 <= page <= 10000
                or any(type(v) not in (int, float) or not 0 <= v <= 20000 or not math.isfinite(v)
                       for v in (x, y))):
            raise ValueError("Invalid reverse query")
        args += ["--sync-page", str(page), "--sync-x", str(x), "--sync-y", str(y)]
    return engine, main, args


def run_sync_query(image, snapshot, request):
    engine, main, options = query_options(request)
    if not isinstance(snapshot, bytes) or not 22 <= len(snapshot) <= MAX_OUTPUT:
        raise ValueError("Invalid ready result")
    name = "rhmath-sync-private-" + secrets.token_hex(12)
    create = docker_create_args(image, name, engine, main) + options
    created = False
    try:
        subprocess.run(create, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                       timeout=20, check=True)
        created = True
        with tempfile.TemporaryFile() as inp, tempfile.TemporaryFile() as out:
            inp.write(snapshot)
            inp.seek(0)
            subprocess.run(["docker", "start", "-a", "-i", name], stdin=inp, stdout=out,
                           stderr=subprocess.DEVNULL, timeout=65, check=True)
            if not 1 <= out.tell() <= MAX_REPLY:
                raise ValueError("Invalid SyncTeX response size")
            out.seek(0)
            report = json.load(out)
        if not isinstance(report, dict):
            raise ValueError("Invalid SyncTeX response")
        return report
    finally:
        try:
            removal = subprocess.run(["docker", "rm", "-f", name], stdout=subprocess.DEVNULL,
                                     stderr=subprocess.PIPE, timeout=20, check=False)
            if removal.returncode and (created or b"No such container" not in removal.stderr):
                raise CleanupFailed("Native query cleanup unconfirmed")
        except (OSError, subprocess.TimeoutExpired) as exc:
            raise CleanupFailed("Native query cleanup unconfirmed") from exc
