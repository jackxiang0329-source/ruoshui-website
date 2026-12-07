"""Extract only Chinese dependency files and matching font-index sources from the pinned image."""
import argparse
import subprocess
import tarfile
import shutil
from pathlib import Path
from build_chinese_overlay import closure, parse_db, relative_runfile, metadata, PREFIX, MAX_DB, MAX_BYTES

IMAGE = "texlive/texlive@sha256:eab4fd9417b9cbbdf2bc4e74cba339b8430c74efe35232ec95eb648119ca5064"
FONT_SUFFIXES = (".otf", ".ttf", ".ttc", ".otc")
MAX_EXTRACT_BYTES = 2 * 1024 * 1024 * 1024
MAX_FILES = 40000
MAX_FILE = 64 * 1024 * 1024


def extraction_plan(packages, base_paths):
    # Include only missing dependency files plus native counterparts of base
    # font paths, so the upstream generator sees the relevant existing faces.
    needed = {rel for name in closure(packages) for raw in packages[name][1]
              if (rel := relative_runfile(raw)) is not None and PREFIX + rel not in base_paths}
    indexed_fonts = {rel for _, files in packages.values() for raw in files
                     if (rel := relative_runfile(raw)) is not None and
                     rel.startswith("fonts/") and rel.lower().endswith(FONT_SUFFIXES)
                     and base_paths.get(PREFIX + rel, 0) > 0}
    paths = sorted(needed | indexed_fonts)
    if not needed or len(paths) > MAX_FILES:
        raise ValueError("Invalid targeted resource plan")
    return paths


def extract_selected(stream, directory, paths):
    expected = set(paths)
    seen = set()
    total = 0
    with tarfile.open(fileobj=stream, mode="r|*") as archive:
        for member in archive:
            name = member.name.removeprefix("./")
            if name not in expected or name in seen or not member.isfile() or not 0 <= member.size <= MAX_FILE:
                raise ValueError("Unexpected archive entry: " + name)
            total += member.size
            if total > MAX_EXTRACT_BYTES:
                raise ValueError("Targeted resource extraction exceeds byte limit")
            target = directory / name
            target.parent.mkdir(parents=True, exist_ok=True)
            with archive.extractfile(member) as source, target.open("xb") as output:
                shutil.copyfileobj(source, output, 1024*1024)
            if target.stat().st_size != member.size:
                raise ValueError("Truncated resource: " + name)
            seen.add(name)
    if seen != expected:
        raise ValueError("Missing selected resource entries: " + ", ".join(sorted(expected-seen)[:20]))
    return total


def run(*args):
    return subprocess.check_output(args, timeout=300)


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("base_loader", type=Path)
    p.add_argument("output", type=Path)
    args = p.parse_args()
    out = args.output.resolve()
    out.mkdir()
    tree = out / "texmf-dist"
    tree.mkdir()
    subprocess.run(["docker","pull",IMAGE],check=True,timeout=1200)
    image_id = run("docker","image","inspect","--format","{{.Id}}",IMAGE).decode().strip()
    if IMAGE not in run("docker","image","inspect","--format","{{range .RepoDigests}}{{println .}}{{end}}",IMAGE).decode().splitlines():
        raise ValueError("Pinned image digest missing")
    (out/"image-identity.txt").write_text(IMAGE+"\n"+image_id+"\n")
    docker = ["docker","run","--rm","--network","none","--read-only","--cap-drop","ALL","--security-opt","no-new-privileges"]
    dist = run(*docker,"--entrypoint","kpsewhich",image_id,"-var-value=TEXMFDIST").decode().strip()
    root = run(*docker,"--entrypoint","kpsewhich",image_id,"-var-value=TEXMFROOT").decode().strip()
    if not root.startswith("/") or dist != root+"/texmf-dist":
        raise ValueError("Unexpected native tree layout")
    release = run(*docker,"--entrypoint","cat",image_id,root+"/release-texlive.txt")
    if b"TeX Live (https://tug.org/texlive) version 2026" not in release.splitlines():
        raise ValueError("Wrong native TeX Live version")
    (out/"release-texlive.txt").write_bytes(release)
    with subprocess.Popen([*docker,"--entrypoint","cat",image_id,root+"/tlpkg/texlive.tlpdb"],stdout=subprocess.PIPE) as proc:
        db = proc.stdout.read(MAX_DB+1)
        if len(db)>MAX_DB:
            proc.kill()
            raise ValueError("Package database exceeds limit")
        if proc.wait(timeout=120) != 0 or not db:
            raise ValueError("Package database unavailable")
    (out/"texlive.tlpdb").write_bytes(db)
    paths = extraction_plan(parse_db(db.decode("utf-8")),metadata(args.base_loader))
    listfile = out/"selected-paths.txt"
    listfile.write_bytes(b"".join(name.encode("utf-8")+b"\0" for name in paths))
    # GNU tar consumes a NUL-delimited literal allowlist; no recursive copy.
    with listfile.open("rb") as listing, subprocess.Popen(
        [*docker,"-i","--entrypoint","tar",image_id,"-C",dist,"--null","--verbatim-files-from","--no-recursion","-T","-","-cf","-"],
        stdin=listing,stdout=subprocess.PIPE) as proc:
        try:
            total = extract_selected(proc.stdout,tree,paths)
            if proc.wait(timeout=120)!=0:
                raise ValueError("Native targeted tar failed")
        except BaseException:
            proc.kill()
            raise
    print("Targeted native resources:",len(paths),"files",total,"bytes",flush=True)


if __name__ == "__main__":
    main()
