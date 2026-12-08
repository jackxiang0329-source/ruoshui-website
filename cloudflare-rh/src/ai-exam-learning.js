import {KINDS,texText} from './ai-exam-core.js';
// Exact blueprint and disjoint normalized stems/IDs, not psychometric equivalence.
export function verifyPair(a,b){
 if(a.statistics.total!==b.statistics.total||a.statistics.count!==b.statistics.count||JSON.stringify(a.config.groups)!==JSON.stringify(b.config.groups)||a.config.duration!==b.config.duration||a.config.low!==b.config.low||a.config.high!==b.config.high)throw Error('A/B卷配置不一致');
 const normal=s=>s.normalize('NFKC').toLowerCase().replace(/[\p{P}\p{Z}\s]/gu,'');
 const stems=new Set(a.questions.map(q=>normal(q.stem))),ids=new Set(a.questions.map(q=>q.provenance?.questionId).filter(Boolean));
 if(b.questions.some(q=>stems.has(normal(q.stem))||q.provenance?.questionId&&ids.has(q.provenance.questionId)))throw Error('B卷与A卷有重复题，不交付B卷，也不自动重试');
 return {scope:'同卷式、难度范围、题量、分值、时间且无规范化重复题；未核验难度等值或同构题',a:a.statistics,b:b.statistics};
}
export function wordSpec(p,answers=false){
 const blocks=[],text=s=>{for(const row of s.split(/\r?\n/)){const chars=Array.from(row.trim());for(let i=0;i<chars.length;i+=900)blocks.push({kind:'paragraph',text:chars.slice(i,i+900).join('')})}};
 const content=s=>{
  texText(s); // fail closed on unsupported math and unmatched delimiters
  const re=/\\\[([\s\S]*?)\\\]|\\\(([\s\S]*?)\\\)|\$\$([\s\S]*?)\$\$|\$([^$\n]+)\$/g;let pos=0;
  for(const m of s.matchAll(re)){text(s.slice(pos,m.index));const body=m.slice(1).find(x=>x!==undefined);if(body.length>4000)throw Error('单个Word公式超过4000字符');blocks.push({kind:'equation',latex:body});pos=m.index+m[0].length}text(s.slice(pos));
 };
 content(p.title);text('AI模拟卷 · 待人工复核 · '+p.statistics.total+'分 / '+p.config.duration+'分钟');
 for(const q of p.questions){blocks.push({kind:'heading',text:q.number+'. '+KINDS[q.kind]+'（'+q.points+'分）'});content(q.stem);q.options.forEach((v,i)=>content(String.fromCharCode(65+i)+'. '+v));if(answers){content('答案：'+q.answer);content('解析：'+q.explanation);q.rubric.forEach(x=>content('评分（'+x.points+'分）：'+x.criterion))}else if(!q.options.length)text('答：________________________________')}
 if(blocks.length>150)throw Error('Word文稿超过150段，请减少题量；不截断正文或公式');
 return {title:answers?'参考答案、解析与评分':'模拟试题卷',blocks,theme:'academic',pageNumbers:true,footer:'待人工复核 · RHMath'};
}
const objective=q=>['single','multiple','truefalse'].includes(q.kind);
export function gradePractice(p,answers,elapsedSeconds){
 if(!Number.isSafeInteger(elapsedSeconds)||elapsedSeconds<0||elapsedSeconds>p.config.duration*60)throw Error('作答时间无效');
 if(!answers||typeof answers!=='object'||Array.isArray(answers)||Object.keys(answers).some(k=>!p.questions.some(q=>String(q.number)===k)))throw Error('作答编号无效');
 let earned=0,objectiveMax=0,pendingMax=0;
 const byTopic=Object.create(null),wrong=[],manual=[],items=[];
 for(const q of p.questions){const a=answers[q.number]??'';if(typeof a!=='string'||a.length>12000)throw Error('作答超限');
 const topic=byTopic[q.topic]??={objectiveMax:0,earned:0,pendingMax:0,wrong:0,unanswered:0};
 if(!objective(q)){pendingMax+=q.points;topic.pendingMax+=q.points;const entry={number:q.number,topic:q.topic,answer:a,max:q.points,status:'manual',stem:q.stem,reference:q.answer,rubric:q.rubric};manual.push(entry);items.push({number:q.number,status:'manual',points:null,max:q.points});continue}
 let answer=a.trim();if(q.kind==='multiple'&&/^[A-D]+$/.test(answer))answer=[...new Set(answer)].sort().join('');
 const correct=answer!==''&&answer===q.answer;objectiveMax+=q.points;topic.objectiveMax+=q.points;const points=correct?q.points:0;earned+=points;topic.earned+=points;
 const status=correct?'correct':answer?'incorrect':'unanswered';items.push({number:q.number,status,points,max:q.points});
 if(!correct){topic[answer?'wrong':'unanswered']++;wrong.push({number:q.number,topic:q.topic,stem:q.stem,options:q.options,answer,reference:q.answer,explanation:q.explanation,status})}
 }
 const focus=Object.entries(byTopic).filter(([,x])=>x.wrong||x.unanswered).sort((a,b)=>b[1].objectiveMax-b[1].earned-(a[1].objectiveMax-a[1].earned)).map(([topic,x])=>({topic,lost:x.objectiveMax-x.earned,advice:'复习该考点，核对错题解析与参考答案后重新练习'}));
 return {schema:'rhmath-local-practice-v1',status:'unofficial_practice',title:p.title,elapsedSeconds,earned,objectiveMax,pendingMax,total:p.statistics.total,items,byTopic,wrong,manual,focus,scope:'仅按当前待审答案核对客观题；主观题未计分，不代表正式考试成绩；不云同步'};
}

 // Only retry objective questions actually missed in the current in-memory practice.
 // Preserve original numbers and the original time limit; never change the source paper.
export function mistakePractice(p,report){
 if(!report||report.schema!=='rhmath-local-practice-v1'||report.status!=='unofficial_practice'||!Array.isArray(report.wrong)||!report.wrong.length)throw Error('没有可重练的客观错题或未答题');
 const seen=new Set(),byNumber=new Map(p.questions.map(q=>[q.number,q]));
 for(const item of report.wrong){
  const q=byNumber.get(item.number);
  if(!q||!objective(q)||seen.has(q.number)||!['incorrect','unanswered'].includes(item.status)||item.stem!==q.stem||item.reference!==q.answer||JSON.stringify(item.options)!==JSON.stringify(q.options))throw Error('错题记录与当前试卷不一致');
  seen.add(q.number);
 }
 const questions=p.questions.filter(q=>seen.has(q.number));
 return {...p,title:p.title,questions,statistics:{...p.statistics,count:questions.length,total:questions.reduce((sum,q)=>sum+q.points,0)}};
}

// A local correction chain tracks only objective scores and attempt counts, never answers.
export function practiceProgress(p,report,previous=null){
 const questions=p.questions.filter(objective),byNumber=new Map(questions.map(q=>[q.number,q]));
 const validStatus=s=>['correct','incorrect','unanswered'].includes(s);
 const bad=()=>{throw Error('练习进度与当前原卷或重练范围不一致')};
 if(!report||report.schema!=='rhmath-local-practice-v1'||report.status!=='unofficial_practice'||!Array.isArray(report.items))bad();
 if(previous&&(previous.schema!=='rhmath-practice-progress/1'||!Number.isSafeInteger(previous.rounds)||previous.rounds<1||previous.rounds>=Number.MAX_SAFE_INTEGER||!Array.isArray(previous.items)||previous.items.length!==questions.length||previous.items.some((x,i)=>x.number!==questions[i].number||x.max!==questions[i].points||!validStatus(x.initialStatus)||!validStatus(x.status)||!Number.isSafeInteger(x.attempts)||x.attempts<1||x.attempts>previous.rounds||x.initialStatus==='correct'&&(x.status!=='correct'||x.attempts!==1))))bad();
 const expected=new Set(previous?previous.items.filter(x=>x.status!=='correct').map(x=>x.number):questions.map(q=>q.number));
 const observed=new Map();
 for(const x of report.items){
  if(x.status==='manual'){if(previous||byNumber.has(x.number))bad();continue}
  const q=byNumber.get(x.number);
  if(!q||!expected.has(x.number)||observed.has(x.number)||!validStatus(x.status)||x.max!==q.points||x.points!==(x.status==='correct'?q.points:0))bad();
  observed.set(x.number,x.status);
 }
 if(observed.size!==expected.size||previous&&!expected.size)bad();
 const max=[...observed.keys()].reduce((n,k)=>n+byNumber.get(k).points,0),earned=[...observed].reduce((n,[k,s])=>n+(s==='correct'?byNumber.get(k).points:0),0);
 if(report.objectiveMax!==max||report.earned!==earned)bad();
 const items=questions.map((q,i)=>{
  const prior=previous?.items[i],status=observed.get(q.number);
  return prior?{number:q.number,max:q.points,initialStatus:prior.initialStatus,status:status??prior.status,attempts:prior.attempts+(status?1:0)}:{number:q.number,max:q.points,initialStatus:status,status,attempts:1};
 });
 const objectiveMax=items.reduce((n,x)=>n+x.max,0),initialEarned=items.reduce((n,x)=>n+(x.initialStatus==='correct'?x.max:0),0),latestEarned=items.reduce((n,x)=>n+(x.status==='correct'?x.max:0),0);
 const byTopic=new Map();
 for(let i=0;i<questions.length;i++){
  const topic=questions[i].topic,x=items[i];
  let t=byTopic.get(topic);if(!t){t={topic,objectiveMax:0,initialEarned:0,latestEarned:0,recoveredPoints:0,remaining:0,questions:0};byTopic.set(topic,t)}
  t.questions++;t.objectiveMax+=x.max;t.initialEarned+=x.initialStatus==='correct'?x.max:0;t.latestEarned+=x.status==='correct'?x.max:0;t.remaining+=x.status==='correct'?0:1;t.recoveredPoints=t.latestEarned-t.initialEarned;
 }
 const topics=[...byTopic.values()].sort((a,b)=>(b.objectiveMax-b.latestEarned)-(a.objectiveMax-a.latestEarned)||b.remaining-a.remaining);
 return {schema:'rhmath-practice-progress/1',topics,rounds:(previous?.rounds??0)+1,objectiveMax,initialEarned,latestEarned,recoveredPoints:latestEarned-initialEarned,remaining:items.filter(x=>x.status!=='correct').length,items,scope:'仅同一原卷连续本机练习的客观题累计纠错进度；不是单次考试成绩、长期掌握度或正式学习认证。'};
}

// Explicit allowlist for a separate learning summary: no question text, answers or per-question identifiers.
// Topic names and scores can still be personal; review before sharing.
export function practiceLearningSummary(progress){
 if(!progress||progress.schema!=='rhmath-practice-progress/1'||!Array.isArray(progress.topics))throw Error('尚无累计纠错进度');
 const fields=['objectiveMax','initialEarned','latestEarned','recoveredPoints','remaining'];
 const nonnegative=n=>Number.isSafeInteger(n)&&n>=0;
 const valid=x=>x&&fields.every(k=>nonnegative(x[k]))&&x.initialEarned<=x.latestEarned&&x.latestEarned<=x.objectiveMax&&x.recoveredPoints===x.latestEarned-x.initialEarned;
 if(!valid(progress)||!Number.isSafeInteger(progress.rounds)||progress.rounds<1||progress.topics.length>200)throw Error('累计纠错进度无效');
 const seen=new Set(),totals=Object.fromEntries(fields.map(k=>[k,0]));
 const topics=progress.topics.map(x=>{
  if(!valid(x)||typeof x.topic!=='string'||!x.topic.trim()||x.topic.length>160||seen.has(x.topic)||!nonnegative(x.questions)||x.questions<1||x.remaining>x.questions)throw Error('考点纠错进度无效');
  seen.add(x.topic);for(const k of fields)totals[k]+=x[k];
  return {topic:x.topic,questions:x.questions,...Object.fromEntries(fields.map(k=>[k,x[k]]))};
 });
 if(fields.some(k=>totals[k]!==progress[k]))throw Error('考点汇总与原卷进度不一致');
 return {schema:'rhmath-practice-learning-summary/1',rounds:progress.rounds,...Object.fromEntries(fields.map(k=>[k,progress[k]])),topics,scope:'仅本机同一原卷客观题累计纠错摘要；不含题干、答案、个人作答或正式成绩认证。考点与得分仍可能敏感，分享前请核对。'};
}
