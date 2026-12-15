"""磁盘时光机：快照目录聚合、增长异常及历史保留预览。"""
import os
import time
from pathlib import Path
from disk_time_machine import root_key, timestamp

def directory_view(db, root, folder=".", limit=100):
    if not 1<=limit<=1000:
        raise ValueError("limit must be 1..1000")
    folder=Path(folder)
    if folder.is_absolute() or folder.drive or ".." in folder.parts:
        raise ValueError("仅接受快照内相对目录")
    root=root_key(root)
    snapshot=db.execute("""SELECT id,finished,errors,skipped FROM snapshots
        WHERE root=? AND finished IS NOT NULL ORDER BY finished DESC,id DESC LIMIT 1""",(root,)).fetchone()
    if snapshot is None:
        return {"status":"no_snapshot","entries":[]}
    sid,finished,errors,skipped=snapshot
    parts=folder.parts
    groups={}
    total=0
    if parts:
        # 路径主键按 BINARY 排序；固定前缀区间避免 LIKE 通配符和整快照扫描。
        prefix=str(folder)+os.sep
        stop=prefix[:-1]+chr(ord(os.sep)+1)
        rows=db.execute("SELECT path,size FROM files WHERE snapshot=? AND path>=? AND path<?",(sid,prefix,stop))
    else:
        rows=db.execute("SELECT path,size FROM files WHERE snapshot=?",(sid,))
    for path,size in rows:
        p=Path(path).parts
        if p[:len(parts)]!=parts or len(p)<=len(parts):
            continue
        name=p[len(parts)]
        is_dir=len(p)>len(parts)+1
        key=(name,is_dir)
        a=groups.setdefault(key,[0,0])
        a[0]+=size
        a[1]+=1
        total+=size
    ranked=sorted(groups.items(),key=lambda item:(-item[1][0],item[0][0]))
    entries=[dict(name=name,path=str(folder/name),kind="directory" if is_dir else "file",
                  logical_bytes=size,files=count)
             for (name,is_dir),(size,count) in ranked[:limit]]
    return dict(status="partial" if errors or skipped else "ok",folder=str(folder),
                snapshot=sid,time=timestamp(finished),logical_bytes=total,
                entries=entries,entry_count=len(groups),
                other_bytes=total-sum(e["logical_bytes"] for e in entries),
                errors=errors,skipped=skipped,
                note="仅统计已扫描文件路径的逻辑长度；硬链接可能重复。")

def retention_preview(db,keep_days=400,now=None):
    if not 366<=keep_days<=3650:
        raise ValueError("保留期限至少366天，避免破坏一年历史分析")
    now=int(time.time()) if now is None else int(now)
    cutoff=now-keep_days*86400
    rows=db.execute("""SELECT s.id,s.root,s.finished FROM snapshots s
        WHERE s.finished<? AND EXISTS (
            SELECT 1 FROM snapshots n WHERE n.root=s.root AND n.finished IS NOT NULL
            AND (n.finished>s.finished OR (n.finished=s.finished AND n.id>s.id)))
        ORDER BY s.finished,s.id""",(cutoff,))
    candidates=[dict(id=i,root=r,time=timestamp(t)) for i,r,t in rows]
    page_count=db.execute("PRAGMA page_count").fetchone()[0]
    page_size=db.execute("PRAGMA page_size").fetchone()[0]
    return dict(status="preview",keep_days=keep_days,candidates=candidates[:100],
                candidate_count=len(candidates),database_pages_bytes=page_count*page_size,
                note="仅预览历史数据库记录；不会删除任何快照或用户文件。")

def growth_alert(db,root,threshold_bytes=5*1024**3):
    if threshold_bytes<=0:
        raise ValueError("阈值必须大于零")
    rows=db.execute("""SELECT s.finished,v.device,v.total,v.free
        FROM snapshots s JOIN volume_samples v ON v.snapshot=s.id
        WHERE s.root=? AND s.finished IS NOT NULL
        ORDER BY s.finished DESC,s.id DESC LIMIT 2""",(root_key(root),)).fetchall()
    if len(rows)<2:
        return {"status":"insufficient_history"}
    a,b=rows
    if a[1:3]!=b[1:3]:
        return {"status":"volume_changed"}
    delta=b[3]-a[3]
    return dict(status="alert" if delta>=threshold_bytes else "normal",
                delta_bytes=delta,threshold_bytes=threshold_bytes,
                elapsed_seconds=a[0]-b[0],from_time=timestamp(b[0]),to_time=timestamp(a[0]),
                note="两次实际整卷采样差值，不代表某一目录或某一天的增长。")
