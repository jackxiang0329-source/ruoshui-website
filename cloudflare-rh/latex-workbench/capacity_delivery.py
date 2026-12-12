"""Local-only resource delivery evidence; deliberately incompatible with the R2 installer."""
import argparse
import json
import re
from pathlib import Path
import stat
import hashlib

from capacity_candidate import candidate_identities, fixed_assets, identity

CANDIDATE_VERSION = "texlyre-busytex-assets-v1.4.1-rhmath-zh-capacity1g-exp-v2"
BASELINE_VERSION = "texlyre-busytex-assets-v1.4.1-rhmath-zh-v1"
PAIR = {
    "busytex.js": {"bytes": 271048, "sha256": "0a2d57a5801e6600aba9a66f3700297204c48f4213d2ca3b00d17d7f5f0cde08"},
    "busytex.wasm": {"bytes": 32504998, "sha256": "9c80dded59647dadc5f20ce6e59d4153337dbe4d40180d0410fbd9133df6a06c"},
}
BASELINE_NAMES = frozenset(("busytex_worker.js", "busytex_pipeline.js", "busytex.js", "busytex.wasm",
                   "texlive-basic.js", "texlive-basic.data", "texlive-recommended.js",
                   "texlive-recommended.data", "texlive-extra.js", "texlive-extra.data",
                   "biber.js", "biber.wasm", "biber.data", "texlive-rhmath-zh.js", "texlive-rhmath-zh.data"))

PREVIEW_EXTRA = {"busytex_biber.js": {"bytes":3688,"sha256":"e1a3ff55a120e392d3a7ef27f1bff1978c7a9d5978999296e39e1cfeac01d923"}}
NAMES = BASELINE_NAMES | frozenset(PREVIEW_EXTRA)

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
    if set(fixed) != BASELINE_NAMES:
        raise ValueError("Unexpected baseline resource names")
    pair = candidate_identities(pair_directory, fixed)
    if pair != PAIR:
        raise ValueError("Unexpected experimental pair identities")
    retention = verified_retention_receipt(pair_directory, pair)
    pins = {**fixed, **pair, **PREVIEW_EXTRA}
    if {p.name for p in directory.iterdir()} != NAMES:
        raise ValueError("Resource directory must contain exactly the 16 fixed files")
    entries = []
    for name, pin in sorted(pins.items()):
        path = directory / name
        if path.resolve().parent != directory.resolve() or identity(path, pin["bytes"]) != pin:
            raise ValueError("Resource identity mismatch: " + name)
        entries.append({"name": name, **pin,
                        "candidatePath": CANDIDATE_VERSION + "/" + pin["sha256"] + "/" + name,
                        "baselinePath": (BASELINE_VERSION + "/" + fixed[name]["sha256"] + "/" + name) if name in fixed else None})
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

# Fixed acceptance matrix. A receipt never authorizes deployment or writes.
BRIDGE_TRIALS = {
    "desktop-xe": ("xelatex",1280,900,False),
    "mobile-xe": ("xelatex",390,844,False),
    "narrow-xe-cold": ("xelatex",320,844,False),
    "desktop-lua": ("lualatex",1280,900,False),
    "mobile-lua": ("lualatex",390,844,False),
    "desktop-lua-cold-2": ("lualatex",1280,900,False),
    "mobile-lua-cold-2": ("lualatex",390,844,False),
    "narrow-lua-cold": ("lualatex",320,844,False),
    "mobile-lua-cancel-retry": ("lualatex",390,844,True),
}
BRIDGE_FONTS = frozenset(("FandolSong-Regular","FandolSong-Bold","FandolHei-Regular",
                         "FandolHei-Bold","FandolKai-Regular","FandolFang-Regular"))

def verify_bridge_acceptance(report_path, pair_directory, checkout, run):
    """Bind a real CI report to fixed bytes, checkout and exact trial matrix."""
    if not re.fullmatch(r"[0-9a-f]{40}", checkout) or not re.fullmatch(r"[1-9][0-9]{0,19}", run):
        raise ValueError("Invalid expected checkout or workflow run")
    before = identity(report_path, 65536)
    raw = report_path.read_bytes()
    if len(raw) != before["bytes"] or hashlib.sha256(raw).hexdigest() != before["sha256"]:
        raise ValueError("Bridge report changed while reading")
    def unique(items):
        result = {}
        for key, value in items:
            if key in result:
                raise ValueError("Duplicate bridge report key")
            result[key] = value
        return result
    report = json.loads(raw, object_pairs_hook=unique)
    fixed = fixed_assets()
    if set(fixed) != BASELINE_NAMES:
        raise ValueError("Unexpected baseline resource names")
    pair = candidate_identities(pair_directory, fixed)
    if pair != PAIR:
        raise ValueError("Unexpected experimental pair")
    retention = verified_retention_receipt(pair_directory, pair)
    pins = {**fixed, **pair, **PREVIEW_EXTRA}
    served = {"resources":len(pins),"bytes":sum(v["bytes"] for v in pins.values())}
    expected = {"schema":2,"scope":"experimental loopback main-site bridge",
                "candidate":pair,"retainedSource":retention,"checkout":checkout,"workflowRun":run,
                "releaseReady":False,"remoteWriteAllowed":False,"complete":True,
                "servedBefore":served,"servedAfter":served}
    if not isinstance(report,dict) or set(report)!=set(expected)|{"trials"} or any(
            json.dumps(report[k],sort_keys=True)!=json.dumps(v,sort_keys=True) for k,v in expected.items()):
        raise ValueError("Bridge report identity, scope or resource coverage mismatch")
    trials = report["trials"]
    if not isinstance(trials,dict) or set(trials)!=set(BRIDGE_TRIALS):
        raise ValueError("Incomplete bridge acceptance matrix")
    for name,(engine,width,height,cancelled) in BRIDGE_TRIALS.items():
        row = trials[name]
        if not isinstance(row,dict) or set(row)!={"status","pdfBytes","pdfSha256","cancelledBeforeRetry","engine","viewport","elapsedMs","embeddedFonts"}:
            raise ValueError("Invalid trial fields: "+name)
        fonts = row["embeddedFonts"]
        if (row["status"]!="pass" or row["engine"]!=engine or row["cancelledBeforeRetry"] is not cancelled
                or json.dumps(row["viewport"],sort_keys=True)!=json.dumps({"width":width,"height":height},sort_keys=True)
                or type(row["pdfBytes"]) is not int or not 8<row["pdfBytes"]<=256*1024*1024
                or not isinstance(row["pdfSha256"],str) or not re.fullmatch(r"[0-9a-f]{64}",row["pdfSha256"])
                or type(row["elapsedMs"]) is not int or not 0<row["elapsedMs"]<=3600000
                or not isinstance(fonts,list) or not all(isinstance(v,str) for v in fonts)
                or len(set(fonts))!=len(fonts) or not BRIDGE_FONTS<=set(fonts)):
            raise ValueError("Bridge trial failed contract: "+name)
    if identity(report_path,65536)!=before or candidate_identities(pair_directory,fixed)!=pair or verified_retention_receipt(pair_directory,pair)!=retention:
        raise ValueError("Bridge evidence changed")
    return {"schema":1,"scope":"verified-local-bridge-receipt-not-release",
            "candidateVersion":CANDIDATE_VERSION,"rollbackVersion":BASELINE_VERSION,
            "checkout":checkout,"workflowRun":run,"reportSha256":before["sha256"],
            "retainedSource":retention,"trialCount":len(trials),"resources":served,
            "candidatePins":pins,"rollbackPins":fixed,
            "releaseReady":False,"remoteWriteAllowed":False}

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
