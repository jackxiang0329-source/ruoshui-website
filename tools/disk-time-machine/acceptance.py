"""离线端到端自检：仅在临时目录创建测试数据，绝不打开真实历史库。"""
import argparse
import json
import os
import tempfile
import time
from pathlib import Path
from disk_time_machine import open_db,scan,compare
from snapshot_dashboard import overview,search
from history_backup import backup
from history_maintenance import inspect_history
from storage_metrics import add_protected
from safety_review import review
from daily_scan import daily

def check(condition,case,results):
    if not condition:
        raise RuntimeError(case)
    results.append(case)

def self_check():
    results=[]
    with tempfile.TemporaryDirectory(prefix="ruoshui-acceptance-") as tmp:
        base=Path(tmp)
        root=base/"测试目录"
        cache=root/"AppData"/"Local"/"Temp"
        cache.mkdir(parents=True)
        file=cache/"sample.tmp"
        file.write_bytes(b"abc")
        (root/"论文.tex").write_bytes(b"12345")
        old=time.time()-10*86400
        os.utime(file,(old,old))
        dbpath=base/"test.sqlite3"
        db=open_db(dbpath)
        try:
            first=scan(db,root,dbpath)
            check(first["files"]==2 and first["logical_bytes"]==8 and not first["partial"],"initial_scan",results)
            with db:
                # 仅调整临时夹具的历史时间，验证七日比较逻辑，不伪造用户历史。
                db.execute("UPDATE snapshots SET finished=finished-7*86400 WHERE id=?",(first["snapshot"],))
            (root/"new.bin").write_bytes(b"1234567")
            second=scan(db,root,dbpath)
            change=compare(db,root,7)
            check(change["status"]=="ok" and change["net_bytes"]==7,"historical_delta",results)
            check(overview(db,root)["files"]==3,"overview",results)
            check(search(db,root,"论文")["matches"]==1,"unicode_search",results)
            rel=str(file.relative_to(root))
            check(review(db,root,rel)["status"]=="manual_review","manual_review",results)
            add_protected(db,cache)
            check(review(db,root,rel)["status"]=="blocked","custom_protection",results)
            check(daily(db,root,dbpath)["status"]=="not_due","daily_interval",results)
            dst=base/"backup.sqlite3"
            backup(dbpath,dst)
            report=inspect_history(dst)
            check(report["status"]=="ok" and report["snapshots"]==2 and report["records"]==5,"backup_integrity",results)
            check(file.read_bytes()==b"abc" and (root/"论文.tex").read_bytes()==b"12345","fixture_data_unchanged",results)
        finally:
            db.close()
    return {"status":"ok","checks":results,"count":len(results),
            "note":"临时夹具自检；不替代真实设备兼容性、图形交互或长期使用验收。"}

def main(args=None):
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("report",type=Path,help="新建自检报告文件，不覆盖已有文件")
    a=p.parse_args(args)
    try:
        result=self_check()
    except Exception as exc:
        result={"status":"failed","error_type":type(exc).__name__}
    with a.report.open("x",encoding="utf-8") as f:
        json.dump(result,f,ensure_ascii=False,indent=2)
    return 0 if result["status"]=="ok" else 1

if __name__=="__main__":
    raise SystemExit(main())
