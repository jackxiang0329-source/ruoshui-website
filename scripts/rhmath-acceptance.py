"""One-command offline acceptance of the checked-out RHMath scientific platform."""
import argparse
import json
import os
from pathlib import Path
import subprocess
import signal
import sys
import time

PY_SUITES=('release-check','input','external','lab','domains','frontier','fast-kernels','workspace','bundle','report','advanced-science','research-methods','accelerated','multiphysics','specialist','trajectory','array-slice','audit','project-control','warm','visual-models','coupled','comprehensive','integrated-science','ui-audit','science-file','science-file-npz','batch','batch-preflight','batch-integrity','batch-publication','ordered-pool','batch-cancel','batch-http','web-resume','doctor','replay','resume','literature','hpc','acceptance')
JS_SUITES=('rhmath-professional-parameters','rhmath-research-compute','rhmath-research-hub','rhmath-measurement','rhmath-handoff','rhmath-review','rhmath-archive-wire','rhmath-research-worker-lease','rhmath-browser-audit','rhmath-research-ai-plan','rhmath-scientific-project','rhmath-experiments','rhmath-batch-stream','rhmath-exchange','rhmath-data-qc','rhmath-figures','rhmath-result-explorer','rhmath-project-edit','rhmath-research-finder','rhmath-mesh-view','rhmath-bibliography','rh-latex-research')
MAX_REPORT=5_000_000

def need(ok,message):
    if not ok:raise ValueError(message)

def read_json(path):
    need(path.stat().st_size<=MAX_REPORT,'JSON report exceeds budget')
    return json.loads(path.read_text(encoding='utf-8'))

def evidence(kind,r,operations,recipes):
    need(isinstance(r,dict),'invalid evidence object')
    if kind=='static':
        need(r.get('schema')=='rhmath-release-static/1' and r.get('status')=='passed' and r.get('operations')==len(operations) and r.get('recipes')==len(recipes),'static catalog gate failed')
    elif kind=='doctor':
        need(r.get('schema')=='rhmath-engine-health/1' and r.get('operations')==len(operations) and r.get('unavailableOperations')==0,'engine health gate failed')
        required=[x for x in r['engines'] if x['operations']>0 or x['engine'] in ('numpy','shapely','h5py','tifffile')]
        need(all(x.get('probe',{}).get('imported') is True and x['state']=='installed' for x in required),'required engine imports or pinned versions not verified')
    elif kind=='catalog':
        rows=r.get('rows',[])
        need(r.get('schema')=='rhmath-catalog-audit/1' and r.get('coverage')=='full-catalog' and r.get('total')==r.get('catalogTotal')==r.get('passed')==len(operations) and r.get('failed')==0 and r.get('performance',{}).get('passed') is True,'full scientific catalog or performance gate failed')
        need(len(rows)==len(operations) and {x['operation'] for x in rows}==operations and all(x['status']=='passed' for x in rows),'catalog rows do not cover all registered operations')
    elif kind=='recipes':
        rows=r.get('rows',[])
        need(r.get('schema')=='rhmath-recipe-audit/1' and r.get('coverage')=='all-recipes' and r.get('catalogTotal')==r.get('total')==r.get('passed')==len(recipes) and r.get('failed')==0 and r.get('performance',{}).get('passed') is True,'full workflow or performance gate failed')
        need(len(rows)==len(recipes) and {x['id'] for x in rows}==set(recipes) and all(x['status']=='passed' and x['completedSteps']==x['plannedSteps']==recipes[x['id']] and x['failedStep'] is None for x in rows),'workflow rows do not verify all steps')
    elif kind=='browser':
        need(r.get('schema')=='rhmath-browser-audit/1' and r.get('status')=='passed','browser computation gate failed')
        rows=r.get('rows',[])
        external=[x for x in rows if x['kind']=='external-manifest'];local=[x for x in rows if x['kind']=='local-computation']
        need(len(external)==len(operations) and {x['operation'] for x in external}==operations and r['manifests']['passed']==len(operations),'browser manifest coverage mismatch')
        need(len(local)==r['local']['total']==r['local']['passed'] and len(local)>=90 and len({x['operation'] for x in local})==len(local),'browser computation coverage mismatch')
        need(len(rows)==len(local)+len(external) and all(x['status']=='passed' and x['withinBudget'] is True for x in rows),'browser execution or timing gate failed')
    else:raise ValueError('unknown evidence kind')

def run_stage(root,out,name,command,timeout,check=None):
    log=out/(name+'.log');err=out/(name+'.stderr.log');start=time.monotonic()
    row={'name':name,'command':list(command),'log':log.name,'stderrLog':err.name}
    env=dict(os.environ,OPENBLAS_NUM_THREADS='1',OMP_NUM_THREADS='1',MKL_NUM_THREADS='1',NUMEXPR_NUM_THREADS='1')
    try:
        with log.open('wb') as stream,err.open('wb') as errors:
            p=subprocess.Popen(command,cwd=root,env=env,stdin=subprocess.DEVNULL,stdout=stream,stderr=errors,start_new_session=(os.name=='posix'))
            try:
                p.wait(timeout=timeout)
            except BaseException:
                # On POSIX, reap the entire dedicated test process group, including scientific children.
                if os.name=='posix':
                    try:os.killpg(p.pid,signal.SIGKILL)
                    except ProcessLookupError:pass
                elif p.poll() is None:p.kill()
                p.wait()
                raise
        row['exitCode']=p.returncode
        if p.returncode!=0:raise ValueError('nonzero exit code; inspect stage log')
        if check is not None:check(read_json(log))
        row['status']='passed'
    except subprocess.TimeoutExpired:
        row.update(status='failed',error='stage deadline exceeded')
    except Exception as e:
        row.update(status='failed',error=str(e)[:300])
    row['seconds']=round(time.monotonic()-start,3)
    return row

def main(argv=None):
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--output',required=True,type=Path);p.add_argument('--workers',type=int,choices=range(1,5),default=2);p.add_argument('--max-job-seconds',type=float,default=30);p.add_argument('--max-recipe-seconds',type=float,default=120);p.add_argument('--require-browser-ui',action='store_true');p.add_argument('--chromium')
    args=p.parse_args(argv)
    import math
    need(math.isfinite(args.max_job_seconds) and args.max_job_seconds>0 and math.isfinite(args.max_recipe_seconds) and args.max_recipe_seconds>0,'invalid time budget')
    root=Path(__file__).resolve().parent.parent;out=args.output.resolve();out.mkdir(parents=True,exist_ok=False)
    cat=read_json(root/'scripts/rhmath-lab-catalog.json');recipes_data=read_json(root/'scripts/rhmath-scientific-recipes.json')
    disciplines=read_json(root/'scripts/rhmath-research-disciplines.json');
    operations={x['job']['operation'] for x in cat};recipes={x['id']:len(x['project']['jobs']) for x in recipes_data}
    need(len(operations)==len(cat) and len(recipes)==len(recipes_data),'duplicate catalog identifiers')
    def git(*args):
        try:return subprocess.check_output(['git',*args],cwd=root,stderr=subprocess.DEVNULL,encoding='utf-8',timeout=5).strip()
        except Exception:return None
    revision=git('rev-parse','HEAD');dirty=git('status','--porcelain','--untracked-files=no')
    report={'schema':'rhmath-acceptance/1','status':'incomplete','revision':revision,'trackedFilesModified':None if dirty is None else bool(dirty),'operationCount':len(operations),'recipeCount':len(recipes),'recipeSteps':sum(recipes.values()),'browserUiRequired':args.require_browser_ui,'browserUiStatus':'not-requested','stages':[],'scope':'offline checked-out scientific default workloads, regressions and timing; excludes live AI services, GPU equivalence when absent, deployment and arbitrary scientific inputs; real browser UI is a separate explicit requirement'}
    def save():
        target=out/'acceptance.json';temp=out/'acceptance.tmp';temp.write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8');temp.replace(target)
    def stage(name,command,timeout=1800,kind=None):
        check=(lambda r:evidence(kind,r,operations,recipes)) if kind else None
        row=run_stage(root,out,name,command,timeout,check);report['stages'].append(row);save()
        print(name+': '+row['status'],flush=True)
    save();py=sys.executable
    stage('static',[py,'scripts/rhmath-release-check.py'],60,'static')
    stage('doctor',[py,'scripts/rhmath-lab.py','--doctor','--imports','--gpu'],240,'doctor')
    for suite in PY_SUITES:stage('py-'+suite,[py,'scripts/test-rhmath-'+suite+'.py'])
    for suite in JS_SUITES:stage('js-'+suite,['node','--test','scripts/test-'+suite+'.mjs'],300)
    stage('browser',['node','scripts/rhmath-browser-audit.mjs'],600,'browser')
    stage('catalog',[py,'scripts/rhmath-lab.py','--audit-catalog','--workers',str(args.workers),'--max-job-seconds',str(args.max_job_seconds)],7200,'catalog')
    stage('recipes',[py,'scripts/rhmath-lab.py','--audit-recipes','--workers',str(args.workers),'--max-recipe-seconds',str(args.max_recipe_seconds)],3600,'recipes')
    if args.require_browser_ui:
        stage('lightweight-web-ui',[py,'scripts/rhmath-web-ui-audit.py']+(['--chromium',args.chromium] if args.chromium else []),180)
        import importlib.util
        spec=importlib.util.spec_from_file_location('rhmath_ui_audit',root/'scripts/rhmath-ui-audit.py');ui=importlib.util.module_from_spec(spec);spec.loader.exec_module(ui)
        cmd=[py,'scripts/rhmath-ui-audit.py']+(['--chromium',args.chromium] if args.chromium else [])
        row=run_stage(root,out,'real-browser-ui',cmd,300,lambda r:ui.verify_evidence(r,len(operations),len(set(disciplines.values()))))
        report['stages'].append(row);report['browserUiStatus']=row['status'];save()
        print('real-browser-ui: '+row['status'],flush=True)
    report['status']='passed' if all(s['status']=='passed' for s in report['stages']) else 'failed';save()
    print(json.dumps({'status':report['status'],'report':str(out/'acceptance.json'),'passed':sum(s['status']=='passed' for s in report['stages']),'failed':sum(s['status']=='failed' for s in report['stages'])},ensure_ascii=False))
    return 0 if report['status']=='passed' else 1

if __name__=='__main__':sys.exit(main())
