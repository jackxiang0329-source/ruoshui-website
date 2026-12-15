"""NTFS MFT 只读有界枚举及候选路径解析；不代替容量扫描。"""
import argparse
import json
import struct
from pathlib import PureWindowsPath
from ntfs_journal import volume, normalize_drive, parse_records
from windows_metadata import metadata, verify_candidates, verify_ids
from mft_recovery import recover_paths

ENUM=0x000900b3
REQUEST=struct.Struct("<Qqq")
DIRECTORY=0x10
REPARSE=0x400
MAX_USN=(1<<63)-1

def enumerate_records(ioctl,max_batches=64,start=0):
    if not 1<=max_batches<=256 or not 0<=start<2**64:
        raise ValueError("无效枚举参数")
    records=[]
    unknown=0
    cursor=start
    for _ in range(max_batches):
        try:
            data=ioctl(ENUM,REQUEST.pack(cursor,0,MAX_USN),size=65536)
        except OSError as exc:
            if getattr(exc,"winerror",None)==38:
                return dict(status="enumerated" if not unknown else "partial",
                            cursor=str(cursor),records=records,unsupported=unknown,eof=True)
            raise
        _,batch,unsupported=parse_records(data)
        nxt=struct.unpack_from("<Q",data)[0]
        if nxt<=cursor:
            return dict(status="stalled",cursor=str(cursor),records=records,unsupported=unknown,eof=False)
        records.extend(batch)
        unknown+=unsupported
        cursor=nxt
    return dict(status="partial",cursor=str(cursor),records=records,unsupported=unknown,eof=False)

def candidate_paths(records,drive,root_id,verified_root=False):
    """以完整64位文件引用号关联；拒绝孤儿、循环、歧义及重解析点。
    路径仅为候选，未与当前文件句柄验证，不可用于清理。
    """
    root=PureWindowsPath(normalize_drive(drive)+"\\")
    root_id=str(root_id)
    by_id={}
    ambiguous=set()
    for r in records:
        key=r["file_id"]
        old=by_id.get(key)
        if old and (old["parent_id"],old["name"],old["attributes"])!=(r["parent_id"],r["name"],r["attributes"]):
            ambiguous.add(key)
        by_id[key]=r
    cache={}
    base=by_id.get(root_id)
    # 有界 MFT 枚举可能未包含根记录。仅接受调用方已通过同卷句柄核验的根身份。
    # 若枚举确实包含根记录但属性冲突，仍拒绝，不以外部锚点掩盖异常。
    if root_id not in ambiguous and (
        (base and base["attributes"]&DIRECTORY and not base["attributes"]&REPARSE)
        or (base is None and verified_root)
    ):
        cache[root_id]=root
    def resolve(fid):
        chain=[]
        seen=set()
        cur=fid
        while cur not in cache:
            if cur in seen or cur in ambiguous or cur not in by_id or cur==root_id:
                return None
            seen.add(cur)
            r=by_id[cur]
            name=r["name"]
            if (r["attributes"]&REPARSE or not name or name in (".","..")
                    or any(c in name for c in "\\/:*\x00?\"<>|") or "\ufffd" in name
                    or name.endswith((" ","."))):
                return None
            parent=r["parent_id"]
            if parent!=root_id or root_id not in cache:
                if parent not in by_id or not by_id[parent]["attributes"]&DIRECTORY:
                    return None
            chain.append((cur,name))
            cur=parent
            if len(chain)>1024:
                return None
        path=cache[cur]
        for key,name in reversed(chain):
            path=path/name
            cache[key]=path
        return cache.get(fid)
    paths={}
    for fid in by_id:
        p=resolve(fid)
        if p is not None:
            paths[fid]=str(p)
    return paths

def probe(drive,max_batches=64,verify_limit=0,id_verify_limit=0,recover_limit=0):
    try:
        drive=normalize_drive(drive)
        with volume(drive) as (ioctl,serial):
            result=enumerate_records(ioctl,max_batches)
        records=result.pop("records")
        # 根引用必须来自真实卷根元数据，而非猜测序列号。
        root_meta=metadata(drive+"\\")
        if root_meta["serial"]!=serial or not root_meta["directory"] or root_meta["attributes"]&REPARSE:
            return {"status":"volume_changed","note":"卷根身份验证失败；不进行路径核验。"}
        root_id=root_meta["file_id"]
        paths=candidate_paths(records,drive,root_id,verified_root=True)
        recovery=recover_paths(records,paths,drive,serial,limit=recover_limit) if recover_limit else None
        if recovery:
            paths.update(recovery.pop("paths"))
        files={r["file_id"] for r in records if not r["attributes"]&DIRECTORY}
        sample=verify_candidates({k:v for k,v in paths.items() if k in files},serial,limit=verify_limit) if verify_limit else None
        id_sample=verify_ids(records,drive,serial,limit=id_verify_limit) if id_verify_limit else None
        ids={r["file_id"] for r in records}
        diagnostics=dict(root_record_present=root_id in ids,
                         direct_root_children=sum(r["parent_id"]==root_id and r["file_id"]!=root_id for r in records),
                         missing_parent_records=sum(r["parent_id"] not in ids and r["parent_id"]!=root_id for r in records),
                         candidate_file_count=sum(k in files for k in paths))
        return dict(result,volume_serial=serial,record_count=len(records),verified_sample=sample,
                    candidate_count=len(paths),unmapped_count=len(ids)-len(paths),mapping_diagnostics=diagnostics,
                    verified_id_sample=id_sample,recovery=recovery,
                    note="仅枚举记录和候选路径，不提供文件大小，不保证完整硬链接路径；没有写入快照。")
    except (OSError,ValueError) as exc:
        return {"status":"unavailable","error":str(exc),"note":"不自动提权；普通扫描仍可使用。"}

if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("drive")
    p.add_argument("--max-batches",type=int,default=64)
    p.add_argument("--verify-limit",type=int,default=0)
    p.add_argument("--id-verify-limit",type=int,default=0)
    p.add_argument("--recover-limit",type=int,default=0)
    a=p.parse_args()
    print(json.dumps(probe(a.drive,a.max_batches,a.verify_limit,a.id_verify_limit,a.recover_limit),ensure_ascii=False,indent=2))
