"""Read-only audit of the hash-pinned upstream BusyTeX archive, not a release.

No archive extraction to disk, no evaluation of upstream JavaScript.
Literal dependency discovery is evidence, not a complete JS call graph.
"""
import argparse
import hashlib
import json
import re
import tarfile
from pathlib import Path, PurePosixPath

ROOT=Path(__file__).resolve().parents[1]
BASE=ROOT/"cloudflare-rh/latex-workbench"
MAX_SCRIPT=16*1024*1024
NAME=re.compile(r"[a-zA-Z0-9][a-zA-Z0-9_.-]{0,159}\.(?:js|mjs|wasm|data)")
LITERAL=re.compile(r"""['"](?:\./)?([a-zA-Z0-9][a-zA-Z0-9_.-]{0,159}\.(?:js|mjs|wasm|data))['"]""")
IMPORT=re.compile(r"\bimportScripts\s*\(([^)]{0,4096})\)")

def scan(archive, expected):
    if not archive.is_file() or archive.is_symlink():
        raise ValueError("Expected a regular archive")
    with archive.open("rb") as f:
        digest=hashlib.file_digest(f,"sha256").hexdigest()
    if digest!=expected:
        raise ValueError("Upstream archive checksum mismatch")
    files={}
    scripts={}
    with tarfile.open(archive,"r:gz") as tar:
        for member in tar:
            path=PurePosixPath(member.name)
            if path.is_absolute() or ".." in path.parts:
                raise ValueError("Invalid archive path")
            if not member.isfile() or not NAME.fullmatch(path.name):
                continue
            if len(files)>=4000 or member.size>1024*1024*1024 or member.size<=0:
                raise ValueError("Unexpected archive inventory")
            key=str(path)
            if key in files:
                raise ValueError("Duplicate archive file")
            src=tar.extractfile(member)
            if src is None:
                raise ValueError("Missing archive data")
            h=hashlib.sha256()
            count=0
            parts=[] if path.suffix in {".js",".mjs"} and member.size<=MAX_SCRIPT else None
            with src:
                while chunk:=src.read(1024*1024):
                    count+=len(chunk)
                    h.update(chunk)
                    if parts is not None:
                        parts.append(chunk)
            if count!=member.size:
                raise ValueError("Incomplete member")
            files[key]={"bytes":count,"sha256":h.hexdigest()}
            if parts is not None:
                scripts[key]=b"".join(parts).decode("utf-8",errors="replace")
    workers=[p for p in files if PurePosixPath(p).name=="busytex_worker.js"]
    if len(workers)!=1:
        raise ValueError("Ambiguous worker path")
    parent=PurePosixPath(workers[0]).parent
    siblings={PurePosixPath(p).name:row for p,row in files.items() if PurePosixPath(p).parent==parent}
    edges={}
    for name in sorted(siblings):
        source=scripts.get(str(parent/name))
        if source is None:
            continue
        direct=sorted(set(n for arg in IMPORT.findall(source) for n in LITERAL.findall(arg)))
        literal=sorted(set(LITERAL.findall(source))&set(siblings))
        if direct or literal:
            edges[name]={"importScriptsLiterals":direct,"matchingAssetLiterals":literal}
    missing={}
    declared=set(json.loads((BASE/"versions.json").read_text())["busytex"]["runtimeAssets"])
    for name in sorted(set(siblings)-declared):
        missing[name]=siblings[name]
    reachable=set()
    pending=["busytex_worker.js"]
    while pending:
        name=pending.pop()
        if name in reachable:
            continue
        reachable.add(name)
        for dep in edges.get(name,{}).get("importScriptsLiterals",[]):
            if dep not in reachable:
                pending.append(dep)
    if "busytex_biber.js" not in missing:
        raise ValueError("Observed 404 dependency missing in upstream archive")
    return {"scope":"upstream-dependency-audit-not-release","archiveSha256":digest,
            "declaredAssets":sorted(declared),"archiveSiblingAssets":siblings,
            "undeclaredSiblingAssets":missing,"workerLiteralImportClosure":sorted(reachable),
            "unresolvedLiteralImports":sorted(reachable-set(siblings)),
            "undeclaredWorkerImports":sorted(reachable-declared),"literalEdges":edges,
            "releaseReady":False,"remoteWriteAllowed":False}

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive",type=Path)
    parser.add_argument("report",type=Path)
    a=parser.parse_args()
    pins=json.loads((BASE/"versions.json").read_text())["busytex"]
    if a.archive.stat().st_size!=pins["bytes"]:
        raise ValueError("Upstream archive length mismatch")
    report=scan(a.archive,pins["sha256"])
    with a.report.open("x",encoding="utf-8") as f:
        json.dump(report,f,indent=2,sort_keys=True)
        f.write("\n")
    # Bounded actionable evidence, no upstream code or secret material.
    print("WORKER_DEPENDENCY_AUDIT "+json.dumps({k:report[k] for k in ("archiveSha256","undeclaredSiblingAssets","workerLiteralImportClosure","unresolvedLiteralImports","undeclaredWorkerImports")},sort_keys=True))
    print("PASS: exact pinned upstream dependency audit; no release or remote writes")

if __name__=="__main__":
    main()
