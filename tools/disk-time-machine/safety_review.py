"""清理前只读复核。所有结果均不授权删除。"""
import os
import stat
import time
from pathlib import Path
from disk_time_machine import root_key, classify, is_reparse
from storage_metrics import protected_paths, protection_match, identity
from risk_catalog import explain

def review(db,root,relative,min_age_days=7):
    if not 1<=min_age_days<=365:
        raise ValueError("最小文件年龄须在1至365天")
    root=Path(root_key(root))
    rel=Path(relative)
    if (rel.is_absolute() or rel.drive or not rel.parts or ".." in rel.parts
            or (os.name=="nt" and any(":" in part or part.endswith((" ",".")) for part in rel.parts))):
        return {"status":"blocked","reason":"非法相对路径或数据流","delete_authorized":False}
    path=root/rel
    def blocked(reason):
        return {"status":"blocked","reason":reason,"delete_authorized":False}
    # 检查所有祖先；只读检查不能防止检查后的并发替换。
    try:
        for part in reversed(path.parents):
            s=os.lstat(part)
            if is_reparse(s) or not stat.S_ISDIR(s.st_mode):
                return blocked("祖先目录为重解析点或非目录")
        st=os.lstat(path)
    except OSError:
        return blocked("路径不存在或无法读取")
    if is_reparse(st) or not stat.S_ISREG(st.st_mode):
        return blocked("不支持目录、链接或特殊文件")
    if protection_match(path,protected_paths(db)):
        return blocked("命中自定义保护目录")
    risk=classify(path)
    detail=explain(path,risk)
    if risk not in ("review_temp","review_regenerable"):
        return dict(blocked("非可重建候选；默认保留"),detail=detail)
    if st.st_nlink!=1:
        return blocked("硬链接数量不为1，不能估算释放空间")
    if getattr(st,"st_file_attributes",0)&(0x1000|0x40000|0x400000):
        return blocked("离线或召回文件，可能涉及同步数据")
    latest=db.execute("""SELECT id,errors,skipped FROM snapshots WHERE root=? AND finished IS NOT NULL
        ORDER BY finished DESC,id DESC LIMIT 1""",(str(root),)).fetchone()
    if latest is None or latest[1] or latest[2]:
        return blocked("缺少完整扫描快照")
    row=db.execute("SELECT size,modified,risk FROM files WHERE snapshot=? AND path=?",
                   (latest[0],str(rel))).fetchone()
    if not row or row[:2]!=(st.st_size,st.st_mtime_ns):
        return blocked("文件状态已变化或未纳入快照，请重新扫描")
    measured=db.execute("SELECT identity,links FROM file_metrics WHERE snapshot=? AND path=?",(latest[0],str(rel))).fetchone()
    if measured:
        if not measured[0] or measured[0]!=identity(st) or measured[1]!=1:
            return blocked("深度快照身份无法确认或文件对象已变化")
    if row[2] not in ("review_temp","review_regenerable"):
        return blocked("历史快照未将其标记为候选")
    if time.time_ns()-st.st_mtime_ns<min_age_days*86400*10**9:
        return blocked("文件近期修改，暂不建议清理")
    return dict(status="manual_review",delete_authorized=False,
                logical_bytes=st.st_size,detail=detail,
                reason="通过初步只读复核；仍须核验软件状态、备份与文件用途，优先使用软件官方维护入口。")
