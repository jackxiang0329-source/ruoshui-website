"""Native TeX Live job worker. Run only inside a disposable, isolated container."""
import argparse
from contextlib import contextmanager
import io
import hashlib
import json
import os
import posixpath
from pathlib import Path
import re
import resource
import signal
import shutil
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
ENGINES = {"pdflatex": "-pdf", "xelatex": "-xelatex", "lualatex": "-lualatex", "latex-dvips": "-pdfps"}
# Auxiliary state from earlier builds must not masquerade as fresh evidence.
# Preserve authored .bbl, .ist and .xdy (valid submission/style inputs).
STALE_SUFFIXES = {".aux", ".log", ".fls", ".fdb_latexmk", ".synctex", ".toc",
                  ".xdv", ".bcf", ".lof", ".lot", ".out", ".idx", ".ind", ".ilg",
                  ".blg", ".glo", ".gls", ".glg", ".acn", ".acr", ".alg"}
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
    portable = {}
    explicit = set()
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
            # Reject case aliases and file/directory conflicts at every prefix.
            parts = name.split("/")
            for i in range(1, len(parts) + 1):
                prefix = "/".join(parts[:i])
                directory = i < len(parts) or entry.is_dir()
                previous = portable.setdefault(prefix.lower(), (prefix, directory))
                if previous != (prefix, directory):
                    raise ValueError("Case or file/directory path collision: " + prefix)
            if name in explicit:
                raise ValueError("Duplicate ZIP entry: " + name)
            explicit.add(name)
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
            if (Path(name).suffix.lower() in STALE_SUFFIXES
                    or name.lower().endswith((".synctex.gz", ".run.xml"))
                    or name.lower() == main[:-4].lower() + ".pdf"):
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
    for cmd in ("pdflatex", "xelatex", "lualatex", "latexmk", "bibtex", "biber", "makeindex", "kpsewhich", "latex", "dvips", "gs", "inkscape", "latexminted"):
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
        if cmd in ("pdflatex", "xelatex", "lualatex", "latex", "dvips") and not re.search(r"TeX Live 2026\b", p.stdout.decode("utf-8", "replace")):
            raise RuntimeError("Native TeX Live 2026 required: " + cmd)
    if not shutil.which("ps2pdf", path=env.get("PATH")):
        raise RuntimeError("Native ps2pdf executable required")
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



GRAPHICS_MANIFEST = "rhmath-native-build.json"
GRAPHICS_SOURCE = re.compile(r"[A-Za-z0-9_][A-Za-z0-9_-]{0,79}\.(mp|asy|svg|eps)\Z")
METAPOST_PRELOADS = ("mpost.mp", "plain.mp")


INDEX_COMMANDS = {
    "xindy-english": "texindy -L english -C utf8 -o %D %S",
    "xindy-german-duden": "texindy -L german-duden -C utf8 -o %D %S",
}


def read_build_spec(project):
    """Only fixed tools and predefined index modes are accepted."""
    manifest = project / GRAPHICS_MANIFEST
    raw = read_regular(manifest, 16 * 1024)
    if raw is None:
        return {"schema": 1, "graphics": [], "index": "makeindex", "glossaries": False, "minted": False}
    def unique_pairs(pairs):
        obj = {}
        for key, value in pairs:
            if key in obj:
                raise ValueError("Duplicate native build manifest key")
            obj[key] = value
        return obj
    spec = json.loads(raw.decode("utf-8"), object_pairs_hook=unique_pairs)
    if (not isinstance(spec, dict) or not {"schema"} <= set(spec)
            or set(spec) - {"schema", "graphics", "index", "glossaries", "minted", "tlpdbSha256"}
            or type(spec["schema"]) is not int or spec["schema"] != 1):
        raise ValueError("Invalid native build manifest schema")
    if "tlpdbSha256" in spec and (not isinstance(spec["tlpdbSha256"], str) or
                                    not re.fullmatch(r"[a-f0-9]{64}", spec["tlpdbSha256"])):
        raise ValueError("Invalid TeX Live environment lock SHA-256")
    spec.setdefault("graphics", [])
    spec.setdefault("index", "makeindex")
    spec.setdefault("glossaries", False)
    spec.setdefault("minted", False)
    if type(spec["minted"]) is not bool:
        raise ValueError("Invalid native minted option")
    if type(spec["glossaries"]) is not bool:
        raise ValueError("Invalid native glossaries option")
    if not isinstance(spec["graphics"], list) or len(spec["graphics"]) > 12:
        raise ValueError("Invalid native graphics list")
    if not isinstance(spec["index"], str) or spec["index"] not in ("makeindex", *INDEX_COMMANDS):
        raise ValueError("Unsupported native index mode")
    return spec


def graphics_plan(project, entry, spec=None):
    """Explicit opt-in prebuild, no arbitrary arguments or shell command."""
    spec = read_build_spec(project) if spec is None else spec
    if not entry.is_relative_to(project):
        raise ValueError("Graphics entry must remain inside project")
    # All fixed prebuild commands run beside the selected TeX entry.
    # Manifest source names stay basenames, never shell arguments or paths.
    work = entry.parent
    steps, used = [], set()
    for row in spec["graphics"]:
        if not isinstance(row, dict) or set(row) != {"tool", "source"}:
            raise ValueError("Only tool and source are allowed in graphics step")
        source, tool = row["source"], row["tool"]
        if not isinstance(source, str) or not GRAPHICS_SOURCE.fullmatch(source):
            raise ValueError("Invalid graphics source name")
        stem = Path(source).stem
        if stem.lower() in used or stem.lower() == entry.stem.lower() or not (work / source).is_file():
            raise ValueError("Graphics source missing or collides with project")
        used.add(stem.lower())
        if tool == "metapost" and source.endswith(".mp"):
            # Fixture and user source must produce stem-1.mps using outputtemplate.
            if any(p.name.lower() in METAPOST_PRELOADS for p in work.iterdir()):
                raise ValueError("Remove project copies of reserved MetaPost preload files")
            output = stem + "-1.mps"
            args = ["mpost", "--restricted", "--mem=mpost", "-interaction=nonstopmode", "-halt-on-error", source]
        elif tool == "asymptote" and source.endswith(".asy"):
            output = stem + ".pdf"
            args = ["asy", "-safe", "-noV", "-f", "pdf", "-o", stem, source]
        elif tool == "svg-pdf" and source.endswith(".svg"):
            output = stem + ".pdf"
            args = ["inkscape", "--export-type=pdf", "--export-filename=" + output, source]
        elif tool == "eps-pdf" and source.endswith(".eps"):
            output = stem + ".pdf"
            args = ["gs", "-dSAFER", "-dBATCH", "-dNOPAUSE", "-dEPSCrop",
                    "-sDEVICE=pdfwrite", "-sOutputFile=" + output, "-f", source]
        else:
            raise ValueError("Unsupported native graphics tool")
        if any(p.name.lower() == output.lower() for p in work.iterdir()):
            raise ValueError("Remove existing generated graphic: " + output)
        steps.append((tool, args, (work / output).relative_to(project).as_posix()))
    return steps


@contextmanager
def metapost_preloads(texdist, work):
    """Stage two fixed distribution files only, without relaxing TeX read policy."""
    if not texdist or not Path(texdist).is_absolute():
        raise ValueError("Installed MetaPost preload directory unavailable")
    if any(p.name.lower() in METAPOST_PRELOADS for p in work.iterdir()):
        raise ValueError("Remove project copies of reserved MetaPost preload files")
    base = Path(texdist) / "metapost" / "base"
    files = []
    for name in METAPOST_PRELOADS:
        data = read_regular(base / name, 1024 * 1024)
        if not data:
            raise ValueError("Installed MetaPost preload unavailable: " + name)
        files.append((name, data))
    created = []
    try:
        for name, data in files:
            target = work / name
            with target.open("xb") as stream:
                created.append(target)
                stream.write(data)
        yield
    finally:
        for target in reversed(created):
            target.unlink(missing_ok=True)


def index_options(project, entry, spec):
    mode = spec["index"]
    if mode == "makeindex":
        return []
    if entry.parent != project:
        raise ValueError("Xindy mode requires a root main file")
    if any(p.suffix.lower() in {".idx", ".ind", ".ilg"} for p in project.rglob("*") if p.is_file()):
        raise ValueError("Remove existing generated index files before Xindy compilation")
    # The Perl expression is a constant from the server allowlist, never user code.
    return ["-e", "$makeindex = '" + INDEX_COMMANDS[mode] + "';"]


def validate_graphic(path, tool):
    data = read_regular(path, MAX_FILE)
    pdf_tools = {"asymptote", "svg-pdf", "eps-pdf"}
    if not data or not data.startswith(b"%PDF-" if tool in pdf_tools else b"%!PS"):
        raise ValueError("Invalid generated graphic: " + path.name)
    if tool in {"svg-pdf", "eps-pdf"} and b"%%EOF" not in data[-2048:]:
        raise ValueError("Native graphic missing or wrong format: " + path.name)



# Limited project-owned TeX Directory Structure. No global install or tlmgr
# changes, scripts directory, generated filename database or web2c config.
TDS_RULES = {
    "tex": {".tex", ".sty", ".cls", ".def", ".cfg", ".clo", ".fd", ".ldf", ".bbx", ".cbx", ".lbx", ".tikz", ".lua"},
    "bibtex/bib": {".bib"},
    "bibtex/bst": {".bst"},
    "fonts/opentype": {".otf"},
    "fonts/truetype": {".ttf", ".ttc"},
    "fonts/type1": {".pfb", ".pfa"},
    "fonts/tfm": {".tfm"},
    "fonts/vf": {".vf"},
    "fonts/enc": {".enc"},
    "fonts/map": {".map"},
}


def tds_file(name):
    if not name.startswith("texmf/"):
        return False
    relative = name[len("texmf/"):]
    for prefix, suffixes in TDS_RULES.items():
        if relative.startswith(prefix + "/") and Path(relative).suffix.lower() in suffixes:
            return True
    raise ValueError("Unsupported private TEXMF file: " + name)


def configure_project_texmf(project, env):
    tree = project / "texmf"
    if not tree.exists():
        return 0
    if not tree.is_dir():
        raise ValueError("texmf must be a directory")
    count = 0
    for path in tree.rglob("*"):
        if path.is_file():
            tds_file(path.relative_to(project).as_posix())
            count += 1
    if count:
        env["TEXMFHOME"] = str(tree)
    return count



# Generated auxiliary state is inspection evidence, never an input cache.
AUX_SUFFIXES = {".aux", ".toc", ".lof", ".lot", ".out", ".bbl", ".bcf", ".idx", ".ind", ".ilg", ".blg", ".fls", ".fdb_latexmk", ".glo", ".gls", ".glg", ".acn", ".acr", ".alg", ".ist", ".xdy"}
AUX_LIMIT = 8 * 1024 * 1024
AUX_COUNT = 256


def auxiliary_record(project, originals):
    files, total, omitted = [], 0, 0
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        for root, dirs, names in os.walk(project, followlinks=False):
            dirs[:] = sorted(d for d in dirs if not (Path(root) / d).is_symlink())
            for name in sorted(names):
                p = Path(root) / name
                relative = p.relative_to(project).as_posix()
                if relative in originals or not (p.suffix.lower() in AUX_SUFFIXES or relative.lower().endswith(".run.xml")):
                    continue
                if len(files) >= AUX_COUNT:
                    omitted += 1
                    continue
                try:
                    safe_path(relative)
                    data = read_regular(p, min(2 * 1024 * 1024, AUX_LIMIT - total))
                    if data is None:
                        omitted += 1
                        continue
                except (ValueError, OSError):
                    omitted += 1
                    continue
                z.writestr(relative, data)
                files.append(relative)
                total += len(data)
    return out.getvalue() if files else None, {"files": len(files), "bytes": total, "omitted": omitted}



GLOSSARY_SUFFIXES = {".glo", ".gls", ".glg", ".acn", ".acr", ".alg", ".ist", ".xdy"}


def glossary_preflight(project, entry, enabled):
    if not enabled:
        return
    # makeglossaries and latexmk both run in entry.parent. Keep the
    # whole-project stale-state check even for a nested main file.
    if not entry.is_relative_to(project):
        raise ValueError("Glossaries entry must remain inside project")
    if any(p.suffix.lower() in GLOSSARY_SUFFIXES for p in project.rglob("*") if p.is_file()):
        raise ValueError("Remove existing glossary outputs and generated styles before compiling")


def glossary_inputs(entry):
    # Standard main glossary and acronym list only.
    result = {}
    for source, target in ((".glo", ".gls"), (".acn", ".acr")):
        data = read_regular(entry.with_suffix(source), 2 * 1024 * 1024)
        if data and data.strip():
            result[target] = hashlib.sha256(data).hexdigest()
    return result


def glossary_outputs(entry, inputs):
    if not inputs:
        return False
    for suffix in inputs:
        data = read_regular(entry.with_suffix(suffix), 2 * 1024 * 1024)
        if not data or not re.search(rb"\\(?:glossentry|glossaryentryfield)\s*\{", data):
            return False
    return True


def classic_pipeline_options(entry, engine):
    if engine != "latex-dvips":
        return []
    stale = {entry.stem.lower() + suffix for suffix in (".dvi", ".ps")}
    if any(p.name.lower() in stale for p in entry.parent.iterdir()):
        raise ValueError("Remove stale main DVI/PostScript before classic compilation")
    # No project rc or arbitrary shell-escape. Keep Ghostscript SAFER explicit.
    return ["-e", '$ps2pdf = "ps2pdf -dSAFER -dALLOWPSTRANSPARENCY %O %S %D";']


def classic_pipeline_verified(entry, build):
    dvi = read_regular(entry.with_suffix(".dvi"), MAX_FILE)
    ps = read_regular(entry.with_suffix(".ps"), MAX_FILE)
    return bool(dvi and dvi.startswith(b"\xf7") and ps and ps.startswith(b"%!PS")
                and build and re.search(rb"Running ['\"]dvips ", build)
                and re.search(rb"Running ['\"]ps2pdf -dSAFER ", build))


def minted_reserved(name):
    parts = name.lower().split("/")
    return any(p == ".latexminted_config" or p.startswith("_minted") or
               p.endswith(".minted") for p in parts)


def configure_engine_read_policy(engine, cwd, env):
    """Lua font loading opens absolute installed resource paths.
    Only inside a disposable container with no host mounts or secrets.
    This is not a security boundary for public multi-tenant execution.
    """
    policy = "r" if engine == "lualatex" else "p"
    env["openin_any"] = policy
    env["openout_any"] = "p"
    prog = "latex" if engine == "latex-dvips" else engine
    for key, value in (("openin_any", policy), ("openout_any", "p")):
        p = subprocess.run(["kpsewhich", "--progname=" + prog, "-var-value=" + key],
                           cwd=cwd, env=env, stdout=subprocess.PIPE,
                           stderr=subprocess.PIPE, timeout=15, check=True)
        if p.stdout.strip() != value.encode("ascii"):
            raise RuntimeError("Native TeX file policy could not be verified: " + key)
    return policy


def minted_options(project, entry, engine, enabled, env):
    if not enabled:
        return ["-no-shell-escape"]
    # latexmk and latexminted run beside the selected entry. Keep the
    # whole-project reserved-file scan and exact restricted allowlist.
    if not entry.is_relative_to(project) or engine not in ("pdflatex", "xelatex", "lualatex"):
        raise ValueError("Minted mode requires an entry inside the project and pdfLaTeX, XeLaTeX or LuaLaTeX")
    if any(minted_reserved(p.relative_to(project).as_posix()) for p in project.rglob("*")):
        raise ValueError("Remove imported minted caches and configuration before compilation")
    env["shell_escape_commands"] = "latexminted"
    p = subprocess.run(["kpsewhich", "--progname=" + engine, "-var-value=shell_escape_commands"],
                       cwd=entry.parent, env=env, stdout=subprocess.PIPE,
                       stderr=subprocess.PIPE, timeout=15, check=True)
    if p.stdout.strip() != b"latexminted":
        raise RuntimeError("Restricted shell allowlist could not be verified")
    return ["-shell-restricted"]


def minted_verified(entry, log):
    # Default Minted 3 cache, newly created in this isolated job. Do not
    # accept a user-supplied cache or just the existence of a successful PDF.
    cache = entry.parent / "_minted"
    if cache.is_symlink() or not cache.is_dir() or not log:
        return False
    if not re.search(rb"runsystem\(latexminted\s", log):
        return False
    try:
        return any(read_regular(p, 2 * 1024 * 1024) for p in cache.glob("*.highlight.minted"))
    except (OSError, ValueError):
        return False


DEPENDENCY_LIMIT = 1024


def dependency_record(raw, project, cwd, texdist, originals):
    """Recorder observations only; never open a path named by an FLS line."""
    result = {"schema": 1, "recorder": "unavailable", "entries": [], "externalInputs": 0, "omitted": 0}
    if not raw:
        return result
    try:
        lines = raw.decode("utf-8").splitlines()
    except UnicodeDecodeError:
        return result
    project, current = str(project), str(cwd)
    records, external = set(), set()
    skipped = 0
    for line in lines:
        if line.startswith("PWD "):
            candidate = posixpath.normpath(line[4:])
            current = candidate if candidate == project or candidate.startswith(project + "/") else None
            continue
        if not line.startswith("INPUT "):
            continue
        name = line[6:]
        if not name or any(ord(ch) < 32 or ord(ch) == 127 for ch in name):
            skipped += 1
            continue
        if not name.startswith("/") and current is None:
            skipped += 1
            continue
        absolute = posixpath.normpath(name if name.startswith("/") else posixpath.join(current, name))
        if absolute.startswith(project + "/"):
            relative = absolute[len(project) + 1:]
            kind = "project" if relative in originals else "generated"
        elif texdist and absolute.startswith(texdist + "/"):
            relative, kind = absolute[len(texdist) + 1:], "texlive"
        else:
            external.add(absolute)
            continue
        try:
            safe_path(relative)
        except ValueError:
            skipped += 1
            continue
        records.add((kind, relative))
    ordered = sorted(records)
    result.update(recorder="present", entries=[{"kind": k, "path": p} for k, p in ordered[:DEPENDENCY_LIMIT]],
                  externalInputs=len(external), omitted=skipped + max(0, len(ordered) - DEPENDENCY_LIMIT))
    return result


def texdist_path(root, env):
    # Query the installed distribution before unpacking the untrusted project.
    try:
        p = subprocess.run(["kpsewhich", "-var-value=TEXMFDIST"], cwd=root, env=env,
                           stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=15, check=True)
        name = p.stdout.decode("utf-8").strip()
        if name.startswith("/") and name != "/" and not any(ord(ch) < 32 for ch in name):
            return posixpath.normpath(name)
    except (OSError, UnicodeError, subprocess.SubprocessError):
        pass
    return None


TLPDB_LIMIT = 64 * 1024 * 1024
PACKAGE_NAME = re.compile(r"[A-Za-z0-9][A-Za-z0-9_.+-]{0,127}\Z")


def installed_tlpdb(root, env):
    # Snapshot the trusted local database before any project files are extracted.
    # No remote repository query, no tlmgr install, no access to user paths.
    try:
        p = subprocess.run(["kpsewhich", "-var-value=TEXMFROOT"], cwd=root, env=env,
                           stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=15, check=True)
        name = p.stdout.decode("utf-8").strip()
        if not name.startswith("/") or name == "/" or any(ord(ch) < 32 for ch in name):
            return None
        return read_regular(Path(name) / "tlpkg" / "texlive.tlpdb", TLPDB_LIMIT)
    except (OSError, ValueError, UnicodeError, subprocess.SubprocessError):
        return None


def package_inventory(raw, entries, missing=()):
    """Map recorder paths to exact installed TLPDB runfile ownership.
    Revision numbers identify TeX Live package revisions, not CTAN versions.
    Ambiguous paths are retained as ambiguous, never guessed.
    """
    wanted = {"texmf-dist/" + e["path"]: i for i, e in enumerate(entries) if e["kind"] == "texlive"}
    result = {"status": "unavailable", "tlpdbSha256": None, "packages": [],
              "unmapped": len(wanted), "ambiguous": 0}
    if not raw or len(raw) > TLPDB_LIMIT:
        return result
    try:
        text = raw.decode("utf-8")
    except UnicodeDecodeError:
        return result
    owners = {}
    # Only exact basenames reported missing. Do not guess a package for a
    # user project-relative path (e.g. chapters/intro.tex).
    lookup = {name for name in missing if "/" not in name}
    candidates = {name: set() for name in lookup}
    truncated = set()
    candidate_matches = set()
    known_revisions = {}
    name = revision = None
    runfiles = False
    matches = set()
    def finish():
        if name is None or revision is None:
            return
        if name in known_revisions and known_revisions[name] != revision:
            raise ValueError("Conflicting package revisions")
        known_revisions[name] = revision
        for index in matches:
            owners.setdefault(index, set()).add((name, revision))
        for filename in candidate_matches:
            choices = candidates[filename]
            choices.add((name, revision))
            if len(choices) > 8:
                choices.remove(max(choices))
                truncated.add(filename)
    try:
        for line in io.StringIO(text):
            line = line.rstrip("\r\n")
            if not line:
                finish()
                name = revision = None
                runfiles = False
                matches.clear()
                candidate_matches.clear()
                continue
            if line.startswith("name "):
                finish()
                name = line[5:]
                revision = None
                runfiles = False
                matches.clear()
                candidate_matches.clear()
                if not PACKAGE_NAME.fullmatch(name):
                    raise ValueError("Invalid package name")
            elif line.startswith("revision "):
                value = line[9:]
                if not re.fullmatch(r"[0-9]{1,9}", value):
                    raise ValueError("Invalid package revision")
                revision = int(value)
            elif line.startswith(" "):
                if runfiles:
                    # Runfiles use the full distribution-relative path.
                    path = line[1:]
                    if path in wanted:
                        matches.add(wanted[path])
                    if lookup and path.startswith("texmf-dist/"):
                        filename = posixpath.basename(path)
                        if filename in lookup:
                            candidate_matches.add(filename)
            else:
                runfiles = line == "runfiles" or line.startswith("runfiles ")
        finish()
    except ValueError:
        return result
    if "scheme-full" not in known_revisions:
        return result
    grouped = {}
    ambiguous = 0
    for index, choices in owners.items():
        if len(choices) != 1:
            ambiguous += 1
            continue
        owner = next(iter(choices))
        grouped.setdefault(owner, []).append(index)
    result.update(status="available", tlpdbSha256=hashlib.sha256(raw).hexdigest(),
                  packages=[{"name": n, "revision": r, "files": sorted(indices)}
                            for (n, r), indices in sorted(grouped.items())],
                  ambiguous=ambiguous, unmapped=len(wanted) - len(owners))
    if lookup:
        result["missingCandidates"] = [
            {"file": filename, "packages": [{"name": n, "revision": r}
                                            for n, r in sorted(candidates[filename])],
             "truncated": filename in truncated}
            for filename in sorted(lookup)]
    return result


PACKAGE_CATALOG_LIMIT = 32768


def package_catalog(raw):
    """Read installed database metadata, not a remote CTAN catalog."""
    if not raw or len(raw) > TLPDB_LIMIT:
        raise ValueError("Installed package database unavailable")
    records = {}
    seen = set()
    name = revision = category = None
    file_directive = False

    def finish():
        if name is None:
            return
        if name in seen:
            raise ValueError("Duplicate installed package record: " + name)
        if len(seen) >= PACKAGE_CATALOG_LIMIT:
            raise ValueError("Installed package catalog exceeds limit")
        seen.add(name)
        # Upstream install-tl creates 00texlive.config with release/minrelease
        # dependencies and no revision. TLPDB::_set_value_pkg similarly creates
        # 00texlive.installation; TLPOBJ::writeout omits undefined revisions.
        # These two fileless TLCore metadata objects are not installable packages.
        # Keep the full database digest; never invent revisions or expose settings.
        if name in ("00texlive.config", "00texlive.installation") and category == "TLCore" and revision is None:
            if file_directive:
                raise ValueError("Unexpected files in unversioned installation metadata")
            return
        if revision is None or category is None:
            raise ValueError("Incomplete installed package record: " + name)
        records[name] = {"name": name, "revision": revision, "category": category}

    for line in io.StringIO(raw.decode("utf-8", "strict")):
        line = line.rstrip("\r\n")
        if not line or line.startswith("name "):
            finish()
            name = revision = category = None
            file_directive = False
            if line:
                name = line[5:]
                if not PACKAGE_NAME.fullmatch(name):
                    raise ValueError("Invalid package name")
        elif name is not None and line.startswith("revision "):
            value = line[9:]
            if revision is not None or not re.fullmatch(r"[0-9]{1,9}", value):
                raise ValueError("Invalid package revision")
            revision = int(value)
        elif name is not None and line.startswith("category "):
            value = line[9:]
            if category is not None or not re.fullmatch(r"[A-Za-z][A-Za-z0-9_-]{0,31}", value):
                raise ValueError("Invalid package category")
            category = value
        elif name is not None and (line.split(" ", 1)[0] in
                                   ("runfiles", "docfiles", "srcfiles", "binfiles") or line.startswith(" ")):
            file_directive = True
    finish()
    if records.get("scheme-full", {}).get("category") != "Scheme":
        raise ValueError("Full installation scheme not recorded")
    return {"schema": 1, "release": "2026", "scheme": "scheme-full",
            "tlpdbSha256": hashlib.sha256(raw).hexdigest(),
            "packages": [records[name] for name in sorted(records)]}


def resource_catalog(raw, texdist):
    """Installed TLPDB runtime file ownership and read-only presence, not kpse lookup."""
    catalog = package_catalog(raw)
    individual = {p["name"]: p["revision"] for p in catalog["packages"] if p["category"] == "Package"}
    root = Path(texdist).resolve(strict=True) if texdist and Path(texdist).is_absolute() else None
    if root is None or not root.is_dir():
        raise ValueError("Installed distribution directory unavailable")
    rows = []
    seen = set()
    current = None
    runfiles = False
    for line in io.StringIO(raw.decode("utf-8", "strict")):
        line = line.rstrip("\r\n")
        if line.startswith("name "):
            current = line[5:]
            runfiles = False
        elif not line:
            current = None
            runfiles = False
        elif not line.startswith(" "):
            runfiles = line == "runfiles" or line.startswith("runfiles ")
        elif runfiles and current in individual:
            path = line[1:]
            if not path.startswith("texmf-dist/"):
                continue
            relative = path[len("texmf-dist/"):]
            suffix = Path(relative).suffix
            if suffix not in (".sty", ".cls", ".bst"):
                continue
            safe_path(relative)
            name = Path(relative).name
            if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_.+-]{0,235}\.(?:sty|cls|bst)", name):
                continue
            if (current, relative) in seen:
                raise ValueError("Duplicate registered resource path")
            seen.add((current, relative))
            if len(rows) >= 65536:
                raise ValueError("Resource catalog exceeds entry limit")
            present = False
            try:
                resolved = (root / relative).resolve(strict=True)
                present = (resolved.is_relative_to(root) and stat.S_ISREG(resolved.stat().st_mode)
                           and os.access(resolved, os.R_OK))
            except (OSError, RuntimeError):
                pass
            rows.append({"name": name, "path": relative, "package": current,
                         "revision": individual[current], "present": present})
    catalog["resources"] = sorted(rows, key=lambda row: (row["name"], row["package"], row["path"]))
    return catalog


# Fixed, bounded Chinese mathematical publishing profile. No user-controlled
# command, search path, or filename; this is a lookup test, not a compilation.
PUBLICATION_RESOURCES = ("ctexart.cls", "ctexbook.cls", "elegantbook.cls", "elegantnote.cls",
                         "elegantpaper.cls", "amsmath.sty", "amsthm.sty", "amssymb.sty",
                         "fontspec.sty", "xeCJK.sty", "unicode-math.sty", "hyperref.sty",
                         "tikz.sty", "pgfplots.sty", "biblatex.sty", "imakeidx.sty",
                         "geometry.sty", "fancyhdr.sty", "plain.bst")


def publication_resource_lookup(catalog, texdist, cwd, env):
    """Resolve fixed names in an empty trusted job before any project input."""
    root = Path(texdist).resolve(strict=True)
    if not root.is_dir():
        raise ValueError("Invalid publication distribution directory")
    registered = {}
    for row in catalog["resources"]:
        registered.setdefault(row["name"], []).append(row)
    results = []
    deadline = time.monotonic() + 60
    for name in PUBLICATION_RESOURCES:
        # The Unicode publishing profile uses XeLaTeX. The BibTeX style uses
        # BibTeX's distinct search format. Do not infer LuaTeX/pdfTeX behavior.
        program, fmt = ("bibtex", "bst") if name.endswith(".bst") else ("xelatex", "tex")
        status, matches = "error", []
        remaining = deadline - time.monotonic()
        try:
            if remaining <= 0:
                raise subprocess.TimeoutExpired("kpsewhich", 60)
            p = subprocess.run(["kpsewhich", "--progname=" + program, "--format=" + fmt, name],
                               cwd=cwd, env=env, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                               timeout=min(5, remaining), check=False)
            if p.returncode == 1 and not p.stdout.strip():
                status = "not-found"
            elif p.returncode == 0 and 0 < len(p.stdout) <= 4096:
                lines = p.stdout.decode("utf-8", "strict").splitlines()
                if len(lines) != 1 or not Path(lines[0]).is_absolute():
                    raise ValueError("Invalid kpsewhich output")
                candidate = Path(lines[0]).resolve(strict=True)
                if not candidate.is_relative_to(root):
                    status = "outside-distribution"
                elif not stat.S_ISREG(candidate.stat().st_mode) or not os.access(candidate, os.R_OK):
                    status = "unreadable"
                else:
                    # Match the returned path (before symlink resolution) to
                    # exact registry entries; never export absolute paths.
                    relative = Path(lines[0]).relative_to(root).as_posix()
                    safe_path(relative)
                    matches = [r for r in registered.get(name, []) if r["path"] == relative and r["present"]]
                    status = "resolved" if len(matches) == 1 else "ambiguous" if len(matches) > 1 else "unregistered"
        except (OSError, RuntimeError, ValueError, UnicodeError, subprocess.SubprocessError):
            status, matches = "error", []
        row = {"name": name, "program": program, "status": status}
        if status == "resolved":
            row.update(path=matches[0]["path"], package=matches[0]["package"], revision=matches[0]["revision"])
        results.append(row)
    return {"profile": "zh-math-xelatex-v1", "rows": results}


def package_file_audit(raw, texdist, names):
    """Offline presence/readability audit of selected registered distribution runfiles."""
    if (not isinstance(names, (list, tuple)) or not 1 <= len(names) <= 32
            or any(not isinstance(n, str) or not PACKAGE_NAME.fullmatch(n) for n in names)
            or len(set(names)) != len(names)):
        raise ValueError("Invalid package file audit selection")
    catalog = package_catalog(raw)
    selected = {row["name"]: row for row in catalog["packages"] if row["name"] in names}
    if set(selected) != set(names) or any(row["category"] != "Package" for row in selected.values()):
        raise ValueError("File audit requires installed individual packages")
    if not texdist or not Path(texdist).is_absolute():
        raise ValueError("Installed distribution directory unavailable")
    root = Path(texdist).resolve(strict=True)
    if not root.is_dir():
        raise ValueError("Invalid installed distribution directory")
    paths = {name: set() for name in names}
    other = dict.fromkeys(names, 0)
    current = None
    runfiles = False
    total = 0
    for line in io.StringIO(raw.decode("utf-8", "strict")):
        line = line.rstrip("\r\n")
        if line.startswith("name "):
            current = line[5:]
            runfiles = False
        elif not line:
            current = None
            runfiles = False
        elif not line.startswith(" "):
            runfiles = line == "runfiles" or line.startswith("runfiles ")
        elif runfiles and current in paths:
            total += 1
            if total > 20000:
                raise ValueError("Selected package runfiles exceed audit limit")
            path = line[1:]
            safe_path(path)
            if not path.startswith("texmf-dist/"):
                other[current] += 1
                continue
            relative = path[len("texmf-dist/"):]
            safe_path(relative)
            if relative in paths[current]:
                raise ValueError("Duplicate selected runfile")
            paths[current].add(relative)
    rows = []
    for name in sorted(names):
        problems = []
        counts = dict.fromkeys(("missing", "outside", "nonregular", "unreadable"), 0)
        for relative in sorted(paths[name]):
            target = root / relative
            try:
                resolved = target.resolve(strict=True)
                if not resolved.is_relative_to(root):
                    reason = "outside"
                elif not stat.S_ISREG(resolved.stat().st_mode):
                    reason = "nonregular"
                elif not os.access(resolved, os.R_OK):
                    reason = "unreadable"
                else:
                    continue
            except FileNotFoundError:
                reason = "missing"
            except (OSError, RuntimeError):
                reason = "unreadable"
            counts[reason] += 1
            if len(problems) < 20:
                problems.append({"path": relative, "reason": reason})
        bad = sum(counts.values())
        rows.append({"name": name, "revision": selected[name]["revision"],
                     "distributionRunfiles": len(paths[name]), "otherRunfiles": other[name],
                     "present": len(paths[name]) - bad, "problems": counts,
                     "examples": problems, "omitted": bad - len(problems),
                     "status": "issues" if bad else "present" if paths[name] else "not-covered"})
    return {"schema": 1, "release": "2026", "tlpdbSha256": catalog["tlpdbSha256"],
            "scope": "distribution-runfile-presence", "packages": rows}


def verify_environment_lock(spec, tlpdb):
    expected = spec.get("tlpdbSha256")
    if expected is None:
        return
    if not tlpdb or hashlib.sha256(tlpdb).hexdigest() != expected:
        raise ValueError("TeX Live environment lock mismatch or database unavailable; select the matching image")
    if package_inventory(tlpdb, [])["status"] != "available":
        raise ValueError("TeX Live environment lock requires a valid full installation database")


# Only explicit missing-file diagnostics; do not parse ordinary first-pass
# "No file main.aux" notices or read paths named by compiler output.
MISSING_PATTERNS = (
    r"File [\x60'\u2018]([^'\u2019\r\n]{1,512})['\u2019] not found",
    r"""I can't find file [\x60'"]([^'"\r\n]{1,512})['"]""",
    r"""I couldn't open (?:database|style) file ([^\s\r\n]{1,512})""",
    r"""ERROR\s*-\s*Cannot find ['"]([^'"\r\n]{1,512})['"]""",
)


def missing_file_names(*logs):
    """Bounded, safe relative paths observed in explicit compiler diagnostics."""
    names = set()
    for log in logs:
        if not log:
            continue
        text = log.decode("utf-8", "replace")
        for pattern in MISSING_PATTERNS:
            for match in re.finditer(pattern, text):
                name = match.group(1)
                if "\ufffd" in name:
                    continue
                try:
                    names.add(safe_path(name))
                except ValueError:
                    continue
                # Keep bounded deterministic output even for hostile logs.
                if len(names) > 64:
                    names.remove(max(names))
    return sorted(names)


# Fixed diagnostic categories; do not export arbitrary font paths or source
# snippets. Examples are bounded and are observations, not font inventory.
FONT_MISSING = re.compile(
    r'\bThe font\s+"([^"\r\n]{1,160})"\s*(?:\r?\n(?:\(fontspec\)\s*)?)?'
    r'(?:cannot be|was not)(?:[ \t]+|[ \t]*\r?\n(?:\(fontspec\))?[ \t]*)found', re.I)
FONT_ERROR = re.compile(
    r'(?:Package\s+fontspec\s+Error:|fontspec\s+error:|'
    r'Font\s+[^\r\n]{0,240}not loadable|'
    r'The font\s+"[^"\r\n]{1,160}"\s*(?:\r?\n(?:\(fontspec\)\s*)?)?'
    r'(?:cannot be|was not)(?:[ \t]+|[ \t]*\r?\n(?:\(fontspec\))?[ \t]*)found)', re.I)
FONT_SUBSTITUTION = re.compile(
    r'(?:LaTeX Font Warning:\s*Font shape[^\r\n]*undefined|'
    r'LaTeX Font Warning:\s*Some font shapes were not available|'
    r'LaTeX Font Warning:\s*Size substitutions with differences)', re.I)
GLYPH_MISSING = re.compile(r'Missing character:[^\r\n]*', re.I)


def font_diagnostics(log):
    if not log:
        return {"status": "unavailable", "missingGlyphs": 0, "fontErrors": 0,
                "substitutions": 0, "codepoints": [], "fontNames": []}
    text = log.decode("utf-8", "replace")
    glyphs = 0
    points = set()
    for match in GLYPH_MISSING.finditer(text):
        glyphs += 1
        line = match.group()
        value = re.search(r'\bU\+([0-9A-Fa-f]{4,6})\b', line)
        if value:
            point = int(value.group(1), 16)
        else:
            char = re.search(r'There is no (.)\s+in font\b', line)
            point = ord(char.group(1)) if char else -1
        if 32 <= point <= 0x10ffff and not 0xd800 <= point <= 0xdfff and point != 0xfffd:
            points.add(point)
            if len(points) > 64:
                points.remove(max(points))
    names = set()
    for match in FONT_MISSING.finditer(text):
        name = match.group(1).strip()
        if (name and len(name.encode("utf-8")) <= 160
                and all(c.isalnum() or c in " ._+-()" for c in name)
                and name not in (".", "..")):
            names.add(name)
            if len(names) > 32:
                names.remove(max(names))
    return {"status": "present", "missingGlyphs": glyphs,
            "fontErrors": sum(1 for _ in FONT_ERROR.finditer(text)),
            "substitutions": sum(1 for _ in FONT_SUBSTITUTION.finditer(text)),
            "codepoints": ["U+%04X" % p for p in sorted(points)],
            "fontNames": sorted(names)}


# Examine only the FINAL TeX log: earlier passes normally have missing
# references, citations and rerun notices. Keep layout-only warnings separate.
FINAL_REVIEW = re.compile(
    r"Missing character:|undefined references|undefined citations|"
    r"(?:Citation|Reference)[^\r\n]*undefined|Label\(s\) may have changed|"
    r"Please\s+(?:\(re\)run|re-?run|rerun)\s+(?:Biber|BibTeX|LaTeX)|"
    r"Rerun to get (?:cross-references|outlines|citations|labels|page labels)|"
    r"Package rerunfilecheck Warning:[^\r\n]*has changed|"
    r"Empty bibliography|Undefined control sequence|LaTeX Error:",
    re.I)


def needs_final_review(log):
    return not log or bool(FINAL_REVIEW.search(log.decode("utf-8", "replace")))


def final_review_evidence(log):
    """Bounded matched diagnostics for fixed synthetic acceptance fixtures only."""
    from itertools import islice
    text = (log or b"").decode("utf-8", "replace")
    patterns = {"finalWarnings": FINAL_REVIEW, "missingGlyphs": GLYPH_MISSING,
                "fontErrors": FONT_ERROR, "fontSubstitutions": FONT_SUBSTITUTION}
    return {"logPresent": bool(log), **{
        key: [match.group()[:240] for match in islice(pattern.finditer(text), 8)]
        for key, pattern in patterns.items()}}


def compile_job(data, main, engine, timeout, versions, root, env, *, internal_seed=None, internal_resume=None):
    # Relative monotonic time only. Startup audit, upload, and ZIP compression
    # are outside this measurement; no timestamps or host paths are exported.
    started = time.monotonic_ns()
    texdist = texdist_path(root, env)
    tlpdb = installed_tlpdb(root, env)
    project = root / "project"
    resume_evidence = None
    if internal_resume is None:
        project.mkdir()
        entry = unpack_project(data, project, main)
        fingerprint = project_fingerprint(project)
        original_paths = {p.relative_to(project).as_posix() for p in project.rglob('*') if p.is_file()}
    else:
        if internal_seed is not None:
            raise ValueError("Persistent experiment cannot import auxiliary seeds")
        from native_resume import resume_sources
        staged = root / "resume-input"
        staged.mkdir()
        try:
            unpack_project(data, staged, main)
            fingerprint = project_fingerprint(staged)
            resume_evidence = resume_sources(project, staged, internal_resume, main, engine)
        finally:
            shutil.rmtree(staged)
        entry = project / main
        original_paths = set(internal_resume)
    texmf_count = configure_project_texmf(project, env)
    spec = read_build_spec(project)
    verify_environment_lock(spec, tlpdb)
    steps = graphics_plan(project, entry, spec)
    index_args = index_options(project, entry, spec)
    glossary_preflight(project, entry, spec["glossaries"])
    read_policy = configure_engine_read_policy(engine, entry.parent, env)
    shell_options = minted_options(project, entry, engine, spec["minted"], env)
    # Only the administrator-only comparison mode passes state generated in
    # this disposable container; normal network jobs always use None.
    if internal_seed:
        from native_seed import seed_from_result, seed_fingerprint
        # Revalidate allowed paths and byte limits at the point of use.
        seed_zip = io.BytesIO()
        with zipfile.ZipFile(seed_zip, "w", zipfile.ZIP_STORED) as archive:
            for name, data in internal_seed.items():
                archive.writestr(name, data)
        checked = seed_from_result(seed_zip.getvalue(), original_paths, main)
        if checked != internal_seed:
            raise ValueError("Unexpected internal seed path")
        for name, data in checked.items():
            target = project / safe_path(name)
            with target.open("xb") as stream:
                stream.write(data)
    # No project latexmk rc, unrestricted shell escape or network. Minted is
    # explicit and restricted to latexminted. Container isolation is mandatory.
    args = ["latexmk", "-norc", *index_args, *classic_pipeline_options(entry, engine), ENGINES[engine], "-interaction=nonstopmode",
            "-halt-on-error", "-file-line-error", *shell_options,
            "-recorder", "-synctex=1", entry.name]
    if internal_resume is not None:
        # Force at least one rule evaluation even for same-size edits on a
        # coarse-mtime filesystem. Retain the real dependency database.
        args.insert(-1, "-g")
    capture = root / "build.log"
    # Preserve raw build.log and reserve stdout for ZIP; mirror actual output to stderr.
    completed_tools = []
    glossary_verified = False
    glossary_runs = 0
    prepared = time.monotonic_ns()
    command_stats = {name: {"runs": 0, "ms": 0} for name in ("graphics", "latexmk", "glossary")}
    deadline = time.monotonic() + timeout
    with capture.open("wb") as output, capture.open("rb") as live:
        if texmf_count:
            output.write(f"[RHMath private TEXMF: {texmf_count} project files]\n".encode("ascii"))
            output.flush()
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

        def measured_step(kind, command):
            start = time.monotonic_ns()
            command_stats[kind]["runs"] += 1
            try:
                return run_step(command)
            finally:
                command_stats[kind]["ms"] += (time.monotonic_ns() - start) // 1000000

        def run_step(command):
            if time.monotonic() >= deadline:
                return -1, True
            p = subprocess.Popen(command, cwd=entry.parent, env=env, stdin=subprocess.DEVNULL,
                                 stdout=output, stderr=subprocess.STDOUT, start_new_session=True)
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
                return code, timed_out
            finally:
                if p.poll() is None:
                    os.killpg(p.pid, signal.SIGKILL)
                    p.wait()

        code, timed_out = 0, False
        for tool, command, generated in steps:
            output.write(("\n[RHMath native prebuild: " + tool + " " + generated + "]\n").encode("utf-8"))
            output.flush()
            try:
                if tool == "metapost":
                    with metapost_preloads(texdist, entry.parent):
                        code, timed_out = measured_step("graphics", command)
                else:
                    code, timed_out = measured_step("graphics", command)
                if code != 0:
                    break
                validate_graphic(project / generated, tool)
                completed_tools.append({"tool": tool, "output": generated})
            except (OSError, ValueError) as exc:
                output.write(("\n[RHMath prebuild failed: " + str(exc)[:500] + "]\n").encode("utf-8"))
                output.flush()
                code = 2
                break
        if code == 0:
            code, timed_out = measured_step("latexmk", args)
        if code == 0 and spec["glossaries"]:
            # First TeX pass creates .glo/.acn; makeglossaries generates lists.
            # Re-run TeX and require the generated input digest to stabilize.
            try:
                for _ in range(3):
                    inputs = glossary_inputs(entry)
                    if not inputs:
                        break
                    output.write(b"\n[RHMath native glossary pass]\n")
                    output.flush()
                    code, timed_out = measured_step("glossary", ["makeglossaries", entry.stem])
                    glossary_runs += 1
                    if code != 0:
                        break
                    if not glossary_outputs(entry, inputs):
                        raise ValueError("Missing or invalid glossary output")
                    code, timed_out = measured_step("latexmk", [*args[:-1], "-g", args[-1]])
                    if code != 0:
                        break
                    if glossary_inputs(entry) == inputs and glossary_outputs(entry, inputs):
                        glossary_verified = True
                        break
            except (OSError, ValueError) as exc:
                output.write(("\n[RHMath glossary failed: " + str(exc)[:500] + "]\n").encode("utf-8"))
                output.flush()
                code = 2
        mirror()
    built = time.monotonic_ns()
    log = read_regular(entry.with_suffix(".log"), 16 * 1024 * 1024)
    build = read_regular(capture, 16 * 1024 * 1024)
    pdf = read_regular(entry.with_suffix(".pdf"), MAX_FILE) if code == 0 else None
    valid = bool(pdf and pdf.startswith(b"%PDF-") and b"%%EOF" in pdf[-2048:])
    pipeline_verified = engine == "latex-dvips" and valid and classic_pipeline_verified(entry, build)
    if engine == "latex-dvips" and valid and not pipeline_verified:
        valid, code = False, 2
    fonts = font_diagnostics(log if log else build)
    review = needs_final_review(log) or bool(fonts["missingGlyphs"] or fonts["fontErrors"] or fonts["substitutions"])
    index_verified = False
    if index_args and valid:
        ind = read_regular(entry.with_suffix(".ind"), 4 * 1024 * 1024)
        index_verified = bool(ind and b"\\begin{theindex}" in ind and b"\\item" in ind
                              and build and re.search(rb"Running ['\"]texindy ", build))
        if not index_verified:
            review = True
    if spec["glossaries"] and not glossary_verified:
        review = True
    minted_ok = bool(spec["minted"] and valid and minted_verified(entry, log))
    if spec["minted"] and not minted_ok:
        review = True
    status = "timeout" if timed_out else "failed" if code != 0 or not valid else "review" if review else "compiled"
    aux, aux_info = auxiliary_record(project, original_paths) if valid else (None, {"files": 0, "bytes": 0, "omitted": 0})
    try:
        recorder = read_regular(entry.with_suffix(".fls"), 2 * 1024 * 1024)
    except (ValueError, OSError):
        recorder = None
    dependencies = dependency_record(recorder, project, entry.parent, texdist, original_paths)
    # Earlier passes may recover; consult build output only on failure.
    dependencies["missing"] = missing_file_names(log, build if status in ("failed", "timeout") else None)
    inventory = package_inventory(tlpdb, dependencies["entries"], dependencies["missing"])
    dependencies["packageInventory"] = inventory
    dependencies["fontDiagnostics"] = fonts
    dependency_bytes = json.dumps(dependencies, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    if len(dependency_bytes) > 1024 * 1024:
        raise RuntimeError("Dependency report exceeds limit")
    dependency_info = {"entries": len(dependencies["entries"]), "recorder": dependencies["recorder"],
                       "externalInputs": dependencies["externalInputs"], "omitted": dependencies["omitted"],
                       "missing": len(dependencies["missing"]),
                       "packages": len(inventory["packages"]), "packageStatus": inventory["status"],
                       "tlpdbSha256": inventory["tlpdbSha256"]}
    # Optional structural evidence is obtained inside this isolated job,
    # never from a user-supplied report or stale PDF.
    publication = None
    if valid:
        from native_pdf_audit import automatic_pdf_preflight
        publication = automatic_pdf_preflight(pdf, cwd=root, env=env)
    # Use cumulative integer boundaries so phase durations sum exactly.
    prepare_ms = (prepared - started) // 1000000
    built_ms = (built - started) // 1000000
    elapsed_ms = (time.monotonic_ns() - started) // 1000000
    timing = {"schema": 1, "elapsedMs": elapsed_ms, "prepareMs": prepare_ms,
              "buildMs": built_ms - prepare_ms, "reviewMs": elapsed_ms - built_ms,
              "commands": command_stats}
    result = {"schema": 2, "timing": timing, "projectSha256": fingerprint, "engine": engine, "main": main, "status": status,
              "exitCode": code, "versions": versions, "pdfBytes": len(pdf) if valid else 0,
              "classicPipelineVerified": bool(pipeline_verified),
              "mintedEnabled": spec["minted"], "mintedVerified": minted_ok,
              "fileReadPolicy": read_policy, "fileWritePolicy": "p",
              "dependencyRecord": dependency_info,
              "graphicsPrebuild": completed_tools, "privateTexmfFiles": texmf_count,
              "indexMode": spec["index"], "xindyVerified": index_verified, "auxiliaryRecord": aux_info,
              "glossariesEnabled": spec["glossaries"], "glossariesVerified": glossary_verified, "glossaryRuns": glossary_runs,
              "note": "Native compilation only; visual layout and mathematical correctness are not certified."}
    if publication is not None:
        result["publicationPreflight"] = publication
    if resume_evidence is not None:
        result["experimentalResume"] = resume_evidence
    if internal_seed is not None:
        from native_seed import seed_fingerprint
        result["experimentalSeed"] = {"files": len(internal_seed),
                                      "bytes": sum(map(len, internal_seed.values())),
                                      "sha256": seed_fingerprint(internal_seed)}
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as archive:
        archive.writestr("result.json", json.dumps(result, ensure_ascii=False, indent=2))
        archive.writestr("dependencies.json", dependency_bytes)
        if log is not None:
            archive.writestr("main.log", log)
        if build is not None:
            archive.writestr("build.log", build)
        if aux:
            archive.writestr("auxiliary.zip", aux)
        if valid:
            archive.writestr("main.pdf", pdf)
            sync = read_regular(entry.with_suffix(".synctex.gz"), 16 * 1024 * 1024)
            if sync:
                archive.writestr("main.synctex.gz", sync)
    return out.getvalue()


FONT_FILE_SUFFIXES = {".otf", ".ttf", ".ttc", ".otc", ".pfb", ".pfa"}
FONT_FILE_CATALOG_LIMIT = 32768
FONT_FACE_CATALOG_LIMIT = 8192


def font_catalog(texdist, raw):
    """Separate actual distribution files from Fontconfig-visible faces."""
    if not texdist or not Path(texdist).is_dir():
        raise ValueError("TeX Live distribution root unavailable")
    files = set()
    for category in ("opentype", "truetype", "type1"):
        base = Path(texdist) / "fonts" / category
        for folder, dirs, names in os.walk(base, followlinks=False):
            dirs[:] = sorted(d for d in dirs if not (Path(folder) / d).is_symlink())
            for name in names:
                p = Path(folder) / name
                if p.suffix.lower() not in FONT_FILE_SUFFIXES or not p.is_file():
                    continue
                relative = p.relative_to(texdist).as_posix()
                try:
                    files.add(safe_path(relative))
                except ValueError:
                    continue
    faces = set()
    omitted_rows = 0
    if len(raw) > 8 * 1024 * 1024:
        raise ValueError("Fontconfig output exceeds audit limit")
    for line in raw.decode("utf-8", "strict").splitlines():
        row = line.split("\t")
        if len(row) != 4:
            omitted_rows += 1
            continue
        filename, index, family, style = row
        filename = posixpath.basename(filename)
        try:
            safe_path(filename)
        except ValueError:
            omitted_rows += 1
            continue
        if (not re.fullmatch(r"[0-9]{1,9}", index) or not family
                or len(family.encode("utf-8")) > 512 or len(style.encode("utf-8")) > 512
                or any(ord(c) < 32 or ord(c) == 127 for c in family + style)):
            omitted_rows += 1
            continue
        # Fontconfig reports absolute paths; return only basename and face index.
        faces.add((family, style, filename, int(index)))
    return {"schema": 1, "release": "2026",
            "texliveFiles": sorted(files)[:FONT_FILE_CATALOG_LIMIT],
            "texliveOmitted": max(0, len(files) - FONT_FILE_CATALOG_LIMIT),
            "fontconfigFaces": [{"family": f, "style": s, "file": n, "index": i}
                                for f, s, n, i in sorted(faces)[:FONT_FACE_CATALOG_LIMIT]],
            "fontconfigOmitted": omitted_rows + max(0, len(faces) - FONT_FACE_CATALOG_LIMIT)}


# Fixed representative probes, not a user-controlled command or font search.
FONT_PROBES = (
    "FandolSong-Regular.otf", "FandolSong-Bold.otf",
    "FandolHei-Regular.otf", "FandolHei-Bold.otf",
    "FandolKai-Regular.otf", "FandolFang-Regular.otf",
    "latinmodern-math.otf", "texgyretermes-math.otf",
    "texgyretermes-regular.otf", "texgyretermes-bold.otf",
    "texgyretermes-italic.otf", "texgyretermes-bolditalic.otf",
    "texgyreheros-regular.otf", "texgyreheros-bold.otf",
    "texgyreheros-italic.otf", "texgyreheros-bolditalic.otf",
)


def probe_font_files(root, env, texdist):
    rows = []
    for name in FONT_PROBES:
        status = "missing"
        try:
            p = subprocess.run(["kpsewhich", "--progname=xelatex", name],
                               cwd=root, env=env, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                               timeout=5, check=False)
            path = p.stdout.decode("utf-8", "strict").strip()
            if p.returncode == 0 and path.startswith("/") and Path(path).is_file():
                status = ("texlive" if texdist and path.startswith(texdist.rstrip("/") + "/")
                          else "other-tree")
            elif p.returncode not in (0, 1):
                status = "unavailable"
        except (OSError, UnicodeError, subprocess.SubprocessError):
            status = "unavailable"
        rows.append({"file": name, "status": status})
    return rows


def installed_font_catalog(root, env):
    p = subprocess.run(["fc-list", "--format", r"%{file}\t%{index}\t%{family}\t%{style}\n"],
                       cwd=root, env=env, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                       timeout=60, check=True)
    texdist = texdist_path(root, env)
    report = font_catalog(texdist, p.stdout)
    report["fontProbes"] = probe_font_files(root, env, texdist)
    return report


def main():
    parser = argparse.ArgumentParser()
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--audit", action="store_true")
    mode.add_argument("--environment-report", action="store_true")
    mode.add_argument("--font-catalog", action="store_true")
    mode.add_argument("--package-catalog", action="store_true")
    mode.add_argument("--resource-catalog", action="store_true")
    mode.add_argument("--audit-package", action="append", metavar="PACKAGE", help="Offline selected distribution runfile audit")
    mode.add_argument("--compare-incremental", action="store_true", help="Administrator-only cold/warm/cold experiment")
    mode.add_argument("--compare-persistent", action="store_true", help="Administrator-only same-workspace comparison")
    parser.add_argument("--incremental-seed-policy", choices=("full", "prefix-only"), help="Experimental auxiliary selection policy")
    parser.add_argument("--incremental-repeats", type=int, choices=range(1, 4), help="Experimental alternating warm/cold trials, maximum three")
    mode.add_argument("--sync-query", action="store_true", help="Administrator-only native SyncTeX query on a result ZIP")
    parser.add_argument("--sync-project-sha256")
    parser.add_argument("--sync-source")
    parser.add_argument("--sync-line", type=int)
    parser.add_argument("--sync-page", type=int)
    parser.add_argument("--sync-x", type=float)
    parser.add_argument("--sync-y", type=float)
    parser.add_argument("--engine", choices=ENGINES, default="xelatex")
    parser.add_argument("--main", default="main.tex")
    parser.add_argument("--timeout", type=int, default=180)
    args = parser.parse_args()
    if (args.incremental_seed_policy or args.incremental_repeats is not None) and not args.compare_incremental:
        parser.error("Incremental options require --compare-incremental")
    if not 1 <= args.timeout <= 600:
        parser.error("timeout must be 1–600 seconds")
    resource.setrlimit(resource.RLIMIT_FSIZE, (MAX_FILE, MAX_FILE))
    with tempfile.TemporaryDirectory(prefix="rhmath-", dir="/work") as temp, \
         tempfile.TemporaryDirectory(prefix="rhmath-biber-", dir="/biber-cache") as cache:
        root = Path(temp)
        env = job_environment(root, Path(cache))
        if args.sync_query:
            from native_sync_query import query_snapshot, MAX_RESULT
            data = sys.stdin.buffer.read(MAX_RESULT + 1)
            report = query_snapshot(data, args.main, args.engine, args.sync_project_sha256,
                                    root=root, env=env, source=args.sync_source, line=args.sync_line,
                                    page=args.sync_page, x=args.sync_x, y=args.sync_y)
            print(json.dumps(report, ensure_ascii=False, separators=(",", ":")))
            return
        if any(value is not None for value in (args.sync_project_sha256, args.sync_source, args.sync_line,
                                                args.sync_page, args.sync_x, args.sync_y)):
            parser.error("SyncTeX query arguments require --sync-query")
        audit = root / "audit"
        audit.mkdir()
        versions = version_audit(env, audit)
        if args.audit:
            print(json.dumps(versions, ensure_ascii=False))
            return
        if args.environment_report:
            inventory = package_inventory(installed_tlpdb(root, env), [])
            if inventory["status"] != "available":
                raise RuntimeError("Cannot audit the full installed TeX Live database")
            print(json.dumps({"schema": 1, "release": "2026", "scheme": "scheme-full",
                              "tlpdbSha256": inventory["tlpdbSha256"], "versions": versions},
                             ensure_ascii=False, sort_keys=True))
            return
        if args.font_catalog:
            print(json.dumps(installed_font_catalog(root, env), ensure_ascii=False, separators=(",", ":")))
            return
        if args.package_catalog:
            print(json.dumps(package_catalog(installed_tlpdb(root, env)), ensure_ascii=False, separators=(",", ":")))
            return
        if args.resource_catalog:
            dist = texdist_path(root, env)
            report = resource_catalog(installed_tlpdb(root, env), dist)
            report["publicationLookup"] = publication_resource_lookup(report, dist, root, env)
            print(json.dumps(report, ensure_ascii=False, separators=(",", ":")))
            return
        if args.audit_package:
            print(json.dumps(package_file_audit(installed_tlpdb(root, env), texdist_path(root, env),
                                               args.audit_package), ensure_ascii=False, separators=(",", ":")))
            return
        data = sys.stdin.buffer.read(MAX_ARCHIVE + 1)
        if len(data) > MAX_ARCHIVE:
            raise ValueError("Compressed ZIP exceeds 100 MiB")
        if args.compare_persistent:
            from native_incremental import compare_persistent
            report = compare_persistent(data, args.main, args.engine, args.timeout, versions, root, Path(cache))
            sys.stdout.buffer.write(json.dumps(report, ensure_ascii=False, indent=2).encode("utf-8"))
            return
        if args.compare_incremental:
            from native_incremental import compare_incremental
            report = compare_incremental(data, args.main, args.engine, args.timeout,
                                         versions, root, Path(cache), policy=args.incremental_seed_policy or "full",
                                         repeats=args.incremental_repeats or 1)
            sys.stdout.buffer.write(json.dumps(report, ensure_ascii=False, indent=2).encode("utf-8"))
            return
        sys.stdout.buffer.write(compile_job(data, args.main, args.engine, args.timeout, versions, root, env))


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print("Native job rejected: " + str(exc)[:1000], file=sys.stderr)
        sys.exit(2)
