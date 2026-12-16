import assert from 'node:assert/strict';
import {config,task,validate,review,texText,tex,KINDS} from '../cloudflare-rh/src/ai-exam-core.js';
const c={subject:'大学物理',language:'中文',instruction:'综合题',duration:90,low:3,high:5,mode:'grounded',groups:[{kind:'solution',count:2,points:10}]};
const s=[{id:'S1',name:'讲义',text:'牛顿第二定律'}],q={kind:'solution',points:10,difficulty:4,topic:'力学',stem:'求 $F=ma$',options:[],answer:'$F=ma$',explanation:'推导过程',rubric:[{points:10,criterion:'完整推导'}],sources:['S1']};
const raw={title:'练习卷',summary:{overview:'总结',keyPoints:['定律'],limitations:[]},questions:[q,{...q,stem:'求 $a=\\frac{F}{m}$'}]};
const check=v=>validate(JSON.stringify(v),c,s);const p=check(raw);
assert.equal(Object.keys(KINDS).length,8);assert.equal(config(c).total,20);assert.throws(()=>task(c,[]));assert.equal(p.statistics.byTopic['力学'].points,20);
for(const patch of [{kind:'essay'},{points:11},{difficulty:1},{sources:['S2']},{sources:[]},{rubric:[{points:9,criterion:'错误'}]},{explanation:''}])assert.throws(()=>check({...raw,questions:[{...q,...patch},raw.questions[1]]}));
assert.throws(()=>check({...raw,questions:[q,q]}));assert.throws(()=>review('{"items":[]}',2));
for(const input of ['$\\input{secret}$','$\\csname input\\endcsname$','$\\write18{bad}$','$\\frac{a}{b$','$x%a$','unclosed $x','$^^5cinput{secret}$'])assert.throws(()=>texText(input));
assert.equal(texText('求 $\\frac{1}{2}$'),'求 \\(\\frac{1}{2}\\)');assert.ok(texText('\\input{secret}').includes('\\textbackslash{}input'));assert.ok(!tex(p,false).includes('评分（'));assert.ok(tex(p,true).includes('评分（10分）'));
console.log('AI组卷结构、来源、评分、重复题及TeX安全回归通过');

import {classifyLink,publicUrl,subtitleText,decodeSubtitleBytes,readLocalSubtitle,fetchLearningSource,isAudioFile,transcribeAudio,captureExamAuthorization} from '../cloudflare-rh/src/ai-exam-sources.js';
import {resolveVision,probeModel} from '../cloudflare-rh/src/ai-exam-models.js';
assert.equal(classifyLink('https://youtu.be/abc').kind,'platform');assert.equal(classifyLink('https://www.bilibili.com/video/BV1').label,'哔哩哔哩视频');
assert.equal(classifyLink('https://example.com/a.vtt').kind,'subtitle');
for(const u of ['http://example.com','https://127.0.0.1/a','https://user:password@example.com','https://foo.internal','https://example.com:444/a'])assert.throws(()=>publicUrl(u));
const vtt='WEBVTT\n\n00:00:01.000 --> 00:00:03.000\n牛顿定律\n';assert.equal(subtitleText(vtt),'[00:00:01.000]\n牛顿定律');
// Strict timed cues, UTF-16 BOM imports, cancellation and remote decoding.
{
 const cases=[
  ['\uFEFF1\r\n00:00:00,100 --> 00:00:01,200\r\n第一行\r\n第二行\r\n\r\n2\r\n00:00:01,000 --> 00:00:02,000\r\n重叠字幕','[00:00:00,100]\n第一行\n第二行\n[00:00:01,000]\n重叠字幕'],
  ['WEBVTT sample\nKind: captions\n\nNOTE ignore\nx\n\nSTYLE\n::cue {}\n\nREGION\nid:r\n\ncue-1\n01:02.300 --> 01:03.400 align:start\n<b>中文</b> &amp; 数学','[01:02.300]\n中文 & 数学'],
  ['00:00:01.000 --> 00:00:02.000\n<i></i>\n\n00:00:03.000 --> 00:00:04.000\n有效','[00:00:03.000]\n有效'],
  ['1:00:01,000 --> 1:00:02,000\n长视频','[1:00:01,000]\n长视频']
 ];
 for(const [raw,want] of cases)assert.equal(subtitleText(raw),want);
 for(const raw of ['WEBVTT\n00:01.000 --> 00:02.000\nx','00:61.000 --> 01:02.000\nx','00:02.000 --> 00:01.000\nx','00:01.000 --> 00:01.000\nx','00:01.000 --> 00:02.000garbage\nx','00:01.000 --> 00:02.000\n<i></i>','00:01.000 --> 00:02.000\nx\n\nbroken','a\0b'])assert.throws(()=>subtitleText(raw));
 const raw='1\n00:00:01,000 --> 00:00:02,000\n中文😀',expected='[00:00:01,000]\n中文😀';
 const make16=be=>{const bytes=new Uint8Array(2+raw.length*2),view=new DataView(bytes.buffer);view.setUint16(0,0xfeff,!be);for(let i=0;i<raw.length;i++)view.setUint16(2+i*2,raw.charCodeAt(i),!be);return bytes};
 for(const bytes of [new TextEncoder().encode(raw),make16(false),make16(true)]){
  assert.equal(subtitleText(decodeSubtitleBytes(bytes)),expected);
  assert.equal(await readLocalSubtitle(new File([bytes],'lesson.srt')),expected);
 }
 const remote=await fetchLearningSource('https://example.com/lesson.srt',{fetcher:async()=>new Response(make16(false),{headers:{'content-type':'application/x-subrip'}})});
 assert.equal(remote.text,expected);
 for(const bytes of [new Uint8Array(),new Uint8Array([0xff]),new Uint8Array([0xff,0xfe,0x61]),new Uint8Array([0x61,0,0x62,0])])assert.throws(()=>decodeSubtitleBytes(bytes));
 await assert.rejects(readLocalSubtitle({name:'x.srt',size:3,async arrayBuffer(){return new Uint8Array([1]).buffer}}),/长度/);
 await assert.rejects(readLocalSubtitle({name:'x.txt',size:3,async arrayBuffer(){throw Error('不应读取')}}),/格式/);
 const cancelled=new AbortController();cancelled.abort();
 await assert.rejects(readLocalSubtitle({name:'x.srt',size:3,async arrayBuffer(){throw Error('不应读取')}},cancelled.signal),{name:'AbortError'});
 const during=new AbortController();
 await assert.rejects(readLocalSubtitle({name:'x.srt',size:3,async arrayBuffer(){during.abort();return new Uint8Array([1,2,3]).buffer}},during.signal),{name:'AbortError'});
 console.log('字幕编码、双语时间轴、错误结构与取消回归通过');
}
assert.throws(()=>subtitleText('not a subtitle'));assert.equal(isAudioFile('lecture.MP4'),true);
const model={endpoint:'https://example.com/v1/chat/completions',key:'fixture',model:'m',protocol:'openai'};
assert.equal(resolveVision({main:model,probe:{config:model,vision:'yes'},helper:{}}).route,'main');
assert.equal(resolveVision({main:{...model,key:'different'},probe:{config:model,vision:'yes'},helper:{}}).route,'helper');
assert.equal(resolveVision({main:model}).route,'text');
let fetched=0;const fake=async(url,options)=>{fetched++;assert.equal(options.credentials,'omit');assert.equal(options.redirect,'error');return new Response(vtt,{headers:{'content-type':'text/vtt'}})};
assert.equal((await fetchLearningSource('https://example.com/a.vtt',{fetcher:fake})).kind,'subtitle');await assert.rejects(fetchLearningSource('https://youtu.be/abc',{fetcher:fake}));assert.equal(fetched,1);
const webpage=await fetchLearningSource('https://example.com/page',{fetcher:async()=>new Response('<main>lesson</main>',{headers:{'content-type':'text/html'}}),extract:()=>({title:'lesson',text:'正文',tracks:[]})});assert.equal(webpage.text,'正文');
const result=await probeModel(model,{nonce:'ABC',image:'fixture',expected:'XYZ',request:async({messages})=>typeof messages[1].content==='string'?'ABC':'XYZ'});assert.equal(result.vision,'yes');
for(const cancelAt of [0,1,2]){const controller=new AbortController();let calls=0;if(!cancelAt)controller.abort();await assert.rejects(probeModel(model,{nonce:'ABC',image:'fixture',expected:'XYZ',signal:controller.signal,request:async()=>{calls++;if(calls===cancelAt)controller.abort();return calls===1?'ABC':'XYZ'}}),e=>e.name==='AbortError');assert.equal(calls,cancelAt)}
assert.equal(await transcribeAudio({name:'a.mp3',size:12},{endpoint:'https://example.com/v1/audio/transcriptions',key:'fixture',model:'m',makeForm:()=>({append(){}}),fetcher:async(u,o)=>{assert.equal(o.credentials,'omit');return new Response('{"text":"转录"}')}}),'转录');
for(const request of [
 options=>fetchLearningSource('https://example.com/a.vtt',options),
 options=>transcribeAudio({name:'a.mp3',size:12},{endpoint:'https://example.com/v1/audio/transcriptions',key:'fixture',model:'m',makeForm:()=>({append(){}}),...options})
]){
 for(const phase of ['before','headers','read']){
  const c=new AbortController();let calls=0,cancelled=0,released=0;
  if(phase==='before')c.abort();
  await assert.rejects(request({signal:c.signal,fetcher:async()=>{calls++;if(phase==='headers')c.abort();return {ok:true,headers:new Headers({'content-type':'text/vtt'}),body:{cancel:async()=>cancelled++,getReader:()=>({read:async()=>{c.abort();return {done:true}},cancel:async()=>cancelled++,releaseLock:()=>released++})}}}}),e=>e.name==='AbortError');
  assert.equal(calls,phase==='before'?0:1);assert.equal(cancelled,phase==='before'?0:1);assert.equal(released,phase==='read'?1:0);
 }
}
console.log('资料获取、字幕、音频模拟API、取消及模型路由回归通过');

import {hybridPlan,verifyBankResponse,mergeHybrid,blindReviewTask,validateBlindReview} from '../cloudflare-rh/src/ai-exam-hybrid.js';
const plan=hybridPlan(c,[{...c.groups[0],bankCount:1}],'physics','physics','test');
assert.equal(plan.ai.count,1);assert.equal(plan.bank.groups[0].count,1);
assert.throws(()=>hybridPlan(c,[{...c.groups[0],bankCount:2}],'physics','physics','test'));
const cert={ok:true,paper:{track:'physics',certifiedOnly:true,strictRubric:true,excludeSimilar:true,report:{quality:{error_count:0}},practice_digest:'a'.repeat(64),total:10,questions:[{...q,number:1,id:'PHY1',subject:'physics',stem:'正式题：求力学关系',rubric_status:'complete',source:'原创'}],certification_manifest:{version:1,entries:[{question_id:'PHY1',question_number:1,slot_points:10,certification_id:1,content_sha256:'b'.repeat(64)}]}}};
const bank=verifyBankResponse(cert,plan),ai=validate(JSON.stringify({...raw,questions:[q]}),plan.ai,s),mixed=mergeHybrid(plan,bank,ai,s);
assert.equal(mixed.statistics.total,20);assert.equal(mixed.questions[0].provenance.origin,'certified_bank');assert.equal(mixed.questions[1].provenance.origin,'ai_draft');assert.equal(mixed.status,'ai_draft_requires_human_review');
assert.throws(()=>verifyBankResponse({...cert,paper:{...cert.paper,certifiedOnly:false}},plan));
assert.throws(()=>mergeHybrid(plan,{...bank,questions:[{...bank.questions[0],stem:q.stem}]},ai,s));
const blind=blindReviewTask(mixed.questions);assert.equal(blind.selected.length,1);assert.ok(!blind.prompt.includes('完整推导'));assert.ok(!blind.prompt.includes('正式题：'));
const findings=validateBlindReview('{"items":[{"number":1,"answer":"另解","status":"solved","note":"独立推导"}]}',blind.selected);assert.equal(findings[0].number,2);assert.equal(findings[0].status,'uncertain');
console.log('混合组卷及独立盲解回归通过');

import {verifyPair,wordSpec,gradePractice,mistakePractice,practiceProgress,practiceLearningSummary} from '../cloudflare-rh/src/ai-exam-learning.js';
const b=check({...raw,questions:[{...q,stem:'新题一'},{...q,stem:'新题二'}]});assert.ok(verifyPair(p,b).scope.includes('未核验'));assert.throws(()=>verifyPair(p,p));
const spec=wordSpec(p,true);assert.ok(spec.blocks.some(x=>x.kind==='equation'));assert.ok(spec.blocks.some(x=>x.text?.includes('评分')));assert.ok(!wordSpec(p,false).blocks.some(x=>x.text?.includes('评分')));
const pc={...c,groups:[{kind:'single',count:1,points:10},{kind:'multiple',count:1,points:10},{kind:'truefalse',count:1,points:10},{kind:'solution',count:1,points:10}]};
const practicePaper=validate(JSON.stringify({...raw,questions:[{...q,kind:'single',stem:'单选问题',options:['甲','乙','丙','丁'],answer:'A'},{...q,kind:'multiple',stem:'多选问题',options:['甲','乙','丙','丁'],answer:'AC'},{...q,kind:'truefalse',stem:'判断问题',answer:'false'},q]}),pc,s);
const score=gradePractice(practicePaper,{1:'B',2:'CA',3:'false',4:'推导'},100);assert.equal(score.earned,20);assert.equal(score.objectiveMax,30);assert.equal(score.pendingMax,10);assert.equal(score.wrong.length,1);assert.equal(score.manual.length,1);assert.equal(score.focus[0].lost,10);
assert.throws(()=>gradePractice(practicePaper,{5:'无效'},0));
const retryPaper=mistakePractice(practicePaper,score);
assert.deepEqual(retryPaper.questions.map(q=>q.number),[1]);
assert.equal(retryPaper.statistics.total,10);
assert.equal(practicePaper.statistics.total,40);
const retryScore=gradePractice(retryPaper,{1:'A'},15);
assert.equal(retryScore.earned,10);assert.equal(retryScore.pendingMax,0);
assert.throws(()=>mistakePractice(practicePaper,retryScore));
for(const wrong of [[score.wrong[0],score.wrong[0]],[{...score.wrong[0],reference:'X'}],[{...score.wrong[0],number:99}],[{...score.wrong[0],status:'correct'}]])assert.throws(()=>mistakePractice(practicePaper,{...score,wrong}));
// Preserve original objective denominator across narrowing retry subsets.
{
 const initial=gradePractice(practicePaper,{1:'B',2:'CA',4:'推导'},10),a=practiceProgress(practicePaper,initial);
 const second=gradePractice(mistakePractice(practicePaper,initial),{1:'A'},12),b=practiceProgress(practicePaper,second,a);
 const third=gradePractice(mistakePractice(practicePaper,second),{3:'false'},5),c=practiceProgress(practicePaper,third,b);
 assert.deepEqual([a.objectiveMax,a.initialEarned,a.latestEarned,a.remaining,a.rounds],[30,10,10,2,1]);
 assert.deepEqual([b.initialEarned,b.latestEarned,b.recoveredPoints,b.remaining,b.rounds],[10,20,10,1,2]);
 assert.deepEqual([c.initialEarned,c.latestEarned,c.recoveredPoints,c.remaining,c.rounds],[10,30,20,0,3]);
 assert.deepEqual(c.items.map(x=>x.attempts),[2,1,3]);
 assert.deepEqual(c.items.map(x=>x.status),['correct','correct','correct']);
 assert.deepEqual(a.items.map(x=>x.status),['incorrect','correct','unanswered']);
 assert.equal(JSON.stringify(c).includes('"answer"'),false);
 assert.equal(practiceProgress(practicePaper,initial).rounds,1);
 for(const fn of [()=>practiceProgress(practicePaper,second),()=>practiceProgress(practicePaper,initial,a),()=>practiceProgress(practicePaper,third,a),()=>practiceProgress(practicePaper,third,{...b,items:b.items.slice(1)}),()=>practiceProgress(practicePaper,{...initial,earned:99}),()=>practiceProgress(practicePaper,third,c),()=>practiceProgress(practicePaper,{...initial,items:[...initial.items,initial.items[0]]})])assert.throws(fn,/重练范围/);
 console.log('原卷累计纠错进度15项回归通过');
}

// Keep topic scores on the original paper, including already-correct items.
{
 const source={...practicePaper,questions:practicePaper.questions.map((q,i)=>({...q,topic:['代数','代数','几何','主观题'][i]}))};
 const report=gradePractice(source,{1:'B',2:'AC',4:'私人作答'},10),a=practiceProgress(source,report);
 const next=gradePractice(mistakePractice(source,report),{1:'A'},10),b=practiceProgress(source,next,a);
 assert.deepEqual(a.topics.map(t=>[t.topic,t.objectiveMax,t.initialEarned,t.latestEarned,t.remaining]),[['代数',20,10,10,1],['几何',10,0,0,1]]);
 assert.deepEqual(b.topics.map(t=>[t.topic,t.objectiveMax,t.latestEarned,t.recoveredPoints,t.remaining]),[['几何',10,0,0,1],['代数',20,20,10,0]]);
 const summary=practiceLearningSummary(b),raw=JSON.stringify(summary);
 assert.equal(summary.schema,'rhmath-practice-learning-summary/1');
 assert.equal(summary.rounds,2);
 assert.equal(summary.objectiveMax,30);
 assert.equal(summary.latestEarned,20);
 assert.equal(summary.recoveredPoints,10);
 assert.equal(summary.remaining,1);
 assert.equal(summary.topics.length,2);
 assert.ok(!raw.includes('私人作答')&&!raw.includes('主观题')&&!raw.includes('"items"')&&!raw.includes('"answer"')&&!raw.includes('"number"'));
 assert.deepEqual(practiceLearningSummary({...b,secret:'private',topics:b.topics.map(t=>({...t,answer:'private'}))}),summary);
 assert.throws(()=>practiceLearningSummary(null));
 assert.throws(()=>practiceLearningSummary({...b,latestEarned:21}));
 assert.throws(()=>practiceLearningSummary({...b,topics:[...b.topics,b.topics[0]]}));
 assert.throws(()=>practiceLearningSummary({...b,topics:b.topics.map(t=>({...t,remaining:99}))}));
 assert.throws(()=>practiceLearningSummary({...b,rounds:0}));
 assert.deepEqual(practiceLearningSummary(practiceProgress({...source,questions:[source.questions[3]],statistics:{...source.statistics,total:10}},gradePractice({...source,questions:[source.questions[3]],statistics:{...source.statistics,total:10}},{4:'私人作答'},10))).topics,[]);
 console.log('原卷考点累计纠错及最小化学习摘要17项回归通过');
}

const unanswered=gradePractice(practicePaper,{1:'A',2:'AC'},20);
assert.deepEqual(mistakePractice(practicePaper,unanswered).questions.map(q=>q.number),[3]);

console.log('A/B不重复、Word结构和客观题评分回归通过');

{
 const variants=[
  ['计算 $x-1

import {blueprintTemplate,readBlueprint,plannedRows,blueprintAudit,answerSheetSpec} from '../cloudflare-rh/src/ai-exam-blueprint.js';
const rowConfig={...c,groups:[{...c.groups[0],topic:'力学',low:4,high:4}]};
const strictPaper=validate(JSON.stringify(raw),rowConfig,s);assert.equal(strictPaper.config.groups[0].topic,'力学');
for(const patch of [{topic:'热学'},{difficulty:5}])assert.throws(()=>validate(JSON.stringify({...raw,questions:[{...q,...patch},raw.questions[1]]}),rowConfig,s));
assert.throws(()=>config({...rowConfig,groups:[{...rowConfig.groups[0],low:2}]}));
const rowGroups=[{...rowConfig.groups[0],bankCount:1}];
const formTemplate=blueprintTemplate(rowConfig,rowGroups,{track:'physics',subject:'physics',topics:['力学']});assert.deepEqual(readBlueprint(JSON.stringify(formTemplate)),formTemplate);
assert.throws(()=>readBlueprint(JSON.stringify({...formTemplate,key:'secret'})));
assert.throws(()=>readBlueprint(JSON.stringify({...formTemplate,exam:{...formTemplate.exam,groups:[{...rowGroups[0],bankCount:3}]}})));
assert.equal(plannedRows(rowConfig,rowGroups)[0].points,20);
const exactPlan=hybridPlan(rowConfig,rowGroups,'physics','physics','strict');
assert.equal(exactPlan.ai.groups[0].topic,'力学');assert.equal(exactPlan.bankRows[0].high,4);
assert.throws(()=>verifyBankResponse({...cert,paper:{...cert.paper,questions:[{...cert.paper.questions[0],topic:'热学'}]}},exactPlan));
const actual=blueprintAudit(strictPaper);assert.equal(actual.pass,true);assert.equal(actual.topics[0].cells[3].points,20);
assert.equal(blueprintAudit({...strictPaper,questions:[{...strictPaper.questions[0],topic:'热学'},strictPaper.questions[1]]}).pass,false);
const sheet=answerSheetSpec(practicePaper);assert.ok(sheet.blocks.some(x=>x.text?.includes('□ A')));assert.ok(sheet.blocks.some(x=>x.text?.includes('□ 正确')));assert.ok(!JSON.stringify(sheet).includes('参考解析'));assert.ok(!JSON.stringify(sheet).includes(practicePaper.questions[0].stem));
console.log('商业化细目表、模板往返、正式题约束、知识矩阵及独立答题卡回归通过');

assert.equal(exactPlan.bank.groups[0].topic,'力学');assert.equal(exactPlan.bank.groups[0].difficultyMin,4);assert.equal(exactPlan.bank.groups[0].difficultyMax,4);

import {reviseDraft,editSnapshot} from '../cloudflare-rh/src/ai-exam-edit.js';
const edited=reviseDraft(strictPaper,{number:1,patch:{stem:'推导新的力学结论 $F=ma$'}});assert.equal(edited.questions[0].stem,'推导新的力学结论 $F=ma$');assert.equal(edited.review,null);assert.equal(edited.statistics.total,20);
assert.throws(()=>reviseDraft(strictPaper,{number:1,patch:{points:20}}));assert.throws(()=>reviseDraft(strictPaper,{number:1,patch:{topic:'热学'}}));assert.throws(()=>reviseDraft(strictPaper,{number:1,patch:{sources:[]}}));assert.throws(()=>reviseDraft(strictPaper,{number:1,patch:{stem:strictPaper.questions[1].stem}}));assert.throws(()=>reviseDraft(mixed,{number:1,patch:{stem:'更改正式题'}}));assert.throws(()=>reviseDraft(mixed,{number:2,swapWith:1}));
const reorderedDraft=reviseDraft(strictPaper,{number:1,swapWith:2});assert.equal(reorderedDraft.questions[0].stem,strictPaper.questions[1].stem);assert.equal(reorderedDraft.questions[0].number,1);
const snapshot=editSnapshot(strictPaper,'原审核');assert.equal(snapshot.paper.questions[0].stem,strictPaper.questions[0].stem);assert.equal(snapshot.receipt,'原审核');
console.log('AI编辑、严格约束、认证题只读、重算与撤销回归通过');


{
 const original={name:'source.pdf'},replacement={name:'source.pdf'};
 let state={revision:0,fields:{consent:true,endpoint:'https://example.org/v1/chat/completions',key:'fixture-key',vision:true,notes:'fixture'},files:[original]};
 const read=()=>state;
 const controller=new AbortController(),auth=captureExamAuthorization(read,controller.signal);
 assert.ok(Object.isFrozen(auth.fields)&&Object.isFrozen(auth.files));
 assert.equal(auth.files[0],original);auth.assertCurrent();
 const before=state;
 for(const next of [{...before,revision:1},{...before,files:[replacement]},{...before,fields:{...before.fields,vision:false}},{...before,fields:{...before.fields,key:'changed'}},{...before,fields:{...before.fields,consent:false}},{...before,fields:{...before.fields,notes:'different'}}]){
  state=next;assert.throws(auth.assertCurrent,/授权已变化/);
 }
 state=before;controller.abort();assert.throws(auth.assertCurrent,/abort/i);
 state={...before,fields:{...before.fields,consent:false}};assert.throws(()=>captureExamAuthorization(read),/授权已变化/);
}

// Preserve historical cross-response model-label guard using the shared challenge.
{
 const run=(labels,answer='XYZ',options={})=>probeModel(model,{nonce:'ABC',image:'fixture',expected:'XYZ',request:async({messages,onMetadata,probeBudget})=>{assert.equal(probeBudget,256);const text=typeof messages[1].content==='string';onMetadata({model:labels[text?0:1]});return text?'ABC':answer},...options});
 const mismatch=await run(['text-model','vision-model']);
 assert.equal(mismatch.vision,'unknown');assert.equal(mismatch.modelLabelsDiffer,true);assert.equal(mismatch.visionReportedModel,'vision-model');
 assert.equal(resolveVision({main:model,probe:mismatch}).route,'text');assert.equal(resolveVision({main:model,probe:mismatch,helper:{}}).route,'helper');
 const matched=await run(['m','m']);assert.equal(matched.vision,'yes');assert.equal(matched.modelLabelsDiffer,false);
 const missing=await run([undefined,undefined]);assert.equal(missing.vision,'yes');assert.equal(missing.modelLabelsDiffer,false);
 assert.equal((await run(['m','m'],'wrong')).vision,'unknown');
 const noImage=await run(['m','m'],'XYZ',{image:null});assert.equal(noImage.vision,'unknown');assert.equal(noImage.visionReportedModel,'');
 let current=true;await assert.rejects(probeModel(model,{nonce:'ABC',image:'fixture',expected:'XYZ',assertCurrent:()=>{if(!current)throw Error('stale')},request:async()=>{current=false;return 'ABC'}}),/stale/);
 console.log('PASS: historical cross-response model label guard, compatible routes and stale authorization');
}
,'计算 $x1

import {blueprintTemplate,readBlueprint,plannedRows,blueprintAudit,answerSheetSpec} from '../cloudflare-rh/src/ai-exam-blueprint.js';
const rowConfig={...c,groups:[{...c.groups[0],topic:'力学',low:4,high:4}]};
const strictPaper=validate(JSON.stringify(raw),rowConfig,s);assert.equal(strictPaper.config.groups[0].topic,'力学');
for(const patch of [{topic:'热学'},{difficulty:5}])assert.throws(()=>validate(JSON.stringify({...raw,questions:[{...q,...patch},raw.questions[1]]}),rowConfig,s));
assert.throws(()=>config({...rowConfig,groups:[{...rowConfig.groups[0],low:2}]}));
const rowGroups=[{...rowConfig.groups[0],bankCount:1}];
const formTemplate=blueprintTemplate(rowConfig,rowGroups,{track:'physics',subject:'physics',topics:['力学']});assert.deepEqual(readBlueprint(JSON.stringify(formTemplate)),formTemplate);
assert.throws(()=>readBlueprint(JSON.stringify({...formTemplate,key:'secret'})));
assert.throws(()=>readBlueprint(JSON.stringify({...formTemplate,exam:{...formTemplate.exam,groups:[{...rowGroups[0],bankCount:3}]}})));
assert.equal(plannedRows(rowConfig,rowGroups)[0].points,20);
const exactPlan=hybridPlan(rowConfig,rowGroups,'physics','physics','strict');
assert.equal(exactPlan.ai.groups[0].topic,'力学');assert.equal(exactPlan.bankRows[0].high,4);
assert.throws(()=>verifyBankResponse({...cert,paper:{...cert.paper,questions:[{...cert.paper.questions[0],topic:'热学'}]}},exactPlan));
const actual=blueprintAudit(strictPaper);assert.equal(actual.pass,true);assert.equal(actual.topics[0].cells[3].points,20);
assert.equal(blueprintAudit({...strictPaper,questions:[{...strictPaper.questions[0],topic:'热学'},strictPaper.questions[1]]}).pass,false);
const sheet=answerSheetSpec(practicePaper);assert.ok(sheet.blocks.some(x=>x.text?.includes('□ A')));assert.ok(sheet.blocks.some(x=>x.text?.includes('□ 正确')));assert.ok(!JSON.stringify(sheet).includes('参考解析'));assert.ok(!JSON.stringify(sheet).includes(practicePaper.questions[0].stem));
console.log('商业化细目表、模板往返、正式题约束、知识矩阵及独立答题卡回归通过');

assert.equal(exactPlan.bank.groups[0].topic,'力学');assert.equal(exactPlan.bank.groups[0].difficultyMin,4);assert.equal(exactPlan.bank.groups[0].difficultyMax,4);

import {reviseDraft,editSnapshot} from '../cloudflare-rh/src/ai-exam-edit.js';
const edited=reviseDraft(strictPaper,{number:1,patch:{stem:'推导新的力学结论 $F=ma$'}});assert.equal(edited.questions[0].stem,'推导新的力学结论 $F=ma$');assert.equal(edited.review,null);assert.equal(edited.statistics.total,20);
assert.throws(()=>reviseDraft(strictPaper,{number:1,patch:{points:20}}));assert.throws(()=>reviseDraft(strictPaper,{number:1,patch:{topic:'热学'}}));assert.throws(()=>reviseDraft(strictPaper,{number:1,patch:{sources:[]}}));assert.throws(()=>reviseDraft(strictPaper,{number:1,patch:{stem:strictPaper.questions[1].stem}}));assert.throws(()=>reviseDraft(mixed,{number:1,patch:{stem:'更改正式题'}}));assert.throws(()=>reviseDraft(mixed,{number:2,swapWith:1}));
const reorderedDraft=reviseDraft(strictPaper,{number:1,swapWith:2});assert.equal(reorderedDraft.questions[0].stem,strictPaper.questions[1].stem);assert.equal(reorderedDraft.questions[0].number,1);
const snapshot=editSnapshot(strictPaper,'原审核');assert.equal(snapshot.paper.questions[0].stem,strictPaper.questions[0].stem);assert.equal(snapshot.receipt,'原审核');
console.log('AI编辑、严格约束、认证题只读、重算与撤销回归通过');


{
 const original={name:'source.pdf'},replacement={name:'source.pdf'};
 let state={revision:0,fields:{consent:true,endpoint:'https://example.org/v1/chat/completions',key:'fixture-key',vision:true,notes:'fixture'},files:[original]};
 const read=()=>state;
 const controller=new AbortController(),auth=captureExamAuthorization(read,controller.signal);
 assert.ok(Object.isFrozen(auth.fields)&&Object.isFrozen(auth.files));
 assert.equal(auth.files[0],original);auth.assertCurrent();
 const before=state;
 for(const next of [{...before,revision:1},{...before,files:[replacement]},{...before,fields:{...before.fields,vision:false}},{...before,fields:{...before.fields,key:'changed'}},{...before,fields:{...before.fields,consent:false}},{...before,fields:{...before.fields,notes:'different'}}]){
  state=next;assert.throws(auth.assertCurrent,/授权已变化/);
 }
 state=before;controller.abort();assert.throws(auth.assertCurrent,/abort/i);
 state={...before,fields:{...before.fields,consent:false}};assert.throws(()=>captureExamAuthorization(read),/授权已变化/);
}

// Preserve historical cross-response model-label guard using the shared challenge.
{
 const run=(labels,answer='XYZ',options={})=>probeModel(model,{nonce:'ABC',image:'fixture',expected:'XYZ',request:async({messages,onMetadata,probeBudget})=>{assert.equal(probeBudget,256);const text=typeof messages[1].content==='string';onMetadata({model:labels[text?0:1]});return text?'ABC':answer},...options});
 const mismatch=await run(['text-model','vision-model']);
 assert.equal(mismatch.vision,'unknown');assert.equal(mismatch.modelLabelsDiffer,true);assert.equal(mismatch.visionReportedModel,'vision-model');
 assert.equal(resolveVision({main:model,probe:mismatch}).route,'text');assert.equal(resolveVision({main:model,probe:mismatch,helper:{}}).route,'helper');
 const matched=await run(['m','m']);assert.equal(matched.vision,'yes');assert.equal(matched.modelLabelsDiffer,false);
 const missing=await run([undefined,undefined]);assert.equal(missing.vision,'yes');assert.equal(missing.modelLabelsDiffer,false);
 assert.equal((await run(['m','m'],'wrong')).vision,'unknown');
 const noImage=await run(['m','m'],'XYZ',{image:null});assert.equal(noImage.vision,'unknown');assert.equal(noImage.visionReportedModel,'');
 let current=true;await assert.rejects(probeModel(model,{nonce:'ABC',image:'fixture',expected:'XYZ',assertCurrent:()=>{if(!current)throw Error('stale')},request:async()=>{current=false;return 'ABC'}}),/stale/);
 console.log('PASS: historical cross-response model label guard, compatible routes and stale authorization');
}
],
  ['计算 $1.2

import {blueprintTemplate,readBlueprint,plannedRows,blueprintAudit,answerSheetSpec} from '../cloudflare-rh/src/ai-exam-blueprint.js';
const rowConfig={...c,groups:[{...c.groups[0],topic:'力学',low:4,high:4}]};
const strictPaper=validate(JSON.stringify(raw),rowConfig,s);assert.equal(strictPaper.config.groups[0].topic,'力学');
for(const patch of [{topic:'热学'},{difficulty:5}])assert.throws(()=>validate(JSON.stringify({...raw,questions:[{...q,...patch},raw.questions[1]]}),rowConfig,s));
assert.throws(()=>config({...rowConfig,groups:[{...rowConfig.groups[0],low:2}]}));
const rowGroups=[{...rowConfig.groups[0],bankCount:1}];
const formTemplate=blueprintTemplate(rowConfig,rowGroups,{track:'physics',subject:'physics',topics:['力学']});assert.deepEqual(readBlueprint(JSON.stringify(formTemplate)),formTemplate);
assert.throws(()=>readBlueprint(JSON.stringify({...formTemplate,key:'secret'})));
assert.throws(()=>readBlueprint(JSON.stringify({...formTemplate,exam:{...formTemplate.exam,groups:[{...rowGroups[0],bankCount:3}]}})));
assert.equal(plannedRows(rowConfig,rowGroups)[0].points,20);
const exactPlan=hybridPlan(rowConfig,rowGroups,'physics','physics','strict');
assert.equal(exactPlan.ai.groups[0].topic,'力学');assert.equal(exactPlan.bankRows[0].high,4);
assert.throws(()=>verifyBankResponse({...cert,paper:{...cert.paper,questions:[{...cert.paper.questions[0],topic:'热学'}]}},exactPlan));
const actual=blueprintAudit(strictPaper);assert.equal(actual.pass,true);assert.equal(actual.topics[0].cells[3].points,20);
assert.equal(blueprintAudit({...strictPaper,questions:[{...strictPaper.questions[0],topic:'热学'},strictPaper.questions[1]]}).pass,false);
const sheet=answerSheetSpec(practicePaper);assert.ok(sheet.blocks.some(x=>x.text?.includes('□ A')));assert.ok(sheet.blocks.some(x=>x.text?.includes('□ 正确')));assert.ok(!JSON.stringify(sheet).includes('参考解析'));assert.ok(!JSON.stringify(sheet).includes(practicePaper.questions[0].stem));
console.log('商业化细目表、模板往返、正式题约束、知识矩阵及独立答题卡回归通过');

assert.equal(exactPlan.bank.groups[0].topic,'力学');assert.equal(exactPlan.bank.groups[0].difficultyMin,4);assert.equal(exactPlan.bank.groups[0].difficultyMax,4);

import {reviseDraft,editSnapshot} from '../cloudflare-rh/src/ai-exam-edit.js';
const edited=reviseDraft(strictPaper,{number:1,patch:{stem:'推导新的力学结论 $F=ma$'}});assert.equal(edited.questions[0].stem,'推导新的力学结论 $F=ma$');assert.equal(edited.review,null);assert.equal(edited.statistics.total,20);
assert.throws(()=>reviseDraft(strictPaper,{number:1,patch:{points:20}}));assert.throws(()=>reviseDraft(strictPaper,{number:1,patch:{topic:'热学'}}));assert.throws(()=>reviseDraft(strictPaper,{number:1,patch:{sources:[]}}));assert.throws(()=>reviseDraft(strictPaper,{number:1,patch:{stem:strictPaper.questions[1].stem}}));assert.throws(()=>reviseDraft(mixed,{number:1,patch:{stem:'更改正式题'}}));assert.throws(()=>reviseDraft(mixed,{number:2,swapWith:1}));
const reorderedDraft=reviseDraft(strictPaper,{number:1,swapWith:2});assert.equal(reorderedDraft.questions[0].stem,strictPaper.questions[1].stem);assert.equal(reorderedDraft.questions[0].number,1);
const snapshot=editSnapshot(strictPaper,'原审核');assert.equal(snapshot.paper.questions[0].stem,strictPaper.questions[0].stem);assert.equal(snapshot.receipt,'原审核');
console.log('AI编辑、严格约束、认证题只读、重算与撤销回归通过');


{
 const original={name:'source.pdf'},replacement={name:'source.pdf'};
 let state={revision:0,fields:{consent:true,endpoint:'https://example.org/v1/chat/completions',key:'fixture-key',vision:true,notes:'fixture'},files:[original]};
 const read=()=>state;
 const controller=new AbortController(),auth=captureExamAuthorization(read,controller.signal);
 assert.ok(Object.isFrozen(auth.fields)&&Object.isFrozen(auth.files));
 assert.equal(auth.files[0],original);auth.assertCurrent();
 const before=state;
 for(const next of [{...before,revision:1},{...before,files:[replacement]},{...before,fields:{...before.fields,vision:false}},{...before,fields:{...before.fields,key:'changed'}},{...before,fields:{...before.fields,consent:false}},{...before,fields:{...before.fields,notes:'different'}}]){
  state=next;assert.throws(auth.assertCurrent,/授权已变化/);
 }
 state=before;controller.abort();assert.throws(auth.assertCurrent,/abort/i);
 state={...before,fields:{...before.fields,consent:false}};assert.throws(()=>captureExamAuthorization(read),/授权已变化/);
}

// Preserve historical cross-response model-label guard using the shared challenge.
{
 const run=(labels,answer='XYZ',options={})=>probeModel(model,{nonce:'ABC',image:'fixture',expected:'XYZ',request:async({messages,onMetadata,probeBudget})=>{assert.equal(probeBudget,256);const text=typeof messages[1].content==='string';onMetadata({model:labels[text?0:1]});return text?'ABC':answer},...options});
 const mismatch=await run(['text-model','vision-model']);
 assert.equal(mismatch.vision,'unknown');assert.equal(mismatch.modelLabelsDiffer,true);assert.equal(mismatch.visionReportedModel,'vision-model');
 assert.equal(resolveVision({main:model,probe:mismatch}).route,'text');assert.equal(resolveVision({main:model,probe:mismatch,helper:{}}).route,'helper');
 const matched=await run(['m','m']);assert.equal(matched.vision,'yes');assert.equal(matched.modelLabelsDiffer,false);
 const missing=await run([undefined,undefined]);assert.equal(missing.vision,'yes');assert.equal(missing.modelLabelsDiffer,false);
 assert.equal((await run(['m','m'],'wrong')).vision,'unknown');
 const noImage=await run(['m','m'],'XYZ',{image:null});assert.equal(noImage.vision,'unknown');assert.equal(noImage.visionReportedModel,'');
 let current=true;await assert.rejects(probeModel(model,{nonce:'ABC',image:'fixture',expected:'XYZ',assertCurrent:()=>{if(!current)throw Error('stale')},request:async()=>{current=false;return 'ABC'}}),/stale/);
 console.log('PASS: historical cross-response model label guard, compatible routes and stale authorization');
}
,'计算 $12

import {blueprintTemplate,readBlueprint,plannedRows,blueprintAudit,answerSheetSpec} from '../cloudflare-rh/src/ai-exam-blueprint.js';
const rowConfig={...c,groups:[{...c.groups[0],topic:'力学',low:4,high:4}]};
const strictPaper=validate(JSON.stringify(raw),rowConfig,s);assert.equal(strictPaper.config.groups[0].topic,'力学');
for(const patch of [{topic:'热学'},{difficulty:5}])assert.throws(()=>validate(JSON.stringify({...raw,questions:[{...q,...patch},raw.questions[1]]}),rowConfig,s));
assert.throws(()=>config({...rowConfig,groups:[{...rowConfig.groups[0],low:2}]}));
const rowGroups=[{...rowConfig.groups[0],bankCount:1}];
const formTemplate=blueprintTemplate(rowConfig,rowGroups,{track:'physics',subject:'physics',topics:['力学']});assert.deepEqual(readBlueprint(JSON.stringify(formTemplate)),formTemplate);
assert.throws(()=>readBlueprint(JSON.stringify({...formTemplate,key:'secret'})));
assert.throws(()=>readBlueprint(JSON.stringify({...formTemplate,exam:{...formTemplate.exam,groups:[{...rowGroups[0],bankCount:3}]}})));
assert.equal(plannedRows(rowConfig,rowGroups)[0].points,20);
const exactPlan=hybridPlan(rowConfig,rowGroups,'physics','physics','strict');
assert.equal(exactPlan.ai.groups[0].topic,'力学');assert.equal(exactPlan.bankRows[0].high,4);
assert.throws(()=>verifyBankResponse({...cert,paper:{...cert.paper,questions:[{...cert.paper.questions[0],topic:'热学'}]}},exactPlan));
const actual=blueprintAudit(strictPaper);assert.equal(actual.pass,true);assert.equal(actual.topics[0].cells[3].points,20);
assert.equal(blueprintAudit({...strictPaper,questions:[{...strictPaper.questions[0],topic:'热学'},strictPaper.questions[1]]}).pass,false);
const sheet=answerSheetSpec(practicePaper);assert.ok(sheet.blocks.some(x=>x.text?.includes('□ A')));assert.ok(sheet.blocks.some(x=>x.text?.includes('□ 正确')));assert.ok(!JSON.stringify(sheet).includes('参考解析'));assert.ok(!JSON.stringify(sheet).includes(practicePaper.questions[0].stem));
console.log('商业化细目表、模板往返、正式题约束、知识矩阵及独立答题卡回归通过');

assert.equal(exactPlan.bank.groups[0].topic,'力学');assert.equal(exactPlan.bank.groups[0].difficultyMin,4);assert.equal(exactPlan.bank.groups[0].difficultyMax,4);

import {reviseDraft,editSnapshot} from '../cloudflare-rh/src/ai-exam-edit.js';
const edited=reviseDraft(strictPaper,{number:1,patch:{stem:'推导新的力学结论 $F=ma$'}});assert.equal(edited.questions[0].stem,'推导新的力学结论 $F=ma$');assert.equal(edited.review,null);assert.equal(edited.statistics.total,20);
assert.throws(()=>reviseDraft(strictPaper,{number:1,patch:{points:20}}));assert.throws(()=>reviseDraft(strictPaper,{number:1,patch:{topic:'热学'}}));assert.throws(()=>reviseDraft(strictPaper,{number:1,patch:{sources:[]}}));assert.throws(()=>reviseDraft(strictPaper,{number:1,patch:{stem:strictPaper.questions[1].stem}}));assert.throws(()=>reviseDraft(mixed,{number:1,patch:{stem:'更改正式题'}}));assert.throws(()=>reviseDraft(mixed,{number:2,swapWith:1}));
const reorderedDraft=reviseDraft(strictPaper,{number:1,swapWith:2});assert.equal(reorderedDraft.questions[0].stem,strictPaper.questions[1].stem);assert.equal(reorderedDraft.questions[0].number,1);
const snapshot=editSnapshot(strictPaper,'原审核');assert.equal(snapshot.paper.questions[0].stem,strictPaper.questions[0].stem);assert.equal(snapshot.receipt,'原审核');
console.log('AI编辑、严格约束、认证题只读、重算与撤销回归通过');


{
 const original={name:'source.pdf'},replacement={name:'source.pdf'};
 let state={revision:0,fields:{consent:true,endpoint:'https://example.org/v1/chat/completions',key:'fixture-key',vision:true,notes:'fixture'},files:[original]};
 const read=()=>state;
 const controller=new AbortController(),auth=captureExamAuthorization(read,controller.signal);
 assert.ok(Object.isFrozen(auth.fields)&&Object.isFrozen(auth.files));
 assert.equal(auth.files[0],original);auth.assertCurrent();
 const before=state;
 for(const next of [{...before,revision:1},{...before,files:[replacement]},{...before,fields:{...before.fields,vision:false}},{...before,fields:{...before.fields,key:'changed'}},{...before,fields:{...before.fields,consent:false}},{...before,fields:{...before.fields,notes:'different'}}]){
  state=next;assert.throws(auth.assertCurrent,/授权已变化/);
 }
 state=before;controller.abort();assert.throws(auth.assertCurrent,/abort/i);
 state={...before,fields:{...before.fields,consent:false}};assert.throws(()=>captureExamAuthorization(read),/授权已变化/);
}

// Preserve historical cross-response model-label guard using the shared challenge.
{
 const run=(labels,answer='XYZ',options={})=>probeModel(model,{nonce:'ABC',image:'fixture',expected:'XYZ',request:async({messages,onMetadata,probeBudget})=>{assert.equal(probeBudget,256);const text=typeof messages[1].content==='string';onMetadata({model:labels[text?0:1]});return text?'ABC':answer},...options});
 const mismatch=await run(['text-model','vision-model']);
 assert.equal(mismatch.vision,'unknown');assert.equal(mismatch.modelLabelsDiffer,true);assert.equal(mismatch.visionReportedModel,'vision-model');
 assert.equal(resolveVision({main:model,probe:mismatch}).route,'text');assert.equal(resolveVision({main:model,probe:mismatch,helper:{}}).route,'helper');
 const matched=await run(['m','m']);assert.equal(matched.vision,'yes');assert.equal(matched.modelLabelsDiffer,false);
 const missing=await run([undefined,undefined]);assert.equal(missing.vision,'yes');assert.equal(missing.modelLabelsDiffer,false);
 assert.equal((await run(['m','m'],'wrong')).vision,'unknown');
 const noImage=await run(['m','m'],'XYZ',{image:null});assert.equal(noImage.vision,'unknown');assert.equal(noImage.visionReportedModel,'');
 let current=true;await assert.rejects(probeModel(model,{nonce:'ABC',image:'fixture',expected:'XYZ',assertCurrent:()=>{if(!current)throw Error('stale')},request:async()=>{current=false;return 'ABC'}}),/stale/);
 console.log('PASS: historical cross-response model label guard, compatible routes and stale authorization');
}
],
  ['求变量 $A

import {blueprintTemplate,readBlueprint,plannedRows,blueprintAudit,answerSheetSpec} from '../cloudflare-rh/src/ai-exam-blueprint.js';
const rowConfig={...c,groups:[{...c.groups[0],topic:'力学',low:4,high:4}]};
const strictPaper=validate(JSON.stringify(raw),rowConfig,s);assert.equal(strictPaper.config.groups[0].topic,'力学');
for(const patch of [{topic:'热学'},{difficulty:5}])assert.throws(()=>validate(JSON.stringify({...raw,questions:[{...q,...patch},raw.questions[1]]}),rowConfig,s));
assert.throws(()=>config({...rowConfig,groups:[{...rowConfig.groups[0],low:2}]}));
const rowGroups=[{...rowConfig.groups[0],bankCount:1}];
const formTemplate=blueprintTemplate(rowConfig,rowGroups,{track:'physics',subject:'physics',topics:['力学']});assert.deepEqual(readBlueprint(JSON.stringify(formTemplate)),formTemplate);
assert.throws(()=>readBlueprint(JSON.stringify({...formTemplate,key:'secret'})));
assert.throws(()=>readBlueprint(JSON.stringify({...formTemplate,exam:{...formTemplate.exam,groups:[{...rowGroups[0],bankCount:3}]}})));
assert.equal(plannedRows(rowConfig,rowGroups)[0].points,20);
const exactPlan=hybridPlan(rowConfig,rowGroups,'physics','physics','strict');
assert.equal(exactPlan.ai.groups[0].topic,'力学');assert.equal(exactPlan.bankRows[0].high,4);
assert.throws(()=>verifyBankResponse({...cert,paper:{...cert.paper,questions:[{...cert.paper.questions[0],topic:'热学'}]}},exactPlan));
const actual=blueprintAudit(strictPaper);assert.equal(actual.pass,true);assert.equal(actual.topics[0].cells[3].points,20);
assert.equal(blueprintAudit({...strictPaper,questions:[{...strictPaper.questions[0],topic:'热学'},strictPaper.questions[1]]}).pass,false);
const sheet=answerSheetSpec(practicePaper);assert.ok(sheet.blocks.some(x=>x.text?.includes('□ A')));assert.ok(sheet.blocks.some(x=>x.text?.includes('□ 正确')));assert.ok(!JSON.stringify(sheet).includes('参考解析'));assert.ok(!JSON.stringify(sheet).includes(practicePaper.questions[0].stem));
console.log('商业化细目表、模板往返、正式题约束、知识矩阵及独立答题卡回归通过');

assert.equal(exactPlan.bank.groups[0].topic,'力学');assert.equal(exactPlan.bank.groups[0].difficultyMin,4);assert.equal(exactPlan.bank.groups[0].difficultyMax,4);

import {reviseDraft,editSnapshot} from '../cloudflare-rh/src/ai-exam-edit.js';
const edited=reviseDraft(strictPaper,{number:1,patch:{stem:'推导新的力学结论 $F=ma$'}});assert.equal(edited.questions[0].stem,'推导新的力学结论 $F=ma$');assert.equal(edited.review,null);assert.equal(edited.statistics.total,20);
assert.throws(()=>reviseDraft(strictPaper,{number:1,patch:{points:20}}));assert.throws(()=>reviseDraft(strictPaper,{number:1,patch:{topic:'热学'}}));assert.throws(()=>reviseDraft(strictPaper,{number:1,patch:{sources:[]}}));assert.throws(()=>reviseDraft(strictPaper,{number:1,patch:{stem:strictPaper.questions[1].stem}}));assert.throws(()=>reviseDraft(mixed,{number:1,patch:{stem:'更改正式题'}}));assert.throws(()=>reviseDraft(mixed,{number:2,swapWith:1}));
const reorderedDraft=reviseDraft(strictPaper,{number:1,swapWith:2});assert.equal(reorderedDraft.questions[0].stem,strictPaper.questions[1].stem);assert.equal(reorderedDraft.questions[0].number,1);
const snapshot=editSnapshot(strictPaper,'原审核');assert.equal(snapshot.paper.questions[0].stem,strictPaper.questions[0].stem);assert.equal(snapshot.receipt,'原审核');
console.log('AI编辑、严格约束、认证题只读、重算与撤销回归通过');


{
 const original={name:'source.pdf'},replacement={name:'source.pdf'};
 let state={revision:0,fields:{consent:true,endpoint:'https://example.org/v1/chat/completions',key:'fixture-key',vision:true,notes:'fixture'},files:[original]};
 const read=()=>state;
 const controller=new AbortController(),auth=captureExamAuthorization(read,controller.signal);
 assert.ok(Object.isFrozen(auth.fields)&&Object.isFrozen(auth.files));
 assert.equal(auth.files[0],original);auth.assertCurrent();
 const before=state;
 for(const next of [{...before,revision:1},{...before,files:[replacement]},{...before,fields:{...before.fields,vision:false}},{...before,fields:{...before.fields,key:'changed'}},{...before,fields:{...before.fields,consent:false}},{...before,fields:{...before.fields,notes:'different'}}]){
  state=next;assert.throws(auth.assertCurrent,/授权已变化/);
 }
 state=before;controller.abort();assert.throws(auth.assertCurrent,/abort/i);
 state={...before,fields:{...before.fields,consent:false}};assert.throws(()=>captureExamAuthorization(read),/授权已变化/);
}

// Preserve historical cross-response model-label guard using the shared challenge.
{
 const run=(labels,answer='XYZ',options={})=>probeModel(model,{nonce:'ABC',image:'fixture',expected:'XYZ',request:async({messages,onMetadata,probeBudget})=>{assert.equal(probeBudget,256);const text=typeof messages[1].content==='string';onMetadata({model:labels[text?0:1]});return text?'ABC':answer},...options});
 const mismatch=await run(['text-model','vision-model']);
 assert.equal(mismatch.vision,'unknown');assert.equal(mismatch.modelLabelsDiffer,true);assert.equal(mismatch.visionReportedModel,'vision-model');
 assert.equal(resolveVision({main:model,probe:mismatch}).route,'text');assert.equal(resolveVision({main:model,probe:mismatch,helper:{}}).route,'helper');
 const matched=await run(['m','m']);assert.equal(matched.vision,'yes');assert.equal(matched.modelLabelsDiffer,false);
 const missing=await run([undefined,undefined]);assert.equal(missing.vision,'yes');assert.equal(missing.modelLabelsDiffer,false);
 assert.equal((await run(['m','m'],'wrong')).vision,'unknown');
 const noImage=await run(['m','m'],'XYZ',{image:null});assert.equal(noImage.vision,'unknown');assert.equal(noImage.visionReportedModel,'');
 let current=true;await assert.rejects(probeModel(model,{nonce:'ABC',image:'fixture',expected:'XYZ',assertCurrent:()=>{if(!current)throw Error('stale')},request:async()=>{current=false;return 'ABC'}}),/stale/);
 console.log('PASS: historical cross-response model label guard, compatible routes and stale authorization');
}
,'求变量 $a

import {blueprintTemplate,readBlueprint,plannedRows,blueprintAudit,answerSheetSpec} from '../cloudflare-rh/src/ai-exam-blueprint.js';
const rowConfig={...c,groups:[{...c.groups[0],topic:'力学',low:4,high:4}]};
const strictPaper=validate(JSON.stringify(raw),rowConfig,s);assert.equal(strictPaper.config.groups[0].topic,'力学');
for(const patch of [{topic:'热学'},{difficulty:5}])assert.throws(()=>validate(JSON.stringify({...raw,questions:[{...q,...patch},raw.questions[1]]}),rowConfig,s));
assert.throws(()=>config({...rowConfig,groups:[{...rowConfig.groups[0],low:2}]}));
const rowGroups=[{...rowConfig.groups[0],bankCount:1}];
const formTemplate=blueprintTemplate(rowConfig,rowGroups,{track:'physics',subject:'physics',topics:['力学']});assert.deepEqual(readBlueprint(JSON.stringify(formTemplate)),formTemplate);
assert.throws(()=>readBlueprint(JSON.stringify({...formTemplate,key:'secret'})));
assert.throws(()=>readBlueprint(JSON.stringify({...formTemplate,exam:{...formTemplate.exam,groups:[{...rowGroups[0],bankCount:3}]}})));
assert.equal(plannedRows(rowConfig,rowGroups)[0].points,20);
const exactPlan=hybridPlan(rowConfig,rowGroups,'physics','physics','strict');
assert.equal(exactPlan.ai.groups[0].topic,'力学');assert.equal(exactPlan.bankRows[0].high,4);
assert.throws(()=>verifyBankResponse({...cert,paper:{...cert.paper,questions:[{...cert.paper.questions[0],topic:'热学'}]}},exactPlan));
const actual=blueprintAudit(strictPaper);assert.equal(actual.pass,true);assert.equal(actual.topics[0].cells[3].points,20);
assert.equal(blueprintAudit({...strictPaper,questions:[{...strictPaper.questions[0],topic:'热学'},strictPaper.questions[1]]}).pass,false);
const sheet=answerSheetSpec(practicePaper);assert.ok(sheet.blocks.some(x=>x.text?.includes('□ A')));assert.ok(sheet.blocks.some(x=>x.text?.includes('□ 正确')));assert.ok(!JSON.stringify(sheet).includes('参考解析'));assert.ok(!JSON.stringify(sheet).includes(practicePaper.questions[0].stem));
console.log('商业化细目表、模板往返、正式题约束、知识矩阵及独立答题卡回归通过');

assert.equal(exactPlan.bank.groups[0].topic,'力学');assert.equal(exactPlan.bank.groups[0].difficultyMin,4);assert.equal(exactPlan.bank.groups[0].difficultyMax,4);

import {reviseDraft,editSnapshot} from '../cloudflare-rh/src/ai-exam-edit.js';
const edited=reviseDraft(strictPaper,{number:1,patch:{stem:'推导新的力学结论 $F=ma$'}});assert.equal(edited.questions[0].stem,'推导新的力学结论 $F=ma$');assert.equal(edited.review,null);assert.equal(edited.statistics.total,20);
assert.throws(()=>reviseDraft(strictPaper,{number:1,patch:{points:20}}));assert.throws(()=>reviseDraft(strictPaper,{number:1,patch:{topic:'热学'}}));assert.throws(()=>reviseDraft(strictPaper,{number:1,patch:{sources:[]}}));assert.throws(()=>reviseDraft(strictPaper,{number:1,patch:{stem:strictPaper.questions[1].stem}}));assert.throws(()=>reviseDraft(mixed,{number:1,patch:{stem:'更改正式题'}}));assert.throws(()=>reviseDraft(mixed,{number:2,swapWith:1}));
const reorderedDraft=reviseDraft(strictPaper,{number:1,swapWith:2});assert.equal(reorderedDraft.questions[0].stem,strictPaper.questions[1].stem);assert.equal(reorderedDraft.questions[0].number,1);
const snapshot=editSnapshot(strictPaper,'原审核');assert.equal(snapshot.paper.questions[0].stem,strictPaper.questions[0].stem);assert.equal(snapshot.receipt,'原审核');
console.log('AI编辑、严格约束、认证题只读、重算与撤销回归通过');


{
 const original={name:'source.pdf'},replacement={name:'source.pdf'};
 let state={revision:0,fields:{consent:true,endpoint:'https://example.org/v1/chat/completions',key:'fixture-key',vision:true,notes:'fixture'},files:[original]};
 const read=()=>state;
 const controller=new AbortController(),auth=captureExamAuthorization(read,controller.signal);
 assert.ok(Object.isFrozen(auth.fields)&&Object.isFrozen(auth.files));
 assert.equal(auth.files[0],original);auth.assertCurrent();
 const before=state;
 for(const next of [{...before,revision:1},{...before,files:[replacement]},{...before,fields:{...before.fields,vision:false}},{...before,fields:{...before.fields,key:'changed'}},{...before,fields:{...before.fields,consent:false}},{...before,fields:{...before.fields,notes:'different'}}]){
  state=next;assert.throws(auth.assertCurrent,/授权已变化/);
 }
 state=before;controller.abort();assert.throws(auth.assertCurrent,/abort/i);
 state={...before,fields:{...before.fields,consent:false}};assert.throws(()=>captureExamAuthorization(read),/授权已变化/);
}

// Preserve historical cross-response model-label guard using the shared challenge.
{
 const run=(labels,answer='XYZ',options={})=>probeModel(model,{nonce:'ABC',image:'fixture',expected:'XYZ',request:async({messages,onMetadata,probeBudget})=>{assert.equal(probeBudget,256);const text=typeof messages[1].content==='string';onMetadata({model:labels[text?0:1]});return text?'ABC':answer},...options});
 const mismatch=await run(['text-model','vision-model']);
 assert.equal(mismatch.vision,'unknown');assert.equal(mismatch.modelLabelsDiffer,true);assert.equal(mismatch.visionReportedModel,'vision-model');
 assert.equal(resolveVision({main:model,probe:mismatch}).route,'text');assert.equal(resolveVision({main:model,probe:mismatch,helper:{}}).route,'helper');
 const matched=await run(['m','m']);assert.equal(matched.vision,'yes');assert.equal(matched.modelLabelsDiffer,false);
 const missing=await run([undefined,undefined]);assert.equal(missing.vision,'yes');assert.equal(missing.modelLabelsDiffer,false);
 assert.equal((await run(['m','m'],'wrong')).vision,'unknown');
 const noImage=await run(['m','m'],'XYZ',{image:null});assert.equal(noImage.vision,'unknown');assert.equal(noImage.visionReportedModel,'');
 let current=true;await assert.rejects(probeModel(model,{nonce:'ABC',image:'fixture',expected:'XYZ',assertCurrent:()=>{if(!current)throw Error('stale')},request:async()=>{current=false;return 'ABC'}}),/stale/);
 console.log('PASS: historical cross-response model label guard, compatible routes and stale authorization');
}
],
  ['计算 2²','计算 22'],
  ['求 $f(x)

import {blueprintTemplate,readBlueprint,plannedRows,blueprintAudit,answerSheetSpec} from '../cloudflare-rh/src/ai-exam-blueprint.js';
const rowConfig={...c,groups:[{...c.groups[0],topic:'力学',low:4,high:4}]};
const strictPaper=validate(JSON.stringify(raw),rowConfig,s);assert.equal(strictPaper.config.groups[0].topic,'力学');
for(const patch of [{topic:'热学'},{difficulty:5}])assert.throws(()=>validate(JSON.stringify({...raw,questions:[{...q,...patch},raw.questions[1]]}),rowConfig,s));
assert.throws(()=>config({...rowConfig,groups:[{...rowConfig.groups[0],low:2}]}));
const rowGroups=[{...rowConfig.groups[0],bankCount:1}];
const formTemplate=blueprintTemplate(rowConfig,rowGroups,{track:'physics',subject:'physics',topics:['力学']});assert.deepEqual(readBlueprint(JSON.stringify(formTemplate)),formTemplate);
assert.throws(()=>readBlueprint(JSON.stringify({...formTemplate,key:'secret'})));
assert.throws(()=>readBlueprint(JSON.stringify({...formTemplate,exam:{...formTemplate.exam,groups:[{...rowGroups[0],bankCount:3}]}})));
assert.equal(plannedRows(rowConfig,rowGroups)[0].points,20);
const exactPlan=hybridPlan(rowConfig,rowGroups,'physics','physics','strict');
assert.equal(exactPlan.ai.groups[0].topic,'力学');assert.equal(exactPlan.bankRows[0].high,4);
assert.throws(()=>verifyBankResponse({...cert,paper:{...cert.paper,questions:[{...cert.paper.questions[0],topic:'热学'}]}},exactPlan));
const actual=blueprintAudit(strictPaper);assert.equal(actual.pass,true);assert.equal(actual.topics[0].cells[3].points,20);
assert.equal(blueprintAudit({...strictPaper,questions:[{...strictPaper.questions[0],topic:'热学'},strictPaper.questions[1]]}).pass,false);
const sheet=answerSheetSpec(practicePaper);assert.ok(sheet.blocks.some(x=>x.text?.includes('□ A')));assert.ok(sheet.blocks.some(x=>x.text?.includes('□ 正确')));assert.ok(!JSON.stringify(sheet).includes('参考解析'));assert.ok(!JSON.stringify(sheet).includes(practicePaper.questions[0].stem));
console.log('商业化细目表、模板往返、正式题约束、知识矩阵及独立答题卡回归通过');

assert.equal(exactPlan.bank.groups[0].topic,'力学');assert.equal(exactPlan.bank.groups[0].difficultyMin,4);assert.equal(exactPlan.bank.groups[0].difficultyMax,4);

import {reviseDraft,editSnapshot} from '../cloudflare-rh/src/ai-exam-edit.js';
const edited=reviseDraft(strictPaper,{number:1,patch:{stem:'推导新的力学结论 $F=ma$'}});assert.equal(edited.questions[0].stem,'推导新的力学结论 $F=ma$');assert.equal(edited.review,null);assert.equal(edited.statistics.total,20);
assert.throws(()=>reviseDraft(strictPaper,{number:1,patch:{points:20}}));assert.throws(()=>reviseDraft(strictPaper,{number:1,patch:{topic:'热学'}}));assert.throws(()=>reviseDraft(strictPaper,{number:1,patch:{sources:[]}}));assert.throws(()=>reviseDraft(strictPaper,{number:1,patch:{stem:strictPaper.questions[1].stem}}));assert.throws(()=>reviseDraft(mixed,{number:1,patch:{stem:'更改正式题'}}));assert.throws(()=>reviseDraft(mixed,{number:2,swapWith:1}));
const reorderedDraft=reviseDraft(strictPaper,{number:1,swapWith:2});assert.equal(reorderedDraft.questions[0].stem,strictPaper.questions[1].stem);assert.equal(reorderedDraft.questions[0].number,1);
const snapshot=editSnapshot(strictPaper,'原审核');assert.equal(snapshot.paper.questions[0].stem,strictPaper.questions[0].stem);assert.equal(snapshot.receipt,'原审核');
console.log('AI编辑、严格约束、认证题只读、重算与撤销回归通过');


{
 const original={name:'source.pdf'},replacement={name:'source.pdf'};
 let state={revision:0,fields:{consent:true,endpoint:'https://example.org/v1/chat/completions',key:'fixture-key',vision:true,notes:'fixture'},files:[original]};
 const read=()=>state;
 const controller=new AbortController(),auth=captureExamAuthorization(read,controller.signal);
 assert.ok(Object.isFrozen(auth.fields)&&Object.isFrozen(auth.files));
 assert.equal(auth.files[0],original);auth.assertCurrent();
 const before=state;
 for(const next of [{...before,revision:1},{...before,files:[replacement]},{...before,fields:{...before.fields,vision:false}},{...before,fields:{...before.fields,key:'changed'}},{...before,fields:{...before.fields,consent:false}},{...before,fields:{...before.fields,notes:'different'}}]){
  state=next;assert.throws(auth.assertCurrent,/授权已变化/);
 }
 state=before;controller.abort();assert.throws(auth.assertCurrent,/abort/i);
 state={...before,fields:{...before.fields,consent:false}};assert.throws(()=>captureExamAuthorization(read),/授权已变化/);
}

// Preserve historical cross-response model-label guard using the shared challenge.
{
 const run=(labels,answer='XYZ',options={})=>probeModel(model,{nonce:'ABC',image:'fixture',expected:'XYZ',request:async({messages,onMetadata,probeBudget})=>{assert.equal(probeBudget,256);const text=typeof messages[1].content==='string';onMetadata({model:labels[text?0:1]});return text?'ABC':answer},...options});
 const mismatch=await run(['text-model','vision-model']);
 assert.equal(mismatch.vision,'unknown');assert.equal(mismatch.modelLabelsDiffer,true);assert.equal(mismatch.visionReportedModel,'vision-model');
 assert.equal(resolveVision({main:model,probe:mismatch}).route,'text');assert.equal(resolveVision({main:model,probe:mismatch,helper:{}}).route,'helper');
 const matched=await run(['m','m']);assert.equal(matched.vision,'yes');assert.equal(matched.modelLabelsDiffer,false);
 const missing=await run([undefined,undefined]);assert.equal(missing.vision,'yes');assert.equal(missing.modelLabelsDiffer,false);
 assert.equal((await run(['m','m'],'wrong')).vision,'unknown');
 const noImage=await run(['m','m'],'XYZ',{image:null});assert.equal(noImage.vision,'unknown');assert.equal(noImage.visionReportedModel,'');
 let current=true;await assert.rejects(probeModel(model,{nonce:'ABC',image:'fixture',expected:'XYZ',assertCurrent:()=>{if(!current)throw Error('stale')},request:async()=>{current=false;return 'ABC'}}),/stale/);
 console.log('PASS: historical cross-response model label guard, compatible routes and stale authorization');
}
,'求 $fx

import {blueprintTemplate,readBlueprint,plannedRows,blueprintAudit,answerSheetSpec} from '../cloudflare-rh/src/ai-exam-blueprint.js';
const rowConfig={...c,groups:[{...c.groups[0],topic:'力学',low:4,high:4}]};
const strictPaper=validate(JSON.stringify(raw),rowConfig,s);assert.equal(strictPaper.config.groups[0].topic,'力学');
for(const patch of [{topic:'热学'},{difficulty:5}])assert.throws(()=>validate(JSON.stringify({...raw,questions:[{...q,...patch},raw.questions[1]]}),rowConfig,s));
assert.throws(()=>config({...rowConfig,groups:[{...rowConfig.groups[0],low:2}]}));
const rowGroups=[{...rowConfig.groups[0],bankCount:1}];
const formTemplate=blueprintTemplate(rowConfig,rowGroups,{track:'physics',subject:'physics',topics:['力学']});assert.deepEqual(readBlueprint(JSON.stringify(formTemplate)),formTemplate);
assert.throws(()=>readBlueprint(JSON.stringify({...formTemplate,key:'secret'})));
assert.throws(()=>readBlueprint(JSON.stringify({...formTemplate,exam:{...formTemplate.exam,groups:[{...rowGroups[0],bankCount:3}]}})));
assert.equal(plannedRows(rowConfig,rowGroups)[0].points,20);
const exactPlan=hybridPlan(rowConfig,rowGroups,'physics','physics','strict');
assert.equal(exactPlan.ai.groups[0].topic,'力学');assert.equal(exactPlan.bankRows[0].high,4);
assert.throws(()=>verifyBankResponse({...cert,paper:{...cert.paper,questions:[{...cert.paper.questions[0],topic:'热学'}]}},exactPlan));
const actual=blueprintAudit(strictPaper);assert.equal(actual.pass,true);assert.equal(actual.topics[0].cells[3].points,20);
assert.equal(blueprintAudit({...strictPaper,questions:[{...strictPaper.questions[0],topic:'热学'},strictPaper.questions[1]]}).pass,false);
const sheet=answerSheetSpec(practicePaper);assert.ok(sheet.blocks.some(x=>x.text?.includes('□ A')));assert.ok(sheet.blocks.some(x=>x.text?.includes('□ 正确')));assert.ok(!JSON.stringify(sheet).includes('参考解析'));assert.ok(!JSON.stringify(sheet).includes(practicePaper.questions[0].stem));
console.log('商业化细目表、模板往返、正式题约束、知识矩阵及独立答题卡回归通过');

assert.equal(exactPlan.bank.groups[0].topic,'力学');assert.equal(exactPlan.bank.groups[0].difficultyMin,4);assert.equal(exactPlan.bank.groups[0].difficultyMax,4);

import {reviseDraft,editSnapshot} from '../cloudflare-rh/src/ai-exam-edit.js';
const edited=reviseDraft(strictPaper,{number:1,patch:{stem:'推导新的力学结论 $F=ma$'}});assert.equal(edited.questions[0].stem,'推导新的力学结论 $F=ma$');assert.equal(edited.review,null);assert.equal(edited.statistics.total,20);
assert.throws(()=>reviseDraft(strictPaper,{number:1,patch:{points:20}}));assert.throws(()=>reviseDraft(strictPaper,{number:1,patch:{topic:'热学'}}));assert.throws(()=>reviseDraft(strictPaper,{number:1,patch:{sources:[]}}));assert.throws(()=>reviseDraft(strictPaper,{number:1,patch:{stem:strictPaper.questions[1].stem}}));assert.throws(()=>reviseDraft(mixed,{number:1,patch:{stem:'更改正式题'}}));assert.throws(()=>reviseDraft(mixed,{number:2,swapWith:1}));
const reorderedDraft=reviseDraft(strictPaper,{number:1,swapWith:2});assert.equal(reorderedDraft.questions[0].stem,strictPaper.questions[1].stem);assert.equal(reorderedDraft.questions[0].number,1);
const snapshot=editSnapshot(strictPaper,'原审核');assert.equal(snapshot.paper.questions[0].stem,strictPaper.questions[0].stem);assert.equal(snapshot.receipt,'原审核');
console.log('AI编辑、严格约束、认证题只读、重算与撤销回归通过');


{
 const original={name:'source.pdf'},replacement={name:'source.pdf'};
 let state={revision:0,fields:{consent:true,endpoint:'https://example.org/v1/chat/completions',key:'fixture-key',vision:true,notes:'fixture'},files:[original]};
 const read=()=>state;
 const controller=new AbortController(),auth=captureExamAuthorization(read,controller.signal);
 assert.ok(Object.isFrozen(auth.fields)&&Object.isFrozen(auth.files));
 assert.equal(auth.files[0],original);auth.assertCurrent();
 const before=state;
 for(const next of [{...before,revision:1},{...before,files:[replacement]},{...before,fields:{...before.fields,vision:false}},{...before,fields:{...before.fields,key:'changed'}},{...before,fields:{...before.fields,consent:false}},{...before,fields:{...before.fields,notes:'different'}}]){
  state=next;assert.throws(auth.assertCurrent,/授权已变化/);
 }
 state=before;controller.abort();assert.throws(auth.assertCurrent,/abort/i);
 state={...before,fields:{...before.fields,consent:false}};assert.throws(()=>captureExamAuthorization(read),/授权已变化/);
}

// Preserve historical cross-response model-label guard using the shared challenge.
{
 const run=(labels,answer='XYZ',options={})=>probeModel(model,{nonce:'ABC',image:'fixture',expected:'XYZ',request:async({messages,onMetadata,probeBudget})=>{assert.equal(probeBudget,256);const text=typeof messages[1].content==='string';onMetadata({model:labels[text?0:1]});return text?'ABC':answer},...options});
 const mismatch=await run(['text-model','vision-model']);
 assert.equal(mismatch.vision,'unknown');assert.equal(mismatch.modelLabelsDiffer,true);assert.equal(mismatch.visionReportedModel,'vision-model');
 assert.equal(resolveVision({main:model,probe:mismatch}).route,'text');assert.equal(resolveVision({main:model,probe:mismatch,helper:{}}).route,'helper');
 const matched=await run(['m','m']);assert.equal(matched.vision,'yes');assert.equal(matched.modelLabelsDiffer,false);
 const missing=await run([undefined,undefined]);assert.equal(missing.vision,'yes');assert.equal(missing.modelLabelsDiffer,false);
 assert.equal((await run(['m','m'],'wrong')).vision,'unknown');
 const noImage=await run(['m','m'],'XYZ',{image:null});assert.equal(noImage.vision,'unknown');assert.equal(noImage.visionReportedModel,'');
 let current=true;await assert.rejects(probeModel(model,{nonce:'ABC',image:'fixture',expected:'XYZ',assertCurrent:()=>{if(!current)throw Error('stale')},request:async()=>{current=false;return 'ABC'}}),/stale/);
 console.log('PASS: historical cross-response model label guard, compatible routes and stale authorization');
}
],
  ['比较 $a,b

import {blueprintTemplate,readBlueprint,plannedRows,blueprintAudit,answerSheetSpec} from '../cloudflare-rh/src/ai-exam-blueprint.js';
const rowConfig={...c,groups:[{...c.groups[0],topic:'力学',low:4,high:4}]};
const strictPaper=validate(JSON.stringify(raw),rowConfig,s);assert.equal(strictPaper.config.groups[0].topic,'力学');
for(const patch of [{topic:'热学'},{difficulty:5}])assert.throws(()=>validate(JSON.stringify({...raw,questions:[{...q,...patch},raw.questions[1]]}),rowConfig,s));
assert.throws(()=>config({...rowConfig,groups:[{...rowConfig.groups[0],low:2}]}));
const rowGroups=[{...rowConfig.groups[0],bankCount:1}];
const formTemplate=blueprintTemplate(rowConfig,rowGroups,{track:'physics',subject:'physics',topics:['力学']});assert.deepEqual(readBlueprint(JSON.stringify(formTemplate)),formTemplate);
assert.throws(()=>readBlueprint(JSON.stringify({...formTemplate,key:'secret'})));
assert.throws(()=>readBlueprint(JSON.stringify({...formTemplate,exam:{...formTemplate.exam,groups:[{...rowGroups[0],bankCount:3}]}})));
assert.equal(plannedRows(rowConfig,rowGroups)[0].points,20);
const exactPlan=hybridPlan(rowConfig,rowGroups,'physics','physics','strict');
assert.equal(exactPlan.ai.groups[0].topic,'力学');assert.equal(exactPlan.bankRows[0].high,4);
assert.throws(()=>verifyBankResponse({...cert,paper:{...cert.paper,questions:[{...cert.paper.questions[0],topic:'热学'}]}},exactPlan));
const actual=blueprintAudit(strictPaper);assert.equal(actual.pass,true);assert.equal(actual.topics[0].cells[3].points,20);
assert.equal(blueprintAudit({...strictPaper,questions:[{...strictPaper.questions[0],topic:'热学'},strictPaper.questions[1]]}).pass,false);
const sheet=answerSheetSpec(practicePaper);assert.ok(sheet.blocks.some(x=>x.text?.includes('□ A')));assert.ok(sheet.blocks.some(x=>x.text?.includes('□ 正确')));assert.ok(!JSON.stringify(sheet).includes('参考解析'));assert.ok(!JSON.stringify(sheet).includes(practicePaper.questions[0].stem));
console.log('商业化细目表、模板往返、正式题约束、知识矩阵及独立答题卡回归通过');

assert.equal(exactPlan.bank.groups[0].topic,'力学');assert.equal(exactPlan.bank.groups[0].difficultyMin,4);assert.equal(exactPlan.bank.groups[0].difficultyMax,4);

import {reviseDraft,editSnapshot} from '../cloudflare-rh/src/ai-exam-edit.js';
const edited=reviseDraft(strictPaper,{number:1,patch:{stem:'推导新的力学结论 $F=ma$'}});assert.equal(edited.questions[0].stem,'推导新的力学结论 $F=ma$');assert.equal(edited.review,null);assert.equal(edited.statistics.total,20);
assert.throws(()=>reviseDraft(strictPaper,{number:1,patch:{points:20}}));assert.throws(()=>reviseDraft(strictPaper,{number:1,patch:{topic:'热学'}}));assert.throws(()=>reviseDraft(strictPaper,{number:1,patch:{sources:[]}}));assert.throws(()=>reviseDraft(strictPaper,{number:1,patch:{stem:strictPaper.questions[1].stem}}));assert.throws(()=>reviseDraft(mixed,{number:1,patch:{stem:'更改正式题'}}));assert.throws(()=>reviseDraft(mixed,{number:2,swapWith:1}));
const reorderedDraft=reviseDraft(strictPaper,{number:1,swapWith:2});assert.equal(reorderedDraft.questions[0].stem,strictPaper.questions[1].stem);assert.equal(reorderedDraft.questions[0].number,1);
const snapshot=editSnapshot(strictPaper,'原审核');assert.equal(snapshot.paper.questions[0].stem,strictPaper.questions[0].stem);assert.equal(snapshot.receipt,'原审核');
console.log('AI编辑、严格约束、认证题只读、重算与撤销回归通过');


{
 const original={name:'source.pdf'},replacement={name:'source.pdf'};
 let state={revision:0,fields:{consent:true,endpoint:'https://example.org/v1/chat/completions',key:'fixture-key',vision:true,notes:'fixture'},files:[original]};
 const read=()=>state;
 const controller=new AbortController(),auth=captureExamAuthorization(read,controller.signal);
 assert.ok(Object.isFrozen(auth.fields)&&Object.isFrozen(auth.files));
 assert.equal(auth.files[0],original);auth.assertCurrent();
 const before=state;
 for(const next of [{...before,revision:1},{...before,files:[replacement]},{...before,fields:{...before.fields,vision:false}},{...before,fields:{...before.fields,key:'changed'}},{...before,fields:{...before.fields,consent:false}},{...before,fields:{...before.fields,notes:'different'}}]){
  state=next;assert.throws(auth.assertCurrent,/授权已变化/);
 }
 state=before;controller.abort();assert.throws(auth.assertCurrent,/abort/i);
 state={...before,fields:{...before.fields,consent:false}};assert.throws(()=>captureExamAuthorization(read),/授权已变化/);
}

// Preserve historical cross-response model-label guard using the shared challenge.
{
 const run=(labels,answer='XYZ',options={})=>probeModel(model,{nonce:'ABC',image:'fixture',expected:'XYZ',request:async({messages,onMetadata,probeBudget})=>{assert.equal(probeBudget,256);const text=typeof messages[1].content==='string';onMetadata({model:labels[text?0:1]});return text?'ABC':answer},...options});
 const mismatch=await run(['text-model','vision-model']);
 assert.equal(mismatch.vision,'unknown');assert.equal(mismatch.modelLabelsDiffer,true);assert.equal(mismatch.visionReportedModel,'vision-model');
 assert.equal(resolveVision({main:model,probe:mismatch}).route,'text');assert.equal(resolveVision({main:model,probe:mismatch,helper:{}}).route,'helper');
 const matched=await run(['m','m']);assert.equal(matched.vision,'yes');assert.equal(matched.modelLabelsDiffer,false);
 const missing=await run([undefined,undefined]);assert.equal(missing.vision,'yes');assert.equal(missing.modelLabelsDiffer,false);
 assert.equal((await run(['m','m'],'wrong')).vision,'unknown');
 const noImage=await run(['m','m'],'XYZ',{image:null});assert.equal(noImage.vision,'unknown');assert.equal(noImage.visionReportedModel,'');
 let current=true;await assert.rejects(probeModel(model,{nonce:'ABC',image:'fixture',expected:'XYZ',assertCurrent:()=>{if(!current)throw Error('stale')},request:async()=>{current=false;return 'ABC'}}),/stale/);
 console.log('PASS: historical cross-response model label guard, compatible routes and stale authorization');
}
,'比较 $ab

import {blueprintTemplate,readBlueprint,plannedRows,blueprintAudit,answerSheetSpec} from '../cloudflare-rh/src/ai-exam-blueprint.js';
const rowConfig={...c,groups:[{...c.groups[0],topic:'力学',low:4,high:4}]};
const strictPaper=validate(JSON.stringify(raw),rowConfig,s);assert.equal(strictPaper.config.groups[0].topic,'力学');
for(const patch of [{topic:'热学'},{difficulty:5}])assert.throws(()=>validate(JSON.stringify({...raw,questions:[{...q,...patch},raw.questions[1]]}),rowConfig,s));
assert.throws(()=>config({...rowConfig,groups:[{...rowConfig.groups[0],low:2}]}));
const rowGroups=[{...rowConfig.groups[0],bankCount:1}];
const formTemplate=blueprintTemplate(rowConfig,rowGroups,{track:'physics',subject:'physics',topics:['力学']});assert.deepEqual(readBlueprint(JSON.stringify(formTemplate)),formTemplate);
assert.throws(()=>readBlueprint(JSON.stringify({...formTemplate,key:'secret'})));
assert.throws(()=>readBlueprint(JSON.stringify({...formTemplate,exam:{...formTemplate.exam,groups:[{...rowGroups[0],bankCount:3}]}})));
assert.equal(plannedRows(rowConfig,rowGroups)[0].points,20);
const exactPlan=hybridPlan(rowConfig,rowGroups,'physics','physics','strict');
assert.equal(exactPlan.ai.groups[0].topic,'力学');assert.equal(exactPlan.bankRows[0].high,4);
assert.throws(()=>verifyBankResponse({...cert,paper:{...cert.paper,questions:[{...cert.paper.questions[0],topic:'热学'}]}},exactPlan));
const actual=blueprintAudit(strictPaper);assert.equal(actual.pass,true);assert.equal(actual.topics[0].cells[3].points,20);
assert.equal(blueprintAudit({...strictPaper,questions:[{...strictPaper.questions[0],topic:'热学'},strictPaper.questions[1]]}).pass,false);
const sheet=answerSheetSpec(practicePaper);assert.ok(sheet.blocks.some(x=>x.text?.includes('□ A')));assert.ok(sheet.blocks.some(x=>x.text?.includes('□ 正确')));assert.ok(!JSON.stringify(sheet).includes('参考解析'));assert.ok(!JSON.stringify(sheet).includes(practicePaper.questions[0].stem));
console.log('商业化细目表、模板往返、正式题约束、知识矩阵及独立答题卡回归通过');

assert.equal(exactPlan.bank.groups[0].topic,'力学');assert.equal(exactPlan.bank.groups[0].difficultyMin,4);assert.equal(exactPlan.bank.groups[0].difficultyMax,4);

import {reviseDraft,editSnapshot} from '../cloudflare-rh/src/ai-exam-edit.js';
const edited=reviseDraft(strictPaper,{number:1,patch:{stem:'推导新的力学结论 $F=ma$'}});assert.equal(edited.questions[0].stem,'推导新的力学结论 $F=ma$');assert.equal(edited.review,null);assert.equal(edited.statistics.total,20);
assert.throws(()=>reviseDraft(strictPaper,{number:1,patch:{points:20}}));assert.throws(()=>reviseDraft(strictPaper,{number:1,patch:{topic:'热学'}}));assert.throws(()=>reviseDraft(strictPaper,{number:1,patch:{sources:[]}}));assert.throws(()=>reviseDraft(strictPaper,{number:1,patch:{stem:strictPaper.questions[1].stem}}));assert.throws(()=>reviseDraft(mixed,{number:1,patch:{stem:'更改正式题'}}));assert.throws(()=>reviseDraft(mixed,{number:2,swapWith:1}));
const reorderedDraft=reviseDraft(strictPaper,{number:1,swapWith:2});assert.equal(reorderedDraft.questions[0].stem,strictPaper.questions[1].stem);assert.equal(reorderedDraft.questions[0].number,1);
const snapshot=editSnapshot(strictPaper,'原审核');assert.equal(snapshot.paper.questions[0].stem,strictPaper.questions[0].stem);assert.equal(snapshot.receipt,'原审核');
console.log('AI编辑、严格约束、认证题只读、重算与撤销回归通过');


{
 const original={name:'source.pdf'},replacement={name:'source.pdf'};
 let state={revision:0,fields:{consent:true,endpoint:'https://example.org/v1/chat/completions',key:'fixture-key',vision:true,notes:'fixture'},files:[original]};
 const read=()=>state;
 const controller=new AbortController(),auth=captureExamAuthorization(read,controller.signal);
 assert.ok(Object.isFrozen(auth.fields)&&Object.isFrozen(auth.files));
 assert.equal(auth.files[0],original);auth.assertCurrent();
 const before=state;
 for(const next of [{...before,revision:1},{...before,files:[replacement]},{...before,fields:{...before.fields,vision:false}},{...before,fields:{...before.fields,key:'changed'}},{...before,fields:{...before.fields,consent:false}},{...before,fields:{...before.fields,notes:'different'}}]){
  state=next;assert.throws(auth.assertCurrent,/授权已变化/);
 }
 state=before;controller.abort();assert.throws(auth.assertCurrent,/abort/i);
 state={...before,fields:{...before.fields,consent:false}};assert.throws(()=>captureExamAuthorization(read),/授权已变化/);
}

// Preserve historical cross-response model-label guard using the shared challenge.
{
 const run=(labels,answer='XYZ',options={})=>probeModel(model,{nonce:'ABC',image:'fixture',expected:'XYZ',request:async({messages,onMetadata,probeBudget})=>{assert.equal(probeBudget,256);const text=typeof messages[1].content==='string';onMetadata({model:labels[text?0:1]});return text?'ABC':answer},...options});
 const mismatch=await run(['text-model','vision-model']);
 assert.equal(mismatch.vision,'unknown');assert.equal(mismatch.modelLabelsDiffer,true);assert.equal(mismatch.visionReportedModel,'vision-model');
 assert.equal(resolveVision({main:model,probe:mismatch}).route,'text');assert.equal(resolveVision({main:model,probe:mismatch,helper:{}}).route,'helper');
 const matched=await run(['m','m']);assert.equal(matched.vision,'yes');assert.equal(matched.modelLabelsDiffer,false);
 const missing=await run([undefined,undefined]);assert.equal(missing.vision,'yes');assert.equal(missing.modelLabelsDiffer,false);
 assert.equal((await run(['m','m'],'wrong')).vision,'unknown');
 const noImage=await run(['m','m'],'XYZ',{image:null});assert.equal(noImage.vision,'unknown');assert.equal(noImage.visionReportedModel,'');
 let current=true;await assert.rejects(probeModel(model,{nonce:'ABC',image:'fixture',expected:'XYZ',assertCurrent:()=>{if(!current)throw Error('stale')},request:async()=>{current=false;return 'ABC'}}),/stale/);
 console.log('PASS: historical cross-response model label guard, compatible routes and stale authorization');
}
]
 ];
 for(const [a,b] of variants){
  const first={...q,stem:a},second={...q,stem:b};
  const paper=check({...raw,questions:[first,second]});
  assert.equal(paper.questions.length,2);
  const other=check({...raw,questions:[{...q,stem:b},{...q,stem:'独立题乙'}]});
  const left=check({...raw,questions:[{...q,stem:a},{...q,stem:'独立题甲'}]});
  assert.ok(verifyPair(left,other).scope.includes('未核验'));
 }
 for(const [a,b] of [['求 $x-1

import {blueprintTemplate,readBlueprint,plannedRows,blueprintAudit,answerSheetSpec} from '../cloudflare-rh/src/ai-exam-blueprint.js';
const rowConfig={...c,groups:[{...c.groups[0],topic:'力学',low:4,high:4}]};
const strictPaper=validate(JSON.stringify(raw),rowConfig,s);assert.equal(strictPaper.config.groups[0].topic,'力学');
for(const patch of [{topic:'热学'},{difficulty:5}])assert.throws(()=>validate(JSON.stringify({...raw,questions:[{...q,...patch},raw.questions[1]]}),rowConfig,s));
assert.throws(()=>config({...rowConfig,groups:[{...rowConfig.groups[0],low:2}]}));
const rowGroups=[{...rowConfig.groups[0],bankCount:1}];
const formTemplate=blueprintTemplate(rowConfig,rowGroups,{track:'physics',subject:'physics',topics:['力学']});assert.deepEqual(readBlueprint(JSON.stringify(formTemplate)),formTemplate);
assert.throws(()=>readBlueprint(JSON.stringify({...formTemplate,key:'secret'})));
assert.throws(()=>readBlueprint(JSON.stringify({...formTemplate,exam:{...formTemplate.exam,groups:[{...rowGroups[0],bankCount:3}]}})));
assert.equal(plannedRows(rowConfig,rowGroups)[0].points,20);
const exactPlan=hybridPlan(rowConfig,rowGroups,'physics','physics','strict');
assert.equal(exactPlan.ai.groups[0].topic,'力学');assert.equal(exactPlan.bankRows[0].high,4);
assert.throws(()=>verifyBankResponse({...cert,paper:{...cert.paper,questions:[{...cert.paper.questions[0],topic:'热学'}]}},exactPlan));
const actual=blueprintAudit(strictPaper);assert.equal(actual.pass,true);assert.equal(actual.topics[0].cells[3].points,20);
assert.equal(blueprintAudit({...strictPaper,questions:[{...strictPaper.questions[0],topic:'热学'},strictPaper.questions[1]]}).pass,false);
const sheet=answerSheetSpec(practicePaper);assert.ok(sheet.blocks.some(x=>x.text?.includes('□ A')));assert.ok(sheet.blocks.some(x=>x.text?.includes('□ 正确')));assert.ok(!JSON.stringify(sheet).includes('参考解析'));assert.ok(!JSON.stringify(sheet).includes(practicePaper.questions[0].stem));
console.log('商业化细目表、模板往返、正式题约束、知识矩阵及独立答题卡回归通过');

assert.equal(exactPlan.bank.groups[0].topic,'力学');assert.equal(exactPlan.bank.groups[0].difficultyMin,4);assert.equal(exactPlan.bank.groups[0].difficultyMax,4);

import {reviseDraft,editSnapshot} from '../cloudflare-rh/src/ai-exam-edit.js';
const edited=reviseDraft(strictPaper,{number:1,patch:{stem:'推导新的力学结论 $F=ma$'}});assert.equal(edited.questions[0].stem,'推导新的力学结论 $F=ma$');assert.equal(edited.review,null);assert.equal(edited.statistics.total,20);
assert.throws(()=>reviseDraft(strictPaper,{number:1,patch:{points:20}}));assert.throws(()=>reviseDraft(strictPaper,{number:1,patch:{topic:'热学'}}));assert.throws(()=>reviseDraft(strictPaper,{number:1,patch:{sources:[]}}));assert.throws(()=>reviseDraft(strictPaper,{number:1,patch:{stem:strictPaper.questions[1].stem}}));assert.throws(()=>reviseDraft(mixed,{number:1,patch:{stem:'更改正式题'}}));assert.throws(()=>reviseDraft(mixed,{number:2,swapWith:1}));
const reorderedDraft=reviseDraft(strictPaper,{number:1,swapWith:2});assert.equal(reorderedDraft.questions[0].stem,strictPaper.questions[1].stem);assert.equal(reorderedDraft.questions[0].number,1);
const snapshot=editSnapshot(strictPaper,'原审核');assert.equal(snapshot.paper.questions[0].stem,strictPaper.questions[0].stem);assert.equal(snapshot.receipt,'原审核');
console.log('AI编辑、严格约束、认证题只读、重算与撤销回归通过');


{
 const original={name:'source.pdf'},replacement={name:'source.pdf'};
 let state={revision:0,fields:{consent:true,endpoint:'https://example.org/v1/chat/completions',key:'fixture-key',vision:true,notes:'fixture'},files:[original]};
 const read=()=>state;
 const controller=new AbortController(),auth=captureExamAuthorization(read,controller.signal);
 assert.ok(Object.isFrozen(auth.fields)&&Object.isFrozen(auth.files));
 assert.equal(auth.files[0],original);auth.assertCurrent();
 const before=state;
 for(const next of [{...before,revision:1},{...before,files:[replacement]},{...before,fields:{...before.fields,vision:false}},{...before,fields:{...before.fields,key:'changed'}},{...before,fields:{...before.fields,consent:false}},{...before,fields:{...before.fields,notes:'different'}}]){
  state=next;assert.throws(auth.assertCurrent,/授权已变化/);
 }
 state=before;controller.abort();assert.throws(auth.assertCurrent,/abort/i);
 state={...before,fields:{...before.fields,consent:false}};assert.throws(()=>captureExamAuthorization(read),/授权已变化/);
}

// Preserve historical cross-response model-label guard using the shared challenge.
{
 const run=(labels,answer='XYZ',options={})=>probeModel(model,{nonce:'ABC',image:'fixture',expected:'XYZ',request:async({messages,onMetadata,probeBudget})=>{assert.equal(probeBudget,256);const text=typeof messages[1].content==='string';onMetadata({model:labels[text?0:1]});return text?'ABC':answer},...options});
 const mismatch=await run(['text-model','vision-model']);
 assert.equal(mismatch.vision,'unknown');assert.equal(mismatch.modelLabelsDiffer,true);assert.equal(mismatch.visionReportedModel,'vision-model');
 assert.equal(resolveVision({main:model,probe:mismatch}).route,'text');assert.equal(resolveVision({main:model,probe:mismatch,helper:{}}).route,'helper');
 const matched=await run(['m','m']);assert.equal(matched.vision,'yes');assert.equal(matched.modelLabelsDiffer,false);
 const missing=await run([undefined,undefined]);assert.equal(missing.vision,'yes');assert.equal(missing.modelLabelsDiffer,false);
 assert.equal((await run(['m','m'],'wrong')).vision,'unknown');
 const noImage=await run(['m','m'],'XYZ',{image:null});assert.equal(noImage.vision,'unknown');assert.equal(noImage.visionReportedModel,'');
 let current=true;await assert.rejects(probeModel(model,{nonce:'ABC',image:'fixture',expected:'XYZ',assertCurrent:()=>{if(!current)throw Error('stale')},request:async()=>{current=false;return 'ABC'}}),/stale/);
 console.log('PASS: historical cross-response model label guard, compatible routes and stale authorization');
}
,' 求   $x-1$ '],['计算 Ａ＋Ｂ','计算 A+B'],['计算 café','计算 cafe\u0301']]){
  assert.throws(()=>check({...raw,questions:[{...q,stem:a},{...q,stem:b}]}),/重复/);
  const left=check({...raw,questions:[{...q,stem:a},{...q,stem:'独立题甲'}]});
  const right=check({...raw,questions:[{...q,stem:b},{...q,stem:'独立题乙'}]});
  assert.throws(()=>verifyPair(left,right),/重复/);
 }
}
console.log('数学符号保真去重：卷内和A/B卷一致性回归通过');

import {blueprintTemplate,readBlueprint,plannedRows,blueprintAudit,answerSheetSpec} from '../cloudflare-rh/src/ai-exam-blueprint.js';
const rowConfig={...c,groups:[{...c.groups[0],topic:'力学',low:4,high:4}]};
const strictPaper=validate(JSON.stringify(raw),rowConfig,s);assert.equal(strictPaper.config.groups[0].topic,'力学');
for(const patch of [{topic:'热学'},{difficulty:5}])assert.throws(()=>validate(JSON.stringify({...raw,questions:[{...q,...patch},raw.questions[1]]}),rowConfig,s));
assert.throws(()=>config({...rowConfig,groups:[{...rowConfig.groups[0],low:2}]}));
const rowGroups=[{...rowConfig.groups[0],bankCount:1}];
const formTemplate=blueprintTemplate(rowConfig,rowGroups,{track:'physics',subject:'physics',topics:['力学']});assert.deepEqual(readBlueprint(JSON.stringify(formTemplate)),formTemplate);
assert.throws(()=>readBlueprint(JSON.stringify({...formTemplate,key:'secret'})));
assert.throws(()=>readBlueprint(JSON.stringify({...formTemplate,exam:{...formTemplate.exam,groups:[{...rowGroups[0],bankCount:3}]}})));
assert.equal(plannedRows(rowConfig,rowGroups)[0].points,20);
const exactPlan=hybridPlan(rowConfig,rowGroups,'physics','physics','strict');
assert.equal(exactPlan.ai.groups[0].topic,'力学');assert.equal(exactPlan.bankRows[0].high,4);
assert.throws(()=>verifyBankResponse({...cert,paper:{...cert.paper,questions:[{...cert.paper.questions[0],topic:'热学'}]}},exactPlan));
const actual=blueprintAudit(strictPaper);assert.equal(actual.pass,true);assert.equal(actual.topics[0].cells[3].points,20);
assert.equal(blueprintAudit({...strictPaper,questions:[{...strictPaper.questions[0],topic:'热学'},strictPaper.questions[1]]}).pass,false);
const sheet=answerSheetSpec(practicePaper);assert.ok(sheet.blocks.some(x=>x.text?.includes('□ A')));assert.ok(sheet.blocks.some(x=>x.text?.includes('□ 正确')));assert.ok(!JSON.stringify(sheet).includes('参考解析'));assert.ok(!JSON.stringify(sheet).includes(practicePaper.questions[0].stem));
console.log('商业化细目表、模板往返、正式题约束、知识矩阵及独立答题卡回归通过');

assert.equal(exactPlan.bank.groups[0].topic,'力学');assert.equal(exactPlan.bank.groups[0].difficultyMin,4);assert.equal(exactPlan.bank.groups[0].difficultyMax,4);

import {reviseDraft,editSnapshot} from '../cloudflare-rh/src/ai-exam-edit.js';
const edited=reviseDraft(strictPaper,{number:1,patch:{stem:'推导新的力学结论 $F=ma$'}});assert.equal(edited.questions[0].stem,'推导新的力学结论 $F=ma$');assert.equal(edited.review,null);assert.equal(edited.statistics.total,20);
assert.throws(()=>reviseDraft(strictPaper,{number:1,patch:{points:20}}));assert.throws(()=>reviseDraft(strictPaper,{number:1,patch:{topic:'热学'}}));assert.throws(()=>reviseDraft(strictPaper,{number:1,patch:{sources:[]}}));assert.throws(()=>reviseDraft(strictPaper,{number:1,patch:{stem:strictPaper.questions[1].stem}}));assert.throws(()=>reviseDraft(mixed,{number:1,patch:{stem:'更改正式题'}}));assert.throws(()=>reviseDraft(mixed,{number:2,swapWith:1}));
const reorderedDraft=reviseDraft(strictPaper,{number:1,swapWith:2});assert.equal(reorderedDraft.questions[0].stem,strictPaper.questions[1].stem);assert.equal(reorderedDraft.questions[0].number,1);
const snapshot=editSnapshot(strictPaper,'原审核');assert.equal(snapshot.paper.questions[0].stem,strictPaper.questions[0].stem);assert.equal(snapshot.receipt,'原审核');
console.log('AI编辑、严格约束、认证题只读、重算与撤销回归通过');


{
 const original={name:'source.pdf'},replacement={name:'source.pdf'};
 let state={revision:0,fields:{consent:true,endpoint:'https://example.org/v1/chat/completions',key:'fixture-key',vision:true,notes:'fixture'},files:[original]};
 const read=()=>state;
 const controller=new AbortController(),auth=captureExamAuthorization(read,controller.signal);
 assert.ok(Object.isFrozen(auth.fields)&&Object.isFrozen(auth.files));
 assert.equal(auth.files[0],original);auth.assertCurrent();
 const before=state;
 for(const next of [{...before,revision:1},{...before,files:[replacement]},{...before,fields:{...before.fields,vision:false}},{...before,fields:{...before.fields,key:'changed'}},{...before,fields:{...before.fields,consent:false}},{...before,fields:{...before.fields,notes:'different'}}]){
  state=next;assert.throws(auth.assertCurrent,/授权已变化/);
 }
 state=before;controller.abort();assert.throws(auth.assertCurrent,/abort/i);
 state={...before,fields:{...before.fields,consent:false}};assert.throws(()=>captureExamAuthorization(read),/授权已变化/);
}

// Preserve historical cross-response model-label guard using the shared challenge.
{
 const run=(labels,answer='XYZ',options={})=>probeModel(model,{nonce:'ABC',image:'fixture',expected:'XYZ',request:async({messages,onMetadata,probeBudget})=>{assert.equal(probeBudget,256);const text=typeof messages[1].content==='string';onMetadata({model:labels[text?0:1]});return text?'ABC':answer},...options});
 const mismatch=await run(['text-model','vision-model']);
 assert.equal(mismatch.vision,'unknown');assert.equal(mismatch.modelLabelsDiffer,true);assert.equal(mismatch.visionReportedModel,'vision-model');
 assert.equal(resolveVision({main:model,probe:mismatch}).route,'text');assert.equal(resolveVision({main:model,probe:mismatch,helper:{}}).route,'helper');
 const matched=await run(['m','m']);assert.equal(matched.vision,'yes');assert.equal(matched.modelLabelsDiffer,false);
 const missing=await run([undefined,undefined]);assert.equal(missing.vision,'yes');assert.equal(missing.modelLabelsDiffer,false);
 assert.equal((await run(['m','m'],'wrong')).vision,'unknown');
 const noImage=await run(['m','m'],'XYZ',{image:null});assert.equal(noImage.vision,'unknown');assert.equal(noImage.visionReportedModel,'');
 let current=true;await assert.rejects(probeModel(model,{nonce:'ABC',image:'fixture',expected:'XYZ',assertCurrent:()=>{if(!current)throw Error('stale')},request:async()=>{current=false;return 'ABC'}}),/stale/);
 console.log('PASS: historical cross-response model label guard, compatible routes and stale authorization');
}
