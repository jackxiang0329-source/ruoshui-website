"""Verify a downloaded preview handoff against independently supplied identity; no network writes."""
import argparse
import hashlib
import importlib.util
import json
from pathlib import Path
import re
import subprocess

spec=importlib.util.spec_from_file_location("preview_installer",Path(__file__).with_name("install-rh-capacity-preview-r2.py"))
installer=importlib.util.module_from_spec(spec)
spec.loader.exec_module(installer)
from capacity_delivery import NAMES, BRIDGE_FONTS
from capacity_candidate import identity

PAIR_FILES={"busytex.js","busytex.wasm","SHA256SUMS","retention-receipt.json"}
EVIDENCE_FILES={"result.json","verified-bridge-receipt.json","preview-install-plan.json","preview-tls.json"}
LIMIT=1024*1024*1024


def unique(items):
    result={}
    for key,value in items:
        if key in result:
            raise ValueError("Duplicate manifest key")
        result[key]=value
    return result


def read_json(path,limit=131072):
    before=identity(path,limit)
    raw=path.read_bytes()
    if len(raw)!=before["bytes"] or hashlib.sha256(raw).hexdigest()!=before["sha256"]:
        raise ValueError("JSON changed")
    return json.loads(raw,object_pairs_hook=unique),before


def verify_tls(report):
    expected={"scope":"isolated-local-tls-preview-not-cloudflare","origin":"https://capacity-fixture.rhmath.pages.dev",
              "releaseReady":False,"remoteWriteAllowed":False,"complete":True}
    if set(report)!=set(expected)|{"trials"} or any(json.dumps(report[k])!=json.dumps(v) for k,v in expected.items()):
        raise ValueError("TLS scope invalid")
    trials=report["trials"]
    if set(trials)!={"preview-xe","preview-lua","reject-baseline"} or trials["reject-baseline"]!={"status":"pass"}:
        raise ValueError("TLS matrix invalid")
    for name,engine,viewport in [("preview-xe","xelatex",{"width":1280,"height":900}),("preview-lua","lualatex",{"width":390,"height":844})]:
        row=trials[name]
        if (set(row)!={"status","pdfBytes","pdfSha256","cancelledBeforeRetry","engine","viewport","elapsedMs","embeddedFonts"}
                or row["status"]!="pass" or row["engine"]!=engine or row["viewport"]!=viewport
                or row["cancelledBeforeRetry"] is not False or type(row["pdfBytes"]) is not int or not 8<row["pdfBytes"]<=256*1024*1024
                or not isinstance(row["pdfSha256"],str) or not re.fullmatch(r"[0-9a-f]{64}",row["pdfSha256"])
                or type(row["elapsedMs"]) is not int or not 0<row["elapsedMs"]<=3600000
                or not isinstance(row["embeddedFonts"],list) or not BRIDGE_FONTS<=set(row["embeddedFonts"])):
            raise ValueError("TLS trial invalid: "+name)


def verify_handoff(root,checkout,run,sha):
    if not re.fullmatch(r"[0-9a-f]{40}",checkout) or not re.fullmatch(r"[1-9][0-9]{0,19}",run) or not re.fullmatch(r"[0-9a-f]{64}",sha):
        raise ValueError("Expected independently verified identity")
    if root.is_symlink() or not root.is_dir():
        raise ValueError("Invalid handoff root")
    root=root.resolve(strict=True)
    report,meta=read_json(root/"handoff.json")
    expected={"schema":1,"scope":"verified-preview-handoff-not-release","checkout":checkout,
              "workflowRun":run,"releaseReady":False,"remoteWriteAllowed":False}
    if meta["sha256"]!=sha or set(report)!=set(expected)|{"files","totalBytes"} or any(
            json.dumps(report[k])!=json.dumps(v) for k,v in expected.items()):
        raise ValueError("Handoff identity invalid")
    if {p.name for p in root.iterdir()}!={"runtime","pair","evidence","bridge","handoff.json"}:
        raise ValueError("Unexpected handoff root entries")
    for folder in ("runtime","pair","evidence","bridge"):
        if (root/folder).is_symlink() or not (root/folder).is_dir():
            raise ValueError("Invalid handoff directory")
    for folder,names in (("runtime",NAMES),("pair",PAIR_FILES),("evidence",EVIDENCE_FILES)):
        if {p.name for p in (root/folder).iterdir()}!=names:
            raise ValueError("Incomplete handoff: "+folder)
    files={}
    for path in sorted(root.rglob("*")):
        if path.is_symlink():
            raise ValueError("Symlink forbidden")
        if path.is_dir():
            continue
        name=path.relative_to(root).as_posix()
        if name=="handoff.json":
            continue
        if len(files)>=100 or sum(v["bytes"] for v in files.values())+path.stat().st_size>LIMIT:
            raise ValueError("Handoff size limit")
        files[name]=identity(path,LIMIT)
    if json.dumps(files,sort_keys=True)!=json.dumps(report["files"],sort_keys=True) or sum(v["bytes"] for v in files.values())!=report["totalBytes"]:
        raise ValueError("Handoff file inventory mismatch")
    plan=installer.preview_plan(root/"runtime",root/"pair",root/"evidence/result.json",checkout,run)
    prior,_=read_json(root/"evidence/preview-install-plan.json")
    receipt,_=read_json(root/"evidence/verified-bridge-receipt.json")
    if json.dumps(plan,sort_keys=True)!=json.dumps(prior,sort_keys=True) or json.dumps(plan["receipt"],sort_keys=True)!=json.dumps(receipt,sort_keys=True):
        raise ValueError("Recomputed plan or receipt mismatch")
    tls,_=read_json(root/"evidence/preview-tls.json")
    verify_tls(tls)
    subprocess.run(["node","--input-type=module","-e",
        "import {verifyStagedBridge} from './scripts/stage-rh-unified-bridge.mjs';await verifyStagedBridge(process.argv[1]);",
        str(root/"bridge")],cwd=installer.ROOT,check=True,timeout=120)
    if identity(root/"handoff.json",131072)!=meta:
        raise ValueError("Handoff manifest changed")
    return {"scope":"reverified-preview-handoff-not-release","checkout":checkout,"workflowRun":run,
            "manifestSha256":sha,"files":len(files),"totalBytes":report["totalBytes"],
            "releaseReady":False,"remoteWriteAllowed":False}


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory",type=Path)
    parser.add_argument("--checkout",required=True)
    parser.add_argument("--run",required=True)
    parser.add_argument("--manifest-sha256",required=True)
    args=parser.parse_args()
    print(json.dumps(verify_handoff(args.directory,args.checkout,args.run,args.manifest_sha256)))
