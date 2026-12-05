"""Local-only scientific project runner with bounded inputs, no user code evaluation."""
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import secrets
import subprocess
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from threading import BoundedSemaphore

ROOT = Path(__file__).resolve().parent
MAX_INPUT = 1_100_000
MAX_OUTPUT = 3_000_000

def load(name):
    spec = importlib.util.spec_from_file_location(name, ROOT / (name + '.py'))
    m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m); return m

def encode(obj):
    return json.dumps(obj, ensure_ascii=False, allow_nan=False, sort_keys=True, separators=(',', ':'))

def digest(s): return hashlib.sha256(s.encode('utf-8')).hexdigest()

def require(ok, msg):
    if not ok: raise ValueError(msg)

def execute_one(job):
    require(isinstance(job,dict) and set(job)=={'schema','engine','operation','parameters'} and job['schema']=='rhmath-external-job/1','invalid job manifest')
    require(isinstance(job['engine'],str) and isinstance(job['operation'],str) and isinstance(job['parameters'],dict),'invalid job fields')
    text=encode(job); require(len(text.encode())<=MAX_INPUT,'job too large')
    env=dict(os.environ,OPENBLAS_NUM_THREADS='1',OMP_NUM_THREADS='1',MKL_NUM_THREADS='1',NUMEXPR_NUM_THREADS='1')
    p=subprocess.run([sys.executable,str(Path(__file__).resolve()),'--one'],input=text,encoding='utf-8',stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,timeout=90,env=env)
    require(len(p.stdout.encode())<=MAX_OUTPUT,'result exceeds budget')
    r=json.loads(p.stdout); require(p.returncode==0 and r.get('status')=='completed',str(r.get('error','engine failed'))[:300])
    result=encode(r); return {'jobJson':text,'jobSha256':digest(text),'resultJson':result,'resultSha256':digest(result)}

def one(job):
    import importlib.metadata as meta
    extra=load('rhmath-professional')
    op=job.get('operation')
    domains=load('rhmath-domains')
    if op in domains.OPS:
        engine,fields=domains.OPS[op]; require(job.get('engine')==engine and set(job['parameters'])==fields,'engine mismatch')
        r=domains.run(op,job['parameters'])
        return {'schema':'rhmath-external-result/1','status':'completed','engine':engine,'engineVersion':meta.version(engine),'operation':op,'pythonVersion':sys.version.split()[0],'result':r}
    if op in extra.EXTRA:
        engine,fields=extra.EXTRA[op]; require(job.get('engine')==engine and set(job['parameters'])==fields,'engine mismatch')
        r=extra.run_extra(op,job['parameters'])
        return {'schema':'rhmath-external-result/1','status':'completed','engine':engine,'engineVersion':meta.version(engine),'operation':op,'pythonVersion':sys.version.split()[0],'result':r}
    return load('rhmath-external-runner').run(job)

def project(obj):
    if isinstance(obj,dict) and obj.get('kind')=='external-job-manifest': obj=obj.get('manifest')
    if isinstance(obj,dict) and obj.get('schema')=='rhmath-research-record/1':
        job=obj.get('input',{}).get('job'); require(job==obj.get('result',{}).get('manifest'),'record manifest mismatch'); obj=job
    if isinstance(obj,dict) and obj.get('schema')=='rhmath-external-job/1': obj={'schema':'rhmath-scientific-project/1','jobs':[obj]}
    require(isinstance(obj,dict) and set(obj)=={'schema','jobs'} and obj['schema']=='rhmath-scientific-project/1' and isinstance(obj['jobs'],list) and 1<=len(obj['jobs'])<=8,'project requires 1–8 jobs')
    steps=[]; failed=None; total=0
    for i,job in enumerate(obj['jobs'],1):
        try:
            bundle=execute_one(job); total+=len(encode(bundle).encode()); require(total<=2_800_000,'project output budget exceeded'); steps.append({'index':i,'status':'completed',**bundle})
        except Exception as e:
            steps.append({'index':i,'status':'failed','error':str(e)[:300]}); failed=i; break
    return {'schema':'rhmath-scientific-project-result/1','steps':steps,'failedStep':failed,'completedSteps':sum(s['status']=='completed' for s in steps)}

PAGE='''<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>RHMath 本机科研实验室</title><h1>RHMath 本机科研实验室</h1><p>粘贴专业科研任务 JSON 或最多八项任务的项目清单。本机执行，不上传到云端。仅使用白名单算法。</p><textarea id="job" rows="14" cols="80" aria-label="科研任务 JSON"></textarea><p><button id="run">执行科研任务</button> <button id="save" disabled>导出科研结果</button></p><pre id="out" style="white-space:pre-wrap;overflow-wrap:anywhere" aria-live="polite"></pre><script src="/lab.js"></script></html>'''
JS='''const job=document.querySelector('#job'),run=document.querySelector('#run'),save=document.querySelector('#save'),out=document.querySelector('#out');let result=null;run.onclick=async()=>{run.disabled=true;save.disabled=true;result=null;out.textContent='本机计算中';try{const r=await fetch('/api/project',{method:'POST',headers:{'Content-Type':'application/json','X-RHMath-Token':TOKEN},body:job.value});result=await r.json();out.textContent=JSON.stringify(result,null,2);save.disabled=!r.ok}catch(e){out.textContent=String(e)}finally{run.disabled=false}};save.onclick=()=>{if(!result)return;const a=document.createElement('a'),u=URL.createObjectURL(new Blob([JSON.stringify(result,null,2)],{type:'application/json'}));a.href=u;a.download='rhmath-project-result.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)};'''

def serve(port):
    require(1024<=port<=65535,'invalid port'); host=f'127.0.0.1:{port}'; token=secrets.token_urlsafe(32); slot=BoundedSemaphore(1)
    class Handler(BaseHTTPRequestHandler):
        def reply(self,status,body,kind='application/json; charset=utf-8'):
            data=body.encode('utf-8'); self.send_response(status); self.send_header('Content-Type',kind); self.send_header('Content-Length',str(len(data))); self.send_header('Cache-Control','no-store'); self.send_header('X-Content-Type-Options','nosniff'); self.send_header('Content-Security-Policy',"default-src 'none'; script-src 'self'; connect-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"); self.end_headers(); self.wfile.write(data)
        def do_GET(self):
            if self.headers.get('Host')!=host: return self.reply(403,'{}')
            if self.path=='/': return self.reply(200,PAGE,'text/html; charset=utf-8')
            if self.path=='/lab.js': return self.reply(200,'const TOKEN='+json.dumps(token)+';'+JS,'text/javascript; charset=utf-8')
            self.reply(404,'{}')
        def do_POST(self):
            if self.headers.get('Host')!=host or self.headers.get('Origin')!='http://'+host or self.headers.get('X-RHMath-Token')!=token: return self.reply(403,'{}')
            if self.path!='/api/project' or self.headers.get('Content-Type')!='application/json': return self.reply(400,'{}')
            if not slot.acquire(blocking=False): return self.reply(429,'{"error":"another project is running"}')
            try:
                self.connection.settimeout(10); n=int(self.headers.get('Content-Length','-1')); require(0<n<=MAX_INPUT,'input exceeds budget'); raw=self.rfile.read(n); require(len(raw)==n,'incomplete input'); result=project(json.loads(raw)); self.reply(200,encode(result))
            except Exception as e: self.reply(400,encode({'error':str(e)[:300]}))
            finally: slot.release()
    print('RHMath local lab: http://'+host,flush=True); ThreadingHTTPServer(('127.0.0.1',port),Handler).serve_forever()

if __name__=='__main__':
    try:
        if len(sys.argv)==3 and sys.argv[1]=='--serve': serve(int(sys.argv[2]))
        else:
            require(sys.argv[1:] in ([],['--one']),'usage: rhmath-lab.py [--serve PORT]'); raw=sys.stdin.buffer.read(MAX_INPUT+1); require(len(raw)<=MAX_INPUT,'input exceeds budget'); obj=json.loads(raw); print(encode(one(obj) if sys.argv[1:]==['--one'] else project(obj)))
    except Exception as e:
        print(encode({'status':'failed','error':str(e)[:300]})); sys.exit(1)
