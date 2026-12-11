"""按需运行的每日快照任务入口；由用户配置任务计划程序调用。"""
import argparse
import json
import os
import time
from pathlib import Path
from disk_time_machine import open_db, root_key, scan
from analysis_views import growth_alert

def daily(db,root,path,min_hours=24):
    if not 1<=min_hours<=168:
        raise ValueError("扫描间隔须在1至168小时内")
    root=root_key(root)
    latest=db.execute("SELECT max(finished) FROM snapshots WHERE root=?",(root,)).fetchone()[0]
    if latest is not None and time.time()-latest < min_hours*3600:
        return {"status":"not_due","note":"距上次快照未达到最小间隔"}
    result=scan(db,root,path)
    return {"status":"scanned","scan":result,"growth":growth_alert(db,root)}

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("root")
    p.add_argument("--db",type=Path,default=Path(os.environ.get("LOCALAPPDATA",str(Path.home())))/"Ruoshui"/"DiskTimeMachine"/"history.sqlite3")
    p.add_argument("--min-hours",type=int,default=24)
    a=p.parse_args()
    path=a.db.resolve()
    db=open_db(path)
    try:
        print(json.dumps(daily(db,a.root,path,a.min_hours),ensure_ascii=False,indent=2))
    finally:
        db.close()
if __name__=="__main__":
    main()
