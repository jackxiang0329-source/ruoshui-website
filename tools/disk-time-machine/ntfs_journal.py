"""Windows NTFS USN 日志只读探测与有界读取。绝不创建、删除或重置日志。"""
import ctypes as c
from ctypes import wintypes as w
import os
import re
import struct
from contextlib import contextmanager

QUERY = 0x000900f4
READ = 0x000900bb
MASK = 0xffffffff
HEADER = struct.Struct("<IHHQQqqIIIIHH")
JOURNAL = struct.Struct("<QqqqqQQ")
REQUEST = struct.Struct("<qIIQQQ")

def parse_records(data):
    """解析 READ 返回的后续 USN 和 V2 记录；不猜测未知版本的布局。"""
    if len(data) < 8:
        raise ValueError("USN 缓冲区过短")
    cursor, = struct.unpack_from("<q",data)
    offset, records, unsupported = 8, [], 0
    while offset < len(data):
        if len(data)-offset < 8:
            raise ValueError("USN 记录头不完整")
        length, major, minor = struct.unpack_from("<IHH",data,offset)
        if length < 8 or length % 8 or offset+length > len(data):
            raise ValueError("USN 记录长度非法")
        if major != 2:
            unsupported += 1
        else:
            if length < HEADER.size:
                raise ValueError("V2 记录过短")
            _,_,_,file_id,parent_id,usn,ts,reason,source,security,attrs,nlen,noff = HEADER.unpack_from(data,offset)
            if noff < HEADER.size or nlen % 2 or noff+nlen > length:
                raise ValueError("USN 文件名边界非法")
            name = data[offset+noff:offset+noff+nlen].decode("utf-16-le",errors="replace")
            records.append({"file_id":str(file_id),"parent_id":str(parent_id),
                            "usn":str(usn),"filetime":str(ts),"name":name,
                            "reason":reason,"attributes":attrs})
        offset += length
    return cursor,records,unsupported

def normalize_drive(drive):
    if not re.fullmatch(r"[A-Za-z]:\\?",drive):
        raise ValueError("请提供本地盘符，例如 C: 或 C:\\")
    return drive[:2].upper()

@contextmanager
def volume(drive):
    drive = normalize_drive(drive)
    if os.name != "nt":
        raise OSError("USN 仅支持 Windows NTFS")
    k = c.WinDLL("kernel32",use_last_error=True)
    k.CreateFileW.argtypes = [w.LPCWSTR,w.DWORD,w.DWORD,c.c_void_p,w.DWORD,w.DWORD,w.HANDLE]
    k.CreateFileW.restype = w.HANDLE
    k.CloseHandle.argtypes = [w.HANDLE]
    k.CloseHandle.restype = w.BOOL
    k.DeviceIoControl.argtypes = [w.HANDLE,w.DWORD,c.c_void_p,w.DWORD,c.c_void_p,w.DWORD,c.POINTER(w.DWORD),c.c_void_p]
    k.DeviceIoControl.restype = w.BOOL
    k.GetVolumeInformationW.argtypes = [w.LPCWSTR,w.LPWSTR,w.DWORD,c.POINTER(w.DWORD),c.POINTER(w.DWORD),c.POINTER(w.DWORD),w.LPWSTR,w.DWORD]
    k.GetVolumeInformationW.restype = w.BOOL
    fs = c.create_unicode_buffer(32)
    serial = w.DWORD()
    if not k.GetVolumeInformationW(drive+"\\",None,0,c.byref(serial),None,None,fs,len(fs)):
        raise c.WinError(c.get_last_error())
    if fs.value.upper() != "NTFS":
        raise ValueError("仅支持 NTFS；其他文件系统使用普通扫描")
    h = k.CreateFileW("\\\\.\\"+drive,0x80000000,7,None,3,0,None)
    if h == c.c_void_p(-1).value:
        raise c.WinError(c.get_last_error())
    try:
        def ioctl(control, payload=b"", size=65536):
            out = c.create_string_buffer(size)
            count = w.DWORD()
            inp = c.create_string_buffer(payload) if payload else None
            if not k.DeviceIoControl(h,control,inp,len(payload),out,size,c.byref(count),None):
                raise c.WinError(c.get_last_error())
            return out.raw[:count.value]
        yield ioctl,serial.value
    finally:
        k.CloseHandle(h)

def query(ioctl):
    raw = ioctl(QUERY,size=4096)
    if len(raw)<JOURNAL.size:
        raise ValueError("日志状态数据不完整")
    jid,first,next_usn,lowest,max_usn,max_size,delta=JOURNAL.unpack_from(raw)
    return {"journal_id":str(jid),"first_usn":str(first),"next_usn":str(next_usn),
            "lowest_valid_usn":str(lowest),"max_size_bytes":max_size}

def checkpoint_status(state, journal_id, start):
    if str(journal_id)!=state["journal_id"]:
        return "journal_changed"
    if start < max(int(state["first_usn"]),int(state["lowest_valid_usn"])):
        return "history_expired"
    if start > int(state["next_usn"]):
        return "invalid_cursor"
    return "ok"

def inspect(drive, journal_id=None, start=None, max_batches=8):
    if not 1<=max_batches<=64:
        raise ValueError("批次数必须为 1—64")
    if (journal_id is None)!=(start is None):
        raise ValueError("必须同时提供日志 ID 和游标")
    try:
        with volume(drive) as (ioctl,serial):
            state=query(ioctl)
            state["volume_serial"]=serial
            if start is None:
                return dict(state,status="ok",note="日志游标不代表历史容量快照")
            status=checkpoint_status(state,journal_id,start)
            if status!="ok":
                return dict(state,status=status)
            records,unsupported=[],0
            cursor=start
            end=int(state["next_usn"])
            for _ in range(max_batches):
                if cursor>=end:
                    break
                buf=ioctl(READ,REQUEST.pack(cursor,MASK,0,0,0,int(journal_id)))
                nxt,batch,unknown=parse_records(buf)
                if nxt<=cursor:
                    break
                records.extend(batch)
                unsupported+=unknown
                cursor=nxt
            return dict(state,status="partial" if unsupported or cursor<end else "ok",
                        cursor=str(cursor),records=records,unsupported_records=unsupported,
                        note="仅为日志事件；文件名非完整路径，无历史文件长度，不可当作容量增量")
    except (OSError,ValueError) as exc:
        return {"status":"unavailable","error":str(exc),"note":"不自动提权，不创建或修改日志；请使用普通扫描。"}

if __name__=="__main__":
    import argparse
    import json
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("drive")
    p.add_argument("--journal-id")
    p.add_argument("--start",type=int)
    p.add_argument("--max-batches",type=int,default=8)
    a=p.parse_args()
    print(json.dumps(inspect(a.drive,a.journal_id,a.start,a.max_batches),ensure_ascii=False,indent=2))
