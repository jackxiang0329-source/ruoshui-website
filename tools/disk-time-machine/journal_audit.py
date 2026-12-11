"""为后续 USN 增量快照保存完整扫描前后的日志审计；不重放或改写文件记录。"""
import os
from pathlib import Path
from disk_time_machine import scan,root_key
from ntfs_journal import inspect,normalize_drive

def valid_state(s):
    try:
        return (s.get("status")=="ok" and type(s["volume_serial"]) is int
                and 0<=s["volume_serial"]<2**32 and 0<=int(s["journal_id"])<2**64
                and 0<=int(s["next_usn"])<2**63)
    except (KeyError,TypeError,ValueError):
        return False

def classify_window(before,after):
    if not valid_state(before):
        return "baseline_unavailable",None
    if after.get("status") not in ("ok","partial"):
        return str(after.get("status","unavailable")),None
    if after.get("volume_serial")!=before["volume_serial"] or after.get("journal_id")!=before["journal_id"]:
        return "identity_changed",None
    if after.get("unsupported_records",0):
        return "unsupported_records",None
    try:
        start=int(before["next_usn"])
        end=int(after["next_usn"])
        cursor=int(after["cursor"])
        events=after["records"]
        if not isinstance(events,list) or not start<=cursor<=end<2**63:
            return "invalid_window",None
        usns=[int(r["usn"]) for r in events]
        if any(not start<=u<cursor for u in usns) or any(a>=b for a,b in zip(usns,usns[1:])):
            return "invalid_window",None
        if after["status"]!="ok" or cursor!=end:
            return "partial_window",None
        return "observed_events" if events else "observed_empty",len(events)
    except (KeyError,TypeError,ValueError):
        return "invalid_window",None

def audited_scan(db,root,path,detailed=False,reader=inspect,scanner=scan,drive=None):
    root=root_key(root)
    if drive is None and os.name=="nt":
        drive=Path(root).drive
    before={}
    if drive:
        try:
            drive=normalize_drive(drive)
            before=reader(drive)
        except (OSError,ValueError):
            before={}
    # 即使 NTFS 不支持、权限不足或日志不可用，也执行真实扫描。
    result=scanner(db,root,path,detailed)
    after={}
    if valid_state(before):
        try:
            after=reader(drive,before["journal_id"],int(before["next_usn"]))
        except (OSError,ValueError):
            after={}
    status,count=classify_window(before,after)
    with db:
        db.execute("""CREATE TABLE IF NOT EXISTS snapshot_journal_audit(
            snapshot INTEGER PRIMARY KEY REFERENCES snapshots(id) ON DELETE CASCADE,
            status TEXT NOT NULL, event_count INTEGER, serial INTEGER,
            journal_id TEXT, start_usn TEXT, end_usn TEXT)""")
        db.execute("INSERT INTO snapshot_journal_audit VALUES (?,?,?,?,?,?,?)",
                   (result["snapshot"],status,count,before.get("volume_serial") if valid_state(before) else None,
                    str(before["journal_id"]) if valid_state(before) else None,
                    str(before["next_usn"]) if valid_state(before) else None,
                    str(after["next_usn"]) if count is not None else None))
    return dict(result,journal_audit=dict(status=status,event_count=count,
        note="完整普通扫描；日志审计是整卷事件观察，不能证明原子快照或无文件变化。未启用增量重放。"))
