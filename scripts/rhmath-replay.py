"""Re-execute a verified research project and compare its scientific outputs."""
import json
import math


def require(ok, message):
    if not ok:
        raise ValueError(message)


def compare_values(a, b, atol, rtol):
    stats = {'numericCompared': 0, 'exactCompared': 0, 'differences': 0, 'examples': [], 'maxAbsoluteDifference': 0.0}
    def mismatch(path, reason):
        stats['differences'] += 1
        if len(stats['examples']) < 30:
            stats['examples'].append({'path': path, 'reason': reason})
    def walk(x, y, path, depth=0):
        require(depth <= 32, 'comparison nesting exceeds budget')
        if type(x) in (int, float) and type(y) in (int, float):
            require(math.isfinite(x) and math.isfinite(y), 'nonfinite result')
            stats['numericCompared'] += 1
            delta = abs(x-y)
            require(math.isfinite(delta), 'numeric difference overflow')
            stats['maxAbsoluteDifference'] = max(stats['maxAbsoluteDifference'], delta)
            if delta > atol + rtol*max(abs(x), abs(y)):
                mismatch(path, 'numeric tolerance exceeded')
        elif isinstance(x, dict) and isinstance(y, dict):
            if set(x) != set(y):
                mismatch(path, 'object keys differ')
            for key in sorted(set(x)&set(y)):
                walk(x[key], y[key], path+[key], depth+1)
        elif isinstance(x, list) and isinstance(y, list):
            if len(x) != len(y):
                mismatch(path, 'array length differs')
            for i, (u,v) in enumerate(zip(x,y)):
                walk(u,v,path+[i],depth+1)
        else:
            stats['exactCompared'] += 1
            if type(x) != type(y) or x != y:
                mismatch(path, 'non-numeric value or type differs')
    walk(a,b,[])
    return stats


def replay(record, execute, verify, atol=1e-10, rtol=1e-8):
    require(type(atol) in (int,float) and type(rtol) in (int,float) and 0<=atol<=1 and 0<=rtol<=.1, 'tolerance outside bounds')
    old = verify(record)
    require(old['failedStep'] is None and old['completedSteps']==old['plannedSteps'], 'replay requires a completed verified project')
    project = json.loads(record['projectJson'])
    fresh = execute(project)
    new = verify(fresh)
    require(fresh['projectSha256']==record['projectSha256'], 'replay changed project')
    old_env = record.get('environmentSha256')
    new_env = fresh.get('environmentSha256')
    environment = 'unknown' if not old_env or not new_env else 'same-fingerprint' if old_env==new_env else 'changed'
    rows=[]
    for i,(a,b) in enumerate(zip(record['steps'],fresh['steps']),1):
        if b['status']!='completed':
            rows.append({'index':i,'status':'execution-failed','error':b.get('error','')}); break
        x=json.loads(a['resultJson']); y=json.loads(b['resultJson'])
        stats=compare_values(x['result'],y['result'],atol,rtol)
        rows.append({'index':i,'operation':x['operation'],'status':'within-tolerance' if not stats['differences'] else 'different','comparison':stats})
    ok = new['failedStep'] is None and len(rows)==old['plannedSteps'] and all(r['status']=='within-tolerance' for r in rows)
    return {'schema':'rhmath-replay-report/1','status':'within-tolerance' if ok else 'different-or-failed','projectSha256':record['projectSha256'],'environmentComparison':environment,'atol':atol,'rtol':rtol,'steps':rows,'freshResult':fresh,'scope':'compares recorded scientific output fields, not independent correctness, source authenticity or statistical equivalence; exact strings and ordering must match'}
