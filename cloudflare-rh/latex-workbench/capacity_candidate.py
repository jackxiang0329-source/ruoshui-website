"""Local-only experimental engine identity. Never produces a production manifest."""
import hashlib
import json
from pathlib import Path
import re
import stat
import subprocess

ROOT = Path(__file__).resolve().parents[2]
PAIR = {"busytex.js": 2 * 1024 * 1024, "busytex.wasm": 128 * 1024 * 1024}
SCOPE = "experimental-engine-pair-not-release"


def identity(path, limit):
    info = path.lstat()
    if not stat.S_ISREG(info.st_mode) or not 0 < info.st_size <= limit:
        raise ValueError("Invalid experimental artifact file: " + path.name)
    digest = hashlib.sha256()
    size = 0
    with path.open("rb") as handle:
        while chunk := handle.read(1024 * 1024):
            size += len(chunk)
            if size > info.st_size:
                raise ValueError("Experimental artifact changed")
            digest.update(chunk)
    if size != info.st_size:
        raise ValueError("Experimental artifact changed")
    return {"bytes": size, "sha256": digest.hexdigest()}


def fixed_assets():
    # Read only the repository's committed pins, not a served manifest.
    result = subprocess.run(
        ["node", "--input-type=module", "-e",
         "import {ASSETS} from './cloudflare-rh/latex-workbench/quick/unified-runtime-pins.mjs';console.log(JSON.stringify(ASSETS))"],
        cwd=ROOT, check=True, capture_output=True, text=True, timeout=30)
    return json.loads(result.stdout)


def candidate_identities(directory, baseline):
    if not directory.is_absolute() or not stat.S_ISDIR(directory.lstat().st_mode):
        raise ValueError("Expected an absolute real experimental artifact directory")
    sums = directory / "SHA256SUMS"
    identity(sums, 512)
    lines = sums.read_text(encoding="ascii").splitlines()
    expected = {}
    for line in lines:
        match = re.fullmatch(r"([0-9a-f]{64})  (busytex\.js|busytex\.wasm)", line)
        if not match or match[2] in expected:
            raise ValueError("Invalid experimental pair checksum list")
        expected[match[2]] = match[1]
    if set(expected) != set(PAIR):
        raise ValueError("Incomplete experimental pair")
    actual = {name: identity(directory / name, limit) for name, limit in PAIR.items()}
    for name in PAIR:
        if actual[name]["sha256"] != expected[name] or actual[name]["sha256"] == baseline[name]["sha256"]:
            raise ValueError("Experimental pair checksum mismatch or baseline reuse: " + name)
    # The Node verifier checks the actual module declaration, not textual claims.
    subprocess.run(["node", str(ROOT / "scripts/verify-rh-busytex-memory.mjs"),
                    str(directory / "busytex.wasm"), "1073741824"], check=True, timeout=120)
    if any(identity(directory / name, limit) != actual[name] for name, limit in PAIR.items()):
        raise ValueError("Experimental artifact changed during verification")
    return actual


def expected_runtime(directory, baseline_manifest, names):
    fixed = fixed_assets()
    pins = {name: fixed[name] for name in names}
    if baseline_manifest != pins:
        raise ValueError("Served baseline provenance differs from committed fixed pins")
    candidate = candidate_identities(directory, pins)
    return {**pins, **candidate}
