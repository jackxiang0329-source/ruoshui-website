"""可复现性能基准：仅生成临时测试数据，不扫描用户磁盘。"""
import argparse
import json
import tempfile
import time
from pathlib import Path
from disk_time_machine import open_db,scan,compare
from mft_index import candidate_paths

def benchmark(count=10000,include_mapping=True):
    if not 1<=count<=1000000:
        raise ValueError("测试规模须为1至1000000文件")
    with tempfile.TemporaryDirectory(prefix="ruoshui-bench-") as tmp:
        base=Path(tmp)
        root=base/"data"
        root.mkdir()
        for i in range(count):
            folder=root/f"d{i//1000:03d}"
            if i%1000==0:
                folder.mkdir()
            (folder/f"f{i:06d}.bin").write_bytes(b"x"*32)
        dbpath=base/"benchmark.sqlite3"
        db=open_db(dbpath)
        try:
            t=time.perf_counter()
            s=scan(db,root,dbpath)
            elapsed=time.perf_counter()-t
            if s["files"]!=count or s["logical_bytes"]!=count*32 or s["errors"]:
                raise RuntimeError("扫描正确性基准未通过")
            with db:
                db.execute("UPDATE snapshots SET finished=finished-7*86400 WHERE id=?",(s["snapshot"],))
            t=time.perf_counter()
            (root/"extra.bin").write_bytes(b"1234")
            scan(db,root,dbpath)
            res=compare(db,root,7)
            comparison_elapsed=time.perf_counter()-t
            if res["status"]!="ok" or res["net_bytes"]!=4:
                raise RuntimeError("历史对比正确性基准未通过")
            pages=db.execute("PRAGMA page_count").fetchone()[0]
            page_size=db.execute("PRAGMA page_size").fetchone()[0]
        finally:
            db.close()
    mapping_elapsed=None
    if include_mapping:
        records=[dict(file_id="5",parent_id="5",name=".",attributes=16)]
        records.extend(dict(file_id=str(i+10),parent_id="5",name=f"f{i}.bin",attributes=32) for i in range(count))
        t=time.perf_counter()
        mapped=candidate_paths(records,"C:",5)
        mapping_elapsed=time.perf_counter()-t
        if len(mapped)!=count+1:
            raise RuntimeError("路径映射正确性基准未通过")
    return dict(files=count,scan_seconds=elapsed,scan_files_per_second=count/max(elapsed,1e-9),
                rescan_and_compare_seconds=comparison_elapsed,db_pages_bytes=pages*page_size,
                synthetic_mft_mapping_seconds=mapping_elapsed,
                note="普通扫描使用真实临时文件，MFT 仅合成记录映射；不代表真实卷 MFT 速度。")

if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--files",type=int,default=10000)
    p.add_argument("--skip-mapping",action="store_true")
    a=p.parse_args()
    print(json.dumps(benchmark(a.files,not a.skip_mapping),ensure_ascii=True,indent=2))
