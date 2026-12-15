import {PROFILE_KEY,readModelProfile,saveModelProfile,clearModelProfile,validateModelProfile} from './ruoshui-model-profile.mjs';
const $=id=>document.getElementById(id);
export function initPersonalModelProfile(){
 const tell=t=>{$('modelProfileStatus').textContent=t};
 const fields=['modelProtocol','modelEndpoint','modelId'];
 const reset=()=>{$('modelProtocol').value='openai';$('modelEndpoint').value='';$('modelId').value=''};
 const read=()=>({protocol:$('modelProtocol').value,endpoint:$('modelEndpoint').value.trim(),model:$('modelId').value.trim()});
 const run=fn=>()=>{try{fn()}catch{tell('操作未完成：请核对协议、HTTPS 接口地址、模型 ID 与本机存储权限。')}};
 $('modelProfileLoad').onclick=run(()=>{
  const p=readModelProfile(localStorage);if(!p){reset();tell('尚无共享配置。');return}
  $('modelProtocol').value=p.protocol;$('modelEndpoint').value=p.endpoint;$('modelId').value=p.model;
  tell('已载入共享非密钥配置；连接和模型能力未验证。');
 });
 $('modelProfileSave').onclick=run(()=>{
  const p=validateModelProfile(read());
  if(!confirm('保存共享非密钥配置？请确认接口地址、主机名和模型 ID 均不含密钥或私密令牌。'))return;
  saveModelProfile(localStorage,p);tell('已保存共享配置；不代表连接或模型能力已验证。');
 });
 $('modelProfileClear').onclick=run(()=>{
  if(!confirm('删除本浏览器共享模型配置？其他页面已载入的值和当前任务不受影响。'))return;
  clearModelProfile(localStorage);reset();tell('已删除共享配置。');
 });
 for(const id of fields)$(id).addEventListener('input',()=>tell('未保存的修改；没有发送模型请求。'));
 window.addEventListener('storage',e=>{if(e.key===PROFILE_KEY||e.key===null){reset();tell('其他标签页已修改共享配置；请重新明确载入。')}});
}
