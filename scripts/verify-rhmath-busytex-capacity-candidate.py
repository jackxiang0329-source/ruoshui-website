"""Fail closed on candidate WASM static capacity; does not certify a browser compile."""
import hashlib
import json
import os
from pathlib import Path
import sys
from rhmath_compile_diagnostics import inspect_wasm_memory, MAX_WASM_BYTES

def check(root):
    if not root.is_absolute() or root.is_symlink() or not root.is_dir():
        raise ValueError("Invalid candidate directory")
    limits = {"busytex.js": 8*1024*1024, "busytex.wasm": MAX_WASM_BYTES,
              "versions.txt": 16384, "LICENSE": 128*1024,
              "upstream-source.tar.gz": 64*1024*1024}
    if {p.name for p in root.iterdir()} != set(limits):
        raise ValueError("Unexpected candidate directory entries")
    files = {}
    for name, limit in limits.items():
        p = root / name
        if not p.is_file() or p.is_symlink() or not 0 < p.stat().st_size <= limit:
            raise ValueError("Candidate asset out of bounds: " + name)
        raw = p.read_bytes()
        if not 0 < len(raw) <= limit:
            raise ValueError("Candidate asset changed")
        files[name] = {"bytes": len(raw), "sha256": hashlib.sha256(raw).hexdigest()}
        if name == "busytex.wasm":
            declaration = inspect_wasm_memory(raw)
    memories = declaration.get("memories", [])
    if declaration.get("status") != "declared" or len(memories) != 1:
        raise ValueError("Expected exactly one static WASM memory")
    m = memories[0]
    if (m.get("origin"), m.get("minimumBytes"), m.get("maximumBytes"), m.get("shared")) != ("defined", 67108864, 805306368, False):
        raise ValueError("Unexpected candidate memory declaration")
    result = {
        "schema": "rhmath-busytex-capacity-candidate/1",
        "sourceCommit": "d45c17bf9e9cff60b1092024730561b51777d453",
        "nativeRelease": "build_native_65ee595ef82aa3dd324db210cd0d2827cc0d426e_31380263152_1",
        "emscripten": "5.0.4",
        "checkout": os.environ.get("GITHUB_SHA", ""),
        "files": files,
        "memory": declaration,
        "scope": "Source-link candidate only. No compatible data package, real browser compile, production promotion, or claim of deterministic reproduction."
    }
    with (root / "candidate.json").open("x", encoding="utf-8") as f:
        json.dump(result, f, indent=2, sort_keys=True)
    print(json.dumps(result, sort_keys=True))

if __name__ == "__main__":
    check(Path(sys.argv[1]))
