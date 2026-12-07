"""Build a non-overwriting Chinese BusyTeX data supplement from pinned native resources."""
import argparse
import hashlib
import json
import os
import re
import shutil
import subprocess
from pathlib import Path, PurePosixPath
from texlive_server import FANDOL, font_catalog, open_resource

SEEDS = ("ctex", "xecjk", "luatexja", "fandol", "zhnumber", "cjk", "luaotfload", "luatexbase")
REQUIRED = {"ctexbook.cls", "ctexart.cls", "xeCJK.sty", "luatexja.sty", "busytex-fontindex.txt", *FANDOL}
MAX_BYTES = 768 * 1024 * 1024
MAX_DB = 64 * 1024 * 1024
PREFIX = "/texlive/texmf-dist/" # upstream Extra comparison only
OVERLAY_PREFIX = "/texmf/texmf-dist/" # independently searchable upstream TEXMFDIST root
FONT_INDEX_REL = "tex/generic/rhmath/busytex-fontindex.txt"
ROOTS = {"tex", "fonts", "bibtex", "makeindex"}
HERE = Path(__file__).resolve().parent


def parse_db(text):
    packages = {}
    for block in re.split(r"\n\s*\n", text):
        name = None
        deps, files = [], []
        in_runfiles = False
        for line in block.splitlines():
            if line.startswith("name "):
                name = line[5:].strip()
            elif line.startswith("depend "):
                deps.append(line[7:].strip())
            elif line.startswith("runfiles "):
                in_runfiles = True
                continue
            elif in_runfiles and line.startswith(" "):
                files.append(line.strip())
                continue
            in_runfiles = False
        if name:
            if name in packages:
                raise ValueError("Duplicate package: " + name)
            packages[name] = (deps, files)
    return packages


def closure(packages, seeds=SEEDS):
    visited = set()
    pending = list(seeds)
    while pending:
        name = pending.pop()
        if name in visited or name.endswith(".ARCH"):
            continue
        if name not in packages:
            raise ValueError("Missing installed dependency: " + name)
        visited.add(name)
        pending.extend(packages[name][0])
        if len(visited) > 3000:
            raise ValueError("Excessive package closure")
    return sorted(visited)


def relative_runfile(raw):
    if not raw.startswith("texmf-dist/"):
        return None
    value = raw.removeprefix("texmf-dist/")
    path = PurePosixPath(value)
    if not value or path.is_absolute() or any(x in ("", ".", "..") for x in value.split("/")) or "\\" in value or any(ord(x)<32 for x in value):
        raise ValueError("Unsafe package path")
    if path.parts[0] not in ROOTS:
        return None
    if path.suffix.lower() in (".fmt", ".exe", ".dll", ".so", ".dylib", ".a", ".o", ".sh", ".bat", ".cmd"):
        return None
    return value


def metadata(loader):
    raw = subprocess.check_output(["node", str(HERE / "overlay-loader-paths.mjs"), str(loader)])
    rows = json.loads(raw)
    return {row["name"]: row["bytes"] for row in rows}


def digest(path):
    with path.open("rb") as f:
        return {"bytes": path.stat().st_size, "sha256": hashlib.file_digest(f, "sha256").hexdigest()}


def copy_regular(root, relative, target):
    source = root / relative
    # Reject symlinked files or directory components, including links within the tree.
    if source.resolve(strict=True) != source:
        raise ValueError("Linked package resource: " + relative)
    # A distribution may contain a deliberately empty input. Preserve it
    # rather than synthesize bytes, but never count it as a required resource.
    if source.is_file() and source.stat().st_size == 0:
        target.parent.mkdir(parents=True, exist_ok=True)
        with target.open("xb"):
            pass
        return digest(target)
    handle, length = open_resource(source)
    target.parent.mkdir(parents=True, exist_ok=True)
    with handle, target.open("xb") as out:
        shutil.copyfileobj(handle, out, 1024*1024)
    if target.stat().st_size != length:
        raise ValueError("Resource changed during copy")
    return digest(target)


def stage(root, packages, base_paths, directory):
    chosen = closure(packages)
    paths = sorted({rel for name in chosen for raw in packages[name][1] if (rel := relative_runfile(raw)) is not None})
    files = {}
    total = 0
    for relative in paths:
        if PREFIX + relative in base_paths:
            continue
        info = copy_regular(root, relative, directory / relative)
        total += info["bytes"]
        if total > MAX_BYTES:
            raise ValueError("Chinese supplement exceeds budget")
        files[OVERLAY_PREFIX + relative] = info
    index_path = directory / FONT_INDEX_REL
    index_path.parent.mkdir(parents=True, exist_ok=True)
    if any(PurePosixPath(path).name == index_path.name for path in base_paths):
        raise ValueError("Existing font index requires explicit reconciliation")
    names = {PurePosixPath(path).name.lower() for path, size in base_paths.items() if size > 0}
    names.update(PurePosixPath(path).name.lower() for path, info in files.items() if info['bytes'] > 0)
    source = root / index_path.name
    font_catalog(source)
    with source.open("rb") as original, index_path.open("xb") as output:
        output.write(original.readline())
        for line in original:
            if line.split(b"\t", 1)[0].decode("utf-8").lower() in names:
                output.write(line)
    catalog, _ = font_catalog(index_path)
    if not {name.lower() for name in FANDOL} <= catalog:
        raise ValueError("Fandol font index incomplete")
    files[OVERLAY_PREFIX + FONT_INDEX_REL] = digest(index_path)
    present = {PurePosixPath(path).name for path, info in files.items() if info['bytes'] > 0}
    if not REQUIRED <= present:
        raise ValueError("Missing real Chinese supplement files: " + ", ".join(sorted(REQUIRED-present)))
    if total + files[OVERLAY_PREFIX + FONT_INDEX_REL]["bytes"] > MAX_BYTES:
        raise ValueError("Chinese supplement exceeds budget")
    # kpathsea uses its own per-tree ls-R database. Do not overwrite the
    # immutable upstream /texlive/texmf-dist/ls-R. Generate one for /texmf.
    ls_r = directory / "ls-R"
    dirs = {".": ["ls-R"]}
    for path in files:
        rel = PurePosixPath(path.removeprefix(OVERLAY_PREFIX))
        parent = rel.parent.as_posix()
        dirs.setdefault(parent, []).append(rel.name)
        while parent != ".":
            node = PurePosixPath(parent)
            parent = node.parent.as_posix()
            dirs.setdefault(parent, [])
            if node.name not in dirs[parent]:
                dirs[parent].append(node.name)
    with ls_r.open("x",encoding="utf-8",newline="\n") as out:
        out.write("% ls-R -- filename database for kpathsea; do not change this line.\n")
        for name, entries in sorted(dirs.items()):
            out.write("\n"+("." if name=="." else "./"+name)+":\n")
            for item in sorted(set(entries)):
                out.write(item+"\n")
    files[OVERLAY_PREFIX+"ls-R"]=digest(ls_r)
    if total + files[OVERLAY_PREFIX+FONT_INDEX_REL]["bytes"] + files[OVERLAY_PREFIX+"ls-R"]["bytes"] > MAX_BYTES:
        raise ValueError("Chinese supplement exceeds budget")
    return chosen, files


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("staged", type=Path)
    p.add_argument("base_loader", type=Path)
    p.add_argument("packager", type=Path)
    p.add_argument("output", type=Path)
    args = p.parse_args()
    staged, loader, packager, out = (x.resolve() for x in (args.staged,args.base_loader,args.packager,args.output))
    identity = (staged / "image-identity.txt").read_text().splitlines()
    if not identity or identity[0] != "texlive/texlive@sha256:eab4fd9417b9cbbdf2bc4e74cba339b8430c74efe35232ec95eb648119ca5064":
        raise ValueError("Unexpected native resource image")
    provenance = json.loads(loader.with_name("rhmath-runtime-provenance.json").read_text())
    if provenance["release"] != "assets-v1.4.1" or provenance["upstreamArchiveSha256"] != "4f63731fe4ec9238d877846074ab424350add6f6e956944def389e6752d2c78b" or provenance["assets"]["texlive-extra.js"] != digest(loader):
        raise ValueError("Extra loader provenance mismatch")
    with (staged / "texlive.tlpdb").open("rb") as f:
        db = f.read(MAX_DB+1)
    if len(db)>MAX_DB:
        raise ValueError("Package DB too large")
    out.mkdir()
    payload = out / "payload"
    payload.mkdir()
    base_paths = metadata(loader)
    if any(name.startswith(OVERLAY_PREFIX) for name in base_paths):
        raise ValueError("Base already contains separate supplemental tree")
    chosen, files = stage(staged / "texmf-dist", parse_db(db.decode("utf-8")), base_paths, payload)
    stem = "texlive-rhmath-zh"
    subprocess.run(["python3", str(packager), stem+".data", "--js-output="+stem+".js", "--export-name=BusytexPipeline", "--lz4", "--use-preload-cache", "--preload", str(payload)+"@"+OVERLAY_PREFIX.rstrip("/")],cwd=out,check=True,timeout=600)
    actual = metadata(out / (stem+".js"))
    if actual != {name: info["bytes"] for name,info in files.items()} or set(actual)&set(base_paths):
        raise ValueError("Packaged paths/lengths mismatch or overwrite")
    report = {"schema":1,"kind":"rhmath-chinese-overlay","status":"candidate-not-compiled",
              "nativeImage":identity[0],"resourceRoot":OVERLAY_PREFIX,"baseLoader":digest(loader),"packageDatabaseSha256":hashlib.sha256(db).hexdigest(),
              "packages":chosen,"files":files,"required":sorted(REQUIRED),
              "assets":{name:digest(out/name) for name in (stem+".js",stem+".data")}}
    (out/"rhmath-chinese-overlay.json").write_text(json.dumps(report,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print(json.dumps({"packages":len(chosen),"files":len(files),"assets":report["assets"],"required":report["required"]},ensure_ascii=False),flush=True)


if __name__ == "__main__":
    main()
