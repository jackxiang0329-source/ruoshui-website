"""按需运行的每日快照任务入口；由用户配置任务计划程序调用。"""
import argparse
import json
import os
import time
import sqlite3
from pathlib import Path
from disk_time_machine import open_db, root_key, scan
from analysis_views import growth_alert

def daily(db,root,path,min_hours=24):
    if not 1<=min_hours<=168:
        raise ValueError("扫描间隔须在1至168小时内")
    root=root_key(root)
    if db.in_transaction:
        raise ValueError("每日扫描需要独立数据库事务")
    # 在查询到期状态前获取写锁，避免两个进程同时判断需要扫描。
    try:
        db.execute("BEGIN IMMEDIATE")
    except sqlite3.OperationalError as exc:
        if getattr(exc,"sqlite_errorcode",None) in (5,6) or "database is locked" in str(exc):
            return {"status":"busy","note":"历史库正在写入，本次不重复扫描"}
        raise
    with db:
        latest=db.execute("SELECT max(finished) FROM snapshots WHERE root=?",(root,)).fetchone()[0]
        if latest is not None and latest>time.time():
            return {"status":"clock_changed","note":"历史快照时间晚于当前时间，请检查系统时钟"}
        if latest is not None and time.time()-latest < min_hours*3600:
            return {"status":"not_due","note":"距上次快照未达到最小间隔"}
        # scan 在自己的事务结束时提交；此前同库其他写入均受写锁约束。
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
        print(json.dumps(daily(db,a.root,path,a.min_hours),ensure_ascii=True,indent=2))
    finally:
        db.close()
if __name__=="__main__":
    main()
