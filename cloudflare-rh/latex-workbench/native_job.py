"""Native TeX Live job worker. Run only inside a disposable, isolated container."""
import argparse
import io
import hashlib
import json
import os
from pathlib import Path
import re
import resource
import signal
import stat
import subprocess
import sys
import tempfile
import time
import unicodedata
import zipfile

MAX_ARCHIVE = 100 * 1024 * 1024
MAX_TOTAL = 250 * 1024 * 1024
MAX_FILE = 64 * 1024 * 1024
MAX_ENTRIES = 4096
ENGINES = {"pdflatex": "-pdf", "xelatex": "-xelatex", "lualatex": "-lualatex"}
NAMES = re.compile(r"[^\x00-\x1f\x7f\\:*?\"<>|]+")
MAIN = re.compile(r"[A-Za-z0-9_][A-Za-z0-9_.-]*(?:/[A-Za-z0-9_][A-Za-z0-9_.-]*)*\.tex\Z")


def safe_path(name):
    if (not name or len(name.encode("utf-8")) > 512 or not NAMES.fullmatch(name)
            or name.startswith("/") or unicodedata.normalize("NFC", name) != name):
        raise ValueError("Invalid ZIP path")
    parts = name.split("/")
    if len(parts) > 20 or any(not p or p in (".", "..") or p.endswith((" ", ".")) for p in parts):
        raise ValueError("Invalid ZIP path component")
    if any(len(p.encode("utf-8")) > 240 for p in parts):
        raise ValueError("ZIP path component too long")
    return name


def unpack_project(data, root, main):
    if not MAIN.fullmatch(main) or not safe_path(main):
        raise ValueError("Use a safe ASCII relative .tex entry path")
    total = 0
    files = set()
    dirs = set()
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        infos = archive.infolist()
        if len(infos) > MAX_ENTRIES:
            raise ValueError("Too many ZIP entries")
        for entry in infos:
            name = safe_path(entry.filename[:-1] if entry.is_dir() else entry.filename)
            if entry.orig_filename != entry.filename or entry.flag_bits & 1:
                raise ValueError("NUL or encrypted ZIP entry")
            mode = (entry.external_attr >> 16) & 0xffff
            kind = stat.S_IFMT(mode)
            if kind not in (0, stat.S_IFDIR if entry.is_dir() else stat.S_IFREG):
                raise ValueError("Non-regular ZIP entry")
            parents = list(Path(name).parents)[:-1]
            if any(str(p) in files for p in parents) or name in files:
                raise ValueError("Duplicate or conflicting ZIP entry")
            dirs.update(str(p) for p in parents)
            if entry.is_dir():
                dirs.add(name)
                continue
            if name in dirs:
                raise ValueError("File/directory conflict")
            if entry.file_size > MAX_FILE or total + entry.file_size > MAX_TOTAL:
                raise ValueError("ZIP expansion limit exceeded")
            # Never trust a supplied PDF/log or build state as evidence of a fresh compile.
            if Path(name).suffix.lower() in {".aux", ".log", ".fls", ".fdb_latexmk", ".synctex", ".toc", ".xdv", ".bcf", ".run.xml"} or name.endswith(".synctex.gz"):
                raise ValueError("Remove generated build state before compiling: " + name)
            target = root / name
            target.parent.mkdir(parents=True, exist_ok=True)
            with archive.open(entry) as src, target.open("xb") as dst:
                size = 0
                while chunk := src.read(65536):
                    size += len(chunk)
                    if size > entry.file_size or size > MAX_FILE:
                        raise ValueError("ZIP entry exceeds declared size")
                    dst.write(chunk)
                if size != entry.file_size:
                    raise ValueError("ZIP entry size mismatch")
            files.add(name)
            total += entry.file_size
    if main not in files:
        raise ValueError("Main TeX file not found in ZIP")
    entry = root / main
    for suffix in (".pdf", ".log", ".synctex.gz"):
        if entry.with_suffix(suffix).exists():
            raise ValueError("Remove stale output for main entry: " + suffix)
    return entry


def read_regular(path, limit):
    try:
        fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    except FileNotFoundError:
        return None
    with os.fdopen(fd, "rb") as f:
        info = os.fstat(f.fileno())
        if not stat.S_ISREG(info.st_mode) or info.st_size > limit:
            raise ValueError("Invalid output artifact")
        data = f.read(limit + 1)
        if len(data) > limit:
            raise ValueError("Output exceeds limit")
        return data


def job_environment(root, cache):
    home = root / "home"
    home.mkdir(mode=0o700)
    # Biber's PAR binary extracts its own executable/shared libraries. Keep that
    # cache separate from the noexec project filesystem and unique to this job.
    env = {k: v for k, v in os.environ.items() if not k.startswith("PAR_")}
    env.update(HOME=str(home), TEXMFHOME=str(home / "texmf"),
               TEXMFVAR=str(home / "texmf-var"), TEXMFCONFIG=str(home / "texmf-config"),
               XDG_CACHE_HOME=str(home / ".cache"), PAR_GLOBAL_TMPDIR=str(cache),
               openout_any="p", openin_any="p", TZ="UTC")
    return env


def version_audit(env, cwd):
    versions = {}
    for cmd in ("pdflatex", "xelatex", "lualatex", "latexmk", "bibtex", "biber", "makeindex", "kpsewhich"):
        if cmd == "makeindex":
            # -v is not a valid MakeIndex version option. Exercise its actual output.
            (cwd / "audit.idx").write_text("\\indexentry{RHMathAudit}{1}\n", encoding="ascii")
            args = [cmd, "audit.idx"]
        else:
            args = [cmd, "--version"]
        p = subprocess.run(args, cwd=cwd, env=env, stdout=subprocess.PIPE,
                           stderr=subprocess.STDOUT, timeout=90 if cmd == "biber" else 20, check=False)
        lines = p.stdout.decode("utf-8", "replace").splitlines()
        if not lines or p.returncode != 0:
            raise RuntimeError("Native tool startup failed: " + cmd + " (exit " +
                               str(p.returncode) + "): " + "\n".join(lines)[-1800:])
        if cmd == "makeindex" and r"\item RHMathAudit, 1" not in (cwd / "audit.ind").read_text(encoding="ascii"):
            raise RuntimeError("MakeIndex startup output did not contain expected entry")
        versions[cmd] = lines[0][:300]
        if cmd in ENGINES and not re.search(r"TeX Live 2026\b", p.stdout.decode("utf-8", "replace")):
            raise RuntimeError("Native TeX Live 2026 required: " + cmd)
    p = subprocess.run(["tlmgr", "info", "--only-installed", "--data", "name", "scheme-full"],
                       cwd=cwd, env=env, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=30, check=True)
    if "scheme-full" not in p.stdout.decode("utf-8", "replace").splitlines():
        raise RuntimeError("Installed scheme-full marker required")
    return versions


def project_fingerprint(root):
    """Hash path names and original file bytes before TeX can modify them."""
    manifest = []
    for path in root.rglob("*"):
        if not path.is_file():
            continue
        name = path.relative_to(root).as_posix().encode("utf-8").hex()
        digest = hashlib.sha256()
        size = 0
        with path.open("rb") as f:
            while chunk := f.read(65536):
                size += len(chunk)
                digest.update(chunk)
        manifest.append(f"{name}:{size}:{digest.hexdigest()}\n")
    return hashlib.sha256(("RHMath-native-project-v1\n" + "".join(sorted(manifest))).encode("ascii")).hexdigest()


def compile_job(data, main, engine, timeout, versions, root, env):
    project = root / "project"
    project.mkdir()
    entry = unpack_project(data, project, main)
    fingerprint = project_fingerprint(project)
    # No host or user latexmk configuration, no shell escape, no network.
    # Native Lua and helpers still require a container isolation boundary.
    args = ["latexmk", "-norc", ENGINES[engine], "-interaction=nonstopmode",
            "-halt-on-error", "-file-line-error", "-no-shell-escape",
            "-synctex=1", entry.name]
    capture = root / "build.log"
    # Preserve raw build.log and reserve stdout for ZIP; mirror actual output to stderr.
    with capture.open("wb") as output, capture.open("rb") as live:
        p = subprocess.Popen(args, cwd=entry.parent, env=env, stdout=output,
                             stderr=subprocess.STDOUT, start_new_session=True)
        deadline = time.monotonic() + timeout
        emitted = 0
        limit = 2 * 1024 * 1024
        def mirror():
            nonlocal emitted
            if emitted >= limit:
                return
            chunk = live.read(min(65536, limit - emitted))
            if chunk:
                sys.stderr.buffer.write(chunk)
                sys.stderr.buffer.flush()
                emitted += len(chunk)
                if emitted == limit:
                    print("\n[RHMath live output limit reached; see result ZIP]", file=sys.stderr, flush=True)
        try:
            while p.poll() is None and time.monotonic() < deadline:
                mirror()
                time.sleep(0.2)
            timed_out = p.poll() is None
            if timed_out:
                os.killpg(p.pid, signal.SIGKILL)
                p.wait()
            code = -1 if timed_out else p.returncode
            while emitted < limit:
                before = emitted
                mirror()
                if emitted == before:
                    break
        finally:
            if p.poll() is None:
                os.killpg(p.pid, signal.SIGKILL)
                p.wait()
    log = read_regular(entry.with_suffix(".log"), 16 * 1024 * 1024)
    build = read_regular(capture, 16 * 1024 * 1024)
    pdf = read_regular(entry.with_suffix(".pdf"), MAX_FILE) if code == 0 else None
    valid = bool(pdf and pdf.startswith(b"%PDF-") and b"%%EOF" in pdf[-2048:])
    text = (log or b"").decode("utf-8", "replace")
    review = not log or bool(re.search(r"Missing character:|undefined references|undefined citations|Citation[^\r\n]*undefined|Label\(s\) may have changed|Please (?:\(re\)run|rerun) Biber|Undefined control sequence|LaTeX Error:", text, re.I))
    status = "timeout" if timed_out else "failed" if code != 0 or not valid else "review" if review else "compiled"
    result = {"schema": 2, "projectSha256": fingerprint, "engine": engine, "main": main, "status": status,
              "exitCode": code, "versions": versions, "pdfBytes": len(pdf) if valid else 0,
              "note": "Native compilation only; visual layout and mathematical correctness are not certified."}
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as archive:
        archive.writestr("result.json", json.dumps(result, ensure_ascii=False, indent=2))
        if log is not None:
            archive.writestr("main.log", log)
        if build is not None:
            archive.writestr("build.log", build)
        if valid:
            archive.writestr("main.pdf", pdf)
            sync = read_regular(entry.with_suffix(".synctex.gz"), 16 * 1024 * 1024)
            if sync:
                archive.writestr("main.synctex.gz", sync)
    return out.getvalue()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--audit", action="store_true")
    parser.add_argument("--engine", choices=ENGINES, default="xelatex")
    parser.add_argument("--main", default="main.tex")
    parser.add_argument("--timeout", type=int, default=180)
    args = parser.parse_args()
    if not 1 <= args.timeout <= 600:
        parser.error("timeout must be 1–600 seconds")
    resource.setrlimit(resource.RLIMIT_FSIZE, (MAX_FILE, MAX_FILE))
    with tempfile.TemporaryDirectory(prefix="rhmath-", dir="/work") as temp, \
         tempfile.TemporaryDirectory(prefix="rhmath-biber-", dir="/biber-cache") as cache:
        root = Path(temp)
        env = job_environment(root, Path(cache))
        audit = root / "audit"
        audit.mkdir()
        versions = version_audit(env, audit)
        if args.audit:
            print(json.dumps(versions, ensure_ascii=False))
            return
        data = sys.stdin.buffer.read(MAX_ARCHIVE + 1)
        if len(data) > MAX_ARCHIVE:
            raise ValueError("Compressed ZIP exceeds 100 MiB")
        sys.stdout.buffer.write(compile_job(data, args.main, args.engine, args.timeout, versions, root, env))


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print("Native job rejected: " + str(exc)[:1000], file=sys.stderr)
        sys.exit(2)
