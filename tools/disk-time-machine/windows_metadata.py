"""Windows 只读句柄元数据：同一文件句柄查询身份、逻辑长度及分配长度。"""
import ctypes as c
from ctypes import wintypes as w
import os
from pathlib import PureWindowsPath

class HandleInfo(c.Structure):
    _fields_=[("attributes",w.DWORD),("created",w.FILETIME),
              ("accessed",w.FILETIME),("modified",w.FILETIME),
              ("serial",w.DWORD),("size_high",w.DWORD),("size_low",w.DWORD),
              ("links",w.DWORD),("index_high",w.DWORD),("index_low",w.DWORD)]

class StandardInfo(c.Structure):
    _fields_=[("allocation",c.c_int64),("eof",c.c_int64),
              ("links",w.DWORD),("delete_pending",c.c_ubyte),("directory",c.c_ubyte)]

def metadata(path,include_path=False):
    if os.name!="nt":
        raise OSError("Windows 句柄查询仅支持 Windows")
    p=PureWindowsPath(path)
    if not p.is_absolute() or len(p.drive)!=2 or p.drive[1]!=":" or ".." in p.parts:
        raise ValueError("仅支持本地卷绝对路径")
    k=c.WinDLL("kernel32",use_last_error=True)
    k.CreateFileW.argtypes=[w.LPCWSTR,w.DWORD,w.DWORD,c.c_void_p,w.DWORD,w.DWORD,w.HANDLE]
    k.CreateFileW.restype=w.HANDLE
    k.GetFileInformationByHandle.argtypes=[w.HANDLE,c.POINTER(HandleInfo)]
    k.GetFileInformationByHandle.restype=w.BOOL
    k.GetFileInformationByHandleEx.argtypes=[w.HANDLE,c.c_int,c.c_void_p,w.DWORD]
    k.GetFileInformationByHandleEx.restype=w.BOOL
    k.CloseHandle.argtypes=[w.HANDLE]
    k.CloseHandle.restype=w.BOOL
    # FILE_READ_ATTRIBUTES；不读取内容；打开最终重解析点自身，不自动提权。
    h=k.CreateFileW("\\\\?\\"+str(p),0x80,7,None,3,0x02200000,None)
    if h==c.c_void_p(-1).value:
        raise c.WinError(c.get_last_error())
    try:
        i=HandleInfo()
        s=StandardInfo()
        if not k.GetFileInformationByHandle(h,c.byref(i)):
            raise c.WinError(c.get_last_error())
        if not k.GetFileInformationByHandleEx(h,1,c.byref(s),c.sizeof(s)):
            raise c.WinError(c.get_last_error())
        if s.allocation<0 or s.eof<0:
            raise ValueError("文件大小异常")
        result=dict(file_id=str((i.index_high<<32)|i.index_low),
                    serial=i.serial,attributes=i.attributes,logical_bytes=s.eof,
                    allocation_bytes=s.allocation,links=s.links,
                    directory=bool(s.directory),delete_pending=bool(s.delete_pending))
        if include_path and not s.delete_pending and not i.attributes&(0x400|0x1000|0x40000|0x400000):
            result["path"]=final_handle_path(k,h,p.drive)
        return result
    finally:
        k.CloseHandle(h)

def verify_candidates(paths,serial,reader=metadata,limit=1000):
    if not 1<=limit<=10000:
        raise ValueError("核验数量须为1至10000")
    counts=dict(verified=0,unavailable=0,mismatch=0,excluded=0)
    logical=allocated=hardlinks=0
    for fid,path in list(paths.items())[:limit]:
        try:
            m=reader(path)
        except (OSError,ValueError):
            counts["unavailable"]+=1
            continue
        if m["file_id"]!=str(fid) or m["serial"]!=serial:
            counts["mismatch"]+=1
            continue
        if m["directory"] or m["delete_pending"] or m["attributes"]&(0x400|0x1000|0x40000|0x400000):
            counts["excluded"]+=1
            continue
        counts["verified"]+=1
        logical+=m["logical_bytes"]
        allocated+=m["allocation_bytes"]
        hardlinks+=int(m["links"]>1)
    return dict(counts,attempted=sum(counts.values()),unattempted=max(0,len(paths)-limit),
                logical_bytes=logical,allocation_bytes=allocated,hardlink_objects=hardlinks,
                note="仅为成功核验文件对象的分配长度样本，不代表整盘大小或可释放空间；不是原子快照。")


class IdUnion(c.Union):
    _fields_=[("file_id",c.c_int64),("extended",c.c_ubyte*16)]

class IdDescriptor(c.Structure):
    _fields_=[("size",w.DWORD),("kind",c.c_int),("value",IdUnion)]

def normalize_handle_path(value,drive):
    from ntfs_journal import normalize_drive
    if not value.startswith("\\\\?\\"):
        raise ValueError("非规范化本地路径")
    p=PureWindowsPath(value[4:])
    if not p.is_absolute() or p.drive.upper()!=normalize_drive(drive) or ".." in p.parts:
        raise ValueError("句柄路径不属于请求卷")
    if any(":" in part or "\x00" in part for part in p.parts[1:]):
        raise ValueError("不支持数据流或非法路径")
    return str(p)

def final_handle_path(k,h,drive):
    fn=k.GetFinalPathNameByHandleW
    fn.argtypes=[w.HANDLE,w.LPWSTR,w.DWORD,w.DWORD]
    fn.restype=w.DWORD
    n=fn(h,None,0,0)
    if not 0<n<=32768:
        raise OSError("无法获取有界规范化句柄路径")
    buf=c.create_unicode_buffer(n+1)
    actual=fn(h,buf,len(buf),0)
    if not 0<actual<len(buf):
        raise OSError("句柄路径在查询期间变化或不可用")
    return normalize_handle_path(buf.value,drive)

def metadata_by_id(drive,file_id,include_path=False):
    """按完整 NTFS 引用打开只读属性句柄，不需要由父目录推测路径。"""
    from ntfs_journal import normalize_drive
    drive=normalize_drive(drive)
    fid=int(file_id)
    if os.name!="nt" or not 0<=fid<2**64:
        raise ValueError("仅支持 Windows 64位文件引用")
    k=c.WinDLL("kernel32",use_last_error=True)
    k.CreateFileW.argtypes=[w.LPCWSTR,w.DWORD,w.DWORD,c.c_void_p,w.DWORD,w.DWORD,w.HANDLE]
    k.CreateFileW.restype=w.HANDLE
    k.OpenFileById.argtypes=[w.HANDLE,c.POINTER(IdDescriptor),w.DWORD,w.DWORD,c.c_void_p,w.DWORD]
    k.OpenFileById.restype=w.HANDLE
    k.CloseHandle.argtypes=[w.HANDLE]
    k.CloseHandle.restype=w.BOOL
    k.GetFileInformationByHandle.argtypes=[w.HANDLE,c.POINTER(HandleInfo)]
    k.GetFileInformationByHandle.restype=w.BOOL
    k.GetFileInformationByHandleEx.argtypes=[w.HANDLE,c.c_int,c.c_void_p,w.DWORD]
    k.GetFileInformationByHandleEx.restype=w.BOOL
    invalid=c.c_void_p(-1).value
    hint=k.CreateFileW(drive+"\\",0x80,7,None,3,0x02200000,None)
    if hint==invalid:
        raise c.WinError(c.get_last_error())
    try:
        desc=IdDescriptor()
        desc.size=c.sizeof(desc)
        desc.kind=0 # FileIdType
        desc.value.file_id=c.c_int64(fid).value
        h=k.OpenFileById(hint,c.byref(desc),0x80,7,None,0x02200000)
        if h==invalid:
            raise c.WinError(c.get_last_error())
        try:
            i=HandleInfo()
            s=StandardInfo()
            if not k.GetFileInformationByHandle(h,c.byref(i)):
                raise c.WinError(c.get_last_error())
            if not k.GetFileInformationByHandleEx(h,1,c.byref(s),c.sizeof(s)):
                raise c.WinError(c.get_last_error())
            if s.allocation<0 or s.eof<0:
                raise ValueError("文件长度异常")
            result=dict(file_id=str((i.index_high<<32)|i.index_low),serial=i.serial,
                        attributes=i.attributes,directory=bool(s.directory),
                        delete_pending=bool(s.delete_pending),logical_bytes=s.eof,
                        allocation_bytes=s.allocation,links=s.links)
            if include_path and not s.directory and not s.delete_pending and not i.attributes&(0x400|0x1000|0x40000|0x400000):
                result["path"]=final_handle_path(k,h,drive)
            return result
        finally:
            k.CloseHandle(h)
    finally:
        k.CloseHandle(hint)

def verify_ids(records,drive,serial,limit=32,reader=metadata_by_id):
    if not 1<=limit<=1000:
        raise ValueError("核验数量须为1至1000")
    # 不读取内容，不跟随重解析点，不返回文件名。跳过目录和离线文件。
    excluded_mask=0x10|0x400|0x1000|0x40000|0x400000
    ids=dict.fromkeys(r["file_id"] for r in records if not r["attributes"]&excluded_mask)
    return verify_candidates({fid:fid for fid in ids},serial,
                             reader=lambda fid:reader(drive,fid),limit=limit)
