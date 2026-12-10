import {readModelProfile} from './latex-ai-shared-profile.js';
import {aiEndpoint,requestAiProject} from './latex-ai-project.js';
import {gameMessages,validateGameReply,capGameRequest} from '../public/gameanything-ai-core.mjs';
import {mountQuiz,standaloneQuiz} from '../public/gameanything-quiz.mjs';
import {mountStory,standaloneStory} from '../public/gameanything-story.mjs';
import {mountGrid,standaloneGrid} from '../public/gameanything-grid.mjs';
const $=id=>document.getElementById(id),status=$('gaAiStatus'),preview=$('gaAiPreview'),output=$('gaAiOutput');
const fields=['gaAiProtocol','gaAiEndpoint','gaAiModel','gaAiKey','gaAiKind','gaAiPrompt','gaAiConsent'].map($);
let active=null,artifact=null;
function clearResult(){artifact=null;output.value='';preview.replaceChildren();$('gaAiJson').disabled=$('gaAiHtml').disabled=true}
function resetConsent(){ $('gaAiConsent').checked=false;clearResult() }
function busy(value){fields.forEach(el=>el.disabled=value);$('gaAiLoad').disabled=$('gaAiRun').disabled=value;$('gaAiCancel').disabled=!value}
function save(text,name,type){const url=URL.createObjectURL(new Blob([text],{type})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
for(const el of fields.slice(0,-1))el.addEventListener('input',resetConsent);
$('gaAiLoad').onclick=()=>{if(active)return;try{const p=readModelProfile(localStorage);if(!p)throw Error('尚无共享模型配置');if(!confirm('载入 '+p.endpoint+' / '+p.model+'？将清空本页密钥，不发送请求。'))return;$('gaAiProtocol').value=p.protocol;$('gaAiEndpoint').value=p.endpoint;$('gaAiModel').value=p.model;$('gaAiKey').value='';resetConsent();status.textContent='已载入非密钥配置，请重新输入密钥。'}catch{status.textContent='无法载入共享配置，请手动填写。'}};
$('gaAiRun').onclick=async()=>{if(active)return;clearResult();let timer,controller;try{
 if(!$('gaAiConsent').checked)throw Error('请先确认本次模型调用费用及数据发送');
 const kind=$('gaAiKind').value,protocol=$('gaAiProtocol').value,endpoint=$('gaAiEndpoint').value.trim(),model=$('gaAiModel').value.trim(),key=$('gaAiKey').value.trim(),messages=gameMessages(kind,$('gaAiPrompt').value);
 if(!key||!model||model.length>190||key.length>4096||endpoint.length>500)throw Error('模型配置无效');
 const dest=aiEndpoint(endpoint,protocol,model);
 if(!confirm('将创作需求发送给 '+new URL(dest).origin+' 的 '+model+' 模型。仅调用一次，不自动重试。确认？'))return;
 controller=new AbortController();active=controller;busy(true);timer=setTimeout(()=>controller.abort(),120000);status.textContent='正在请求模型（最多一次）……';
 let reported='';
 const raw=await requestAiProject({endpoint,model,key,protocol,messages,signal:controller.signal,onMetadata:m=>{reported=m.model},fetcher:(url,options)=>fetch(url,{...options,body:JSON.stringify(capGameRequest(JSON.parse(options.body),protocol))})});
 controller.signal.throwIfAborted();const result=validateGameReply(kind,raw);artifact={kind,game:result.game};output.value=JSON.stringify(result.game,null,2);
 ({quiz:mountQuiz,story:mountStory,grid:mountGrid}[kind])(preview,result.game);
 $('gaAiJson').disabled=$('gaAiHtml').disabled=false;
 status.textContent=result.report+' 请求模型：'+model+'；服务端报告：'+(reported||'未提供')+'。';
 }catch(e){clearResult();status.textContent=controller?.signal.aborted?'已取消或超时；服务商可能已计费。':'未交付游戏：'+(e?.message||'请求失败').slice(0,300)}
 finally{clearTimeout(timer);active=null;busy(false);$('gaAiConsent').checked=false}
};
$('gaAiCancel').onclick=()=>active?.abort();
$('gaAiJson').onclick=()=>{if(artifact)save(JSON.stringify(artifact.game,null,2),'ruoshui-'+artifact.kind+'.json','application/json')};
$('gaAiHtml').onclick=()=>{if(artifact)save(({quiz:standaloneQuiz,story:standaloneStory,grid:standaloneGrid}[artifact.kind])(artifact.game),'ruoshui-'+artifact.kind+'.html','text/html;charset=utf-8')};
busy(false);
