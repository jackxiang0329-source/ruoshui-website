"""Bounded multi-project execution with line-oriented checkpoints."""
import hashlib
import json
from concurrent.futures import ThreadPoolExecutor


def encode(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(',', ':'), allow_nan=False)


def need(ok, message):
    if not ok:
        raise ValueError(message)


def parameter_sweep(plan, templates, validate):
    """Expand an explicit cartesian parameter grid into a bounded batch."""
    import itertools
    import copy
    need(isinstance(plan,dict) and set(plan)=={'schema','job','grid'} and plan['schema']=='rhmath-parameter-sweep/1','invalid sweep schema')
    job=plan['job']; grid=plan['grid']
    need(isinstance(job,dict) and set(job)=={'schema','engine','operation','parameters'} and job['schema']=='rhmath-external-job/1' and isinstance(job['parameters'],dict),'invalid sweep job')
    spec=next((v['job'] for v in templates if v['job']['operation']==job['operation']),None)
    need(spec is not None and spec['engine']==job['engine'] and set(spec['parameters'])==set(job['parameters']),'unregistered sweep operation or fields')
    need(isinstance(grid,dict) and 1<=len(grid)<=4 and set(grid)<=set(job['parameters']),'invalid sweep parameters')
    keys=sorted(grid); size=1
    def valid(v,depth=0):
        need(depth<=8,'sweep parameter nesting exceeds budget')
        if isinstance(v,list):
            need(len(v)<=4096,'sweep parameter array exceeds budget')
            for item in v: valid(item,depth+1)
        else: need(type(v) in (int,float,str) and (not isinstance(v,str) or len(v)<=100000),'invalid sweep value')
    for k in keys:
        values=grid[k]; need(isinstance(values,list) and 1<=len(values)<=16,'invalid sweep axis')
        size*=len(values); need(size<=16,'sweep exceeds 16 projects')
        for v in values: valid(v)
        need(len({encode(v) for v in values})==len(values),'duplicate sweep axis values')
    for v in job['parameters'].values(): valid(v)
    need(len(encode(plan).encode('utf-8'))<=1_100_000,'sweep input exceeds budget')
    projects=[]
    for i,values in enumerate(itertools.product(*(grid[k] for k in keys)),1):
        j=copy.deepcopy(job); j['parameters'].update(dict(zip(keys,values)))
        project={'schema':'rhmath-scientific-project/1','jobs':[j]}
        validate(project)
        projects.append({'id':f'sweep-{i:02d}','project':project})
    batch={'schema':'rhmath-scientific-batch/1','projects':projects}
    need(len(encode(batch).encode('utf-8'))<=4_000_000,'expanded sweep exceeds batch input budget')
    return batch


def read_checkpoint(path):
    """Read only complete JSONL lines; an interrupted final line is discarded."""
    rows=[]
    with open(path,'rb') as f:
        while True:
            raw=f.readline(5_100_001)
            if not raw: break
            need(len(raw)<=5_100_000,'checkpoint line exceeds budget')
            if not raw.endswith(b'\n'): break
            need(len(rows)<17,'too many checkpoint rows')
            row=json.loads(raw); need(isinstance(row,dict),'invalid checkpoint row')
            rows.append(row)
    return rows


def resume_rows(rows, prepared, total, verify):
    need(isinstance(rows,list) and len(rows)<=17 and callable(verify),'invalid checkpoint verifier or rows')
    reused={}; good=0; failed=0; summary=False
    for pos,row in enumerate(rows):
        need(isinstance(row,dict) and not summary,'invalid checkpoint sequence')
        if row.get('schema')=='rhmath-batch-summary/1':
            need(pos==len(prepared) and row=={'schema':'rhmath-batch-summary/1','completedProjects':good,'failedProjects':failed,'totalProjects':len(prepared),'plannedJobs':total},'checkpoint summary mismatch')
            summary=True; continue
        need(pos<len(prepared),'checkpoint contains excess projects')
        ident,project,digest=prepared[pos]
        need(row.get('schema')=='rhmath-batch-project/1' and type(row.get('index')) is int and row['index']==pos+1 and row.get('id')==ident and row.get('projectSha256')==digest,'checkpoint does not match batch order or project')
        if row.get('status')=='completed':
            need(set(row)=={'schema','index','id','projectSha256','status','result'},'invalid completed checkpoint')
            result=row['result']; need(isinstance(result,dict) and result.get('projectSha256')==digest and len(encode(result).encode('utf-8'))<=5_000_000,'checkpoint result digest or size mismatch')
            report=verify(result)
            need(report['failedStep'] is None and report['completedSteps']==report['plannedSteps']==len(project['jobs']),'checkpoint is not a completed verified project')
            reused[pos+1]=row; good+=1
        else:
            need(row.get('status')=='failed','invalid checkpoint status')
            failed+=1
    return reused


def prepare_batch(batch, workers=1):
    need(type(workers) is int and 1<=workers<=4, "workers must be an integer from 1 to 4")
    need(isinstance(batch,dict) and set(batch)=={'schema','projects'} and batch['schema']=='rhmath-scientific-batch/1', 'invalid batch schema')
    projects=batch['projects']; need(isinstance(projects,list) and 1<=len(projects)<=16, 'batch requires 1–16 projects')
    total=0; ids=set(); prepared=[]
    for entry in projects:
        need(isinstance(entry,dict) and set(entry)=={'id','project'}, 'invalid batch entry')
        ident=entry['id']; need(isinstance(ident,str) and 1<=len(ident)<=80 and all(c.isalnum() or c in '-_.' for c in ident) and ident not in ids, 'invalid or duplicate project id'); ids.add(ident)
        p=entry['project']; need(isinstance(p,dict) and set(p)=={'schema','jobs'} and p['schema'] in ('rhmath-scientific-project/1','rhmath-scientific-project/2') and isinstance(p['jobs'],list) and 1<=len(p['jobs'])<=8, 'invalid project')
        total+=len(p['jobs']); text=encode(p); need(len(text.encode('utf-8'))<=1_100_000, 'project input exceeds budget'); prepared.append((ident,p,hashlib.sha256(text.encode('utf-8')).hexdigest()))
    need(total<=32 and len(encode(batch).encode('utf-8'))<=4_000_000, 'batch exceeds total input or job budget')
    return prepared,total


def run_batch(batch, execute, emit, workers=1, prior=None, verify=None):
    prepared,total=prepare_batch(batch,workers)
    reused=resume_rows(prior,prepared,total,verify) if prior is not None else {}
    def run(entry):
        i,(ident,p,digest)=entry
        if i in reused: return reused[i]
        row={'schema':'rhmath-batch-project/1','index':i,'id':ident,'projectSha256':digest}
        try:
            result=execute(p)
            need(isinstance(result,dict) and result.get('schema')=='rhmath-scientific-project-result/1' and result.get('projectSha256')==digest, 'invalid project result or digest mismatch')
            need(len(encode(result).encode('utf-8'))<=5_000_000, 'project result exceeds budget')
            status='completed' if result.get('failedStep') is None and result.get('completedSteps')==len(p['jobs']) else 'failed'
            row.update(status=status,result=result)
        except Exception as exc:
            row.update(status='failed',error=str(exc)[:300])
        return row
    # Each project retains sequential reference semantics. Only separate projects overlap.
    # Commit output in input order, retaining at most workers project results in memory.
    good=0; failed=0
    def publish(row):
        nonlocal good, failed
        if row['status']=='completed': good+=1
        else: failed+=1
        emit(row)
    indexed=iter(enumerate(prepared,1))
    if workers==1:
        for entry in indexed: publish(run(entry))
    else:
        from collections import deque
        with ThreadPoolExecutor(max_workers=workers) as pool:
            pending=deque()
            for _ in range(min(workers,len(prepared))):
                pending.append(pool.submit(run,next(indexed)))
            while pending:
                publish(pending.popleft().result())
                entry=next(indexed,None)
                if entry is not None: pending.append(pool.submit(run,entry))
    emit({'schema':'rhmath-batch-summary/1','completedProjects':good,'failedProjects':failed,'totalProjects':len(prepared),'plannedJobs':total})
    return failed==0
