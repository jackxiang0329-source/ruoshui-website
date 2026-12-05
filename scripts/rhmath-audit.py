"""Run every registered default job through the real bounded child-process dispatcher."""
import json
import time
from collections import Counter
from concurrent.futures import ThreadPoolExecutor

def audit(templates, execute, root, environment, workers=1):
    if type(workers) is not int or not 1<=workers<=4:raise ValueError('audit workers must be 1–4')
    counts=Counter(item['job']['operation'] for item in templates)
    if workers>1 and any(item['job']['parameters'].get('device')=='cuda' or isinstance(item['job']['parameters'].get('device'),dict) for item in templates):raise ValueError('CUDA or dynamic device audit requires one worker')
    wall=time.monotonic()
    def run(item):
        job=item['job'];op=job['operation'];start=time.monotonic()
        try:
            if counts[op]!=1:raise ValueError('duplicate operation')
            bundle=execute(job);r=json.loads(bundle['resultJson'])
            if r.get('status')!='completed' or r.get('operation')!=op or r.get('engine')!=job['engine'] or not isinstance(r.get('result'),dict) or not isinstance(r['result'].get('scope'),str):raise ValueError('invalid result schema')
            json.dumps(r,allow_nan=False)
            if r['result'].get('classification')=='unresolved' or r['result'].get('kind')=='unresolved':raise ValueError('unresolved numerical result')
            return {'operation':op,'status':'passed','seconds':round(time.monotonic()-start,3),'engineVersion':r['engineVersion']}
        except Exception as exc:return {'operation':op,'status':'failed','seconds':round(time.monotonic()-start,3),'error':str(exc)[:300]}
    if workers==1:rows=[run(item) for item in templates]
    else:
        with ThreadPoolExecutor(max_workers=workers) as pool:rows=list(pool.map(run,templates))
    passed=sum(r['status']=='passed' for r in rows)
    return {'schema':'rhmath-catalog-audit/1','passed':passed,'failed':len(rows)-passed,'total':len(rows),'rows':rows,'workers':workers,'wallSeconds':round(time.monotonic()-wall,3),'environment':environment(root,templates),'scope':'default-job execution and finite/schema checks, not numerical accuracy for all inputs; elapsed wall time excludes environment snapshot; per-job time includes concurrent resource contention'}
