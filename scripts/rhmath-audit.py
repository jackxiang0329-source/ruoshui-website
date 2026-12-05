"""Run every registered default job through the real bounded child-process dispatcher."""
import json
import time
import math
from collections import Counter
from concurrent.futures import ThreadPoolExecutor

def select_templates(templates,disciplines,discipline=None,engine=None):
    if not isinstance(disciplines,dict) or set(disciplines)!={p['job']['operation'] for p in templates}:
        raise ValueError('discipline mapping does not cover catalog')
    if discipline is not None and discipline not in set(disciplines.values()):
        raise ValueError('unknown research discipline')
    if engine is not None and engine not in {p['job']['engine'] for p in templates}:
        raise ValueError('unknown research engine')
    selected=[p for p in templates if (discipline is None or disciplines[p['job']['operation']]==discipline) and (engine is None or p['job']['engine']==engine)]
    if not selected:raise ValueError('no matching research operations')
    return selected

def audit(templates, execute, root, environment, workers=1,max_job_seconds=None,disciplines=None,discipline=None,engine=None):
    full_templates=templates
    if disciplines is not None:templates=select_templates(templates,disciplines,discipline,engine)
    elif discipline is not None or engine is not None:raise ValueError('selection requires discipline mapping')
    if type(workers) is not int or not 1<=workers<=4:raise ValueError('audit workers must be 1–4')
    if max_job_seconds is not None and (type(max_job_seconds) not in (int,float) or not math.isfinite(max_job_seconds) or max_job_seconds<=0):raise ValueError('invalid per-job time budget')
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
    elapsed=sorted(r['seconds'] for r in rows)
    def percentile(p):return elapsed[max(0,math.ceil(p*len(elapsed))-1)] if elapsed else None
    slow=[r['operation'] for r in rows if max_job_seconds is not None and r['seconds']>max_job_seconds]
    performance={'p50Seconds':percentile(.5),'p95Seconds':percentile(.95),'maxSeconds':elapsed[-1] if elapsed else None,'budgetSeconds':max_job_seconds,'slowOperations':slow,'passed':not slow if max_job_seconds is not None else None}
    by_discipline={}
    if disciplines is not None:
        for row in rows:
            name=disciplines[row['operation']]
            group=by_discipline.setdefault(name,{'total':0,'passed':0,'failed':0,'seconds':[],'slowOperations':[]})
            group['total']+=1;group[row['status']]+=1;group['seconds'].append(row['seconds'])
            if row['operation'] in slow:group['slowOperations'].append(row['operation'])
        for group in by_discipline.values():
            times=sorted(group.pop('seconds'));group['p50Seconds']=times[math.ceil(.5*len(times))-1];group['p95Seconds']=times[math.ceil(.95*len(times))-1];group['maxSeconds']=times[-1]
    return {'schema':'rhmath-catalog-audit/1','passed':passed,'failed':len(rows)-passed,'total':len(rows),'catalogTotal':len(full_templates),'coverage':'full-catalog' if discipline is None and engine is None else 'selected-operations','selection':{'discipline':discipline,'engine':engine},'byDiscipline':by_discipline,'rows':rows,'workers':workers,'performance':performance,'wallSeconds':round(time.monotonic()-wall,3),'environment':environment(root,full_templates),'scope':'default-job execution and finite/schema checks, not numerical accuracy for all inputs; elapsed wall time excludes environment snapshot; per-job time includes concurrent resource contention'}


def audit_recipes(recipes,execute,verify,recipe_id=None,workers=1,max_recipe_seconds=None):
    """Execute entire workflows, including actual reference resolution, not just individual defaults."""
    if not isinstance(recipes,list) or not recipes or len(recipes)>32:raise ValueError('invalid recipe catalog')
    if type(workers) is not int or not 1<=workers<=4:raise ValueError('recipe workers must be 1–4')
    if max_recipe_seconds is not None and (type(max_recipe_seconds) not in (int,float) or not math.isfinite(max_recipe_seconds) or max_recipe_seconds<=0):raise ValueError('invalid recipe time budget')
    ids=[r['id'] for r in recipes]
    if len(ids)!=len(set(ids)):raise ValueError('duplicate recipe id')
    selected=[r for r in recipes if recipe_id is None or r['id']==recipe_id]
    if not selected:raise ValueError('unknown recipe id')
    if workers>1 and any(j.get('parameters',{}).get('device')=='cuda' or isinstance(j.get('parameters',{}).get('device'),dict) for item in selected for j in item['project']['jobs'] if isinstance(j,dict)):raise ValueError('CUDA or dynamic device recipe audit requires one worker')
    wall=time.monotonic()
    def run(item):
        start=time.monotonic();project=item['project'];planned=len(project['jobs'])
        row={'id':item['id'],'title':item['title'],'plannedSteps':planned,'completedSteps':0}
        try:
            result=execute(project);report=verify(result)
            row['completedSteps']=report['completedSteps'];row['failedStep']=report['failedStep']
            if report['plannedSteps']!=planned or report['failedStep'] is not None or report['completedSteps']!=planned:
                error=result['steps'][-1].get('error','incomplete recipe')
                raise ValueError(error)
            row['status']='passed'
        except Exception as exc:row.update(status='failed',error=str(exc)[:300])
        row['seconds']=round(time.monotonic()-start,3);return row
    if workers==1:rows=[run(item) for item in selected]
    else:
        with ThreadPoolExecutor(max_workers=workers) as pool:rows=list(pool.map(run,selected))
    elapsed=sorted(r['seconds'] for r in rows)
    slow=[r['id'] for r in rows if max_recipe_seconds is not None and r['seconds']>max_recipe_seconds]
    performance={'budgetSeconds':max_recipe_seconds,'p50Seconds':elapsed[math.ceil(.5*len(elapsed))-1],'p95Seconds':elapsed[math.ceil(.95*len(elapsed))-1],'maxSeconds':elapsed[-1],'slowRecipes':slow,'passed':not slow if max_recipe_seconds is not None else None}
    passed=sum(r['status']=='passed' for r in rows)
    return {'schema':'rhmath-recipe-audit/1','coverage':'all-recipes' if recipe_id is None else 'selected-recipe','catalogTotal':len(recipes),'total':len(rows),'passed':passed,'failed':len(rows)-passed,'rows':rows,'workers':workers,'performance':performance,'wallSeconds':round(time.monotonic()-wall,3),'scope':'executes complete example workflows and verifies result correspondence; not scientific validation for arbitrary inputs or UI performance'}
