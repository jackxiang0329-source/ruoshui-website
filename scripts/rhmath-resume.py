"""Reuse only a verified, incomplete scientific project prefix in the same environment."""
import copy
import json

def need(ok,msg):
    if not ok:raise ValueError(msg)

def prepare(record,project_text,environment_text,verify,encode,digest):
    need(isinstance(record,dict) and len(encode(record).encode('utf-8'))<=5_000_000,'resume record exceeds budget or is invalid')
    report=verify(record)
    n=report['completedSteps'];planned=report['plannedSteps']
    need(type(n) is int and 0<n<planned and report['failedStep']==n+1,'resume requires an incomplete verified project with a completed prefix')
    need(record['projectJson']==project_text and record['projectSha256']==digest(project_text),'resume project differs from original plan')
    need(report.get('environmentVerified') is True and record.get('environmentJson')==environment_text and record.get('environmentSha256')==digest(environment_text),'resume environment differs; rerun complete project')
    prefix=copy.deepcopy(record['steps'][:n])
    need(len(prefix)==n and all(s.get('status')=='completed' and s.get('index')==i for i,s in enumerate(prefix,1)),'invalid resume prefix')
    total=sum(len(encode({k:v for k,v in step.items() if k not in ('index','status')}).encode('utf-8')) for step in prefix)
    need(total<=2_800_000,'resume prefix exceeds project output budget')
    return prefix,[json.loads(s['resultJson']) for s in prefix],total
