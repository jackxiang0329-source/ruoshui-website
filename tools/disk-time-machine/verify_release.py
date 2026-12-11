"""本地验证预览版 EXE 和版本清单；不联网、不执行、不安装。"""
import argparse
import hashlib
import json
import re
from pathlib import Path

def verify(executable,manifest_path):
    exe=Path(executable)
    with Path(manifest_path).open("rb") as f:
        data=f.read(65537)
    if len(data)>65536:
        raise ValueError("版本清单超出大小限制")
    m=json.loads(data)
    if not isinstance(m,dict):
        raise ValueError("版本清单结构错误")
    if (m.get("platform")!="windows" or m.get("channel")!="preview"
            or m.get("filename")!=exe.name or not isinstance(m.get("version"),str)
            or not re.fullmatch(r"\d+\.\d+\.\d+-rc\.\d+",m["version"])
            or not isinstance(m.get("commit"),str) or not re.fullmatch(r"[0-9a-f]{40}",m["commit"])
            or not isinstance(m.get("sha256"),str) or not re.fullmatch(r"[0-9a-f]{64}",m["sha256"])
            or type(m.get("size_bytes")) is not int or m["size_bytes"]<0):
        raise ValueError("版本清单字段无效或与文件不匹配")
    digest=hashlib.sha256()
    count=0
    with exe.open("rb") as f:
        for block in iter(lambda:f.read(1024*1024),b""):
            digest.update(block)
            count+=len(block)
    ok=count==m["size_bytes"] and digest.hexdigest()==m["sha256"]
    return dict(status="match" if ok else "mismatch",version=m["version"],
                commit=m["commit"],bytes=count,sha256=digest.hexdigest(),
                note="仅验证本地文件与清单一致，不能证明来源可信或签名有效；不会启动程序。")

if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("exe",type=Path)
    p.add_argument("manifest",type=Path)
    a=p.parse_args()
    r=verify(a.exe,a.manifest)
    print(json.dumps(r,ensure_ascii=False,indent=2))
    raise SystemExit(0 if r["status"]=="match" else 1)
