// Browser-side manifest planning only; never executes code or transmits data.
const plain=v=>v!==null&&typeof v==="object"&&!Array.isArray(v);
const keys=(v,k)=>plain(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const need=(ok,msg)=>{if(!ok)throw Error(msg)};
const bytes=v=>new TextEncoder().encode(JSON.stringify(v)).length;
const forbidden=new Set(["__proto__","constructor","prototype"]);
function validateValue(v,depth=0){
 need(depth<=8,"参数嵌套过深");
 if(typeof v==="number"&&Number.isFinite(v)&&Math.abs(v)<=1e30)return;
 if(typeof v==="string"&&v.length<=100000)return;
 if(Array.isArray(v)&&v.length<=8192){for(const item of v)validateValue(item,depth+1);return}
 throw Error("参数必须为有界实数、字符串或数组");
}
export function validateScientificProject(project,presets){
 need(keys(project,["schema","jobs"])&&["rhmath-scientific-project/1","rhmath-scientific-project/2"].includes(project.schema)&&Array.isArray(project.jobs)&&project.jobs.length>=1&&project.jobs.length<=8,"科研项目须包含1–8项任务");
 const map=new Map(presets.map(x=>[x.job.operation,x.job]));
 let hasRefs=false;
 for(const [i,job] of project.jobs.entries()){
  need(keys(job,["schema","engine","operation","parameters"])&&job.schema==="rhmath-external-job/1"&&plain(job.parameters),"任务结构无效");
  const spec=map.get(job.operation);
  need(spec&&job.engine===spec.engine&&keys(job.parameters,Object.keys(spec.parameters)),"未登记算法或参数字段不匹配");
  for(const v of Object.values(job.parameters)){
   if(!plain(v)){validateValue(v);continue}
   need(project.schema.endsWith("/2")&&keys(v,["$ref"])&&keys(v.$ref,["step","path"]),"仅允许显式前序结果引用");
   const {step,path}=v.$ref;
   need(Number.isSafeInteger(step)&&step>=1&&step<=i&&Array.isArray(path)&&path.length>=1&&path.length<=12&&path.every(k=>Number.isSafeInteger(k)&&k>=0||typeof k==="string"&&k.length>=1&&k.length<=100&&!forbidden.has(k)),"前序引用无效");
   hasRefs=true;
  }
 }
 need(bytes(project)<=1100000,"项目超过1.1 MB输入预算");
 return {project:JSON.parse(JSON.stringify(project)),plannedSteps:project.jobs.length,hasRefs,engines:[...new Set(project.jobs.map(j=>j.engine))]};
}
export function importScientificProject(raw,presets){
 need(typeof raw==="string"&&raw.length<=1100000&&new TextEncoder().encode(raw).length<=1100000,"项目文件超过1.1 MB");
 const value=JSON.parse(raw);
 if(value?.schema==="rhmath-external-job/1")return validateScientificProject({schema:"rhmath-scientific-project/1",jobs:[value]},presets).project;
 return validateScientificProject(value,presets).project;
}
export function appendScientificJob(project,job,presets){
 const jobs=project===null?[]:validateScientificProject(project,presets).project.jobs;
 const next=[...jobs,job],hasRefs=next.some(j=>plain(j?.parameters)&&Object.values(j.parameters).some(plain));
 return validateScientificProject({schema:hasRefs?"rhmath-scientific-project/2":"rhmath-scientific-project/1",jobs:next},presets).project;
}
