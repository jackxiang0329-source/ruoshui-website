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
    require(isinstance(job,dict) and set(job)=={'schema','engine','operation','parameters'} and job['schema']=='rhmath-external-job/1' and isinstance(job['engine'],str) and isinstance(job['operation'],str) and isinstance(job['parameters'],dict),'invalid job manifest')
    extra=load('rhmath-professional')
    op=job.get('operation')
    methods=load('rhmath-research-methods')
    if op in methods.OPS:
        engine,fields=methods.OPS[op]; require(job.get('engine')==engine and set(job['parameters'])==fields,'engine mismatch')
        r=methods.run(op,job['parameters'])
        return {'schema':'rhmath-external-result/1','status':'completed','engine':engine,'engineVersion':meta.version(engine),'operation':op,'pythonVersion':sys.version.split()[0],'result':r}
    advanced=load('rhmath-advanced-science')
    if op in advanced.OPS:
        engine,fields=advanced.OPS[op]; require(job.get('engine')==engine and set(job['parameters'])==fields,'engine mismatch')
        r=advanced.run(op,job['parameters'])
        return {'schema':'rhmath-external-result/1','status':'completed','engine':engine,'engineVersion':meta.version(engine),'operation':op,'pythonVersion':sys.version.split()[0],'result':r}
    frontier=load('rhmath-frontier')
    if op in frontier.OPS:
        engine,fields=frontier.OPS[op]; require(job.get('engine')==engine and set(job['parameters'])==fields,'engine mismatch')
        r=frontier.run(op,job['parameters'])
        return {'schema':'rhmath-external-result/1','status':'completed','engine':engine,'engineVersion':meta.version(engine),'operation':op,'pythonVersion':sys.version.split()[0],'result':r}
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
    require(isinstance(obj,dict) and set(obj)=={'schema','jobs'} and obj['schema'] in ('rhmath-scientific-project/1','rhmath-scientific-project/2') and isinstance(obj['jobs'],list) and 1<=len(obj['jobs'])<=8,'project requires 1–8 jobs')
    project_text=encode(obj); require(len(project_text.encode())<=MAX_INPUT,'project exceeds input budget')
    workflow=load('rhmath-workflow'); previous=[]
    env_text=encode(workflow.environment(ROOT,catalog()['templates']))
    steps=[]; failed=None; total=0
    for i,job in enumerate(obj['jobs'],1):
        try:
            resolved=workflow.resolve(job,previous) if obj['schema']==workflow.SCHEMA else job
            bundle=execute_one(resolved); total+=len(encode(bundle).encode()); require(total<=2_800_000,'project output budget exceeded'); steps.append({'index':i,'status':'completed',**bundle}); previous.append(json.loads(bundle['resultJson']))
        except Exception as e:
            steps.append({'index':i,'status':'failed','error':str(e)[:300]}); failed=i; break
    result={'schema':'rhmath-scientific-project-result/1','steps':steps,'failedStep':failed,'completedSteps':sum(s['status']=='completed' for s in steps),'projectJson':project_text,'projectSha256':digest(project_text),'environmentJson':env_text,'environmentSha256':digest(env_text)}
    require(len(encode(result).encode())<=5_000_000,'project result exceeds output budget')
    return result

PAGE="<!doctype html><html lang=\"zh-CN\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>RHMath 本机科研实验室</title><style>body{font-family:system-ui,sans-serif;max-width:1040px;margin:24px auto;padding:0 16px;color:#20352d;background:#f7faf8}h1,h2{font-weight:650}section{background:white;border:1px solid #dce7df;border-radius:12px;padding:18px;margin:16px 0}label{display:block;margin:8px 0}input,select,textarea,button{font:inherit;box-sizing:border-box;padding:8px;border:1px solid #c2d1c8;border-radius:6px}input,textarea,select{width:100%}textarea{resize:vertical}button{background:#285548;color:white;cursor:pointer;margin:4px}button:disabled{opacity:.5;cursor:default}pre{white-space:pre-wrap;overflow-wrap:anywhere;max-height:600px;overflow:auto}li{margin:6px 0}small{color:#55645c}.row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}</style></head><body><h1>RHMath 本机科研实验室</h1><p>专业科研引擎 · 本机执行 · 不自动上传数据</p><section><h2>1. 选择专业算法</h2><label>检索<input id=\"search\" type=\"search\" placeholder=\"名称、引擎、操作\"></label><label>科研工具<select id=\"tool\"></select></label><p id=\"engine\" aria-live=\"polite\"></p><div id=\"params\"></div><button id=\"add\">加入项目</button><details><summary>独立实验参数扫描</summary><label>数值参数名称<input id=\"sweep-key\" placeholder=\"例如 diffusivity\"></label><label>不同参数值（JSON数组）<input id=\"sweep-values\" value=\"[0.1,0.2,0.5]\"></label><button id=\"sweep\">加入扫描任务（最多8项）</button></details></section><section><h2>2. 科研项目</h2><small>最多八项。按顺序执行；可引用前序结果，首个失败即停止并保留已完成结果。含引用时禁止重排，只可删除末项，以免改变引用含义。项目文件可能含原始数据。</small><ol id=\"queue\"></ol><div class=\"row\"><button id=\"clear\">清空</button><button id=\"export-project\">导出项目</button></div><details><summary>导入已有任务或编辑项目 JSON</summary><label>本地 JSON 文件<input id=\"file\" type=\"file\" accept=\".json,application/json\"></label><textarea id=\"job\" rows=\"10\" aria-label=\"科研项目 JSON\"></textarea><button id=\"apply\">应用 JSON</button></details><button id=\"run\">执行项目</button><p id=\"status\" aria-live=\"polite\"></p></section><section><h2>3. 结果与复现</h2><button id=\"save\" disabled>导出完整项目结果</button><div id=\"results\"></div><details><summary>参数扫描结果比较</summary><label>扫描参数名称<input id=\"compare-key\" placeholder=\"例如 diffusivity\"></label><label>结果数值路径（JSON数组）<input id=\"compare-path\" value=\"[&quot;finalEnergy&quot;]\"></label><button id=\"compare\" disabled>比较并导出 CSV</button><pre id=\"comparison\"></pre></details></section><section id=\"archive\" hidden><h2>4. 本机科研资料库</h2><small>仅在显式启用本机 SQLite 资料库时显示。仅在点击保存后写入；数据未加密，请勿存储无权限的敏感信息。</small><label>标题<input id=\"archive-title\" maxlength=\"200\"></label><label>标签（逗号分隔）<input id=\"archive-tags\"></label><label>资料类别<select id=\"archive-kind\"><option value=\"project\">当前科研项目</option><option value=\"result\">当前科研结果</option><option value=\"dataset\">CSV 原始数据</option><option value=\"bibliography\">文献元数据 JSON</option><option value=\"note\">科研笔记</option></select></label><label>CSV、文献 JSON 或笔记文本<textarea id=\"archive-payload\" rows=\"6\" placeholder=\"文献 JSON: [{&quot;title&quot;:&quot;题名&quot;,&quot;doi&quot;:&quot;10.1234/example&quot;}]\"></textarea></label><button id=\"archive-save\">保存到资料库</button><label>导入此前导出的资料 JSON（最多5 MB）<input id=\"archive-import\" type=\"file\" accept=\".json,application/json\"></label><label>按标题或标签检索<input id=\"archive-search\" maxlength=\"200\"></label><button id=\"archive-refresh\">检索</button><p id=\"archive-status\" aria-live=\"polite\"></p><div id=\"archive-list\"></div></section><script src=\"/experiments.js\"></script><script src=\"/lab.js\"></script></body></html>"
JS="(()=>{\"use strict\";\nconst $=id=>document.getElementById(id),tool=$(\"tool\"),search=$(\"search\"),params=$(\"params\"),engine=$(\"engine\"),queue=$(\"queue\"),raw=$(\"job\"),status=$(\"status\"),results=$(\"results\");let catalog=[],versions={},jobs=[],result=null,busy=false,fields=new Map(),refModes=new Map();\nconst say=s=>status.textContent=s,hasRefs=()=>jobs.some(j=>Object.values(j.parameters).some(v=>plain(v)&&Object.hasOwn(v,\"$ref\"))),manifest=()=>({schema:hasRefs()?\"rhmath-scientific-project/2\":\"rhmath-scientific-project/1\",jobs}),clone=v=>JSON.parse(JSON.stringify(v)),plain=v=>v!==null&&typeof v===\"object\"&&!Array.isArray(v);\nconst validate=j=>{if(!plain(j)||Object.keys(j).sort().join(\",\")!==\"engine,operation,parameters,schema\"||j.schema!==\"rhmath-external-job/1\"||!plain(j.parameters))throw Error(\"任务格式无效\");const p=catalog.find(x=>x.job.operation===j.operation&&x.job.engine===j.engine);if(!p||Object.keys(p.job.parameters).sort().join(\",\")!==Object.keys(j.parameters).sort().join(\",\"))throw Error(\"未登记算法或参数字段不匹配\");return j};\nfunction validateReferences(j,index){for(const v of Object.values(j.parameters)){if(!plain(v))continue;const r=v.$ref;if(Object.keys(v).length!==1||!plain(r)||Object.keys(r).sort().join(\",\")!==\"path,step\"||!Number.isSafeInteger(r.step)||r.step<1||r.step>index||!Array.isArray(r.path)||r.path.length<1||r.path.length>12||r.path.some(p=>!(Number.isSafeInteger(p)&&p>=0||typeof p===\"string\"&&p.length>0&&p.length<=100&&![\"__proto__\",\"constructor\",\"prototype\"].includes(p))))throw Error(\"前序引用无效；必须指向已经排在当前任务之前的步骤\")}}\nconst controls=()=>{for(const id of [\"search\",\"tool\",\"add\",\"clear\",\"export-project\",\"file\",\"job\",\"apply\",\"run\"])$(id).disabled=busy;for(const el of [...fields.values(),...refModes.values()])el.disabled=busy;for(const el of queue.querySelectorAll(\"button\"))el.disabled=busy;$(\"add\").disabled=busy||!tool.value||jobs.length>=8;$(\"run\").disabled=busy||!jobs.length;$(\"export-project\").disabled=busy||!jobs.length;$(\"save\").disabled=busy||!result;$(\"sweep\").disabled=busy||!tool.value||jobs.length>6;$(\"sweep-key\").disabled=busy;$(\"sweep-values\").disabled=busy;$(\"compare\").disabled=busy||!result;$(\"compare-key\").disabled=busy;$(\"compare-path\").disabled=busy};\nconst populate=()=>{const prev=tool.value,q=search.value.toLowerCase().trim();tool.replaceChildren();for(const item of catalog){if(q&&!([item.title,item.job.engine,item.job.operation].join(\" \").toLowerCase().includes(q)))continue;const o=document.createElement(\"option\");o.value=item.job.operation;o.textContent=item.job.engine+\" · \"+item.title;tool.append(o)}if([...tool.options].some(o=>o.value===prev))tool.value=prev;show()};\nfunction show(){params.replaceChildren();fields=new Map();refModes=new Map();const item=catalog.find(p=>p.job.operation===tool.value);engine.textContent=item?item.job.engine+\" · \"+(versions[item.job.engine]||\"未安装依赖\"):\"无匹配算法\";if(item)for(const [name,v] of Object.entries(item.job.parameters)){const label=document.createElement(\"label\"),el=document.createElement(typeof v===\"object\"||name===\"csv\"?\"textarea\":\"input\");label.textContent=name;el.setAttribute(\"aria-label\",name);if(el.tagName===\"TEXTAREA\"){el.rows=3;el.value=typeof v===\"string\"?v:JSON.stringify(v)}else el.value=String(v);label.append(el);params.append(label);fields.set(name,el);const refLabel=document.createElement(\"label\"),ref=document.createElement(\"input\");ref.type=\"checkbox\";ref.style.width=\"auto\";refLabel.append(ref,document.createTextNode(\" 引用前序任务结果（填写 JSON 引用）\"));ref.onchange=()=>{el.value=ref.checked?JSON.stringify({$ref:{step:1,path:[\"values\"]}}):typeof v===\"string\"?v:JSON.stringify(v)};params.append(refLabel);refModes.set(name,ref)}controls()}\nfunction redraw(){queue.replaceChildren();jobs.forEach((j,i)=>{const li=document.createElement(\"li\"),text=document.createElement(\"span\");text.textContent=(i+1)+\". \"+j.engine+\" · \"+(catalog.find(p=>p.job.operation===j.operation)?.title||j.operation);li.append(text);const dependencies=Object.entries(j.parameters).filter(([,v])=>plain(v)&&v.$ref).map(([k,v])=>k+\" ← 步骤\"+v.$ref.step);if(dependencies.length){const note=document.createElement(\"small\");note.textContent=\"（\"+dependencies.join(\"；\")+\"）\";li.append(note)}for(const [label,fn] of [[\"上移\",()=>{[jobs[i-1],jobs[i]]=[jobs[i],jobs[i-1]]}],[\"下移\",()=>{[jobs[i+1],jobs[i]]=[jobs[i],jobs[i+1]]}],[\"删除\",()=>jobs.splice(i,1)]]){if(label===\"上移\"&&i===0||label===\"下移\"&&i===jobs.length-1||hasRefs()&&(label!==\"删除\"||i!==jobs.length-1))continue;const b=document.createElement(\"button\");b.textContent=label;b.onclick=()=>{fn();redraw()};li.append(b)}queue.append(li)});raw.value=JSON.stringify(manifest(),null,2);result=null;results.replaceChildren();$(\"comparison\").textContent=\"\";controls()}\nconst download=(value,name)=>{const url=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:\"application/json\"})),a=document.createElement(\"a\");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};\nfunction apply(value){if(value?.schema===\"rhmath-research-record/1\"){if(JSON.stringify(value.input?.job)!==JSON.stringify(value.result?.manifest))throw Error(\"记录输入输出任务不一致\");value=value.input.job}if(value?.kind===\"external-job-manifest\")value=value.manifest;if(value?.schema===\"rhmath-external-job/1\")value={schema:\"rhmath-scientific-project/1\",jobs:[value]};if(![\"rhmath-scientific-project/1\",\"rhmath-scientific-project/2\"].includes(value?.schema)||!Array.isArray(value.jobs)||value.jobs.length>8||!value.jobs.length)throw Error(\"项目须包含1–8项任务\");const next=value.jobs.map((j,i)=>{validate(j);validateReferences(j,i);return j});if(JSON.stringify(next).length>1_000_000)throw Error(\"项目过大\");jobs=clone(next);redraw();say(\"已导入项目\")}\nfunction readCurrentJob(){const p=catalog.find(x=>x.job.operation===tool.value);if(!p)throw Error(\"请选择算法\");const j=clone(p.job);for(const [key,v] of Object.entries(j.parameters)){const s=fields.get(key).value;j.parameters[key]=refModes.get(key).checked?JSON.parse(s):typeof v===\"string\"?s:JSON.parse(s)}return validate(j)}\nsearch.oninput=populate;tool.onchange=show;$(\"add\").onclick=()=>{try{const j=readCurrentJob();if(jobs.length>=8)throw Error(\"最多八项\");validate(j);validateReferences(j,jobs.length);if(JSON.stringify([...jobs,j]).length>1_000_000)throw Error(\"项目过大\");jobs.push(j);redraw();say(\"已加入项目\")}catch(e){say(e.message)}};$(\"sweep\").onclick=()=>{try{const key=$(\"sweep-key\").value.trim(),next=RHMathExperiments.expand(readCurrentJob(),key,JSON.parse($(\"sweep-values\").value),jobs.length);if(JSON.stringify([...jobs,...next]).length>1_000_000)throw Error(\"项目过大\");jobs.push(...next);$(\"compare-key\").value=key;redraw();say(\"已加入 \"+next.length+\" 项独立扫描任务\")}catch(e){say(e.message)}};$(\"clear\").onclick=()=>{jobs=[];redraw();say(\"已清空项目\")};$(\"export-project\").onclick=()=>download(manifest(),\"rhmath-project.json\");$(\"apply\").onclick=()=>{try{apply(JSON.parse(raw.value))}catch(e){say(e.message)}};$(\"file\").onchange=async e=>{const f=e.target.files?.[0];if(!f)return;try{if(f.size>1_100_000)throw Error(\"文件超限\");apply(JSON.parse(await f.text()))}catch(err){say(err.message)}finally{e.target.value=\"\"}};\n$(\"run\").onclick=async()=>{busy=true;result=null;results.replaceChildren();$(\"comparison\").textContent=\"\";controls();say(\"本机计算中；单任务最多90秒\");try{const r=await fetch(\"/api/project\",{method:\"POST\",headers:{\"Content-Type\":\"application/json\",\"X-RHMath-Token\":TOKEN},body:JSON.stringify(manifest())}),v=await r.json();if(!r.ok)throw Error(v.error||\"执行请求失败\");result=v;if(v.environmentJson){const e=document.createElement(\"details\"),s=document.createElement(\"summary\"),p=document.createElement(\"pre\");s.textContent=\"执行环境与源码指纹\";p.textContent=JSON.stringify(JSON.parse(v.environmentJson),null,2);e.append(s,p);results.append(e)}say(\"完成 \"+v.completedSteps+\" 项\"+(v.failedStep===null?\"\":\"；第 \"+v.failedStep+\" 项失败\"));for(const step of v.steps){const d=document.createElement(\"details\"),s=document.createElement(\"summary\"),p=document.createElement(\"pre\");s.textContent=\"第 \"+step.index+\" 项 · \"+step.status;p.textContent=step.status===\"completed\"?JSON.stringify(JSON.parse(step.resultJson),null,2):step.error;d.append(s,p);results.append(d)}}catch(e){say(e.message)}finally{busy=false;controls()}};\n$(\"save\").onclick=()=>{if(result)download(result,\"rhmath-project-result.json\")};\n$(\"compare\").onclick=()=>{try{const c=RHMathExperiments.compare(result,$(\"compare-key\").value.trim(),JSON.parse($(\"compare-path\").value));$(\"comparison\").textContent=c.csv+\"\\n\"+c.scope;const url=URL.createObjectURL(new Blob([c.csv],{type:\"text/csv;charset=utf-8\"})),a=document.createElement(\"a\");a.href=url;a.download=\"rhmath-sweep-comparison.csv\";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}catch(e){$(\"comparison\").textContent=e.message}};\nconst archiveCall=async data=>{const r=await fetch(\"/api/archive\",{method:\"POST\",headers:{\"Content-Type\":\"application/json\",\"X-RHMath-Token\":TOKEN},body:JSON.stringify(data)}),v=await r.json();if(!r.ok)throw Error(v.error||\"资料库请求失败\");return v};\nconst archiveStatus=s=>$(\"archive-status\").textContent=s;\nasync function refreshArchive(){const rows=await archiveCall({action:\"list\",query:$(\"archive-search\").value});const list=$(\"archive-list\");list.replaceChildren();for(const a of rows){const d=document.createElement(\"details\"),s=document.createElement(\"summary\"),p=document.createElement(\"pre\");s.textContent=a.title+\" · \"+a.kind+\" · \"+a.tags.join(\" / \");p.textContent=JSON.stringify(a.summary,null,2);d.append(s,p);const button=(label,fn)=>{const b=document.createElement(\"button\");b.textContent=label;b.onclick=async()=>{try{await fn()}catch(e){archiveStatus(e.message)}};d.append(b)};button(\"导出\",async()=>download(await archiveCall({action:\"get\",id:a.id}),\"rhmath-\"+a.id.slice(0,12)+\".json\"));if(a.kind===\"project\")button(\"恢复项目\",async()=>{if(busy)throw Error(\"计算中\");const v=await archiveCall({action:\"get\",id:a.id});if(busy)throw Error(\"计算中\");apply(v.payload)});if(a.kind===\"dataset\")button(\"载入文本\",async()=>{const v=await archiveCall({action:\"get\",id:a.id});$(\"archive-kind\").value=\"dataset\";$(\"archive-payload\").value=v.payload});if(a.kind===\"bibliography\"||a.kind===\"note\")button(\"载入文本\",async()=>{const v=await archiveCall({action:\"get\",id:a.id});$(\"archive-kind\").value=a.kind;$(\"archive-payload\").value=a.kind===\"note\"?v.payload:JSON.stringify(v.payload,null,2)});button(\"删除\",async()=>{if(!confirm(\"删除这条本机资料？\"))return;await archiveCall({action:\"remove\",id:a.id});await refreshArchive()});list.append(d)}archiveStatus(\"找到 \"+rows.length+\" 条（最多200条）\")}\n$(\"archive-refresh\").onclick=()=>refreshArchive().catch(e=>archiveStatus(e.message));\n$(\"archive-import\").onchange=async e=>{const f=e.target.files?.[0];if(!f)return;try{if(f.size>5_000_000)throw Error(\"文件超过5 MB\");await archiveCall({action:\"import\",artifact:JSON.parse(await f.text())});await refreshArchive();archiveStatus(\"已重新核验内容指纹并导入\")}catch(err){archiveStatus(err.message)}finally{e.target.value=\"\"}};\n$(\"archive-save\").onclick=async()=>{const b=$(\"archive-save\");b.disabled=true;try{const kind=$(\"archive-kind\").value,title=$(\"archive-title\").value,tags=$(\"archive-tags\").value.split(\",\").map(t=>t.trim()).filter(Boolean),raw=$(\"archive-payload\").value;let payload=kind===\"project\"?manifest():kind===\"result\"?result:kind===\"bibliography\"?JSON.parse(raw):raw;if(kind===\"result\"&&!result)throw Error(\"暂无可保存的结果\");if(kind===\"project\"&&busy)throw Error(\"计算中\");await archiveCall({action:\"put\",kind,title,tags,payload});await refreshArchive();archiveStatus(\"已保存；相同内容自动去重，保留原有标题与标签。\")}catch(e){archiveStatus(e.message)}finally{b.disabled=false}};\n(async()=>{try{const r=await fetch(\"/api/catalog\");if(!r.ok)throw Error(\"目录无法载入\");const v=await r.json();catalog=v.templates;versions=v.versions;populate();redraw();if(v.workspaceEnabled){$(\"archive\").hidden=false;refreshArchive().catch(e=>archiveStatus(e.message))}say(\"已载入 \"+catalog.length+\" 种专业算法\")}catch(e){say(e.message);controls()}})();\n})();"

def catalog():
    import importlib.metadata as meta
    templates=json.loads((ROOT/'rhmath-lab-catalog.json').read_text(encoding='utf-8'))
    versions={}
    for engine in sorted({p['job']['engine'] for p in templates}):
        try: versions[engine]=meta.version(engine)
        except meta.PackageNotFoundError: versions[engine]=None
    return {'templates':templates,'versions':versions}

def serve(port, workspace_path=None):
    archive=load('rhmath-workspace').Workspace(workspace_path,load('rhmath-workflow').resolve) if workspace_path is not None else None
    require(1024<=port<=65535,'invalid port'); host=f'127.0.0.1:{port}'; token=secrets.token_urlsafe(32); slot=BoundedSemaphore(1)
    class Handler(BaseHTTPRequestHandler):
        def reply(self,status,body,kind='application/json; charset=utf-8'):
            data=body.encode('utf-8'); self.send_response(status); self.send_header('Content-Type',kind); self.send_header('Content-Length',str(len(data))); self.send_header('Cache-Control','no-store'); self.send_header('X-Content-Type-Options','nosniff'); self.send_header('Cross-Origin-Resource-Policy','same-origin'); self.send_header('Content-Security-Policy',"default-src 'none'; script-src 'self'; connect-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"); self.end_headers(); self.wfile.write(data)
        def do_GET(self):
            if self.headers.get('Host')!=host or self.headers.get('Sec-Fetch-Site') in ('cross-site','same-site'): return self.reply(403,'{}')
            if self.path=='/': return self.reply(200,PAGE,'text/html; charset=utf-8')
            if self.path=='/api/catalog': return self.reply(200,encode({**catalog(),'workspaceEnabled':archive is not None}))
            if self.path=='/experiments.js': return self.reply(200,(ROOT/'rhmath-experiments.js').read_text(encoding='utf-8'),'text/javascript; charset=utf-8')
            if self.path=='/lab.js': return self.reply(200,'const TOKEN='+json.dumps(token)+';'+JS,'text/javascript; charset=utf-8')
            self.reply(404,'{}')
        def do_POST(self):
            if self.headers.get('Host')!=host or self.headers.get('Origin')!='http://'+host or self.headers.get('X-RHMath-Token')!=token: return self.reply(403,'{}')
            if self.path not in ('/api/project','/api/archive') or self.headers.get('Content-Type')!='application/json': return self.reply(400,'{}')
            if self.path=='/api/archive':
                if archive is None: return self.reply(403,encode({'error':'workspace not enabled'}))
                try:
                    self.connection.settimeout(10); n=int(self.headers.get('Content-Length','-1')); require(0<n<=5_100_000,'archive input exceeds budget'); raw=self.rfile.read(n); require(len(raw)==n,'incomplete input'); data=json.loads(raw); require(isinstance(data,dict),'invalid archive request'); action=data.get('action')
                    if action=='list' and set(data)=={'action','query'}: result=archive.list(data['query'])
                    elif action=='get' and set(data)=={'action','id'}: result=archive.get(data['id'])
                    elif action=='remove' and set(data)=={'action','id'}: result={'removed':archive.remove(data['id'])}
                    elif action=='import' and set(data)=={'action','artifact'}: result=archive.import_artifact(data['artifact'])
                    elif action=='put' and set(data)=={'action','kind','title','tags','payload'}: result=archive.put(data['kind'],data['title'],data['tags'],data['payload'])
                    else: raise ValueError('unknown archive action')
                    return self.reply(200,encode(result))
                except Exception as e: return self.reply(400,encode({'error':str(e)[:300]}))
            if not slot.acquire(blocking=False): return self.reply(429,'{"error":"another project is running"}')
            try:
                self.connection.settimeout(10); n=int(self.headers.get('Content-Length','-1')); require(0<n<=MAX_INPUT,'input exceeds budget'); raw=self.rfile.read(n); require(len(raw)==n,'incomplete input'); result=project(json.loads(raw)); self.reply(200,encode(result))
            except Exception as e: self.reply(400,encode({'error':str(e)[:300]}))
            finally: slot.release()
    print('RHMath local lab: http://'+host,flush=True); ThreadingHTTPServer(('127.0.0.1',port),Handler).serve_forever()

if __name__=='__main__':
    try:
        if len(sys.argv)==3 and sys.argv[1]=='--serve': serve(int(sys.argv[2]))
        elif len(sys.argv)==5 and sys.argv[1]=='--serve' and sys.argv[3]=='--workspace': serve(int(sys.argv[2]),Path(sys.argv[4]))
        elif sys.argv[1:]==['--audit-catalog']:
            report=load('rhmath-audit').audit(catalog()['templates'],execute_one,ROOT,load('rhmath-workflow').environment); print(encode(report)); sys.exit(0 if report['failed']==0 else 1)
        else:
            require(sys.argv[1:] in ([],['--one']),'usage: rhmath-lab.py [--serve PORT [--workspace PATH] | --audit-catalog]'); raw=sys.stdin.buffer.read(MAX_INPUT+1); require(len(raw)<=MAX_INPUT,'input exceeds budget'); obj=json.loads(raw); print(encode(one(obj) if sys.argv[1:]==['--one'] else project(obj)))
    except Exception as e:
        print(encode({'status':'failed','error':str(e)[:300]})); sys.exit(1)
