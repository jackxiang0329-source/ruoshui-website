"""快照概览及分页文件检索，所有指标只来自本地历史库。"""
from disk_time_machine import root_key,timestamp
from risk_catalog import LABELS

def latest(db,root):
    return db.execute("""SELECT id,finished,errors,skipped FROM snapshots
        WHERE root=? AND finished IS NOT NULL ORDER BY finished DESC,id DESC LIMIT 1""",
        (root_key(root),)).fetchone()

def overview(db,root):
    s=latest(db,root)
    if not s:
        return {"status":"no_snapshot","risk_groups":[]}
    sid,finished,errors,skipped=s
    files,total=db.execute("SELECT count(*),coalesce(sum(size),0) FROM files WHERE snapshot=?",(sid,)).fetchone()
    risk=db.execute("""SELECT risk,count(*),coalesce(sum(size),0) FROM files
        WHERE snapshot=? GROUP BY risk ORDER BY sum(size) DESC""",(sid,)).fetchall()
    volume=db.execute("SELECT total,free FROM volume_samples WHERE snapshot=?",(sid,)).fetchone()
    return dict(status="partial" if errors or skipped else "ok",snapshot=sid,time=timestamp(finished),
                files=files,logical_bytes=total,errors=errors,skipped=skipped,
                total_bytes=volume[0] if volume else None,free_bytes=volume[1] if volume else None,
                risk_groups=[dict(risk=r,label=LABELS.get(r,r),files=n,logical_bytes=b) for r,n,b in risk],
                note="风险和逻辑长度来自快照；可能含硬链接重复，不能当作可释放容量。")

def search(db,root,keyword="",risk="",min_bytes=0,limit=100,offset=0,snapshot=None):
    if risk and risk not in LABELS:
        raise ValueError("未知风险类别")
    if not 1<=limit<=500 or offset<0 or min_bytes<0 or len(keyword)>1024:
        raise ValueError("检索参数无效")
    s=latest(db,root) if snapshot is None else db.execute(
        "SELECT id,finished,errors,skipped FROM snapshots WHERE id=? AND root=? AND finished IS NOT NULL",
        (snapshot,root_key(root))).fetchone()
    if not s:
        return {"status":"no_snapshot","files":[],"matches":0}
    sid,finished,errors,skipped=s
    # Unicode casefold 保留中文及字面通配符，不插入 SQL 字符串。
    db.create_function("fold",1,lambda x:x.casefold())
    where="snapshot=? AND size>=? AND instr(fold(path),?)>0"
    args=[sid,min_bytes,keyword.casefold()]
    if risk:
        where+=" AND risk=?"
        args.append(risk)
    # SQLite 的 instr(haystack,'') 为1，因此空关键词匹配所有文件。
    count=db.execute("SELECT count(*) FROM files WHERE "+where,args).fetchone()[0]
    rows=db.execute("SELECT path,size,risk FROM files WHERE "+where+
                    " ORDER BY size DESC,path LIMIT ? OFFSET ?",args+[limit,offset]).fetchall()
    return dict(status="partial" if errors or skipped else "ok",snapshot=sid,time=timestamp(finished),
                matches=count,offset=offset,limit=limit,errors=errors,skipped=skipped,
                files=[dict(path=p,logical_bytes=b,risk=r) for p,b,r in rows],
                note="检索全部已扫描记录，不仅是前100项；历史风险标签可能已过期。")
