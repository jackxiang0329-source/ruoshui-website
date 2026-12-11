"""Windows 隔离临时目录真实 USN 文件增长实验；只输出聚合结果。"""
import json
import os
import tempfile
from pathlib import Path
from disk_time_machine import open_db,scan
from ntfs_journal import inspect
from windows_metadata import metadata
from incremental_shadow import shadow
from journal_audit import valid_state,classify_window

def experiment(case="growth"):
    if os.name!="nt":
        return {"status":"unavailable","reason":"not_windows"}
    expected={"growth":8192,"truncate":-2048,"overwrite":0,"rename":0}
    if case not in expected:
        raise ValueError("unknown fixture case")
    with tempfile.TemporaryDirectory(prefix="ruoshui-usn-lab-") as tmp:
        base=Path(tmp)
        root=base/"sample"
        root.mkdir()
        f=root/"growth.bin"
        f.write_bytes(b"x"*4096)
        dbpath=base/"lab.sqlite3"
        db=open_db(dbpath)
        try:
            first=scan(db,root,dbpath)
            fid=metadata(f)["file_id"]
            before=inspect(root.drive)
            if not valid_state(before):
                return {"status":"unavailable","reason":"journal_baseline"}
            if case=="rename":
                f.rename(root/"renamed.bin")
            else:
                with f.open("ab" if case=="growth" else "r+b") as stream:
                    if case=="growth":
                        stream.write(b"y"*8192)
                    elif case=="truncate":
                        stream.truncate(2048)
                    else:
                        stream.write(b"z"*4096)
                    stream.flush()
                    os.fsync(stream.fileno())
            second=scan(db,root,dbpath)
            after=inspect(root.drive,before["journal_id"],int(before["next_usn"]),max_batches=64)
            status,count=classify_window(before,after)
            if count is None:
                return {"status":"fallback","reason":status,"actual_delta":second["logical_bytes"]-first["logical_bytes"]}
            # 这是隔离夹具的已知文件 ID 白名单，不是通用增量扫描过滤器。
            # 背景卷事件不能冒充夹具事件；真实全量差异仍作为独立验收。
            events=[r for r in after["records"] if r["file_id"]==fid]
            result=shadow(db,root,first["snapshot"],second["snapshot"],before,dict(after,records=events))
            actual=second["logical_bytes"]-first["logical_bytes"]
            if actual!=expected[case]:
                raise RuntimeError("真实夹具容量变化错误")
            if case=="rename" and result["status"]=="shadow_match":
                raise RuntimeError("结构性变化不得通过受限增量验证")
            if result["status"]=="shadow_match" and result["logical_delta"]!=actual:
                raise RuntimeError("影子容量差异错误")
            if not events and result["status"]=="shadow_match":
                raise RuntimeError("缺失事件不得通过")
            return dict(result,case=case,actual_delta=actual,volume_event_count=count,fixture_event_count=len(events),
                        note="真实临时文件增长夹具；按已知文件ID筛选整卷背景事件，不适用于未知用户目录。未写入增量快照。")
        finally:
            db.close()

if __name__=="__main__":
    print(json.dumps({case:experiment(case) for case in ("growth","truncate","overwrite","rename")},ensure_ascii=True,indent=2))
