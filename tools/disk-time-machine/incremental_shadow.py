"""受限 USN 增量容量影子验证：只与真实完整快照比对，绝不创建或替换快照。"""
from pathlib import PureWindowsPath
from disk_time_machine import root_key
from windows_metadata import metadata_by_id,metadata
from journal_audit import classify_window,valid_state

DATA=0x1|0x2|0x4
CLOSE=0x80000000
FORBIDDEN=0x10|0x400|0x1000|0x40000|0x400000

def shadow(db,root,baseline,current,before,window,reader=metadata_by_id,path_reader=metadata,max_events=1000,root_reader=metadata):
    if not 1<=max_events<=10000:
        raise ValueError("事件上限无效")
    def blocked(reason):
        return dict(status="fallback",reason=reason,incremental_written=False)
    if not valid_state(before):
        return blocked("baseline_unavailable")
    status,count=classify_window(before,window)
    if status not in ("observed_empty","observed_events") or count>max_events:
        return blocked("journal_"+status if count is None else "event_limit")
    root=root_key(root)
    snapshots=db.execute("""SELECT id,root,finished,errors,skipped FROM snapshots
        WHERE id IN (?,?)""",(baseline,current)).fetchall()
    by_id={r[0]:r for r in snapshots}
    if baseline==current or len(by_id)!=2 or any(r[1]!=root or r[2] is None or r[3] or r[4] for r in snapshots) or by_id[baseline][2]>by_id[current][2]:
        return blocked("incomplete_baseline_or_current")
    rootpath=PureWindowsPath(root)
    if not rootpath.is_absolute() or len(rootpath.drive)!=2:
        return blocked("not_windows_local_root")
    candidates={}
    try:
        # 根目录与事件路径均采用句柄规范化路径；短文件名等别名不能直接作为边界。
        anchor=root_reader(str(rootpath),include_path=True)
        canonical=PureWindowsPath(anchor["path"])
        if (not canonical.is_absolute() or canonical.drive.upper()!=rootpath.drive.upper()
                or ".." in canonical.parts or not anchor["directory"] or anchor["delete_pending"]
                or anchor["attributes"]&(FORBIDDEN&~0x10) or anchor["serial"]!=before["volume_serial"]):
            return blocked("root_identity")
        confirmed=root_reader(str(canonical))
        if (confirmed["file_id"],confirmed["serial"])!=(anchor["file_id"],anchor["serial"]) or not confirmed["directory"] or confirmed["delete_pending"] or confirmed["attributes"]&(FORBIDDEN&~0x10):
            return blocked("root_identity")
        for event in window["records"]:
            reason=event["reason"]
            if type(reason) is not int or not reason&DATA or reason&~(DATA|CLOSE) or event["attributes"]&FORBIDDEN:
                return blocked("structural_or_unsupported_event")
            fid=event["file_id"]
            if fid in candidates:
                continue
            m=reader(rootpath.drive,fid,include_path=True)
            if m["serial"]!=before["volume_serial"] or m["file_id"]!=fid or m["directory"] or m["delete_pending"] or m["attributes"]&FORBIDDEN or m["links"]!=1:
                return blocked("identity_or_link")
            p=PureWindowsPath(m["path"])
            if ".." in p.parts or not p.is_relative_to(canonical) or p==canonical:
                return blocked("outside_root")
            rel=str(p.relative_to(canonical))
            # 通过用户原始扫描根重新打开同一相对路径，避免规范路径别名越界。
            v=path_reader(str(rootpath/rel))
            if any(m[k]!=v[k] for k in ("serial","file_id","logical_bytes","attributes","links","directory","delete_pending")):
                return blocked("metadata_changed")
            old=db.execute("SELECT size FROM files WHERE snapshot=? AND path=?",(baseline,rel)).fetchone()
            new=db.execute("SELECT size FROM files WHERE snapshot=? AND path=?",(current,rel)).fetchone()
            if old is None or new is None or new[0]!=m["logical_bytes"]:
                return blocked("missing_or_changed_snapshot_record")
            candidates[fid]=(rel,old[0],new[0])
        last=root_reader(str(rootpath))
        if (last["file_id"],last["serial"])!=(anchor["file_id"],anchor["serial"]) or not last["directory"] or last["delete_pending"] or last["attributes"]&(FORBIDDEN&~0x10):
            return blocked("root_identity")
    except (OSError,ValueError,KeyError,TypeError):
        return blocked("unavailable_metadata")
    paths={p:(a,b) for p,a,b in candidates.values() if a!=b}
    if len(paths)!=sum(a!=b for p,a,b in candidates.values()):
        return blocked("ambiguous_path")
    # 检查真实完整扫描的全部容量差异，而不是仅验证抽样文件。
    actual=db.execute("""SELECT a.path,a.size,b.size FROM files a LEFT JOIN files b
        ON b.snapshot=? AND b.path=a.path WHERE a.snapshot=? AND (b.path IS NULL OR a.size<>b.size)
        UNION ALL SELECT b.path,NULL,b.size FROM files b LEFT JOIN files a
        ON a.snapshot=? AND a.path=b.path WHERE b.snapshot=? AND a.path IS NULL""",
        (current,baseline,baseline,current))
    seen=0
    for p,a,b in actual:
        if paths.get(p)!=(a,b):
            return blocked("full_scan_disagreement")
        seen+=1
    if seen!=len(paths):
        return blocked("full_scan_disagreement")
    return dict(status="shadow_match",candidate_files=len(candidates),changed_files=seen,
                logical_delta=sum(b-a for a,b in paths.values()),incremental_written=False,
                note="仅核对受限数据长度事件与完整扫描的逻辑容量差异；不证明路径身份连续、风险标签或其他元数据一致。")
