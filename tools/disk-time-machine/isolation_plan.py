"""隔离预览：生成只读候选清单，不复制、移动或删除文件。"""
from pathlib import Path
from disk_time_machine import root_key
from safety_review import review

def preview(db,root,paths,min_age_days=7):
    root=root_key(root)
    paths=list(paths)
    if len(paths)>1000:
        raise ValueError("单次最多复核1000条路径")
    seen=set()
    candidates=[]
    blocked=[]
    total=0
    for p in paths:
        key=str(Path(p))
        if key in seen:
            continue
        seen.add(key)
        result=review(db,root,key,min_age_days)
        if result["status"]=="manual_review":
            candidates.append({"relative_path":key,"logical_bytes":result["logical_bytes"],
                               "reason":result["reason"]})
            total+=result["logical_bytes"]
        else:
            blocked.append({"relative_path":key,"reason":result["reason"]})
    return dict(status="preview",root=root,candidates=candidates,blocked=blocked,
                candidate_logical_bytes=total,move_authorized=False,
                delete_authorized=False,
                note="仅为复核清单。任何后续操作均须重新验证身份、程序占用、目标位置和恢复条件；逻辑字节不是可释放容量。")
