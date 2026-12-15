"""校验已完成 CI 的候选版产物并制作独立发布 ZIP；不执行 EXE、不联网。"""
import argparse
import json
import re
import zipfile
from pathlib import Path
from verify_release import verify

EXPECTED_JOBS={"test (windows-latest, 3.10)","test (windows-latest, 3.13)",
               "test (ubuntu-latest, 3.10)","test (ubuntu-latest, 3.13)",
               "package-windows","stress-history","stress-windows"}
FILES=("RuoshuiDiskTimeMachine.exe","SHA256SUMS.txt","version.json","acceptance.json")
GUI_CHECKS={"scan_button","overview_button","unicode_search","all_files_search",
            "directory_drilldown","directory_parent","backup_worker","error_clears_stale_rows","fixture_unchanged"}
EXE_CHECKS={"initial_scan","historical_delta","overview","unicode_search","manual_review",
            "custom_protection","daily_interval","backup_integrity","fixture_data_unchanged"}

def load_json(path):
    with Path(path).open("rb") as f:
        data=f.read(65537)
    if len(data)>65536:
        raise ValueError("JSON 超出限制")
    value=json.loads(data)
    if not isinstance(value,dict):
        raise ValueError("JSON 结构错误")
    return value

def check_run(run,jobs,commit,run_id):
    if not re.fullmatch(r"[0-9a-f]{40}",commit):
        raise ValueError("提交号无效")
    if (run.get("id")!=run_id or run.get("head_sha")!=commit
            or run.get("status")!="completed" or run.get("conclusion")!="success"
            or run.get("event")!="push" or run.get("head_branch")!="feat/disk-time-machine-readonly"
            or run.get("path")!=".github/workflows/disk-time-machine-test.yml"):
        raise ValueError("构建来源或状态不匹配")
    rows=jobs.get("jobs",[])
    if (jobs.get("total_count")!=len(EXPECTED_JOBS) or len(rows)!=len(EXPECTED_JOBS)
            or {j.get("name") for j in rows}!=EXPECTED_JOBS
            or any(j.get("status")!="completed" or j.get("conclusion")!="success" for j in rows)):
        raise ValueError("七组验收未全部通过")

def check_report(report,expected):
    checks=report.get("checks",[])
    if (report.get("status")!="ok" or report.get("count")!=len(expected)
            or not isinstance(checks,list) or len(checks)!=len(expected) or set(checks)!=expected):
        raise ValueError("验收报告不完整")

def prepare(artifact_dir,gui_report,run,jobs,commit,run_id,version,destination):
    check_run(run,jobs,commit,run_id)
    if not re.fullmatch(r"1\.0\.0-rc\.[1-9]\d*",version):
        raise ValueError("仅支持预览版本")
    base=Path(artifact_dir)
    if {p.name for p in base.iterdir()}!=set(FILES):
        raise ValueError("构建产物文件集合异常")
    if any(not (base/name).is_file() or (base/name).is_symlink() for name in FILES):
        raise ValueError("构建文件异常")
    m=load_json(base/"version.json")
    result=verify(base/FILES[0],base/"version.json")
    if result["status"]!="match" or result["commit"]!=commit or result["version"]!=version or m.get("signed") is not False:
        raise ValueError("版本、提交或摘要不匹配")
    sums=(base/"SHA256SUMS.txt").read_bytes()
    if len(sums)>256 or sums.strip().decode("ascii")!=result["sha256"]+"  "+FILES[0]:
        raise ValueError("独立 SHA256 清单不匹配")
    check_report(load_json(base/"acceptance.json"),EXE_CHECKS)
    check_report(load_json(gui_report),GUI_CHECKS)
    destination=Path(destination)
    with zipfile.ZipFile(destination,"x",compression=zipfile.ZIP_DEFLATED) as z:
        for name in FILES:
            z.write(base/name,name)
        z.write(gui_report,"gui-acceptance.json")
        z.writestr("release-source.json",json.dumps({"commit":commit,"run_id":run_id,"version":version,
                   "channel":"preview","signed":False},indent=2))
    return {"status":"prepared","version":version,"commit":commit,"run_id":run_id,
            "bytes":destination.stat().st_size,"note":"仅生成未签名预览 ZIP，未发布、不自动执行。"}

if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--artifact",type=Path,required=True)
    p.add_argument("--gui-report",type=Path,required=True)
    p.add_argument("--run-json",type=Path,required=True)
    p.add_argument("--jobs-json",type=Path,required=True)
    p.add_argument("--commit",required=True)
    p.add_argument("--run-id",type=int,required=True)
    p.add_argument("--version",required=True)
    p.add_argument("--output",type=Path,required=True)
    a=p.parse_args()
    print(json.dumps(prepare(a.artifact,a.gui_report,load_json(a.run_json),load_json(a.jobs_json),
        a.commit,a.run_id,a.version,a.output),ensure_ascii=True,indent=2))
