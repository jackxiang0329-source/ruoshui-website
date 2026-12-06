"""Bounded multi-project execution with line-oriented checkpoints."""
import hashlib
import json
import importlib.util
from pathlib import Path

_spec=importlib.util.spec_from_file_location('rhmath_ordered_pool',Path(__file__).with_name('rhmath-ordered-pool.py'))
_pool=importlib.util.module_from_spec(_spec);_spec.loader.exec_module(_pool)
_input_spec=importlib.util.spec_from_file_location('rhmath_input',Path(__file__).with_name('rhmath-input.py'))
_input=importlib.util.module_from_spec(_input_spec);_input_spec.loader.exec_module(_input)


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
    valid=_input.validate_value
    for k in keys:
        values=grid[k]; need(isinstance(values,list) and 1<=len(values)<=16,'invalid sweep axis')
        size*=len(values); need(size<=16,'sweep exceeds 16 projects')
        for v in values: valid(v)
        need(len({encode(v) for v in values})==len(values),'duplicate sweep axis values')
    for v in job['parameters'].values(): valid(v)
    _input.validate_bytes(plan)
    projects=[]; size=len(encode({'schema':'rhmath-scientific-batch/1','projects':[]}).encode('utf-8'))
    for i,values in enumerate(itertools.product(*(grid[k] for k in keys)),1):
        j=copy.deepcopy(job); j['parameters'].update(dict(zip(keys,values)))
        project={'schema':'rhmath-scientific-project/1','jobs':[j]}
        entry={'id':f'sweep-{i:02d}','project':project}
        size+=len(encode(entry).encode('utf-8'))+bool(projects)
        need(size<=4_000_000,'expanded sweep exceeds batch input budget')
        validate(project)
        projects.append(entry)
    batch={'schema':'rhmath-scientific-batch/1','projects':projects}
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


def completed_result(result, count):
    return ('failedStep' in result and result['failedStep'] is None
            and type(result.get('completedSteps')) is int and result['completedSteps']==count)


def resume_rows(rows, prepared, total, verify):
    need(isinstance(rows,list) and len(rows)<=17 and callable(verify),'invalid checkpoint verifier or rows')
    reused={}; good=0; failed=0; summary=False
    for pos,row in enumerate(rows):
        need(isinstance(row,dict) and not summary,'invalid checkpoint sequence')
        if row.get('schema')=='rhmath-batch-summary/1':
            need(pos==len(prepared) and all(type(row.get(k)) is int for k in ('completedProjects','failedProjects','totalProjects','plannedJobs')) and row=={'schema':'rhmath-batch-summary/1','completedProjects':good,'failedProjects':failed,'totalProjects':len(prepared),'plannedJobs':total},'checkpoint summary mismatch')
            summary=True; continue
        need(pos<len(prepared),'checkpoint contains excess projects')
        ident,project,digest=prepared[pos]
        need(row.get('schema')=='rhmath-batch-project/1' and type(row.get('index')) is int and row['index']==pos+1 and row.get('id')==ident and row.get('projectSha256')==digest,'checkpoint does not match batch order or project')
        if row.get('status')=='completed':
            need(set(row)=={'schema','index','id','projectSha256','status','result'},'invalid completed checkpoint')
            result=row['result']; need(isinstance(result,dict) and result.get('projectSha256')==digest and len(encode(result).encode('utf-8'))<=5_000_000,'checkpoint result digest or size mismatch')
            need(result.get('schema')=='rhmath-scientific-project-result/1' and completed_result(result,len(project['jobs'])),'checkpoint result is not completed')
            report=verify(result)
            need(isinstance(report,dict) and completed_result(report,len(project['jobs'])) and type(report.get('plannedSteps')) is int and report['plannedSteps']==len(project['jobs']),'checkpoint is not a completed verified project')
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
        _pool.validate_parallel_devices(p,workers)
        total+=len(p['jobs']); text=encode(p); need(len(text.encode('utf-8'))<=1_100_000, 'project input exceeds budget'); prepared.append((ident,p,hashlib.sha256(text.encode('utf-8')).hexdigest()))
    need(total<=32 and len(encode(batch).encode('utf-8'))<=4_000_000, 'batch exceeds total input or job budget')
    return prepared,total


def run_batch(batch, execute, emit, workers=1, prior=None, verify=None, cancelled=None):
    prepared,total=prepare_batch(batch,workers)
    reused=resume_rows(prior,prepared,total,verify) if prior is not None else {}
    return _run_prepared(prepared,total,reused,execute,emit,workers,cancelled)


def _run_prepared(prepared,total,reused,execute,emit,workers,cancelled):
    """Internal execution of validated, request-local preflight results only."""
    def run(entry):
        i,(ident,p,digest)=entry
        if i in reused: return reused[i]
        row={'schema':'rhmath-batch-project/1','index':i,'id':ident,'projectSha256':digest}
        try:
            result=execute(p)
            need(isinstance(result,dict) and result.get('schema')=='rhmath-scientific-project-result/1' and result.get('projectSha256')==digest, 'invalid project result or digest mismatch')
            need(len(encode(result).encode('utf-8'))<=5_000_000, 'project result exceeds budget')
            need('failedStep' in result and type(result.get('completedSteps')) is int and 0<=result['completedSteps']<=len(p['jobs']),'invalid project completion metadata')
            status='completed' if completed_result(result,len(p['jobs'])) else 'failed'
            row.update(status=status,result=result)
        except Exception as exc:
            row.update(status='failed',error=str(exc)[:300])
        return row
    # Each project retains sequential reference semantics. Only separate projects overlap.
    # Commit output in input order, buffering at most 2*workers outstanding projects.
    good=0; failed=0
    def publish(row):
        nonlocal good, failed
        if row['status']=='completed': good+=1
        else: failed+=1
        emit(row)
    _pool.ordered_run(enumerate(prepared,1),run,publish,workers,cancelled)
    if good+failed<len(prepared):raise ValueError('scientific batch cancelled by user')
    emit({'schema':'rhmath-batch-summary/1','completedProjects':good,'failedProjects':failed,'totalProjects':len(prepared),'plannedJobs':total})
    return failed==0
