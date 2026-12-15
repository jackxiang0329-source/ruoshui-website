"""创建长期历史精简副本；始终保留源数据库，绝不操作用户文件。"""
import argparse
import json
import sqlite3
import time
from pathlib import Path
from disk_time_machine import PERIODS
from history_backup import backup

def plan(db,keep_days=400,now=None):
    if not 366<=keep_days<=3650:
        raise ValueError("保留期限必须在366至3650天")
    now=int(time.time()) if now is None else int(now)
    cutoff=now-keep_days*86400
    rows=db.execute("""SELECT id,root,finished,errors,skipped FROM snapshots
        WHERE finished IS NOT NULL ORDER BY root,finished DESC,id DESC""")
    by_root={}
    for row in rows:
        by_root.setdefault(row[1],[]).append(row)
    remove=[]
    keep=set()
    for root,group in by_root.items():
        latest=group[0]
        keep.add(latest[0])
        # 保留当前六档查询的原始基线，即使长时间未运行扫描。
        for days in PERIODS:
            target=latest[2]-days*86400
            eligible=[r for r in group[1:] if r[2]<latest[2] and abs(r[2]-target)<=86400]
            if eligible:
                keep.add(min(eligible,key=lambda r:(abs(r[2]-target),-r[0]))[0])
        days_seen=set()
        clean_seen=set()
        for sid,_,finished,errors,skipped in group:
            if finished>=cutoff:
                day=finished//86400
                if day not in days_seen:
                    keep.add(sid)
                    days_seen.add(day)
                if not errors and not skipped and day not in clean_seen:
                    keep.add(sid)
                    clean_seen.add(day)
            if sid not in keep:
                remove.append(sid)
    return dict(keep_days=keep_days,retained_completed=len(keep),
                removable_ids=remove,removable_count=len(remove),
                note="按UTC日保留最新和最新完整快照及当前六档比较基线；只对新副本精简，未完成快照保留。")

def archive_copy(source,destination,keep_days=400,now=None):
    result=backup(source,destination)
    p=Path(destination).resolve(strict=True)
    db=sqlite3.connect(p)
    try:
        db.execute("PRAGMA foreign_keys=ON")
        with db:
            db.execute("BEGIN IMMEDIATE")
            info=plan(db,keep_days,now)
            db.executemany("DELETE FROM snapshots WHERE id=?",((sid,) for sid in info["removable_ids"]))
            if db.execute("PRAGMA foreign_key_check").fetchone():
                raise ValueError("精简副本外键检查失败")
        db.execute("VACUUM")
        if db.execute("PRAGMA quick_check").fetchall()!=[("ok",)]:
            raise ValueError("精简副本完整性检查失败")
    finally:
        db.close()
    return dict(result,bytes=p.stat().st_size,removed_snapshots=info["removable_count"],
                retained_completed=info["retained_completed"],note="原始库未替换；精简副本不能保证任意过去时点的全部快照历史。")

if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("source",type=Path)
    p.add_argument("--keep-days",type=int,default=400)
    p.add_argument("--new-copy",type=Path)
    a=p.parse_args()
    if a.new_copy:
        report=archive_copy(a.source,a.new_copy,a.keep_days)
    else:
        db=sqlite3.connect(a.source.resolve(strict=True).as_uri()+"?mode=ro",uri=True)
        try:
            report=plan(db,a.keep_days)
            report.pop("removable_ids")
        finally:
            db.close()
    print(json.dumps(report,ensure_ascii=False,indent=2))
