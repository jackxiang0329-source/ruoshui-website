"""本地历史数据库一致性备份；不覆盖已有文件，不删除源数据。"""
import argparse
import os
import sqlite3
from pathlib import Path

def backup(source,destination):
    source=Path(source).resolve(strict=True)
    destination=Path(destination).absolute()
    if not source.is_file():
        raise ValueError("源数据库不存在")
    # 独占创建，避免覆盖现有历史或其他文件。
    fd=os.open(destination,os.O_CREAT|os.O_EXCL|os.O_WRONLY,0o600)
    os.close(fd)
    src=dst=None
    try:
        src=sqlite3.connect(source.as_uri()+"?mode=ro",uri=True)
        dst=sqlite3.connect(destination)
        src.backup(dst,pages=256)
        if dst.execute("PRAGMA quick_check").fetchall()!=[("ok",)]:
            raise ValueError("备份完整性检查失败")
        return {"status":"ok","destination":str(destination),"bytes":destination.stat().st_size}
    except Exception:
        # 保留失败产物以免竞争条件下删除其他文件；标记失败由用户核查。
        raise
    finally:
        if dst is not None:
            dst.close()
        if src is not None:
            src.close()

if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("source")
    p.add_argument("destination")
    a=p.parse_args()
    print(backup(a.source,a.destination))
