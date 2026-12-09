// 仅明确保存/载入同源非密钥配置，不自动发送、不共享会话、能力探测或 API Key。
import {aiEndpoint} from './latex-ai-project.js';
export const PROFILE_KEY='rhmath-model-profile-v1';
const need=(v,m)=>{if(!v)throw Error(m)};
const fields=['protocol','endpoint','model'];
export function validateModelProfile(p){
 need(p&&typeof p==='object'&&!Array.isArray(p)&&Object.keys(p).length===3&&fields.every(k=>Object.hasOwn(p,k)),'共享配置只接受接口协议、地址和模型 ID');
 need(fields.every(k=>typeof p[k]==='string'&&p[k]===p[k].trim()),'共享配置字段无效');
 need(['openai','responses','anthropic','gemini'].includes(p.protocol)&&p.endpoint.length<=500&&p.model.length>=1&&p.model.length<=190&&!/[\x00-\x20\x7f]/.test(p.model),'模型配置无效');
 // URL 内不得携带认证信息、查询参数、片段；共享路径限定为常规 API 路径，避免保存带令牌的自定义路由。
 const u=new URL(p.endpoint);aiEndpoint(p.endpoint,p.protocol,p.model);
 const safePaths={openai:['/chat/completions','/v1/chat/completions','/api/v1/chat/completions','/openai/v1/chat/completions','/compatible-mode/v1/chat/completions'],responses:['/responses','/v1/responses','/api/v3/responses'],anthropic:['/messages','/v1/messages'],gemini:['/v1beta/models/','/v1/models/']};
 need(safePaths[p.protocol].includes(u.pathname)&&!u.search&&!u.hash&&!u.username&&!u.password,'该自定义路径不适合共享保存，请在当前模块手动输入');
 return {protocol:p.protocol,endpoint:u.href,model:p.model};
}
export function saveModelProfile(storage,p){
 const value=validateModelProfile(p);storage.setItem(PROFILE_KEY,JSON.stringify(value));return value;
}
export function readModelProfile(storage){
 const raw=storage.getItem(PROFILE_KEY);if(raw===null)return null;
 need(typeof raw==='string'&&raw.length<=2048,'本机共享配置超限');
 return validateModelProfile(JSON.parse(raw));
}
export function clearModelProfile(storage){storage.removeItem(PROFILE_KEY)}
export const PROFILE_EXPORT_LIMIT=4096;
export function serializeModelProfile(p){
 return JSON.stringify({schema:'rhmath-model-profile-export/1',profile:validateModelProfile(p)},null,2);
}
export function parseModelProfileExport(raw){
 need(typeof raw==='string'&&raw.length<=PROFILE_EXPORT_LIMIT,'共享配置文件超限');
 const data=JSON.parse(raw);
 need(data&&typeof data==='object'&&!Array.isArray(data)&&Object.keys(data).length===2&&Object.hasOwn(data,'schema')&&Object.hasOwn(data,'profile')&&data.schema==='rhmath-model-profile-export/1','共享配置文件结构无效');
 return validateModelProfile(data.profile);
}
function downloadProfile(raw){
 const url=URL.createObjectURL(new Blob([raw],{type:'application/json'}));
 try{const a=document.createElement('a');a.href=url;a.download='rhmath-model-profile.json';a.click()}
 finally{setTimeout(()=>URL.revokeObjectURL(url),3000)}
}
// UI 只显式读取三个公开字段；清除密钥与能力回执由各工作台既有重置逻辑负责。
export function mountModelProfile({save,load,clear,status,read,apply,exportButton,importInput,importButton,download=downloadProfile,canChange=()=>true,readRevision=()=>0,storage=()=>localStorage,approve=message=>confirm(message)}){
 let generation=0;
 const tell=message=>{status.textContent=message};
 // A later explicit profile action supersedes an outstanding asynchronous import.
 const run=fn=>()=>{try{if(!canChange())throw Error('请先结束当前任务');generation++;fn()}catch(e){tell('未完成：'+(e?.message||String(e)))}};
 save.onclick=run(()=>{
  const p=validateModelProfile(read());
  if(!approve('保存以下本机非密钥配置？\n'+p.endpoint+'\n'+p.model+'\n请确认地址和模型 ID 不包含任何密钥或私密令牌。'))return;
  saveModelProfile(storage(),p);tell('已保存非密钥配置；不代表连接或能力已验证。');
 });
 load.onclick=run(()=>{
  const p=readModelProfile(storage());if(!p)throw Error('尚无本机共享配置');
  if(!approve('载入 '+p.endpoint+' / '+p.model+'？将清空本页主模型密钥和旧能力确认，不发送请求。'))return;
  apply(p);tell('已载入；请重新填写密钥并核对模型能力。');
 });
 clear.onclick=run(()=>{clearModelProfile(storage());tell('已删除共享配置；当前页面输入不变。')});
 if(exportButton)exportButton.onclick=run(()=>{
  const p=validateModelProfile(read());
  if(!approve('导出当前接口和模型 ID？\n'+p.endpoint+'\n'+p.model+'\n请确认字段不含密钥或私密令牌。'))return;
  download(serializeModelProfile(p));tell('已请求导出非密钥配置；不包含连接或能力验证。');
 });
 if(importInput&&importButton){
  importInput.addEventListener('change',()=>generation++);
  importButton.onclick=async()=>{
   const token=++generation;
   try{
    if(!canChange())throw Error('请先结束当前任务');
    const f=importInput.files?.[0];need(f&&Number.isSafeInteger(f.size)&&f.size>0&&f.size<=PROFILE_EXPORT_LIMIT,'请选择4 KiB以内的配置JSON');
    const before=JSON.stringify(read()),revision=readRevision();
    const bytes=new Uint8Array(await f.arrayBuffer());
    if(token!==generation)return;
    need(bytes.length===f.size,'配置文件读取长度不一致');
    const p=parseModelProfileExport(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
    need(canChange()&&readRevision()===revision&&JSON.stringify(read())===before&&importInput.files?.[0]===f,'配置或任务状态已变化，请重新选择');
    if(!approve('载入文件中的 '+p.endpoint+' / '+p.model+'？将清空当前主模型密钥和旧能力确认，不保存共享配置、不发送请求。'))return;
    apply(p);tell('已载入文件配置；请重新填写密钥并核对模型能力。');
   }catch(e){if(token===generation)tell('未完成：'+(e?.message||String(e)))}
   finally{if(token===generation)importInput.value=''}
  };
 }
}

// Bind configuration edits to the same fail-closed invalidation path in each workbench.
// Provider preset and programmatic profile loads also invoke the callback explicitly.
export function bindModelEdits(fields,invalidate){
 for(const field of fields)field.addEventListener('input',invalidate);
}
