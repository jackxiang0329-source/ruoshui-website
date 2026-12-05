"""Run every registered default job through the real bounded child-process dispatcher."""
import json
import time

def audit(templates, execute, root, environment):
    seen=set(); rows=[]
    for item in templates:
        job=item['job']; op=job['operation']; start=time.monotonic()
        try:
            if op in seen: raise ValueError('duplicate operation')
            seen.add(op)
            bundle=execute(job); r=json.loads(bundle['resultJson'])
            if r.get('status')!='completed' or r.get('operation')!=op or r.get('engine')!=job['engine'] or not isinstance(r.get('result'),dict) or not isinstance(r['result'].get('scope'),str): raise ValueError('invalid result schema')
            json.dumps(r,allow_nan=False)
            if r['result'].get('classification')=='unresolved' or r['result'].get('kind')=='unresolved': raise ValueError('unresolved numerical result')
            rows.append({'operation':op,'status':'passed','seconds':round(time.monotonic()-start,3),'engineVersion':r['engineVersion']})
        except Exception as exc:
            rows.append({'operation':op,'status':'failed','seconds':round(time.monotonic()-start,3),'error':str(exc)[:300]})
    passed=sum(r['status']=='passed' for r in rows)
    return {'schema':'rhmath-catalog-audit/1','passed':passed,'failed':len(rows)-passed,'total':len(rows),'rows':rows,'environment':environment(root,templates),'scope':'default-job execution and finite/schema checks, not numerical accuracy for all inputs'}
