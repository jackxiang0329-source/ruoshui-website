"""磁盘分配长度、硬链接标识及本地保护目录；不读取文件内容。"""
import ctypes as c
from ctypes import wintypes as w
import os
from pathlib import Path

def allocated_bytes(path, st):
    if os.name != "nt":
        blocks=getattr(st,"st_blocks",None)
        return blocks*512 if blocks is not None else None
    # GetCompressedFileSizeW 返回文件在磁盘上的存储字节数；
    # 普通文件可能返回逻辑长度，不能解释为完整簇分配或可释放容量。
    k=c.WinDLL("kernel32",use_last_error=True)
    fn=k.GetCompressedFileSizeW
    fn.argtypes=[w.LPCWSTR,c.POINTER(w.DWORD)]
    fn.restype=w.DWORD
    high=w.DWORD()
    c.set_last_error(0)
    low=fn(str(path),c.byref(high))
    if low==0xffffffff and c.get_last_error()!=0:
        return None
    return (high.value<<32)|low

def identity(st):
    if not st.st_ino:
        return None
    return f"{st.st_dev}:{st.st_ino}"

def normalized(path):
    return os.path.normcase(os.path.abspath(os.fspath(path)))

def protection_match(path, protected):
    p=normalized(path)
    for folder in protected:
        try:
            if os.path.commonpath([p,folder])==folder:
                return True
        except ValueError:
            pass
    return False

def protected_paths(db):
    return tuple(x[0] for x in db.execute("SELECT path FROM protected_dirs ORDER BY path"))

def add_protected(db,path):
    p=normalized(path)
    if not Path(p).is_dir():
        raise ValueError("请选择存在的本地目录")
    with db:
        db.execute("INSERT OR IGNORE INTO protected_dirs(path) VALUES (?)",(p,))
    return p
