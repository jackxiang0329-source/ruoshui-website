"""Explicit local research archive. No cloud upload, file traversal or code execution."""
import csv
import hashlib
import io
import json
import re
import sqlite3
import unicodedata
from datetime import datetime, timezone

MAX_BYTES = 5_000_000
KINDS = ('dataset', 'bibliography', 'project', 'result', 'note')

def need(ok, msg):
    if not ok:
        raise ValueError(msg)

def encode(v):
    return json.dumps(v, ensure_ascii=False, sort_keys=True, separators=(',', ':'), allow_nan=False)

def digest(s):
    return hashlib.sha256(s.encode('utf-8')).hexdigest()

def short(v, limit=200):
    need(isinstance(v,str) and 0<len(v.strip())<=limit and len(v)<=limit, 'invalid text')
    return v.strip()

def profile_csv(data):
    need(isinstance(data,str) and len(data.encode('utf-8'))<=1_000_000,'CSV size limit')
    reader=csv.reader(io.StringIO(data,newline=''),strict=True)
    header=next(reader,None)
    need(header is not None and 1<=len(header)<=64 and all(x.strip() for x in header) and len(set(header))==len(header),'invalid CSV header')
    missing=[0]*len(header); rows=0; duplicates=0; seen=set()
    for row in reader:
        rows+=1; need(rows<=10000 and len(row)==len(header),'CSV shape or row limit')
        duplicates+=tuple(row) in seen; seen.add(tuple(row))
        for i,v in enumerate(row): missing[i]+=not v.strip()
    return {'rows':rows,'columns':header,'missing':missing,'duplicateRows':duplicates}

def bibliography(records):
    need(isinstance(records,list) and 1<=len(records)<=1000,'bibliography size limit')
    out=[]; dois=set(); duplicate=[]; titles=set(); similar=[]
    for i,r in enumerate(records):
        need(isinstance(r,dict) and set(r)<= {'title','doi','year','authors','journal','url'} and 'title' in r,'invalid bibliography record')
        title=short(r['title'],1000); authors=r.get('authors',[])
        need(isinstance(authors,list) and len(authors)<=100,'invalid authors')
        authors=[short(a,200) for a in authors]; year=r.get('year')
        need(year is None or type(year) is int and 1000<=year<=9999,'invalid year')
        doi=r.get('doi',''); need(isinstance(doi,str) and len(doi)<=512,'invalid DOI')
        doi=re.sub(r'^(https?://(?:dx\.)?doi\.org/|doi:\s*)','',doi.strip(),flags=re.I).lower()
        need(not doi or re.fullmatch(r'10\.\d{4,9}/\S+',doi) is not None,'invalid DOI syntax')
        journal=r.get('journal',''); url=r.get('url','')
        need(isinstance(journal,str) and len(journal)<=500 and isinstance(url,str) and len(url)<=2000,'invalid journal or URL')
        key=unicodedata.normalize('NFKC',title).casefold(); key=' '.join(key.split())
        if doi and doi in dois: duplicate.append(i+1)
        if key in titles: similar.append(i+1)
        if doi: dois.add(doi)
        titles.add(key);out.append({'title':title,'authors':authors,'year':year,'doi':doi,'journal':journal,'url':url})
    return out,{'records':len(out),'duplicateDOI':duplicate,'repeatedTitle':similar,'scope':'metadata syntax and duplicate audit only; not external verification'}

def validate_project(p):
    need(isinstance(p,dict) and set(p)=={'schema','jobs'} and p['schema'] in ('rhmath-scientific-project/1','rhmath-scientific-project/2') and isinstance(p['jobs'],list) and 1<=len(p['jobs'])<=8,'invalid project')
    for i,j in enumerate(p['jobs']):
        need(isinstance(j,dict) and set(j)=={'schema','engine','operation','parameters'} and j['schema']=='rhmath-external-job/1' and isinstance(j['parameters'],dict),'invalid job')
        short(j['engine'],100); short(j['operation'],100)
        for v in j['parameters'].values():
            if isinstance(v,dict):
                need(p['schema'].endswith('/2') and set(v)=={'$ref'} and isinstance(v['$ref'],dict),'invalid reference')
                r=v['$ref']; need(set(r)=={'step','path'} and type(r['step']) is int and 1<=r['step']<=i and isinstance(r['path'],list) and 1<=len(r['path'])<=12,'invalid reference path')
                need(all(type(x) is int and x>=0 or isinstance(x,str) and 0<len(x)<=100 and x not in ('__proto__','constructor','prototype') for x in r['path']),'invalid reference component')
    return {'plannedSteps':len(p['jobs'])}

def verify_result(r,resolve):
    need(isinstance(r,dict) and r.get('schema')=='rhmath-scientific-project-result/1','invalid result schema')
    def checked(field):
        s=r.get(field+'Json'); h=r.get(field+'Sha256')
        need(isinstance(s,str) and len(s.encode('utf-8'))<=MAX_BYTES and digest(s)==h,'invalid '+field+' digest')
        return json.loads(s)
    project=checked('project'); validate_project(project); env=None
    if 'environmentJson' in r or 'environmentSha256' in r:
        env=checked('environment'); need(isinstance(env,dict) and env.get('schema')=='rhmath-execution-environment/1','invalid environment')
    steps=r.get('steps'); need(isinstance(steps,list) and 1<=len(steps)<=len(project['jobs']),'invalid steps'); previous=[]; failed=None
    for i,s in enumerate(steps):
        need(isinstance(s,dict) and s.get('index')==i+1 and failed is None,'invalid step sequence')
        if s.get('status')=='failed':
            need(i==len(steps)-1 and isinstance(s.get('error'),str) and len(s['error'])<=300,'invalid failure'); failed=i+1; continue
        need(s.get('status')=='completed','invalid completion')
        for key in ('job','result'):
            need(isinstance(s.get(key+'Json'),str) and digest(s[key+'Json'])==s.get(key+'Sha256'),'step digest mismatch')
        job=json.loads(s['jobJson']); result=json.loads(s['resultJson'])
        planned=project['jobs'][i]; expected=resolve(planned,previous) if project['schema'].endswith('/2') else planned
        need(encode(job)==encode(expected),'executed job differs from plan')
        need(isinstance(result,dict) and result.get('schema')=='rhmath-external-result/1' and result.get('status')=='completed' and result.get('engine')==job['engine'] and result.get('operation')==job['operation'] and isinstance(result.get('result'),dict) and isinstance(result['result'].get('scope'),str),'result/job mismatch')
        previous.append(result)
    need(r.get('completedSteps')==len(previous) and r.get('failedStep')==failed and (failed is not None or len(previous)==len(project['jobs'])),'incomplete or inconsistent result')
    return {'completedSteps':len(previous),'failedStep':failed,'plannedSteps':len(project['jobs']),'environmentVerified':env is not None,'scope':'integrity and correspondence only; no scientific validity or signature assertion'}

def normalize(kind,payload,resolve):
    need(kind in KINDS,'unknown artifact kind')
    if kind=='dataset':
        return payload,profile_csv(payload)
    if kind=='bibliography': return bibliography(payload)
    if kind=='project': return payload,validate_project(payload)
    if kind=='result': return payload,verify_result(payload,resolve)
    need(isinstance(payload,str) and 0<len(payload.encode('utf-8'))<=200000,'invalid note')
    return payload,{'characters':len(payload)}

class Workspace:
    def __init__(self,path,resolve):
        self.path=path; self.resolve=resolve
        with self.connect() as db:
            db.execute('CREATE TABLE IF NOT EXISTS artifacts (id TEXT PRIMARY KEY, kind TEXT NOT NULL, title TEXT NOT NULL, tags TEXT NOT NULL, payload TEXT NOT NULL, summary TEXT NOT NULL, created TEXT NOT NULL)')
    def connect(self):
        return sqlite3.connect(self.path,timeout=10)
    def put(self,kind,title,tags,payload):
        title=short(title); need(isinstance(tags,list) and len(tags)<=20,'invalid tags'); tags=sorted(set(short(t,50) for t in tags))
        need(len(encode(payload).encode('utf-8'))<=MAX_BYTES,'artifact exceeds budget')
        payload,summary=normalize(kind,payload,self.resolve); content=encode(payload); ident=digest(encode({'kind':kind,'payload':payload})); created=datetime.now(timezone.utc).isoformat()
        with self.connect() as db:
            db.execute('INSERT OR IGNORE INTO artifacts VALUES (?,?,?,?,?,?,?)',(ident,kind,title,encode(tags),content,encode(summary),created))
        return self.get(ident,False)
    def import_artifact(self,artifact):
        need(isinstance(artifact,dict) and set(artifact)=={'id','kind','title','tags','summary','created','payload'},'invalid archive export')
        need(len(encode(artifact).encode('utf-8'))<=MAX_BYTES,'archive export exceeds budget')
        payload=artifact['payload']; kind=artifact['kind']
        normalized,_=normalize(kind,payload,self.resolve)
        need(digest(encode({'kind':kind,'payload':normalized}))==artifact['id'],'archive content digest mismatch')
        return self.put(kind,artifact['title'],artifact['tags'],normalized)
    def get(self,ident,include_payload=True):
        need(isinstance(ident,str) and re.fullmatch(r'[0-9a-f]{64}',ident),'invalid artifact id')
        with self.connect() as db: row=db.execute('SELECT id,kind,title,tags,payload,summary,created FROM artifacts WHERE id=?',(ident,)).fetchone()
        need(row is not None,'artifact not found'); i,k,t,tags,p,s,c=row; payload=json.loads(p)
        need(digest(encode({'kind':k,'payload':payload}))==i,'stored content digest mismatch')
        out={'id':i,'kind':k,'title':t,'tags':json.loads(tags),'summary':json.loads(s),'created':c}
        if include_payload: out['payload']=payload
        return out
    def list(self,query='',kind=''):
        need(isinstance(query,str) and len(query)<=200 and kind in ('',*KINDS),'invalid search')
        q='%'+query.replace('\\','\\\\').replace('%','\\%').replace('_','\\_')+'%'
        with self.connect() as db:
            rows=db.execute("SELECT id,kind,title,tags,summary,created FROM artifacts WHERE (?='' OR kind=?) AND (title LIKE ? ESCAPE '\\' OR tags LIKE ? ESCAPE '\\') ORDER BY created DESC LIMIT 200",(kind,kind,q,q)).fetchall()
        return [{'id':i,'kind':k,'title':t,'tags':json.loads(g),'summary':json.loads(s),'created':c} for i,k,t,g,s,c in rows]
    def export_bundle(self,ids,bundle):
        need(isinstance(ids,list) and 1<=len(ids)<=bundle.MAX_ITEMS and all(isinstance(i,str) and re.fullmatch(r'[0-9a-f]{64}',i) for i in ids) and len(set(ids))==len(ids),'select unique artifact IDs')
        artifacts=[]
        with self.connect() as db:
            db.execute('BEGIN')
            for ident in ids:
                row=db.execute('SELECT id,kind,title,tags,payload,summary,created FROM artifacts WHERE id=?',(ident,)).fetchone()
                need(row is not None,'artifact not found')
                i,k,t,tags,p,s,c=row;payload=json.loads(p)
                need(digest(encode({'kind':k,'payload':payload}))==i,'stored content digest mismatch')
                artifacts.append({'id':i,'kind':k,'title':t,'tags':json.loads(tags),'summary':json.loads(s),'created':c,'payload':payload})
                bundle.bounded(artifacts,bundle.MAX_BUNDLE)
        result=bundle.make(artifacts)
        bundle.prepare(result,lambda k,p:normalize(k,p,self.resolve),short)
        return result
    def inspect_bundle(self,value,bundle,write=False):
        need(type(write) is bool,'invalid bundle action')
        rows=bundle.prepare(value,lambda k,p:normalize(k,p,self.resolve),short)
        with self.connect() as db:
            if write:
                db.execute('BEGIN IMMEDIATE')
                return bundle.import_rows(db,rows)
            ids=[r['id'] for r in rows]
            found={r[0] for r in db.execute('SELECT id FROM artifacts WHERE id IN ('+','.join('?' for _ in ids)+')',ids)}
            return bundle.preview(value,rows,found)
    def remove(self,ident):
        self.get(ident,False)
        with self.connect() as db: return db.execute('DELETE FROM artifacts WHERE id=?',(ident,)).rowcount==1
