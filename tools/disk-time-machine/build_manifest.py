"""生成预览构建的版本与校验清单；不联网、不发布、不自动更新。"""
import argparse
import hashlib
import json
import re
from pathlib import Path

VERSION="1.0.0-rc.12"

def manifest(executable,commit):
    executable=Path(executable)
    if not re.fullmatch(r"[0-9a-fA-F]{40}",commit):
        raise ValueError("必须提供完整 Git 提交号")
    digest=hashlib.sha256()
    with executable.open("rb") as f:
        for block in iter(lambda:f.read(1024*1024),b""):
            digest.update(block)
    return dict(version=VERSION,channel="preview",commit=commit.lower(),
                platform="windows",filename=executable.name,size_bytes=executable.stat().st_size,
                sha256=digest.hexdigest(),signed=False,
                note="未签名候选构建；校验值用于完整性验证，不代替可信来源。")

if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("executable",type=Path)
    p.add_argument("commit")
    p.add_argument("destination",type=Path)
    a=p.parse_args()
    data=manifest(a.executable,a.commit)
    with a.destination.open("x",encoding="utf-8") as f:
        json.dump(data,f,ensure_ascii=False,indent=2)
