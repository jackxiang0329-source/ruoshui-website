import {readModelProfile} from './latex-ai-shared-profile.js';
import {aiEndpoint,requestAiProject} from './latex-ai-project.js';
import {gameMessages,revisionMessages,repairMessages,validateGameReply,capGameRequest,createGameHistory,attachGameImages,attachGameVideo,GAME_IMAGE_COUNT,GAME_IMAGE_SOURCE_LIMIT,GAME_VIDEO_LIMIT} from '../public/gameanything-ai-core.mjs';
import {mountGameProjects} from './gameanything-ai-projects.js';
import {prepareGameVideo} from './gameanything-ai-video.js';
import {prepareGameImages} from './gameanything-ai-images.js';
import {mountQuiz,standaloneQuiz} from '../public/gameanything-quiz.mjs';
import {mountStory,standaloneStory} from '../public/gameanything-story.mjs';
import {mountPhysics,standalonePhysics} from '../public/gameanything-physics-view.mjs';
import {mountVoxel,standaloneVoxel} from '../public/gameanything-voxel-view.mjs';
import {previewMaze,exportMaze} from '../public/gameanything-maze-view.mjs';
const $=id=>document.getElementById(id),status=$('gaAiStatus'),preview=$('gaAiPreview'),output=$('gaAiOutput'),draft=$('gaAiDraft');
const fields=['gaAiProtocol','gaAiEndpoint','gaAiModel','gaAiKey','gaAiKind','gaAiPrompt','gaAiConsent','gaAiDraft','gaAiImages','gaAiVideo','gaAiVisionConsent'].map($);
const history=createGameHistory();let active=null,projectUi=null,disposePreview=null;
function releasePreview(){const dispose=disposePreview;disposePreview=null;dispose?.()}
function resetConsent(){ $('gaAiConsent').checked=false;$('gaAiVisionConsent').checked=false }
function buttons(){const current=history.current(),has=!!current;$('gaAiMazeView').disabled=!!active||current?.kind!=='grid';$('gaAiVoxelView').disabled=!!active||current?.kind!=='voxel';$('gaAiJson').disabled=$('gaAiHtml').disabled=!!active||!has;$('gaAiUndo').disabled=!!active||!history.canUndo();$('gaAiRevise').disabled=!!active||!has;$('gaAiRepair').disabled=!!active||!draft.value.trim();$('gaAiLocal').disabled=!!active||!draft.value.trim();projectUi?.update()}
function busy(value){fields.forEach(el=>el.disabled=value);$('gaAiLoad').disabled=$('gaAiRun').disabled=value;$('gaAiCancel').disabled=!value;buttons()}
function render(artifact){
 releasePreview();preview.replaceChildren();output.value=JSON.stringify(artifact.game,null,2);
 try{
  if(artifact.kind==='grid')previewMaze(preview,artifact.game,$('gaAiMazeView').value);
  else if(artifact.kind==='voxel')disposePreview=$('gaAiVoxelView').value==='physics'?mountPhysics(preview,artifact.game):mountVoxel(preview,artifact.game,$('gaAiVoxelView').value);
  else ({quiz:mountQuiz,story:mountStory}[artifact.kind])(preview,artifact.game);
 }catch(e){
  releasePreview();preview.replaceChildren();const note=document.createElement('p');note.setAttribute('role','alert');note.textContent='游戏数据已通过校验，但本机预览失败。仍可下载 JSON 或离线 HTML，或切换渲染方式后重试。';preview.append(note);
 }
 buttons()
}
function accept(kind,raw){const a=history.commit(kind,raw);render(a);draft.value='';buttons();return a}
function save(text,name,type){const url=URL.createObjectURL(new Blob([text],{type})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
for(const el of fields.filter(el=>el!==$('gaAiConsent')&&el!==$('gaAiVisionConsent')))el.addEventListener('input',()=>{resetConsent();buttons()});
$('gaAiLoad').onclick=()=>{if(active)return;try{const p=readModelProfile(localStorage);if(!p)throw Error('尚无共享模型配置');if(!confirm('载入 '+p.endpoint+' / '+p.model+'？将清空本页密钥，不发送请求。'))return;$('gaAiProtocol').value=p.protocol;$('gaAiEndpoint').value=p.endpoint;$('gaAiModel').value=p.model;$('gaAiKey').value='';resetConsent();status.textContent='已载入非密钥配置，请重新输入密钥。'}catch{status.textContent='无法载入共享配置，请手动填写。'}};
async function run(mode){if(active)return;let timer,controller;try{
 if(!$('gaAiConsent').checked)throw Error('请先确认本次模型调用费用及数据发送');
 const prior=history.current(),kind=$('gaAiKind').value,protocol=$('gaAiProtocol').value,endpoint=$('gaAiEndpoint').value.trim(),model=$('gaAiModel').value.trim(),key=$('gaAiKey').value.trim(),prompt=$('gaAiPrompt').value;
 if(mode==='revise'&&(!prior||prior.kind!==kind))throw Error('请选择当前游戏的原类型后修改');
 const baseMessages=mode==='revise'?revisionMessages(kind,prior.game,prompt):mode==='repair'?repairMessages(kind,draft.value,prompt):gameMessages(kind,prompt);
 if(!key||!model||model.length>190||key.length>4096||endpoint.length>500)throw Error('模型配置无效');
 const files=Array.from($('gaAiImages').files||[]);
 if(files.length>GAME_IMAGE_COUNT||files.some(f=>!f.size||f.size>GAME_IMAGE_SOURCE_LIMIT||!['image/png','image/jpeg','image/webp'].includes(f.type)))throw Error('最多3张，每张2 MiB以内 PNG、JPEG 或静态 WebP');
 const videos=Array.from($('gaAiVideo').files||[]);
 if(videos.length>1||videos.some(f=>!f.size||f.size>GAME_VIDEO_LIMIT||!['video/mp4','video/webm'].includes(f.type)))throw Error('请选择20 MiB以内的MP4或WebM视频');
 if(videos.length&&files.length)throw Error('单次创作请选择图片或视频其中一种');
 if((files.length||videos.length)&&!$('gaAiVisionConsent').checked)throw Error('请确认所选模型支持视觉，并明确授权发送视觉素材');
 const dest=aiEndpoint(endpoint,protocol,model),scope=mode==='revise'?'当前完整游戏和修改要求':mode==='repair'?'待修复草稿和修复要求':'创作需求';
 if(!confirm('将'+scope+'发送给 '+new URL(dest).origin+' 的 '+model+' 模型。'+(files.length?'还将发送 '+files.length+' 张本地缩放并重编码的参考图。':videos.length?'还将发送三个本地提取的视频采样画面，不发送视频原件或音轨。':'不发送视觉素材。')+'请确认不含私人数据。仅调用一次，不自动重试。确认？'))return;
 controller=new AbortController();active=controller;busy(true);timer=setTimeout(()=>controller.abort(),120000);status.textContent='正在请求模型（最多一次）；原游戏保留……';
 const images=files.length?await prepareGameImages(files,controller.signal):[];controller.signal.throwIfAborted();
 const frames=videos.length?await prepareGameVideo(videos[0],controller.signal):[];controller.signal.throwIfAborted();
 const messages=frames.length?attachGameVideo(baseMessages,frames):attachGameImages(baseMessages,images);
 let reported='';
 const raw=await requestAiProject({endpoint,model,key,protocol,messages,signal:controller.signal,onMetadata:m=>{reported=m.model},fetcher:(url,options)=>fetch(url,{...options,body:JSON.stringify(capGameRequest(JSON.parse(options.body),protocol))})});
 controller.signal.throwIfAborted();
 try{validateGameReply(kind,raw)}catch(e){if(typeof raw==='string'&&raw.length<=16000)draft.value=raw;throw e}
 const artifact=accept(kind,raw);
 status.textContent=artifact.report+' 请求模型：'+model+'；服务端报告：'+(reported||'未提供')+'。';
 }catch(e){status.textContent=(controller?.signal.aborted?'已取消或超时；服务商可能已计费。':'未交付新游戏：'+(e?.message||'请求失败').slice(0,300))+' 原已验证版本保留。'}
 finally{clearTimeout(timer);active=null;busy(false);resetConsent()}
}
$('gaAiRun').onclick=()=>run('create');
$('gaAiRevise').onclick=()=>run('revise');
$('gaAiRepair').onclick=()=>run('repair');
$('gaAiLocal').onclick=()=>{if(active)return;try{const a=accept($('gaAiKind').value,draft.value);resetConsent();status.textContent='本地验证通过，无模型调用。'+a.report}catch(e){status.textContent='本地验证失败，原版本保留：'+e.message}};
$('gaAiUndo').onclick=()=>{if(active)return;try{const a=history.undo();$('gaAiKind').value=a.kind;render(a);resetConsent();status.textContent='已恢复上一个已验证版本。'+a.report}catch(e){status.textContent=e.message}};
$('gaAiCancel').onclick=()=>active?.abort();
$('gaAiJson').onclick=()=>{const a=history.current();if(a&&!active)save(JSON.stringify(a.game,null,2),'ruoshui-'+a.kind+'.json','application/json')};
$('gaAiMazeView').onchange=()=>{const a=history.current();if(!active&&a?.kind==='grid'){render(a);status.textContent='已切换本地试玩视角，未调用模型或修改游戏工程。'}};
$('gaAiVoxelView').onchange=()=>{const a=history.current();if(!active&&a?.kind==='voxel'){render(a);status.textContent='已切换空间渲染方式并重置试玩；没有调用模型或修改游戏工程。'}};
addEventListener('pagehide',()=>{releasePreview();active?.abort()});
addEventListener('pageshow',e=>{if(e.persisted){const a=history.current();if(a)render(a)}});
$('gaAiHtml').onclick=()=>{const a=history.current();if(!a||active)return;try{if(a.kind==='grid'){const out=exportMaze(a.game,$('gaAiMazeView').value);save(out.html,out.name,'text/html;charset=utf-8')}else if(a.kind==='voxel'){const mode=$('gaAiVoxelView').value;save(mode==='physics'?standalonePhysics(a.game):standaloneVoxel(a.game,mode),mode==='physics'?'ruoshui-physics.html':'ruoshui-voxel.html','text/html;charset=utf-8')}else save(({quiz:standaloneQuiz,story:standaloneStory}[a.kind])(a.game),'ruoshui-'+a.kind+'.html','text/html;charset=utf-8')}catch(e){status.textContent='导出失败：'+e.message}};
projectUi=mountGameProjects({getCurrent:()=>history.current(),canOperate:()=>!active,restore:(kind,game)=>{const a=accept(kind,JSON.stringify(game));$('gaAiKind').value=a.kind;resetConsent()},download:save});
busy(false);
