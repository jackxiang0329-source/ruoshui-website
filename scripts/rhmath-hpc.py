"""Prepare portable, source-checked CPU or single-GPU Slurm batch bundles."""
import argparse
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import subprocess
import sys

ROOT=Path(__file__).resolve().parent
MAX_BATCH=4_000_000

def need(ok,message):
    if not ok: raise ValueError(message)

def encode(v):
    return json.dumps(v,ensure_ascii=False,sort_keys=True,separators=(',',':'),allow_nan=False)

def sha(data):
    return hashlib.sha256(data).hexdigest()

def load(name,root=ROOT):
    s=importlib.util.spec_from_file_location(name,root/(name+'.py'))
    m=importlib.util.module_from_spec(s); s.loader.exec_module(m); return m

def read_batch(path):
    with Path(path).open('rb') as f: raw=f.read(MAX_BATCH+1)
    need(0<len(raw)<=MAX_BATCH,'batch input exceeds budget')
    return json.loads(raw)

def validate(batch,templates,validate_project,gpus=0):
    need(type(gpus) is int and gpus in (0,1),'GPU count must be zero or one')
    need(isinstance(batch,dict) and set(batch)=={'schema','projects'} and batch['schema']=='rhmath-scientific-batch/1','invalid batch')
    entries=batch['projects']; need(isinstance(entries,list) and 1<=len(entries)<=16,'batch requires 1–16 projects')
    ops={p['job']['operation']:p['job'] for p in templates}; ids=set(); engines={'numpy'}; total=0; cuda_jobs=0
    for e in entries:
        need(isinstance(e,dict) and set(e)=={'id','project'},'invalid batch entry')
        i=e['id']; need(isinstance(i,str) and 1<=len(i)<=80 and all(c.isalnum() or c in '-_.' for c in i) and i not in ids,'invalid or duplicate project ID'); ids.add(i)
        p=e['project']; validate_project(p); total+=len(p['jobs'])
        need(len(encode(p).encode())<=1_100_000,'project exceeds budget')
        for j in p['jobs']:
            t=ops.get(j['operation']); need(t is not None and t['engine']==j['engine'] and set(t['parameters'])==set(j['parameters']),'unregistered operation or parameters')
            if 'device' in j['parameters']:
                device=j['parameters']['device']; need(device in ('cpu','cuda'),'cluster device must be explicit cpu or cuda')
                if device=='cuda':
                    need(gpus==1 and j['engine']=='torch','CPU-only bundle cannot execute CUDA tasks; request one GPU explicitly')
                    cuda_jobs+=1
            engines.add(j['engine'])
            if j['operation']=='rasterio_polygon_mask': engines.add('shapely')
    need(total<=32 and len(encode(batch).encode())<=MAX_BATCH,'batch budget exceeded')
    need(not gpus or cuda_jobs>0,'GPU bundle requires at least one explicit CUDA job')
    return sorted(engines),total

def context(root):
    templates=json.loads((root/'rhmath-lab-catalog.json').read_text(encoding='utf-8'))
    return templates,load('rhmath-workspace',root).validate_project,load('rhmath-workflow',root).environment(root,templates)

def prepare(batch,out,minutes,memory,root=ROOT,workers=1,gpus=0):
    need(type(gpus) is int and gpus in (0,1) and (not gpus or workers==1),'GPU bundle requires exactly one execution slot')
    need(type(workers) is int and 1<=workers<=4,'CPU workers must be 1–4')
    need(type(memory) is int and memory>=512*workers,'memory must be at least 512 MiB per worker')
    need(type(minutes) is int and 5<=minutes<=1440 and type(memory) is int and 512<=memory<=131072,'Slurm resources outside bounds')
    templates,validator,env=context(root); engines,total=validate(batch,templates,validator,gpus)
    text=encode(batch).encode('utf-8')
    manifest={'schema':'rhmath-hpc-bundle/1','batchSha256':sha(text),'plannedJobs':total,'requiredEngines':engines,'sourceSha256':env['sourceSha256'],'preparedPackages':env['packages'],'resources':{'wallMinutes':minutes,'memoryMiB':memory,'cpus':workers,'gpus':gpus}}
    hours,remainder=divmod(minutes,60)
    script='#!/bin/bash\n#SBATCH --job-name=rhmath\n#SBATCH --cpus-per-task='+str(workers)+('\n#SBATCH --gres=gpu:1' if gpus else '')+'\n#SBATCH --mem='+str(memory)+'M\n#SBATCH --time='+f'{hours:02d}:{remainder:02d}:00'+'\nset -euo pipefail\ncd "$SLURM_SUBMIT_DIR"\nif [ "$#" -ne 1 ]; then echo "Usage: sbatch submit.slurm /absolute/path/to/checkout" >&2; exit 2; fi\nexec python "$1/scripts/rhmath-hpc.py" run .\n'
    out=Path(out); out.mkdir(parents=False,exist_ok=False)
    for name,content in [('batch.json',text),('bundle.json',encode(manifest).encode('utf-8')),('submit.slurm',script.encode('utf-8'))]:
        with (out/name).open('xb') as f:f.write(content)
    return manifest

def check(out,root=ROOT):
    out=Path(out)
    with (out/'bundle.json').open('rb') as f: raw=f.read(100_001)
    need(len(raw)<=100_000,'manifest too large'); m=json.loads(raw)
    need(isinstance(m,dict) and m.get('schema')=='rhmath-hpc-bundle/1','invalid bundle')
    with (out/'batch.json').open('rb') as f: data=f.read(MAX_BATCH+1)
    need(len(data)<=MAX_BATCH and sha(data)==m.get('batchSha256'),'batch fingerprint mismatch')
    resources=m.get('resources'); need(isinstance(resources,dict) and set(resources) in ({'wallMinutes','memoryMiB','cpus'},{'wallMinutes','memoryMiB','cpus','gpus'}),'invalid resource manifest')
    workers=resources['cpus']; memory=resources['memoryMiB']; minutes=resources['wallMinutes']
    need(type(workers) is int and 1<=workers<=4 and type(memory) is int and 512*workers<=memory<=131072 and type(minutes) is int and 5<=minutes<=1440,'invalid resource budget')
    gpus=resources.get('gpus',0); need(type(gpus) is int and gpus in (0,1) and (not gpus or workers==1),'invalid GPU allocation budget')
    batch=json.loads(data); templates,validator,env=context(root); engines,total=validate(batch,templates,validator,gpus)
    need(m.get('sourceSha256')==env['sourceSha256'],'checkout source differs; use the original verified revision')
    need(m.get('requiredEngines')==engines and m.get('plannedJobs')==total,'bundle plan metadata mismatch')
    missing=[e for e in engines if not env['packages'].get(e)]
    before=m.get('preparedPackages'); need(isinstance(before,dict),'invalid package manifest')
    changed=[e for e in engines if before.get(e)!=env['packages'].get(e)]
    return {'schema':'rhmath-hpc-check/1','batchSha256':m['batchSha256'],'plannedJobs':total,'missingEngines':missing,'changedPackages':changed,'currentEnvironment':env,'resources':resources},data

def run(out,strict_env=False,root=ROOT):
    report,data=check(out,root)
    need(not report['missingEngines'],'missing required packages: '+', '.join(report['missingEngines']))
    need(not strict_env or not report['changedPackages'],'package version mismatch')
    workers=report['resources']['cpus']
    allocated=os.environ.get('SLURM_CPUS_PER_TASK')
    if allocated is not None:
        need(allocated.isdecimal() and int(allocated)>=workers,'Slurm CPU allocation is smaller than requested workers')
    if report['resources'].get('gpus',0):
        probe=subprocess.run([sys.executable,'-c','import torch,sys; sys.exit(0 if torch.cuda.is_available() and torch.cuda.device_count()>=1 else 1)'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=30,check=False)
        need(probe.returncode==0,'CUDA GPU is not visible in the current allocation')
    out=Path(out)
    # Exclusive creation prevents overwriting previous results or following an existing symlink.
    with (out/'results.jsonl').open('xb') as f:
        result=subprocess.run([sys.executable,str(root/'rhmath-lab.py'),'--batch','--workers',str(workers)],input=data,stdout=f,check=False)
    return result.returncode

def main():
    p=argparse.ArgumentParser(description=__doc__); sub=p.add_subparsers(dest='command',required=True)
    a=sub.add_parser('prepare'); a.add_argument('batch'); a.add_argument('out'); a.add_argument('--wall-minutes',type=int,default=60); a.add_argument('--memory-mib',type=int,default=4096); a.add_argument('--workers',type=int,choices=range(1,5),default=1); a.add_argument('--gpus',type=int,choices=(0,1),default=0)
    a=sub.add_parser('check'); a.add_argument('out')
    a=sub.add_parser('run'); a.add_argument('out'); a.add_argument('--strict-env',action='store_true')
    args=p.parse_args()
    if args.command=='prepare': print(encode(prepare(read_batch(args.batch),args.out,args.wall_minutes,args.memory_mib,workers=args.workers,gpus=args.gpus)))
    elif args.command=='check':
        report,_=check(args.out); print(encode(report)); sys.exit(1 if report['missingEngines'] else 0)
    else: sys.exit(run(args.out,args.strict_env))
if __name__=='__main__':
    try:main()
    except Exception as e: print(encode({'status':'failed','error':str(e)[:300]}),file=sys.stderr);sys.exit(1)
