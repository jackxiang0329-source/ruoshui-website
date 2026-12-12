"""独立实验预览资源安装；默认仅核验本地完整字节，不激活站点。"""
import argparse
import importlib.util
import json
import os
from pathlib import Path
import re
import subprocess
import sys

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "cloudflare-rh/latex-workbench"))
from capacity_delivery import verify_delivery, verify_bridge_acceptance, CANDIDATE_VERSION, BASELINE_VERSION

spec = importlib.util.spec_from_file_location("fixed_r2_installer", ROOT / "scripts/install-rh-unified-r2.py")
installer = importlib.util.module_from_spec(spec)
spec.loader.exec_module(installer)


def preview_plan(directory, pair, report, checkout, run):
    delivery = verify_delivery(directory, pair)
    receipt = verify_bridge_acceptance(report, pair, checkout, run)
    profile = json.loads(subprocess.run(
        ["node", "--input-type=module", "-e",
         "import {CAPACITY_PREVIEW_RELEASE,CAPACITY_PREVIEW_ASSETS} from './cloudflare-rh/latex-workbench/quick/unified-runtime-pins.mjs';console.log(JSON.stringify({release:CAPACITY_PREVIEW_RELEASE,pins:CAPACITY_PREVIEW_ASSETS}));"],
        cwd=ROOT, check=True, capture_output=True, text=True, timeout=30).stdout)
    if (profile != {"release": CANDIDATE_VERSION, "pins": receipt["candidatePins"]}
            or delivery["retainedSource"] != receipt["retainedSource"]
            or delivery["totalBytes"] != receipt["resources"]["bytes"]
            or delivery["candidateVersion"] != CANDIDATE_VERSION
            or delivery["baselineVersion"] != BASELINE_VERSION):
        raise ValueError("预览资源清单或验收身份不一致")
    rows = []
    for item in delivery["resources"]:
        name = item["name"]
        pin = profile["pins"][name]
        key = CANDIDATE_VERSION + "/" + pin["sha256"] + "/" + name
        if item["candidatePath"] != key or any(item[k] != pin[k] for k in ("bytes", "sha256")):
            raise ValueError("预览对象身份不一致")
        rows.append(dict(name=name, key=key, **pin,
                         contentType="application/javascript" if name.endswith(".js") else
                         "application/wasm" if name.endswith(".wasm") else "application/octet-stream",
                         customMetadata={"sha256":pin["sha256"],"release":CANDIDATE_VERSION}))
    if len(rows) != 16 or {row["name"] for row in rows} != set(profile["pins"]):
        raise ValueError("预览资源数量异常")
    return {"schema":1,"scope":"local-preview-plan-not-authorization","release":CANDIDATE_VERSION,
            "objects":rows,"totalBytes":delivery["totalBytes"],"receipt":receipt,
            "releaseReady":False,"remoteWriteAllowed":False}


def load_handoff_verifier():
    # Lazy import: the independent verifier itself reuses preview_plan.
    module_spec = importlib.util.spec_from_file_location("preview_handoff", ROOT / "scripts/verify-rh-capacity-preview-handoff.py")
    module = importlib.util.module_from_spec(module_spec)
    module_spec.loader.exec_module(module)
    return module


def verified_remote_handoff(root, directory, pair, report, checkout, run, env):
    sha = env.get("RHMATH_PREVIEW_R2_APPROVED_HANDOFF_SHA256", "")
    if not root or not re.fullmatch(r"[0-9a-f]{64}", sha) or root.is_symlink():
        raise RuntimeError("缺少可信完整移交审批")
    root = root.resolve(strict=True)
    # Remote mode can only consume the exact paths in the verified bundle.
    if (directory.resolve(strict=True), pair.resolve(strict=True), report.resolve(strict=True)) != (
            root / "runtime", root / "pair", root / "evidence/result.json"):
        raise RuntimeError("远程安装必须使用同一已批准移交成品")
    return load_handoff_verifier().verify_handoff(root, checkout, run, sha)


def remote_target(env, plan, apply, handoff):
    # 只接受独立预览变量，不使用正式安装器的凭据或桶作为默认值。
    account = env.get("RHMATH_PREVIEW_R2_ACCOUNT","")
    bucket = env.get("RHMATH_PREVIEW_R2_BUCKET","")
    production = env.get("RHMATH_R2_BUCKET","")
    access = env.get("RHMATH_PREVIEW_R2_ACCESS_KEY","")
    secret = env.get("RHMATH_PREVIEW_R2_SECRET_KEY","")
    origin = env.get("RHMATH_BUSYTEXT_PREVIEW_ORIGIN","")
    bucket_pattern = r"[a-z0-9][a-z0-9-]{1,61}[a-z0-9]"
    receipt = plan["receipt"]
    if (not isinstance(handoff, dict)
            or handoff.get("scope") != "reverified-preview-handoff-not-release"
            or handoff.get("releaseReady") is not False or handoff.get("remoteWriteAllowed") is not False
            or handoff.get("checkout") != receipt["checkout"] or handoff.get("workflowRun") != receipt["workflowRun"]
            or not re.fullmatch(r"[0-9a-f]{64}", handoff.get("manifestSha256") or "")
            or handoff["manifestSha256"] != env.get("RHMATH_PREVIEW_R2_APPROVED_HANDOFF_SHA256")
            or plan["release"] != CANDIDATE_VERSION
            or not re.fullmatch(r"[0-9a-f]{32}", account)
            or not re.fullmatch(bucket_pattern, bucket)
            or not re.fullmatch(bucket_pattern, production) or bucket == production
            or not re.fullmatch(r"https://[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.rhmath\.pages\.dev", origin)
            or not access or not secret
            or env.get("RHMATH_PREVIEW_R2_APPROVED_REPORT_SHA256") != receipt["reportSha256"]
            or env.get("RHMATH_PREVIEW_R2_APPROVED_CHECKOUT") != receipt["checkout"]
            or env.get("RHMATH_PREVIEW_R2_APPROVED_RUN") != receipt["workflowRun"]
            or env.get("RHMATH_PREVIEW_R2_CONFIRM") != CANDIDATE_VERSION+":"+bucket+":"+origin
            or (apply and env.get("RHMATH_PREVIEW_R2_ALLOW_WRITE") != "1")):
        raise RuntimeError("独立预览桶、可信验收审批或显式写入授权缺失")
    return account,bucket,access,secret


def verify_live_target(env, account, bucket):
    # Dedicated Pages read token; never pass the S3 write credentials to this subprocess.
    token = env.get("RHMATH_PREVIEW_CF_READ_TOKEN", "")
    if not token.strip() or "\r" in token or "\n" in token:
        raise RuntimeError("缺少独立Pages只读令牌")
    code = """import {verifyCapacityCloudMetadata} from './scripts/ruoshui-cloud-preflight.mjs';
try {
 const e=process.env;
 const result=await verifyCapacityCloudMetadata({account:e.PREVIEW_ACCOUNT,token:e.PREVIEW_READ_TOKEN,
 previewTarget:{bucket:e.PREVIEW_BUCKET,productionBucket:e.PRODUCTION_BUCKET,origin:e.PREVIEW_ORIGIN}});
 if(result.previewTargetVerified!==true)throw Error('not verified');
 console.log('PASS: actual Pages preview binding identity');
} catch {process.exitCode=1;}"""
    result = subprocess.run(["node", "--input-type=module", "-e", code], cwd=ROOT,
                            env={"PATH":os.environ.get("PATH",""),"PREVIEW_ACCOUNT":account,
                                 "PREVIEW_READ_TOKEN":token,"PREVIEW_BUCKET":bucket,
                                 "PRODUCTION_BUCKET":env.get("RHMATH_R2_BUCKET",""),
                                 "PREVIEW_ORIGIN":env.get("RHMATH_BUSYTEXT_PREVIEW_ORIGIN","")},
                            capture_output=True,text=True,timeout=30)
    if result.returncode != 0:
        raise RuntimeError("实际Pages绑定核验失败，禁止访问R2")
    print("PASS: actual Pages preview binding identity",flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory",type=Path)
    parser.add_argument("pair",type=Path)
    parser.add_argument("report",type=Path)
    parser.add_argument("--checkout",required=True)
    parser.add_argument("--run",required=True)
    parser.add_argument("--output",type=Path,help="独立本地JSON计划，不覆盖现有文件")
    parser.add_argument("--handoff",type=Path,help="远程模式必须提供已批准的完整移交目录")
    mode=parser.add_mutually_exclusive_group()
    mode.add_argument("--apply",action="store_true")
    mode.add_argument("--verify-remote",action="store_true")
    args=parser.parse_args()
    if args.output and (args.apply or args.verify_remote):
        parser.error("--output 只允许本地计划模式")
    remote = args.apply or args.verify_remote
    if remote != bool(args.handoff):
        parser.error("远程模式必须提供 --handoff，本地计划模式不使用 --handoff")
    handoff = verified_remote_handoff(args.handoff,args.directory,args.pair,args.report,args.checkout,args.run,os.environ) if remote else None
    directory=args.directory.resolve(strict=True)
    plan=preview_plan(directory,args.pair.resolve(strict=True),args.report.resolve(strict=True),args.checkout,args.run)
    if not (args.apply or args.verify_remote):
        if args.output:
            with args.output.open("x",encoding="utf-8") as handle:
                json.dump(plan,handle,ensure_ascii=False,indent=2)
                handle.write("\n")
        else:
            print(json.dumps(plan,ensure_ascii=False))
        return
    account,bucket,access,secret=remote_target(os.environ,plan,args.apply,handoff)
    verify_live_target(os.environ,account,bucket)
    import boto3
    from botocore.config import Config
    client=boto3.client("s3",endpoint_url="https://"+account+".r2.cloudflarestorage.com",region_name="auto",
                        aws_access_key_id=access,aws_secret_access_key=secret,
                        config=Config(signature_version="s3v4",connect_timeout=15,read_timeout=120,
                                      retries={"total_max_attempts":1},s3={"addressing_style":"path"},
                                      request_checksum_calculation="when_required",response_checksum_validation="when_required"))
    try:
        if args.apply:
            for row in plan["objects"]:
                print("PASS preview:",row["name"],installer.install_object(client,bucket,directory,row),flush=True)
        count=installer.verify_remote_plan(client,bucket,plan)
    finally:
        client.close()
    print("PASS preview objects:",count,"; no Pages deployment or binding change")


if __name__=="__main__":
    try:
        main()
    except Exception:
        raise SystemExit("预览资源核验或安装未完成；未授权覆盖或激活站点。") from None
