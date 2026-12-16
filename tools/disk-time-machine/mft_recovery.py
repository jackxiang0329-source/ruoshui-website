"""有限缺失路径恢复；仅作探测，不写入快照。"""
from windows_metadata import metadata_by_id,metadata
from pathlib import PureWindowsPath

def recover_paths(records,paths,drive,serial,limit=32,reader=metadata_by_id,path_reader=metadata):
    if not 1<=limit<=1000:
        raise ValueError("恢复上限须为1至1000")
    forbidden=0x10|0x400|0x1000|0x40000|0x400000
    ids=dict.fromkeys(r["file_id"] for r in records
                      if r["file_id"] not in paths and not r["attributes"]&forbidden)
    recovered={}
    unavailable=mismatch=excluded=0
    for fid in list(ids)[:limit]:
        try:
            m=reader(drive,fid,include_path=True)
            if m["file_id"]!=fid or m["serial"]!=serial:
                mismatch+=1
                continue
            if m["directory"] or m["delete_pending"] or m["attributes"]&forbidden or m["links"]!=1:
                excluded+=1
                continue
            p=m["path"]
            # 再打开返回的路径，检查与同一文件引用一致；仍非原子视图。
            v=path_reader(p)
            if (v["file_id"],v["serial"])!=(fid,serial):
                mismatch+=1
                continue
            if v["directory"] or v["delete_pending"] or v["attributes"]&forbidden or v["links"]!=1:
                excluded+=1
                continue
            if (m["logical_bytes"],m["allocation_bytes"])!=(v["logical_bytes"],v["allocation_bytes"]):
                mismatch+=1
                continue
            recovered[fid]=str(PureWindowsPath(p))
        except (OSError,ValueError,KeyError):
            unavailable+=1
    return dict(paths=recovered,attempted=min(len(ids),limit),recovered=len(recovered),
                unavailable=unavailable,mismatch=mismatch,excluded=excluded,
                unattempted=max(0,len(ids)-limit),
                note="仅恢复可核验单链接文件候选路径，不是完整目录或硬链接清单。")
