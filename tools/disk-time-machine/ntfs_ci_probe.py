"""CI 中仅探测测试机 NTFS 卷，不输出路径或原始记录。"""
import os
import json
import time
from mft_index import probe
from ntfs_journal import inspect

def report(drive):
    t=time.perf_counter()
    m=probe(drive,max_batches=4,verify_limit=32,id_verify_limit=32,recover_limit=32)
    elapsed=time.perf_counter()-t
    j=inspect(drive)
    # 只保留状态与聚合计数；不输出路径、卷标识、日志游标或异常文本。
    return {"mft_status":m.get("status"),"mft_eof":m.get("eof",False),
            "records":m.get("record_count",0),"candidate_paths":m.get("candidate_count",0),
            "verified_files":(m.get("verified_sample") or {}).get("verified",0),
            "probe_seconds":elapsed,"usn_status":j.get("status"),
            "mapping_diagnostics":m.get("mapping_diagnostics",{}),
            "verified_id_files":(m.get("verified_id_sample") or {}).get("verified",0),
            "id_sample":m.get("verified_id_sample"),
            "recovery":m.get("recovery"),
            "note":"有界探测；权限或日志不可用不等于底层功能验证通过。"}

if __name__=="__main__":
    print(json.dumps(report(os.environ.get("SystemDrive","C:")),ensure_ascii=True,indent=2))
