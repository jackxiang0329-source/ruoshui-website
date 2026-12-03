"""Seal and verify a private RHMath deployment bundle; never deploy or load images."""
import argparse
import hashlib
import json
import re
import stat
from pathlib import Path

MANIFEST = "delivery.json"
IMAGE_ARCHIVE = "native-image.tar.gz"
LIMIT_FILES = 100000
LIMIT_BYTES = 32 * 1024 ** 3
REQUIRED = {
    IMAGE_ARCHIVE, "environment.json", "acceptance.json",
    "site/latex.html", "site/static/latex/workbench.js",
    "gateway/native_bridge.py", "gateway/native_service.py", "gateway/native_upload.py",
    "gateway/native_delivery.py", "gateway/private-nginx.conf.example",
    "gateway/native_sync_gateway.py", "gateway/native_sync_query.py",
}


def read_json(path, limit=32 * 1024 * 1024):
    with path.open("rb") as stream:
        data = stream.read(limit + 1)
    if len(data) > limit:
        raise ValueError("Oversized JSON metadata")
    return json.loads(data)


def safe_name(name):
    return (isinstance(name, str) and 0 < len(name.encode("utf-8")) <= 1024
            and not any(ord(c) < 32 or ord(c) == 127 or c == "\\" for c in name)
            and all(p not in ("", ".", "..") for p in name.split("/")))


def scan(root):
    if root.is_symlink() or not root.is_dir():
        raise ValueError("Bundle root must be a real directory")
    files = {}
    total = 0
    for p in root.rglob("*"):
        name = p.relative_to(root).as_posix()
        mode = p.lstat().st_mode
        if not safe_name(name) or stat.S_ISLNK(mode):
            raise ValueError("Invalid bundle path or symlink")
        if stat.S_ISDIR(mode):
            continue
        if not stat.S_ISREG(mode):
            raise ValueError("Non-regular bundle entry")
        if name == MANIFEST:
            continue
        size = p.stat().st_size
        total += size
        if len(files) >= LIMIT_FILES or total > LIMIT_BYTES:
            raise ValueError("Bundle exceeds file or size limits")
        with p.open("rb") as stream:
            sha = hashlib.file_digest(stream, "sha256").hexdigest()
        files[name] = {"bytes": size, "sha256": sha}
    if not REQUIRED <= files.keys() or files[IMAGE_ARCHIVE]["bytes"] == 0:
        raise ValueError("Incomplete delivery bundle")
    return files


def evidence(root):
    lock = read_json(root / "environment.json", 65536)
    accepted = read_json(root / "acceptance.json", 262144)
    if (not isinstance(lock, dict) or lock.get("schema") != 1
            or lock.get("release") != "2026" or lock.get("scheme") != "scheme-full"
            or not re.fullmatch(r"sha256:[a-f0-9]{64}", str(lock.get("imageId", "")))
            or not re.fullmatch(r"[a-f0-9]{64}", str(lock.get("tlpdbSha256", "")))):
        raise ValueError("Invalid environment lock")
    if (not isinstance(accepted, dict) or accepted.get("schema") != 1
            or accepted.get("candidate") != lock
            or accepted.get("compatibilityMatrix") != "passed"
            or accepted.get("eligibleForManualReview") is not True
            or accepted.get("blockers") != [] or accepted.get("activated") is not False):
        raise ValueError("Missing successful compatibility review for this image")
    return lock


def make_manifest(root, commit, run_id):
    if not re.fullmatch(r"[a-f0-9]{40}", commit) or not re.fullmatch(r"[0-9]{1,20}", run_id):
        raise ValueError("Invalid source commit or workflow run ID")
    files = scan(root)
    lock = evidence(root)
    return {"schema": 1, "sourceCommit": commit, "workflowRunId": run_id,
            "imageId": lock["imageId"], "tlpdbSha256": lock["tlpdbSha256"],
            "files": files}


def seal(root, commit, run_id):
    manifest = make_manifest(root, commit, run_id)
    # Never overwrite a previous review.
    with (root / MANIFEST).open("x", encoding="utf-8") as stream:
        json.dump(manifest, stream, ensure_ascii=False, sort_keys=True, indent=2)
        stream.write("\n")
    return manifest


def verify(root):
    if root.is_symlink() or not root.is_dir():
        raise ValueError("Invalid bundle root")
    path = root / MANIFEST
    if path.is_symlink() or not path.is_file():
        raise ValueError("Missing regular delivery manifest")
    manifest = read_json(path)
    if (not isinstance(manifest, dict) or manifest.get("schema") != 1
            or not isinstance(manifest.get("sourceCommit"), str)
            or not isinstance(manifest.get("workflowRunId"), str)):
        raise ValueError("Invalid delivery manifest")
    actual = make_manifest(root, manifest["sourceCommit"], manifest["workflowRunId"])
    if actual != manifest:
        raise ValueError("Delivery files or environment metadata changed")
    return actual


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("bundle", type=Path)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--seal", action="store_true")
    mode.add_argument("--verify", action="store_true")
    mode.add_argument("--verify-image", action="store_true")
    parser.add_argument("--commit")
    parser.add_argument("--run-id")
    args = parser.parse_args()
    if args.seal:
        result = seal(args.bundle, args.commit or "", args.run_id or "")
    else:
        result = verify(args.bundle)
        if args.verify_image:
            from native_bridge import verify_native_environment
            verify_native_environment(result["imageId"], args.bundle / "environment.json")
    print(json.dumps({k: v for k, v in result.items() if k != "files"}, sort_keys=True))
    print("Verified/sealed file count:", len(result["files"]))


if __name__ == "__main__":
    main()
