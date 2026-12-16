"""复核已上传的草稿资产，不执行 EXE，不修改 Release。"""
import hashlib
import json
import sys
import tempfile
import zipfile
from pathlib import Path
from prepare_preview_release import FILES,EXE_CHECKS,GUI_CHECKS,check_report,load_json
from verify_release import verify

VERSION="1.0.0-rc.13"
COMMIT="52fa885e3067d8459b23480602fcfaeba36259f2"
RUN=48786691999
ZIP=f"RuoshuiDiskTimeMachine-{VERSION}-windows.zip"
EXPECTED=set(FILES)|{"gui-acceptance.json","release-source.json"}

def audit(base):
    base=Path(base)
    release=load_json(base/"release.json")
    if (release.get("draft") is not True or release.get("prerelease") is not True
            or release.get("tag_name")!="disk-time-machine-v"+VERSION
            or release.get("target_commitish")!=COMMIT):
        raise ValueError("草稿身份不匹配")
    names=[a["name"] for a in release["assets"]]
    if sorted(names)!=sorted([ZIP,ZIP+".sha256"]):
        raise ValueError("草稿资产集合不匹配")
    archive=base/ZIP
    if not 0<archive.stat().st_size<=100*1024**2:
        raise ValueError("ZIP 大小异常")
    digest=hashlib.sha256()
    with archive.open("rb") as f:
        for block in iter(lambda:f.read(1024**2),b""):
            digest.update(block)
    sums=(base/(ZIP+".sha256")).read_bytes()
    if len(sums)>256 or sums.strip().decode("ascii")!=digest.hexdigest()+"  "+ZIP:
        raise ValueError("ZIP 摘要不匹配")
    with tempfile.TemporaryDirectory(prefix="release-audit-") as tmp:
        target=Path(tmp)
        with zipfile.ZipFile(archive) as z:
            info=z.infolist()
            if len(info)!=len(EXPECTED) or {x.filename for x in info}!=EXPECTED:
                raise ValueError("ZIP 文件集合不匹配")
            for i in info:
                limit=64*1024**2 if i.filename.endswith(".exe") else 65536
                if i.is_dir() or not 0<i.file_size<=limit:
                    raise ValueError("ZIP 条目大小异常")
                with z.open(i) as src,(target/i.filename).open("xb") as dst:
                    count=0
                    for block in iter(lambda:src.read(1024**2),b""):
                        count+=len(block)
                        if count>limit:
                            raise ValueError("解压超限")
                        dst.write(block)
                    if count!=i.file_size:
                        raise ValueError("解压长度不一致")
        verified=verify(target/FILES[0],target/"version.json")
        if (verified["status"]!="match" or verified["commit"]!=COMMIT or verified["version"]!=VERSION
                or load_json(target/"version.json").get("signed") is not False):
            raise ValueError("EXE 摘要或版本不匹配")
        if (target/"SHA256SUMS.txt").read_text(encoding="ascii").strip()!=verified["sha256"]+"  "+FILES[0]:
            raise ValueError("EXE 独立摘要不匹配")
        check_report(load_json(target/"acceptance.json"),EXE_CHECKS)
        check_report(load_json(target/"gui-acceptance.json"),GUI_CHECKS)
        if load_json(target/"release-source.json")!={"commit":COMMIT,"run_id":RUN,"version":VERSION,"channel":"preview","signed":False}:
            raise ValueError("来源记录不匹配")
    return {"status":"ok","draft":True,"prerelease":True,"published":False,"version":VERSION,
            "commit":COMMIT,"run_id":RUN,"asset_count":2,"zip_sha256":digest.hexdigest(),
            "zip_bytes":archive.stat().st_size,"exe_sha256":verified["sha256"],
            "exe_bytes":verified["bytes"],"checks":18,"signed":False}

if __name__=="__main__":
    base=Path(sys.argv[1])
    result=audit(base)
    with (base/"audit.json").open("x",encoding="utf-8") as f:
        json.dump(result,f,ensure_ascii=True,indent=2)
    print(json.dumps(result,ensure_ascii=True,indent=2))
