"""Local disk fixture for actual experimental bytes; no R2 connection or install entrypoint."""
import argparse
import base64
import hashlib
import importlib.util
import json
from pathlib import Path
import shutil

from botocore.exceptions import ClientError
from capacity_delivery import verify_delivery, CANDIDATE_VERSION, BASELINE_VERSION

ROOT = Path(__file__).resolve().parents[2]
SPEC = importlib.util.spec_from_file_location("fixed_installer", ROOT / "scripts/install-rh-unified-r2.py")
INSTALLER = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(INSTALLER)

BUCKET = "local-fixture-never-remote"
CHUNK = 1024 * 1024


class LocalObjects:
    """Only accepts the already verified candidate fixture's exact keys."""
    def __init__(self, root, rows):
        if not root.is_absolute():
            raise ValueError("Absolute local fixture path required")
        root.mkdir(mode=0o700)
        self.root = root
        self.rows = {row["key"]: row for row in rows}
        self.created = {}
        self.puts = 0
        self.gets = 0

    def _row(self, bucket, key):
        if bucket != BUCKET or key not in self.rows or not key.startswith(CANDIDATE_VERSION + "/"):
            raise ValueError("Outside candidate fixture namespace")
        return self.rows[key]

    def path(self, key):
        self._row(BUCKET, key)
        path = self.root / key
        if not path.resolve().is_relative_to(self.root.resolve()):
            raise ValueError("Outside local fixture root")
        return path

    def get_object(self, *, Bucket, Key):
        row = self._row(Bucket, Key)
        self.gets += 1
        if Key not in self.created:
            raise ClientError({"Error":{"Code":"NoSuchKey"}, "ResponseMetadata":{"HTTPStatusCode":404}}, "GetObject")
        path = self.path(Key)
        return {"Body":path.open("rb"), "ContentLength":path.stat().st_size,
                "ContentType":row["contentType"], "Metadata":self.created[Key],
                "ResponseMetadata":{"HTTPStatusCode":200}}

    def put_object(self, *, Bucket, Key, Body, ContentLength, ContentType, Metadata, ContentMD5, IfNoneMatch):
        row = self._row(Bucket, Key)
        self.puts += 1
        if (IfNoneMatch != "*" or ContentLength != row["bytes"] or ContentType != row["contentType"]
                or Metadata != row["customMetadata"]):
            raise RuntimeError("Incorrect create-only object request")
        path = self.path(Key)
        if path.exists() or Key in self.created:
            raise ClientError({"Error":{"Code":"PreconditionFailed"}, "ResponseMetadata":{"HTTPStatusCode":412}}, "PutObject")
        path.parent.mkdir(parents=True, exist_ok=True)
        sha, md5, size = hashlib.sha256(), hashlib.md5(usedforsecurity=False), 0
        with path.open("xb") as dest:
            while chunk := Body.read(CHUNK):
                size += len(chunk)
                if size > ContentLength:
                    raise RuntimeError("Oversize object write")
                sha.update(chunk)
                md5.update(chunk)
                dest.write(chunk)
        if size != ContentLength or sha.hexdigest() != row["sha256"] or base64.b64encode(md5.digest()).decode("ascii") != ContentMD5:
            raise RuntimeError("Transport byte identity mismatch")
        self.created[Key] = dict(Metadata)


def candidate_rows(evidence):
    # Construct internal test rows only from freshly verified local bytes.
    # Never serialize an installable plan or invoke the real install CLI.
    rows = []
    for item in evidence["resources"]:
        name = item["name"]
        key = item["candidatePath"]
        if key != CANDIDATE_VERSION + "/" + item["sha256"] + "/" + name:
            raise ValueError("Invalid candidate key")
        if item["baselinePath"].startswith(CANDIDATE_VERSION + "/") or not item["baselinePath"].startswith(BASELINE_VERSION + "/"):
            raise ValueError("Invalid baseline namespace")
        rows.append({"name":name,"key":key,"bytes":item["bytes"],"sha256":item["sha256"],
                     "contentType":"application/javascript" if name.endswith(".js") else "application/wasm" if name.endswith(".wasm") else "application/octet-stream",
                     "customMetadata":{"sha256":item["sha256"],"release":CANDIDATE_VERSION}})
    if len(rows) != 15 or len({row["key"] for row in rows}) != 15:
        raise ValueError("Expected exactly fifteen independent candidate resources")
    return rows


def require_refusal(action):
    try:
        action()
    except (RuntimeError, ValueError):
        return
    raise AssertionError("Expected refusal")


def audit(directory, pair_directory, store):
    evidence = verify_delivery(directory, pair_directory)
    rows = candidate_rows(evidence)
    fixture = LocalObjects(store, rows)
    results = []
    for row in rows:
        first = INSTALLER.install_object(fixture, BUCKET, directory, row)
        second = INSTALLER.install_object(fixture, BUCKET, directory, row)
        if (first, second) != ("created-verified", "existing-verified"):
            raise AssertionError("Unexpected transport result")
        results.append({"name":row["name"],"bytes":row["bytes"],"sha256":row["sha256"],
                        "initial":first,"repeat":second})
        print("PASS: actual local transport and repeated readback",row["name"],row["bytes"],flush=True)
    if fixture.puts != 15:
        raise AssertionError("Repeat install attempted additional writes")
    # The fixture must never accept a baseline key even for identical shared bytes.
    require_refusal(lambda: fixture.get_object(Bucket=BUCKET, Key=evidence["resources"][0]["baselinePath"]))
    victim = next(row for row in rows if row["name"]=="busytex.wasm")
    path = fixture.path(victim["key"])
    with path.open("r+b") as handle:
        byte = handle.read(1)
        handle.seek(0)
        handle.write(bytes([byte[0]^1]))
    bad_hash = hashlib.sha256(path.read_bytes()).hexdigest()
    require_refusal(lambda: INSTALLER.install_object(fixture, BUCKET, directory, victim))
    if fixture.puts != 15 or hashlib.sha256(path.read_bytes()).hexdigest() != bad_hash:
        raise AssertionError("Corrupt object was overwritten")
    # Restore only the isolated local fixture, not through the installer.
    shutil.copyfile(directory/victim["name"],path)
    if not INSTALLER.read_verified(fixture, BUCKET, victim):
        raise AssertionError("Restored local fixture did not verify")
    print("PASS: cross-version key rejected; corrupt existing object refused without overwrite",flush=True)
    return {"schema":1,"scope":"actual bytes in local object-store fixture; not real R2",
            "releaseReady":False,"remoteWriteAllowed":False,"complete":True,
            "retainedSource":evidence["retainedSource"],"candidateVersion":CANDIDATE_VERSION,
            "totalBytes":evidence["totalBytes"],"createOnlyWrites":fixture.puts,
            "baselineKeyRejected":True,"corruptExistingRejected":True,"resources":results}


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    for name in ("directory","pair_directory","store","output"):
        parser.add_argument(name,type=Path)
    args=parser.parse_args()
    if not __debug__:
        raise RuntimeError("Assertions must be enabled")
    report=audit(args.directory,args.pair_directory,args.store)
    with args.output.open("x",encoding="utf-8") as handle:
        json.dump(report,handle,indent=2)
        handle.write("\n")
    print("PASS: all 15 real local objects; no remote connection or release authorization",flush=True)

if __name__=="__main__":
    main()
