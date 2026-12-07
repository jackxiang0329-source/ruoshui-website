"""Local resource transfer integrity; not a signature or immutable-host guarantee."""
import argparse
import hashlib
import json
import os
from pathlib import Path
from texlive_server import build_index, engine_index, ENGINE_TEX_ORDER, open_resource, readiness

MAX_REPORT = 64 * 1024 * 1024
MAX_ROUTES = 200000
MAX_TOTAL_BYTES = 24 * 1024 * 1024 * 1024


def identity(path):
    handle, size = open_resource(path)
    with handle:
        digest = hashlib.sha256()
        remaining = size
        while remaining:
            chunk = handle.read(min(1024 * 1024, remaining))
            if not chunk:
                raise ValueError("Resource truncated")
            digest.update(chunk)
            remaining -= len(chunk)
        if handle.read(1):
            raise ValueError("Resource grew during hashing")
    return {"bytes": size, "sha256": digest.hexdigest()}


def snapshot(root, release):
    root = Path(root).resolve(strict=True)
    collisions = {}
    index = build_index(root, collisions)
    routes = {"default": index}
    routes.update({engine: engine_index(index, collisions, root, engine)
                   for engine in ENGINE_TEX_ORDER})
    if not index or len(index) > MAX_ROUTES:
        raise ValueError("Resource route count exceeds limit or empty")
    readiness(index, release, routes["xe"])
    # Each engine may select a different file with the same basename.
    selected = {path for index in routes.values() for path in index.values()}
    if len(selected) > 4 * MAX_ROUTES:
        raise ValueError("Excessive selected resource files")
    files = {}
    total = 0
    for path in sorted(selected):
        rel = path.relative_to(root).as_posix()
        info = identity(path)
        total += info["bytes"]
        if total > MAX_TOTAL_BYTES:
            raise ValueError("Resource byte budget exceeded")
        files[rel] = info
    # Bind not only bytes but actual per-engine collision choices.
    mapping = {}
    for engine, index in routes.items():
        digest = hashlib.sha256()
        for name, path in sorted(index.items()):
            rel = path.relative_to(root).as_posix()
            digest.update(json.dumps([name, rel], ensure_ascii=True, separators=(",", ":")).encode("ascii")+b"\n")
        mapping[engine] = {"count": len(index), "sha256": digest.hexdigest()}
    return {"schema": 1, "kind": "rhmath-local-resource-integrity", "release": 2026,
            "releaseFile": identity(release), "totalBytes": total, "routes": mapping, "files": files}


def write_snapshot(root, release, manifest):
    report = snapshot(root, release)
    body = (json.dumps(report, ensure_ascii=True, sort_keys=True, separators=(",", ":"))+"\n").encode("ascii")
    if len(body) > MAX_REPORT:
        raise ValueError("Resource report exceeds limit")
    # Do not overwrite an existing transfer manifest.
    with Path(manifest).open("xb") as handle:
        handle.write(body)
    return report


def verify_snapshot(root, release, manifest):
    with Path(manifest).open("rb") as handle:
        body = handle.read(MAX_REPORT + 1)
    if not body or len(body) > MAX_REPORT:
        raise ValueError("Invalid resource report size")
    expected = json.loads(body)
    actual = snapshot(root, release)
    if expected != actual:
        raise ValueError("Resource integrity mismatch: tree, release, routing or file bytes changed")
    return actual


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mode", choices=("write", "verify"))
    parser.add_argument("root", type=Path)
    parser.add_argument("release", type=Path)
    parser.add_argument("manifest", type=Path)
    args = parser.parse_args()
    action = write_snapshot if args.mode == "write" else verify_snapshot
    report = action(args.root, args.release, args.manifest)
    print(json.dumps({"mode": args.mode, "files": len(report["files"]), "bytes": report["totalBytes"],
                      "routes": report["routes"], "scope": "Selected local resource bytes and routing only; not signed."}))


if __name__ == "__main__":
    main()
