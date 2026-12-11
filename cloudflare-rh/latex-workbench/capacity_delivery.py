"""Local-only resource delivery evidence; deliberately incompatible with the R2 installer."""
import argparse
import json
from pathlib import Path
import stat

from capacity_candidate import candidate_identities, fixed_assets, identity

CANDIDATE_VERSION = "texlyre-busytex-assets-v1.4.1-rhmath-zh-capacity1g-exp-v1"
BASELINE_VERSION = "texlyre-busytex-assets-v1.4.1-rhmath-zh-v1"
PAIR = {
    "busytex.js": {"bytes": 271048, "sha256": "0a2d57a5801e6600aba9a66f3700297204c48f4213d2ca3b00d17d7f5f0cde08"},
    "busytex.wasm": {"bytes": 32504998, "sha256": "9c80dded59647dadc5f20ce6e59d4153337dbe4d40180d0410fbd9133df6a06c"},
}
NAMES = frozenset(("busytex_worker.js", "busytex_pipeline.js", "busytex.js", "busytex.wasm",
                   "texlive-basic.js", "texlive-basic.data", "texlive-recommended.js",
                   "texlive-recommended.data", "texlive-extra.js", "texlive-extra.data",
                   "biber.js", "biber.wasm", "biber.data", "texlive-rhmath-zh.js", "texlive-rhmath-zh.data"))

def verified_retention_receipt(directory, pair):
    path = directory / "retention-receipt.json"
    before = identity(path, 8192)
    def unique_keys(items):
        result = {}
        for key, value in items:
            if key in result:
                raise ValueError("Duplicate retention receipt key")
            result[key] = value
        return result
    receipt = json.loads(path.read_text(encoding="utf-8"), object_pairs_hook=unique_keys)
    expected = {"schema":1,"scope":"verified-experimental-retention-not-release",
                "originalRun":48569124184,"originalArtifact":16418209599,
                "originalHead":"8395828ed5afd3766dcc155485090da062e6103b",
                "retentionRun":"48808947864","retentionCommit":"2a9b539241abc721d0696583affeb085afbb31da",
                "candidate":pair,"wasmDeclaredMaximumBytes":1073741824,
                "releaseReady":False,"remoteInstallAllowed":False}
    # Canonical JSON comparison distinguishes booleans from integers and forbids extra keys.
    if json.dumps(receipt,sort_keys=True) != json.dumps(expected,sort_keys=True):
        raise ValueError("Unexpected retention receipt identity or scope")
    if identity(path,8192) != before:
        raise ValueError("Retention receipt changed")
    return {"run":48808947864,"artifact":16535541747,"receiptSha256":before["sha256"],
            "originalRun":48569124184,"originalArtifact":16418209599}

def verify_delivery(directory, pair_directory):
    if not directory.is_absolute() or not stat.S_ISDIR(directory.lstat().st_mode):
        raise ValueError("Expected a real absolute resource directory")
    fixed = fixed_assets()
    if set(fixed) != NAMES:
        raise ValueError("Unexpected baseline resource names")
    pair = candidate_identities(pair_directory, fixed)
    if pair != PAIR:
        raise ValueError("Unexpected experimental pair identities")
    retention = verified_retention_receipt(pair_directory, pair)
    pins = {**fixed, **pair}
    if {p.name for p in directory.iterdir()} != NAMES:
        raise ValueError("Resource directory must contain exactly the 15 fixed files")
    entries = []
    for name, pin in sorted(pins.items()):
        path = directory / name
        if path.resolve().parent != directory.resolve() or identity(path, pin["bytes"]) != pin:
            raise ValueError("Resource identity mismatch: " + name)
        entries.append({"name": name, **pin,
                        "candidatePath": CANDIDATE_VERSION + "/" + pin["sha256"] + "/" + name,
                        "baselinePath": BASELINE_VERSION + "/" + fixed[name]["sha256"] + "/" + name})
    # Evidence only, deliberately no release/objects/key/customMetadata installer schema.
    if any(row["candidatePath"] == row["baselinePath"] for row in entries):
        raise ValueError("Candidate namespace overlaps baseline")
    if candidate_identities(pair_directory, fixed) != pair:
        raise ValueError("Pair changed during delivery verification")
    if verified_retention_receipt(pair_directory, pair) != retention:
        raise ValueError("Retention receipt changed during verification")
    return {"schema": 1, "scope": "local-capacity-delivery-evidence-not-installable",
            "retainedSource": retention,
            "candidateVersion": CANDIDATE_VERSION, "baselineVersion": BASELINE_VERSION,
            "wasmDeclaredMaximumBytes": 1073741824, "releaseReady": False, "remoteWriteAllowed": False,
            "resources": entries, "totalBytes": sum(row["bytes"] for row in entries)}

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    parser.add_argument("pair_directory", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    report = verify_delivery(args.directory, args.pair_directory)
    with args.output.open("x", encoding="utf-8") as handle:
        json.dump(report, handle, indent=2)
        handle.write("\n")
    print("PASS: isolated candidate delivery evidence", len(report["resources"]), report["totalBytes"], "bytes; no remote write")

if __name__ == "__main__":
    main()
