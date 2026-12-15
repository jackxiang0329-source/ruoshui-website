"""只读历史库诊断，不删除、压缩或覆盖任何数据。"""
import sqlite3
from pathlib import Path

def inspect_history(path):
    p=Path(path).resolve(strict=True)
    db=sqlite3.connect(p.as_uri()+"?mode=ro",uri=True)
    try:
        page_size=db.execute("PRAGMA page_size").fetchone()[0]
        pages=db.execute("PRAGMA page_count").fetchone()[0]
        free=db.execute("PRAGMA freelist_count").fetchone()[0]
        check=db.execute("PRAGMA quick_check").fetchall()
        snapshots=db.execute("SELECT count(*) FROM snapshots").fetchone()[0]
        files=db.execute("SELECT count(*) FROM files").fetchone()[0]
        return dict(status="ok" if check==[("ok",)] else "integrity_error",
                    database_bytes=p.stat().st_size,page_bytes=pages*page_size,
                    unused_page_bytes=free*page_size,snapshots=snapshots,records=files,
                    integrity_messages=[r[0] for r in check],
                    note="空闲页可由 SQLite 重用，不能保证立即释放给操作系统。先备份再考虑维护。")
    finally:
        db.close()


def compact_copy(source,destination):
    """仅压缩新建备份；原始数据库保持不变。"""
    from history_backup import backup
    result=backup(source,destination)
    p=Path(destination).resolve(strict=True)
    db=sqlite3.connect(p)
    try:
        db.execute("VACUUM")
        if db.execute("PRAGMA quick_check").fetchall()!=[("ok",)]:
            raise ValueError("压缩副本完整性检查失败")
    finally:
        db.close()
    return dict(result,bytes=p.stat().st_size,
                note="仅压缩新备份，不删除历史、不替换原数据库。")
