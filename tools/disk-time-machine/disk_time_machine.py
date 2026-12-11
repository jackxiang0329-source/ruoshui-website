"""弱水·磁盘时光机：只读扫描与 SQLite 历史对比。Python 3.10+。"""
import argparse
import datetime as dt
import json
import os
from pathlib import Path
import sqlite3
import shutil
import stat
import time
from risk_catalog import explain

PERIODS = (7, 15, 30, 90, 180, 365)
SCHEMA = """
CREATE TABLE IF NOT EXISTS snapshots (
 id INTEGER PRIMARY KEY, root TEXT NOT NULL, started INTEGER NOT NULL,
 finished INTEGER, errors INTEGER NOT NULL DEFAULT 0,
 skipped INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS files (
 snapshot INTEGER NOT NULL REFERENCES snapshots(id) ON DELETE CASCADE,
 path TEXT NOT NULL, size INTEGER NOT NULL, modified INTEGER NOT NULL,
 risk TEXT NOT NULL, PRIMARY KEY(snapshot,path)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS volume_samples (
 snapshot INTEGER PRIMARY KEY REFERENCES snapshots(id) ON DELETE CASCADE,
 device TEXT NOT NULL, total INTEGER NOT NULL, free INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS snapshots_root ON snapshots(root,finished);
"""

def base_classify(relative):
    parts = tuple(p.casefold() for p in Path(relative).parts)
    name = parts[-1] if parts else ""
    ext = Path(name).suffix
    if any(p in {".git", ".ssh", ".gnupg", "windows", "system32",
                 "winsxs", "program files", "program files (x86)",
                 "programdata", "system volume information"} for p in parts):
        return "protected"
    if name.startswith(".env") or ext in {".pem", ".key", ".pfx", ".kdbx",
        ".docx", ".xlsx", ".pdf", ".tex", ".py", ".js", ".ts", ".sqlite",
        ".db", ".jpg", ".png", ".zip", ".7z", ".vhdx", ".pst", ".sql"}:
        return "protected"
    # 仅标记待核验的可再生缓存候选；绝不执行删除。
    for i in range(len(parts)-2):
        if parts[i:i+3] == ("appdata", "local", "temp"):
            return "review_temp"
    if any(p in {"__pycache__", "node_modules", ".gradle", ".cache"} for p in parts[:-1]):
        return "review_regenerable"
    return "unknown"

def classify(path):
    return explain(path,base_classify(path))["risk"]

def is_reparse(s):
    return stat.S_ISLNK(s.st_mode) or bool(
        getattr(s, "st_file_attributes", 0) & 0x400)

def root_key(path):
    return os.path.normcase(os.path.abspath(path))

def open_db(path):
    path.parent.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(path)
    db.execute("PRAGMA foreign_keys=ON")
    db.executescript(SCHEMA)
    return db

def scan(db, root, db_path):
    root = root_key(root)
    s = os.lstat(root)
    if not stat.S_ISDIR(s.st_mode) or is_reparse(s):
        raise ValueError("扫描根必须是真实目录，不能是重解析点。")
    excluded = {root_key(str(db_path) + suffix)
                for suffix in ("", "-journal", "-wal", "-shm")}
    errors, skipped, count, total = 0, 0, 0, 0
    with db:
        sid = db.execute("INSERT INTO snapshots(root,started) VALUES (?,?)",
                         (root, int(time.time()))).lastrowid
        stack = [root]
        batch = []
        while stack:
            directory = stack.pop()
            try:
                # 在进入排队目录前复查，避免通常的重解析点替换。
                entry_stat = os.lstat(directory)
                if is_reparse(entry_stat) or not stat.S_ISDIR(entry_stat.st_mode) or entry_stat.st_dev != s.st_dev:
                    skipped += 1
                    continue
                with os.scandir(directory) as items:
                    for item in items:
                        if root_key(item.path) in excluded:
                            skipped += 1
                            continue
                        try:
                            st = item.stat(follow_symlinks=False)
                            if is_reparse(st):
                                skipped += 1
                            elif stat.S_ISDIR(st.st_mode):
                                stack.append(item.path)
                            elif stat.S_ISREG(st.st_mode):
                                rel = os.path.relpath(item.path, root)
                                batch.append((sid, rel, st.st_size,
                                              st.st_mtime_ns, classify(item.path)))
                                count += 1
                                total += st.st_size
                                if len(batch) >= 5000:
                                    db.executemany("INSERT INTO files VALUES (?,?,?,?,?)", batch)
                                    batch.clear()
                            else:
                                skipped += 1
                        except OSError:
                            errors += 1
            except OSError:
                errors += 1
        db.executemany("INSERT INTO files VALUES (?,?,?,?,?)", batch)
        try:
            disk = shutil.disk_usage(root)
            db.execute("INSERT INTO volume_samples VALUES (?,?,?,?)",
                       (sid,str(s.st_dev),disk.total,disk.free))
        except OSError:
            disk = None
        db.execute("UPDATE snapshots SET finished=?,errors=?,skipped=? WHERE id=?",
                   (int(time.time()), errors, skipped, sid))
    return {"snapshot":sid, "root":root, "files":count, "logical_bytes":total,
            "errors":errors, "skipped":skipped, "partial":errors > 0,
            "volume_total_bytes":disk.total if disk else None,
            "volume_free_bytes":disk.free if disk else None,
            "note":"逻辑文件长度；不含未读取区域；非原子快照、非物理占用。"}

def timestamp(t):
    return dt.datetime.fromtimestamp(t, dt.timezone.utc).isoformat()

def compare(db, root, days):
    if days not in PERIODS:
        raise ValueError("不支持的周期")
    root = root_key(root)
    latest = db.execute(
        "SELECT id,finished,errors,skipped FROM snapshots WHERE root=? AND finished IS NOT NULL ORDER BY finished DESC,id DESC LIMIT 1",
        (root,)).fetchone()
    if not latest:
        return {"status":"no_snapshot"}
    target = latest[1] - days*86400
    # 基线最多偏离目标一天；绝不把刚安装时的快照冒充一年前数据。
    old = db.execute(
        """SELECT id,finished,errors,skipped FROM snapshots
           WHERE root=? AND finished IS NOT NULL AND id<>? AND finished<?
             AND abs(finished-?)<=86400 ORDER BY abs(finished-?),id DESC LIMIT 1""",
        (root, latest[0], latest[1], target, target)).fetchone()
    info = {"requested_days":days, "latest":timestamp(latest[1])}
    if not old:
        return dict(info, status="insufficient_history")
    info.update(baseline=timestamp(old[1]), actual_days=(latest[1]-old[1])/86400,
                errors=[old[2],latest[2]], skipped=[old[3],latest[3]])
    volumes = db.execute(
        "SELECT snapshot,device,total,free FROM volume_samples WHERE snapshot IN (?,?)",
        (old[0],latest[0])).fetchall()
    samples = {row[0]:row[1:] for row in volumes}
    if old[0] in samples and latest[0] in samples:
        before, after = samples[old[0]],samples[latest[0]]
        if before[:2] != after[:2]:
            return dict(info,status="volume_changed")
        info.update(volume_used_delta_bytes=before[2]-after[2],
                    volume_total_bytes=after[1],volume_free_bytes=after[2],
                    volume_note="整卷空间变化，不等于扫描目录变化；包含文件系统及其他目录。")
    else:
        info["volume_note"]="缺少卷空间采样，无法验证历史卷一致性。"
    if old[2] or latest[2]:
        return dict(info,status="incomplete_scan")
    if old[3] != latest[3]:
        return dict(info,status="coverage_changed")
    # 两个扫描范围一致，重命名按路径表现为新增和移除，而非推断移动。
    rows = db.execute("""
        SELECT a.path, a.size, b.size, a.risk FROM files a
        LEFT JOIN files b ON b.snapshot=? AND b.path=a.path
        WHERE a.snapshot=? AND (b.path IS NULL OR a.size<>b.size)
        UNION ALL
        SELECT b.path,NULL,b.size,b.risk FROM files b
        LEFT JOIN files a ON a.snapshot=? AND a.path=b.path
        WHERE b.snapshot=? AND a.path IS NULL
    """, (old[0],latest[0],latest[0],old[0]))
    groups, risks, changes = {}, {}, []
    counts = dict(added=0, removed=0, expanded=0, shrunk=0)
    net = added = removed = growth = shrink = 0
    for path, new, previous, risk in rows:
        delta = (new or 0)-(previous or 0)
        net += delta
        changes.append({"path":path,"before":previous,"after":new,"delta":delta,"risk":risk})
        if len(changes) > 200:
            changes.sort(key=lambda x:abs(x["delta"]),reverse=True)
            del changes[100:]
        if previous is None:
            counts["added"] += 1
            added += new
        elif new is None:
            counts["removed"] += 1
            removed += previous
        elif delta > 0:
            counts["expanded"] += 1
            growth += delta
        else:
            counts["shrunk"] += 1
            shrink -= delta
        p = Path(path)
        key = str(p.parent.parts[0]) if p.parent.parts else "."
        groups[key] = groups.get(key,0)+delta
        if delta > 0:
            risks[risk] = risks.get(risk,0)+delta
    return dict(info,status="ok",net_bytes=net,added_bytes=added,
                removed_bytes=removed,expanded_bytes=growth,shrunk_bytes=shrink,
                counts=counts,positive_delta_by_risk=risks,
                top_changes=sorted(changes,key=lambda x:abs(x['delta']),reverse=True)[:100],
                top_groups=sorted(groups.items(),key=lambda x:abs(x[1]),reverse=True)[:30],
                note="路径级逻辑长度变化；不识别真实移动、硬链接或物理磁盘分配。")

def recent(db, root, days):
    root = root_key(root)
    latest = db.execute(
        "SELECT id,finished,errors,skipped FROM snapshots WHERE root=? AND finished IS NOT NULL ORDER BY finished DESC,id DESC LIMIT 1",
        (root,)).fetchone()
    if not latest:
        return {"status":"no_snapshot"}
    lower = (latest[1]-days*86400)*1000000000
    upper = (latest[1]+1)*1000000000
    params = (latest[0],lower,upper)
    predicate = " FROM files WHERE snapshot=? AND modified>=? AND modified<?"
    totals = db.execute("SELECT risk,count(*),sum(size)"+predicate+" GROUP BY risk",params)
    files = db.execute("SELECT path,size,modified,risk"+predicate+" ORDER BY size DESC LIMIT 100",params)
    return {"status":"partial" if latest[2] else "ok", "days":days,
            "as_of":timestamp(latest[1]), "errors":latest[2],"skipped":latest[3],
            "by_risk":[{"risk":r,"files":n,"logical_bytes":s} for r,n,s in totals],
            "top_files":[{"path":p,"logical_bytes":s,"modified":timestamp(m/1e9),"risk":r}
                         for p,s,m,r in files],
            "note":"仅为当前仍存在且近期修改的文件；容量不是净增长，也不证明文件是在周期内新增。"}


def main():
    default = Path(os.environ.get("LOCALAPPDATA",str(Path.home()))) / "Ruoshui" / "DiskTimeMachine" / "history.sqlite3"
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--db",type=Path,default=default)
    subs = parser.add_subparsers(dest="command",required=True)
    subs.add_parser("scan").add_argument("root")
    report = subs.add_parser("compare")
    report.add_argument("root")
    report.add_argument("--days",type=int,choices=PERIODS,default=30)
    recent_parser = subs.add_parser("recent")
    recent_parser.add_argument("root")
    recent_parser.add_argument("--days",type=int,choices=PERIODS,default=30)
    args = parser.parse_args()
    path = args.db.resolve()
    db = open_db(path)
    try:
        if args.command == "scan":
            result = scan(db,args.root,path)
        elif args.command == "recent":
            result = recent(db,args.root,args.days)
        else:
            result = compare(db,args.root,args.days)
        print(json.dumps(result,ensure_ascii=False,indent=2))
    finally:
        db.close()

if __name__ == "__main__":
    main()
