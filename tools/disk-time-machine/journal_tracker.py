"""USN 检查点持久化：只保存事件计数，不保存文件名或内容。"""
import argparse
import json
import sqlite3
import time
from pathlib import Path
from disk_time_machine import open_db
from ntfs_journal import inspect, normalize_drive

def initialize(db):
    db.executescript("""
    CREATE TABLE IF NOT EXISTS journal_checkpoints (
        drive TEXT PRIMARY KEY, serial INTEGER NOT NULL,
        journal_id TEXT NOT NULL, cursor TEXT NOT NULL, updated INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS journal_batches (
        id INTEGER PRIMARY KEY, drive TEXT NOT NULL, serial INTEGER NOT NULL,
        journal_id TEXT NOT NULL, from_usn TEXT NOT NULL, to_usn TEXT NOT NULL,
        observed INTEGER NOT NULL, record_count INTEGER NOT NULL,
        reason_counts TEXT NOT NULL,
        UNIQUE(drive,serial,journal_id,from_usn,to_usn)
    );
    """)

def poll(db, drive, reader=inspect):
    """初始化或读取有限批次；读取失败、日志换代或未知记录时不移动游标。"""
    drive=normalize_drive(drive)
    initialize(db)
    with db:
        db.execute("BEGIN IMMEDIATE")
        old=db.execute("SELECT serial,journal_id,cursor FROM journal_checkpoints WHERE drive=?",(drive,)).fetchone()
        if old is None:
            result=reader(drive)
            if result.get("status")!="ok":
                return result
            try:
                serial,jid,cursor=result["volume_serial"],str(result["journal_id"]),str(result["next_usn"])
                if not isinstance(serial,int) or not 0<=serial<2**32 or not 0<=int(jid)<2**64 or not 0<=int(cursor)<2**63:
                    raise ValueError("invalid journal state")
            except (KeyError,TypeError,ValueError):
                return {"status":"invalid_state","drive":drive}
            db.execute("INSERT INTO journal_checkpoints VALUES(?,?,?,?,?)",
                       (drive,serial,jid,cursor,int(time.time())))
            return {"status":"initialized","drive":drive,"cursor":cursor,
                    "note":"从当前时刻开始追踪；没有恢复过去的容量历史。"}
        serial,jid,cursor=old
        result=reader(drive,jid,int(cursor))
        if "volume_serial" in result and result["volume_serial"]!=serial:
            return {"status":"volume_changed","drive":drive,"cursor":cursor}
        status=result.get("status")
        if status not in ("ok","partial"):
            return {"status":status,"drive":drive,"cursor":cursor,"error":result.get("error")}
        if result.get("volume_serial")!=serial:
            return {"status":"invalid_state","drive":drive,"cursor":cursor}
        if result.get("journal_id")!=jid:
            return {"status":"journal_changed","drive":drive,"cursor":cursor}
        if result.get("unsupported_records",0):
            return {"status":"unsupported_records","drive":drive,"cursor":cursor}
        try:
            new=str(result["cursor"])
            if not int(cursor)<=int(new)<=int(result["next_usn"]):
                raise ValueError("cursor out of range")
        except (KeyError,ValueError,TypeError):
            return {"status":"invalid_cursor","drive":drive,"cursor":cursor}
        if int(new)<int(cursor):
            return {"status":"invalid_cursor","drive":drive,"cursor":cursor}
        if int(new)==int(cursor):
            return {"status":"idle" if status=="ok" else "stalled","drive":drive,"cursor":cursor}
        records=result.get("records")
        try:
            if not isinstance(records,list):
                raise ValueError("missing records")
            usns=[int(r["usn"]) for r in records]
            if any(not int(cursor)<=u<int(new) for u in usns) or any(a>=b for a,b in zip(usns,usns[1:])):
                raise ValueError("invalid record order")
            reasons={}
            for r in records:
                if not isinstance(r["reason"],int) or not 0<=r["reason"]<2**32:
                    raise ValueError("invalid reason")
                k=hex(r["reason"])
                reasons[k]=reasons.get(k,0)+1
        except (KeyError,TypeError,ValueError):
            return {"status":"invalid_records","drive":drive,"cursor":cursor}
        now=int(time.time())
        db.execute("INSERT INTO journal_batches(drive,serial,journal_id,from_usn,to_usn,observed,record_count,reason_counts) VALUES(?,?,?,?,?,?,?,?)",
                   (drive,serial,jid,cursor,new,now,len(records),json.dumps(reasons)))
        db.execute("UPDATE journal_checkpoints SET cursor=?,updated=? WHERE drive=?",(new,now,drive))
        return {"status":status,"drive":drive,"cursor":new,"record_count":len(records),
                "reason_counts":reasons,"note":"事件数不是不同文件数，更不是字节增量。"}

def main():
    import os
    default=Path(os.environ.get("LOCALAPPDATA",str(Path.home())))/"Ruoshui"/"DiskTimeMachine"/"history.sqlite3"
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("drive")
    p.add_argument("--db",type=Path,default=default)
    a=p.parse_args()
    db=open_db(a.db.resolve())
    try:
        print(json.dumps(poll(db,a.drive),ensure_ascii=False,indent=2))
    finally:
        db.close()

if __name__=="__main__":
    main()
