import {aiEndpoint,aiMessages,requestAiProject,AI_IMAGE_LIMIT,AI_MAX_IMAGES,attachmentVisionPolicy} from './latex-ai-project.js';
import {readAiAttachment,aiAttachmentKind} from './latex-ai-attachments.js';
import {transcribeVisionImages} from './latex-ai-vision.js';
import {config,KINDS,task,validate,review,tex} from './ai-exam-core.js';
import renderMath from 'katex/contrib/auto-render';
import {classifyLink,safeSourceName,fetchLearningSource,subtitleText,isAudioFile,transcribeAudio} from './ai-exam-sources.js';
import {resolveVision,probeModel} from './ai-exam-models.js';
import {TRACK_SUBJECTS,hybridPlan,requestBank,mergeHybrid,blindReviewTask,validateBlindReview} from './ai-exam-hybrid.js';
const $=id=>document.getElementById(id),status=s=>{$('status').textContent=s};
const presets={deepseek:['openai','https://api.deepseek.com/chat/completions','deepseek-chat'],openai:['responses','https://api.openai.com/v1/responses',''],anthropic:['anthropic','https://api.anthropic.com/v1/messages',''],gemini:['gemini','https://generativelanguage.googleapis.com/v1beta/models/',''],custom:['openai','','']};
let active=null,paper=null,receipt='',renderFailed=false,capability=null;
function el(tag,text){const x=document.createElement(tag);if(text!==undefined)x.textContent=String(text);return x}
function label(t,input){const l=el('label',t);l.append(input);return l}
function opts(node,values){node.replaceChildren(...values.map(([v,t])=>{const o=el('option',t);o.value=v;return o}))}
function groups(){return [...$('groups').children].map(g=>({kind:g.querySelector('.kind').value,count:Number(g.querySelector('.count').value),points:Number(g.querySelector('.points').value),bankCount:Number(g.querySelector('.bank-count').value)}))}
function sum(){const g=groups();$('total').textContent='合计 '+g.reduce((a,x)=>a+x.count,0)+' 题 / '+g.reduce((a,x)=>a+x.count*x.points,0)+' 分'}
function add(){if($('groups').children.length>=8)return;const g=el('div');g.className='group';const kind=el('select');kind.className='kind';opts(kind,Object.entries(KINDS));kind.value='solution';const count=el('input'),points=el('input'),bankCount=el('input');
 for(const [x,cls,v,max] of [[count,'count',3,20],[points,'points',10,100],[bankCount,'bank-count',0,20]]){x.type='number';x.className=cls;x.min=cls==='bank-count'?'0':'1';x.max=String(max);x.value=String(v);x.required=true;x.oninput=sum}
 const del=el('button','删除');del.type='button';del.onclick=()=>{if($('groups').children.length>1){g.remove();sum()}};g.append(label('题型',kind),label('题量',count),label('每题分值',points),label('其中正式题量（可为0）',bankCount),del);$('groups').append(g);sum()}
function preset(){const [protocol,endpoint,model]=presets[$('provider').value];$('protocol').value=protocol;$('endpoint').value=endpoint;$('model').value=model;$('vision').checked=false;$('key').value='';$('consent').checked=false}
function modelConfig(prefix=''){const c={protocol:$(prefix+'protocol').value,endpoint:$(prefix+'endpoint').value.trim(),key:$(prefix+'key').value.trim(),model:$(prefix+'model').value.trim()};if(!c.key||!c.model)throw Error('请填写模型ID和密钥');aiEndpoint(c.endpoint,c.protocol,c.model);return c}
function bankSubjects(){opts($('bank-subject'),TRACK_SUBJECTS[$('bank-track').value].map(x=>[x,x]));}
$('bank-track').onchange=bankSubjects;bankSubjects();
$('review-separate').onchange=()=>{$('review-fields').hidden=!$('review-separate').checked;$('consent').checked=false};
function getConfig(){return config({subject:$('subject').value,language:$('language').value,instruction:$('instruction').value,duration:Number($('duration').value),low:Number($('low').value),high:Number($('high').value),mode:$('mode').value,groups:groups()})}
function sourceLink(){const raw=$('link').value.trim();return raw?safeSourceName(raw):''}
async function materials(signal,route){
 const sources=[],images=[],files=[...$('files').files,...$('camera').files],link=sourceLink(),notes=$('notes').value.trim(),vision=route!=='text';
 if(files.length+(notes?1:0)+($('fetch-link').checked&&link?1:0)>12)throw Error('最多12份资料');
 if(link&&!$('fetch-link').checked&&!notes&&!files.some(f=>/\.(srt|vtt|txt|md)$/i.test(f.name)))throw Error('链接本身不是可读资料，请粘贴字幕/正文或上传字幕文件');
 const append=(name,text)=>{const id='S'+(sources.length+1);sources.push({id,name:name.slice(0,260),text});return id};
 if(notes)append(link?'链接资料 '+link:'用户笔记',notes);
 if(link&&$('fetch-link').checked){status('正在读取公开网页或字幕（浏览器直连）');const item=await fetchLearningSource($('link').value.trim(),{signal});append(item.name,item.text)}
 for(const file of files){signal.throwIfAborted();status('本地提取：'+file.name);
  const name=file.name+(link&&/\.(srt|vtt|txt|md)$/i.test(file.name)?'（'+link+'）':'');
  if(/\.(srt|vtt)$/i.test(file.name)){if(file.size>120000||!file.size)throw Error('字幕为空或超过120KB');append(name,subtitleText(new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer())));continue}
  if(isAudioFile(file.name)){if(!$('audio-enabled').checked)throw Error('请先配置并授权音频转录服务');status('正在转录：'+file.name+'（额外付费请求）');const text=await transcribeAudio(file,{endpoint:$('audio-endpoint').value.trim(),key:$('audio-key').value,model:$('audio-model').value,signal});append(name+'（模型转录，待核对）',text);continue}
  const kind=aiAttachmentKind(file.name),policy=attachmentVisionPolicy(kind,kind==='pdf'&&$('visual-pdf').checked?'visual':'auto',vision?'yes':'no');
  const out=await readAiAttachment(file,{vision:policy==='visual',autoVision:policy==='auto',remainingImages:AI_MAX_IMAGES-images.length,signal});
  const id=append(name,out.text);for(const img of out.images)images.push({...img,label:(id+' '+img.label).slice(0,260),sourceId:id});
  if(images.reduce((n,x)=>n+x.url.length,0)>AI_IMAGE_LIMIT)throw Error('图像超过6MiB，请分批');
 }return {sources,images};
}
function messages(t,images){const m=aiMessages(t.prompt,t.materials||[],[],images,'chat');m[0]={role:'system',content:t.system};const text=typeof m[1].content==='string'?m[1].content:m[1].content.filter(x=>x.type==='text').map(x=>x.text).join('\n');if(new TextEncoder().encode(m[0].content+text).length>120000)throw Error('请求文本超过120KB，请拆分资料');return m}
function busy(on){for(const node of $('form').querySelectorAll('input,textarea,select,button'))node.disabled=on;$('cancel').disabled=!on;for(const n of $('result').querySelectorAll('button,input'))n.disabled=on}
function render(){if(!paper)return;renderFailed=false;const root=$('paper'),report=$('report');root.replaceChildren(el('h2',paper.title),el('p','AI 模拟卷 · 待人工复核 · '+paper.statistics.total+'分 / '+paper.config.duration+'分钟'));
 for(const q of paper.questions){const d=el('div');d.className='question';d.append(el('strong',q.number+'. '+KINDS[q.kind]+'（'+q.points+'分）'+(q.provenance?.origin==='certified_bank'?' · 正式题库':' · AI待审')),el('p',q.stem));q.options.forEach((x,i)=>d.append(el('p',String.fromCharCode(65+i)+'. '+x)));
  if($('answers').checked){const a=el('div');a.className='answer';a.append(el('p','答案：'+q.answer),el('p','解析：'+q.explanation),el('p','考点：'+q.topic+' · 资料编号：'+(q.sources.join('、')||'无')));q.rubric.forEach(x=>a.append(el('p','评分（'+x.points+'分）：'+x.criterion)));d.append(a)}root.append(d)}
 report.replaceChildren(el('h2','知识总结与命题分析'),el('p',paper.summary.overview),el('h3','重点知识'));paper.summary.keyPoints.forEach(x=>report.append(el('p',x)));
 for(const [title,map] of [['考点',paper.statistics.byTopic],['难度',paper.statistics.byDifficulty],['题型',paper.statistics.byKind]]){report.append(el('h3',title+'分布'));for(const [k,v] of Object.entries(map))report.append(el('p',(title==='题型'?KINDS[k]:k)+'：'+v.count+'题 / '+v.points+'分'))}
 report.append(el('h3','资料来源（引用语义待核验）'));paper.sourceNames.forEach(x=>report.append(el('p',x.id+' '+x.name)));report.append(el('h3','限制与复核'));paper.summary.limitations.forEach(x=>report.append(el('p',x)));report.append(el('p',receipt));if(paper.review)paper.review.forEach(x=>report.append(el('p','第'+x.number+'题 · '+x.status+'：'+x.note)));
 for(const node of [root,report])renderMath(node,{delimiters:[{left:'$$',right:'$$',display:true},{left:'\\[',right:'\\]',display:true},{left:'\\(',right:'\\)',display:false},{left:'$',right:'$',display:false}],trust:false,throwOnError:true,strict:'warn',maxExpand:100,maxSize:20,errorCallback:()=>{renderFailed=true}});
}
function download(text,filename,type){const url=URL.createObjectURL(new Blob([text],{type})),a=el('a');a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),3000)}
$('provider').onchange=preset;$('show-key').onchange=()=>{$('key').type=$('show-key').checked?'text':'password'};$('helper').onchange=()=>{$('helper-fields').hidden=!$('helper').checked;$('consent').checked=false};$('add').onclick=add;$('answers').onchange=render;
$('cancel').onclick=()=>active?.abort();
$('audio-enabled').onchange=()=>{$('audio-fields').hidden=!$('audio-enabled').checked;$('consent').checked=false};
$('link').oninput=()=>{try{$('link-kind').textContent=$('link').value?classifyLink($('link').value).label:''}catch{$('link-kind').textContent='网址无效'}};
$('probe').onclick=async()=>{if(active)return;const controller=new AbortController(),signal=controller.signal;active=controller;let timer;try{if(!$('probe-consent').checked)throw Error('请确认最多两次测试费用（不发送学习资料）');const main=modelConfig(),nonce='RH'+crypto.randomUUID().replaceAll('-','').slice(0,12),code=crypto.randomUUID().replaceAll('-','').slice(0,6).toUpperCase();const canvas=document.createElement('canvas');canvas.width=320;canvas.height=110;const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,320,110);ctx.fillStyle='#111';ctx.font='bold 45px monospace';ctx.fillText(code,25,70);busy(true);timer=setTimeout(()=>controller.abort(),90000);capability=null;capability=await probeModel(main,{request:requestAiProject,signal,image:$('probe-vision').checked?canvas.toDataURL('image/png'):null,expected:code,nonce});$('capability').textContent='文本通过；视觉 '+(capability.vision==='yes'?'本次实测通过':'未确认')+'；服务商模型 '+(capability.reportedModel||'未报告');status('能力探测完成，仅证明本次响应。')}catch(e){capability=null;$('capability').textContent='未确认';status(signal.aborted?'测试取消或超时':String(e.message||'测试失败').slice(0,300))}finally{clearTimeout(timer);active=null;busy(false);$('probe-consent').checked=false}};
for(const id of ['provider','protocol','endpoint','model','key'])$(id).addEventListener('input',()=>{capability=null;$('capability').textContent='配置已变化，未实测';$('consent').checked=false});
$('clear').onclick=()=>{for(const id of ['key','v-key','audio-key','r-key','notes','link','files','camera'])$(id).value='';$('consent').checked=false;paper=null;receipt='';capability=null;$('capability').textContent='未实测';$('paper').replaceChildren();$('report').replaceChildren();$('result').hidden=true;status('已清空本页资料、密钥和结果')};
$('form').onsubmit=async event=>{event.preventDefault();if(active)return;paper=null;receipt='';$('result').hidden=true;const controller=new AbortController(),signal=controller.signal;active=controller;let timer;
 try{if(!$('consent').checked)throw Error('请先确认资料发送与费用');const c=getConfig(),main=modelConfig(),useHelper=$('helper').checked,helper=useHelper?modelConfig('v-'):null,wantReview=$('review').checked,reviewer=wantReview&&$('review-separate').checked?modelConfig('r-'):main;busy(true);timer=setTimeout(()=>controller.abort(),240000);
 const plan=hybridPlan(c,groups(),$('bank-track').value,$('bank-subject').value,'M'+crypto.randomUUID().replaceAll('-',''),$('bank-topics').value.split(/[,，、\n]/).map(x=>x.trim()).filter(Boolean));let bank=null;if(plan){status('先检查正式题库与认证库存；尚未调用命题模型');bank=await requestBank(plan,{signal})}
 const routing=resolveVision({main,probe:capability,manual:$('vision').checked,helper});const {sources,images}=await materials(signal,routing.route);let sendImages=images,visualNote='视觉路由：'+routing.evidence;
 if(images.length&&routing.route==='helper'&&helper){status('独立视觉模型转录中（额外一次请求）');const trans=await transcribeVisionImages({config:helper,images,signal});for(const page of trans.pages){const s=sources.find(x=>x.id===images[page.id-1].sourceId);s.text+='\n视觉转录（'+page.status+'）：'+page.text+'\n局限：'+page.note}sendImages=[];visualNote=trans.scope;if(trans.needsReview)visualNote+=' 部分图像不可完整识别。'}
 const t=task(plan?plan.ai:c,sources);status('模型命题与总结中；不自动重试……');let model='';const raw=await requestAiProject({...main,messages:messages(t,sendImages),signal,onMetadata:m=>{model=m.model}});
 signal.throwIfAborted();paper=validate(raw,plan?plan.ai:c,sources);if(plan)paper=mergeHybrid(plan,bank,paper,sources);receipt='生成模型：'+(model||'服务商未返回；请求 '+main.model)+(visualNote?'；'+visualNote:'')+'。结构检查通过，不证明答案正确。';$('answers').checked=false;$('result').hidden=false;render();
 if(wantReview){try{status('独立盲解复核中（不发送参考答案、正式题库题目或上传资料）……');const t=blindReviewTask(paper.questions);let reported='';const raw=await requestAiProject({...reviewer,messages:messages(t,[]),signal,onMetadata:m=>{reported=m.model}});signal.throwIfAborted();paper.review=validateBlindReview(raw,t.selected);receipt+=' 盲解复核模型：'+(reported||reviewer.model)+'；'+($('review-separate').checked?'另行配置服务':'同模型另一次请求')+'，客观题仅比较字符串，主观题待人工复核。';render()}catch{receipt+=' 复核未完成，初稿仍待审。';render()}}
 status((signal.aborted?'复核已停止；':'已生成 '+paper.questions.length+' 题及总结；')+'待人工复核。'+(renderFailed?' 部分公式排版失败。':''));
 }catch(e){status(signal.aborted?'已取消或超时；服务商可能已计费。':String(e.message||'请求失败').slice(0,500))}finally{clearTimeout(timer);active=null;busy(false);$('consent').checked=false}
};
for(const [id,answers] of [['exam-tex',false],['answer-tex',true]])$(id).onclick=()=>{try{download(tex(paper,answers),answers?'answers.tex':'exam.tex','application/x-tex');status('已导出 TeX 初稿；需隔离编译和人工复核。')}catch(e){status(e.message)}};
$('print').onclick=()=>{if(renderFailed)return status('存在公式渲染错误，请修订后打印');window.print()};
$('json').onclick=()=>download(JSON.stringify({...paper,receipt},null,2),'exam-draft.json','application/json');
$('summary-file').onclick=()=>download(JSON.stringify({status:paper.status,summary:paper.summary,statistics:paper.statistics,sourceNames:paper.sourceNames,review:paper.review,receipt},null,2),'exam-summary.json','application/json');
preset();add();
