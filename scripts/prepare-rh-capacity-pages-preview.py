"""Safely unpack a trusted Pages artifact for a subsequent manual preview deployment.
No credentials, network requests or deployment. External ZIP SHA is mandatory.
"""
import argparse
import hashlib
import json
from pathlib import Path, PurePosixPath
import re
import shutil
import tarfile
import tempfile
import zipfile

MAX_FILE=25*1024*1024
MAX_TOTAL=1024*1024*1024
MAX_FILES=20000
MAX_ZIP=512*1024*1024
SHA=r"[0-9a-f]{64}"
OUTER={"pages-site.tar.gz","pages-inventory.json","SHA256SUMS"}
REQUIRED={"index.html","_worker.js","_routes.json","_headers","latex.html",
          "static/latex/workbench.js","texlyre/rhmath-bridge/installation.json","open-math-release.json"}


def digest(path):
    if path.is_symlink() or not path.is_file():
        raise ValueError("Not a regular file")
    with path.open("rb") as f:
        return hashlib.file_digest(f,"sha256").hexdigest()


def unique(pairs):
    result={}
    for k,v in pairs:
        if k in result:
            raise ValueError("Duplicate JSON key")
        result[k]=v
    return result


def canonical(name):
    if not isinstance(name,str) or not name or len(name)>2048 or any(ord(c)<32 or ord(c)==127 or c=="\\" for c in name):
        raise ValueError("Unsafe archive path")
    parts=name.split("/")
    if any(p in {"",".",".."} for p in parts) or name.startswith("/") or ":" in name:
        raise ValueError("Unsafe archive path")
    if name=="texlyre/core" or name.startswith("texlyre/core/"):
        raise ValueError("R2 resources forbidden in Pages")
    return name


def read_inventory(path,checkout,run,handoff):
    if path.stat().st_size>16*1024*1024:
        raise ValueError("Inventory too large")
    value=json.loads(path.read_bytes(),object_pairs_hook=unique)
    expected={"schema":1,"scope":"complete-pages-preview-package-not-release","checkout":checkout,
              "workflowRun":run,"handoffManifestSha256":handoff,"releaseReady":False,"remoteWriteAllowed":False}
    if set(value)!=set(expected)|{"files","totalBytes"} or any(
            type(value[k]) is not type(v) or value[k]!=v for k,v in expected.items()):
        raise ValueError("Wrong Pages candidate identity")
    files=value["files"]
    if not isinstance(files,dict) or not REQUIRED<=files.keys() or not 1<=len(files)<=MAX_FILES:
        raise ValueError("Incomplete Pages inventory")
    total=0
    for name,row in files.items():
        canonical(name)
        if (not isinstance(row,dict) or set(row)!={"bytes","sha256"}
                or type(row["bytes"]) is not int or not 0<=row["bytes"]<=MAX_FILE
                or not isinstance(row["sha256"],str) or not re.fullmatch(SHA,row["sha256"])):
            raise ValueError("Invalid file identity")
        total+=row["bytes"]
    if type(value["totalBytes"]) is not int or total!=value["totalBytes"] or total>MAX_TOTAL:
        raise ValueError("Invalid Pages total size")
    return value


def copy_bounded(source,target,size,expected=None):
    hasher=hashlib.sha256()
    count=0
    with target.open("xb") as f:
        while chunk:=source.read(1024*1024):
            count+=len(chunk)
            if count>size:
                raise ValueError("Archive member exceeds declared length")
            f.write(chunk)
            hasher.update(chunk)
    if count!=size or expected is not None and hasher.hexdigest()!=expected:
        raise ValueError("Archive member identity mismatch")


def unpack_outer(archive,work,sha):
    if archive.stat().st_size>MAX_ZIP or digest(archive)!=sha:
        raise ValueError("Outer artifact SHA-256 mismatch")
    with zipfile.ZipFile(archive) as z:
        entries=z.infolist()
        if len(entries)!=3 or {e.filename for e in entries}!=OUTER:
            raise ValueError("Unexpected artifact members")
        for e in entries:
            limit=MAX_ZIP if e.filename=="pages-site.tar.gz" else 16*1024*1024 if e.filename=="pages-inventory.json" else 1024
            mode=(e.external_attr>>16)&0o170000
            if e.is_dir() or mode not in (0,0o100000) or e.file_size>limit or e.flag_bits&1:
                raise ValueError("Invalid ZIP member")
            with z.open(e) as source:
                copy_bounded(source,work/e.filename,e.file_size)
    expected={}
    for line in (work/"SHA256SUMS").read_text(encoding="ascii").splitlines():
        match=re.fullmatch(r"([0-9a-f]{64})  (pages-site\.tar\.gz|pages-inventory\.json)",line)
        if not match or match[2] in expected:
            raise ValueError("Invalid inner checksum file")
        expected[match[2]]=match[1]
    if set(expected)!=OUTER-{"SHA256SUMS"} or any(digest(work/name)!=sha for name,sha in expected.items()):
        raise ValueError("Inner checksum mismatch")


def unpack_site(archive,root,inventory):
    files=inventory["files"]
    expected_dirs={str(p) for name in files for p in PurePosixPath(name).parents if str(p)!="."}
    seen=set()
    dirs=set()
    with tarfile.open(archive,mode="r|gz") as tar:
        for member in tar:
            name=member.name
            if name in (".","./") and member.isdir():
                if "." in dirs:
                    raise ValueError("Duplicate root")
                dirs.add(".")
                continue
            if name.startswith("./"):
                name=name[2:]
            name=canonical(name.rstrip("/") if member.isdir() else name)
            if name in seen or name in dirs:
                raise ValueError("Duplicate tar member")
            path=root/name
            if member.isdir():
                if name not in expected_dirs:
                    raise ValueError("Unexpected tar directory")
                dirs.add(name)
                path.mkdir(parents=True,exist_ok=True)
                continue
            if not member.isreg() or member.issparse() or name not in files or member.size!=files[name]["bytes"]:
                raise ValueError("Unexpected tar member")
            seen.add(name)
            path.parent.mkdir(parents=True,exist_ok=True)
            source=tar.extractfile(member)
            if source is None:
                raise ValueError("Missing tar file body")
            with source:
                copy_bounded(source,path,member.size,files[name]["sha256"])
    if seen!=files.keys():
        raise ValueError("Incomplete tar")
    actual={p.relative_to(root).as_posix() for p in root.rglob("*") if p.is_file()}
    if actual!=seen or any(p.is_symlink() for p in root.rglob("*")):
        raise ValueError("Unexpected extracted files")
    for name,row in files.items():
        path=root/name
        if path.stat().st_size!=row["bytes"] or digest(path)!=row["sha256"]:
            raise ValueError("Extracted file changed")


def prepare(archive,output,checkout,run,handoff,sha,expected_schema):
    if expected_schema not in {"0006","0009"}:
        raise ValueError("Expected reviewed research schema")
    if not re.fullmatch(r"[0-9a-f]{40}",checkout) or not re.fullmatch(r"[1-9][0-9]{0,19}",run) or not re.fullmatch(SHA,handoff) or not re.fullmatch(SHA,sha):
        raise ValueError("Expected independently approved identity")
    if output.exists() or output.is_symlink():
        raise ValueError("Output must be a new directory")
    parent=output.parent.resolve(strict=True)
    with tempfile.TemporaryDirectory(prefix="rhmath-pages-prepare-",dir=parent) as folder:
        work=Path(folder)
        unpack_outer(archive,work,sha)
        inventory=read_inventory(work/"pages-inventory.json",checkout,run,handoff)
        root=work/"site"
        root.mkdir()
        unpack_site(work/"pages-site.tar.gz",root,inventory)
        release=json.loads((root/"open-math-release.json").read_bytes(),object_pairs_hook=unique)
        if (release.get("revision")!=checkout or release.get("openMathSchema")!=expected_schema
                or release.get("homepage")!="ruoshui-toolbox" or release.get("rhCollection")!="retired"):
            raise ValueError("Extracted release identity mismatch")
        # No overwrite even if another process creates output during verification.
        output.mkdir()
        try:
            for p in root.iterdir():
                shutil.move(str(p),output/p.name)
        except BaseException:
            shutil.rmtree(output)
            raise
        return {"scope":"verified-extracted-pages-preview-not-release","checkout":checkout,"workflowRun":run,
                "artifactSha256":sha,"handoffManifestSha256":handoff,"openMathSchema":expected_schema,"files":len(inventory["files"]),
                "totalBytes":inventory["totalBytes"],"releaseReady":False,"remoteWriteAllowed":False}


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("artifact_zip",type=Path)
    parser.add_argument("output",type=Path)
    parser.add_argument("--checkout",required=True)
    parser.add_argument("--run",required=True)
    parser.add_argument("--handoff-sha256",required=True)
    parser.add_argument("--artifact-sha256",required=True)
    parser.add_argument("--schema",required=True,choices=["0006","0009"])
    args=parser.parse_args()
    print(json.dumps(prepare(args.artifact_zip,args.output,args.checkout,args.run,args.handoff_sha256,args.artifact_sha256,args.schema)))
