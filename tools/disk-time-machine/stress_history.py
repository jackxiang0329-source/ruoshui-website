"""百万级合成记录压力基准：不读取任何真实用户文件。"""
import argparse
import json
import tempfile
import time
from pathlib import Path
from disk_time_machine import open_db,compare,root_key
from snapshot_dashboard import search,overview

def stress(records=1000000):
    if not 1<=records<=1000000:
        raise ValueError("记录数量须在1至1000000")
    with tempfile.TemporaryDirectory(prefix="ruoshui-stress-") as tmp:
        db=open_db(Path(tmp)/"stress.sqlite3")
        root=root_key(tmp)
        now=int(time.time())
        try:
            t=time.perf_counter()
            with db:
                old=db.execute("INSERT INTO snapshots(root,started,finished) VALUES (?,?,?)",(root,now-7*86400,now-7*86400)).lastrowid
                new=db.execute("INSERT INTO snapshots(root,started,finished) VALUES (?,?,?)",(root,now,now)).lastrowid
                for sid in (old,new):
                    db.executemany("INSERT INTO files VALUES (?,?,?,?,?)",(
                        (sid,str(Path(f"d{i//1000:04d}")/f"f{i:07d}.bin"),32+(4 if sid==new and i==0 else 0),now*10**9,"unknown")
                        for i in range(records)))
                    db.execute("INSERT INTO scan_coverage VALUES (?)",(sid,))
            insert=time.perf_counter()-t
            t=time.perf_counter()
            delta=compare(db,root,7)
            compare_time=time.perf_counter()-t
            if delta["status"]!="ok" or delta["net_bytes"]!=4 or delta["counts"]["expanded"]!=1:
                raise RuntimeError("历史对比正确性失败")
            t=time.perf_counter()
            dashboard=overview(db,root)
            page=search(db,root,"f0000000")
            query_time=time.perf_counter()-t
            if dashboard["files"]!=records or dashboard["logical_bytes"]!=records*32+4 or page["matches"]!=1:
                raise RuntimeError("概览或检索正确性失败")
            return dict(records_per_snapshot=records,total_rows=2*records,
                        insert_seconds=insert,compare_seconds=compare_time,
                        overview_and_search_seconds=query_time,
                        database_bytes=(Path(tmp)/"stress.sqlite3").stat().st_size,
                        note="合成 SQLite 历史记录压力测试，非真实磁盘扫描。")
        finally:
            db.close()

if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--records",type=int,default=1000000)
    print(json.dumps(stress(p.parse_args().records),ensure_ascii=True,indent=2))
