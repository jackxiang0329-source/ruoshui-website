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

def metadata(path):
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
        return dict(file_id=str((i.index_high<<32)|i.index_low),
                    serial=i.serial,attributes=i.attributes,logical_bytes=s.eof,
                    allocation_bytes=s.allocation,links=s.links,
                    directory=bool(s.directory),delete_pending=bool(s.delete_pending))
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
