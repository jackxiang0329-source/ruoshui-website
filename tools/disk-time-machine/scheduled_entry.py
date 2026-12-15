"""供 Windows 任务计划程序调用的一次性扫描；不注册任务，不启动后台服务。"""
import argparse
import json
import os
from pathlib import Path
import tempfile
import time
from disk_time_machine import open_db
from daily_scan import daily

def state_dir():
    return Path(os.environ.get("LOCALAPPDATA",str(Path.home())))/"Ruoshui"/"DiskTimeMachine"

def write_report(path,result):
    path=Path(path)
    path.parent.mkdir(parents=True,exist_ok=True)
    fd,name=tempfile.mkstemp(prefix=".scheduled-",suffix=".tmp",dir=path.parent)
    try:
        with os.fdopen(fd,"w",encoding="utf-8") as f:
            json.dump(result,f,ensure_ascii=False,indent=2)
            f.flush()
            os.fsync(f.fileno())
        os.replace(name,path)
    finally:
        if os.path.exists(name):
            os.unlink(name)

def run(root,dbpath,min_hours=24):
    db=None
    try:
        db=open_db(dbpath)
        result=daily(db,root,dbpath,min_hours)
        if result.get("status")=="scanned":
            # 只保留数量和容量，不把文件名或扫描根写入额外报告。
            s=result["scan"]
            result={"status":"scanned","files":s["files"],"errors":s["errors"],
                    "skipped":s["skipped"],"growth":result["growth"]}
    except Exception as exc:
        result={"status":"failed","error_type":type(exc).__name__}
    finally:
        if db is not None:
            db.close()
    result["finished_epoch"]=int(time.time())
    return result

def main(args=None):
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("root")
    p.add_argument("--min-hours",type=int,default=24)
    a=p.parse_args(args)
    base=state_dir()
    result=run(a.root,(base/"history.sqlite3").resolve(),a.min_hours)
    write_report(base/"last-scheduled-run.json",result)
    return 1 if result["status"]=="failed" else 0
