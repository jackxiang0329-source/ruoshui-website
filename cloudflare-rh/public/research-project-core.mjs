// 全平台共享项目：仅保存本机清单与任务计划，不保存文件正文、密钥、答案或执行回执。
export const SCHEMA='rhmath-platform-project/1';
export const MAX_MANIFEST=256*1024, MAX_FILES=100, MAX_TASKS=64, MAX_FILE_BYTES=25*1024*1024;
export const MODULES=Object.freeze(Object.fromEntries([
 ['assistant','通用 AI 与出版','/latex.html#rhPublication'],
 ['math','专业数学','/latex.html#rhMathConsole'],
 ['research','科研计算','/research-compute.html#rhResearchConsole'],
 ['latex','LaTeX 工程','/latex.html#rhEditor'],
 ['office','Office 成果','/latex.html#rhPublication'],
 ['review','文献研究','/research-review.html'],
 ['measurement','科研测量','/research-measurement.html'],
 ['lean','开放数学与 Lean','/open-math/local/'],
 ['toolbox','综合工具箱','/toolbox/'],
 ['education','认证题库与组卷','/exam-live/'],
 ['ai-exam','AI 全学科模拟组卷','/exam-ai/']
].map(([id,label,href])=>[id,Object.freeze({label,href})])));
const need=(ok,message)=>{if(!ok)throw Error(message)};
const obj=(v,ks)=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&[Object.prototype,null].includes(Object.getPrototypeOf(v))&&Object.keys(v).length===ks.length&&ks.every(k=>Object.hasOwn(v,k));
const id=v=>typeof v==='string'&&/^[a-f0-9]{32}$/.test(v);
const digest=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const text=(v,n)=>typeof v==='string'&&v===v.trim()&&v.length>0&&v.length<=n&&!/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/u.test(v);
const filename=v=>text(v,180)&&!/[\\/]/.test(v)&&v!=='.'&&v!=='..';
const int=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
const refs=(v,max,allowed)=>Array.isArray(v)&&v.length<=max&&new Set(v).size===v.length&&v.every(x=>allowed.has(x));
const size=v=>new TextEncoder().encode(v).length;
export function validateProject(p){
 need(obj(p,['schema','id','revision','title','files','tasks'])&&p.schema===SCHEMA&&id(p.id)&&int(p.revision,0,Number.MAX_SAFE_INTEGER-1)&&text(p.title,100),'项目结构或版本无效');
 need(Array.isArray(p.files)&&p.files.length<=MAX_FILES&&Array.isArray(p.tasks)&&p.tasks.length<=MAX_TASKS,'项目条目超限');
 const hashes=new Set(),tasks=new Set();
 for(const f of p.files){
  need(obj(f,['sha256','name','bytes'])&&digest(f.sha256)&&filename(f.name)&&int(f.bytes,0,MAX_FILE_BYTES)&&!hashes.has(f.sha256),'资料引用无效或重复');
  hashes.add(f.sha256);
 }
 for(const t of p.tasks){
  need(obj(t,['id','module','title','inputs','dependsOn'])&&id(t.id)&&!tasks.has(t.id)&&Object.hasOwn(MODULES,t.module)&&text(t.title,120),'任务计划无效');
  need(refs(t.inputs,MAX_FILES,hashes)&&refs(t.dependsOn,MAX_TASKS,tasks),'资料或前序任务引用无效');
  tasks.add(t.id);
 }
 const raw=JSON.stringify(p);need(size(raw)<=MAX_MANIFEST,'项目清单超限');
 return JSON.parse(raw);
}
export function newProject(id,title){return validateProject({schema:SCHEMA,id,revision:0,title:title.trim(),files:[],tasks:[]})}
export function parseProject(raw){
 need(typeof raw==='string'&&raw.length<=MAX_MANIFEST&&size(raw)<=MAX_MANIFEST,'项目文件超限');
 return validateProject(JSON.parse(raw));
}
export function importAsNew(raw,newId){const p=parseProject(raw);return validateProject({...p,id:newId,revision:0})}
export function changeProject(current,expected,command){
 const p=validateProject(current);need(p.revision===expected,'项目版本已变化，请刷新后重试');
 need(command&&typeof command==='object','缺少操作');
 switch(command.type){
  case 'rename': need(obj(command,['type','title']),'操作无效');p.title=command.title;break;
  case 'add-file': {
   need(obj(command,['type','file']),'操作无效');
   const f=command.file;need(obj(f,['sha256','name','bytes'])&&digest(f.sha256)&&filename(f.name)&&int(f.bytes,0,MAX_FILE_BYTES),'资料引用无效');
   const old=p.files.find(x=>x.sha256===f.sha256);
   if(old){need(old.bytes===f.bytes,'同摘要的字节数冲突');return p}
   p.files.push(f);break;
  }
  case 'remove-file': need(obj(command,['type','sha256'])&&p.files.some(f=>f.sha256===command.sha256),'资料不存在');need(!p.tasks.some(t=>t.inputs.includes(command.sha256)),'资料仍被任务引用');p.files=p.files.filter(f=>f.sha256!==command.sha256);break;
  case 'add-task': need(obj(command,['type','task']),'操作无效');p.tasks.push(command.task);break;
  case 'remove-task': need(obj(command,['type','id'])&&p.tasks.some(t=>t.id===command.id),'任务不存在');need(!p.tasks.some(t=>t.dependsOn.includes(command.id)),'任务仍被后续计划引用');p.tasks=p.tasks.filter(t=>t.id!==command.id);break;
  default: throw Error('未登记操作');
 }
 p.revision++;return validateProject(p);
}
export async function fileReference(file){
 need(file&&filename(file.name)&&int(file.size,0,MAX_FILE_BYTES)&&typeof file.arrayBuffer==='function','请选择不超过25 MiB的资料');
 const bytes=await file.arrayBuffer();need(bytes.byteLength===file.size,'读取长度不一致');
 const hash=await crypto.subtle.digest('SHA-256',bytes);
 return {sha256:Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join(''),name:file.name,bytes:file.size};
}
export function taskRoute(task){need(task&&Object.hasOwn(MODULES,task.module),'未登记模块');return MODULES[task.module].href}
