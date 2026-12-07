import {config,KINDS} from './ai-exam-core.js';
import {TRACK_SUBJECTS,hybridPlan} from './ai-exam-hybrid.js';
const SCHEMA='rhmath-exam-blueprint-v1';
function record(x,keys,label){if(!x||typeof x!=='object'||Array.isArray(x)||Object.keys(x).some(k=>!keys.includes(k)))throw Error(label+'结构无效')}
export function blueprintTemplate(exam,groups,bank){
 const c=config(exam);
 if(!Array.isArray(groups)||groups.length!==c.groups.length)throw Error('细目表行数不符');
 record(bank,['track','subject','topics'],'题库配置');
 if(!Object.hasOwn(TRACK_SUBJECTS,bank.track)||!TRACK_SUBJECTS[bank.track].includes(bank.subject)||!Array.isArray(bank.topics)||bank.topics.length>20||bank.topics.some(x=>typeof x!=='string'||!x.trim()||x.length>100))throw Error('题库配置无效');
 const rows=c.groups.map((g,i)=>{const raw=groups[i],n=raw?.bankCount;if(raw?.kind!==g.kind||raw.count!==g.count||raw.points!==g.points||!Number.isSafeInteger(n)||n<0||n>g.count)throw Error('细目表正式题量无效');return {...g,bankCount:n}});
 hybridPlan(c,rows,bank.track,bank.subject,'blueprint-check',bank.topics);
 return {schema:SCHEMA,exam:{subject:c.subject,language:c.language,instruction:c.instruction,duration:c.duration,low:c.low,high:c.high,mode:c.mode,groups:rows},bank:{track:bank.track,subject:bank.subject,topics:[...new Set(bank.topics.map(x=>x.trim()))]}};
}
export function readBlueprint(raw){
 if(typeof raw!=='string'||raw.length>32768)throw Error('卷式模板超限');
 let v;try{v=JSON.parse(raw)}catch{throw Error('卷式模板不是JSON')}
 record(v,['schema','exam','bank'],'模板');if(v.schema!==SCHEMA)throw Error('卷式模板版本不支持');
 record(v.exam,['subject','language','instruction','duration','low','high','mode','groups'],'考试');
 if(!Array.isArray(v.exam.groups))throw Error('卷式缺少细目表');
 for(const g of v.exam.groups)record(g,['kind','count','points','topic','low','high','bankCount'],'细目表行');
 return blueprintTemplate(v.exam,v.exam.groups,v.bank);
}
export function plannedRows(exam,groups){
 const c=config(exam);if(groups.length!==c.groups.length)throw Error('细目表行数不符');
 return c.groups.map((g,i)=>{const n=groups[i].bankCount;if(!Number.isSafeInteger(n)||n<0||n>g.count)throw Error('正式题量超出该行题量');return {row:i+1,kind:g.kind,topic:g.topic||'不限',low:g.low,high:g.high,count:g.count,points:g.count*g.points,bank:n,ai:g.count-n}});
}
export function blueprintAudit(paper){
 const c=config(paper.config),questions=paper.questions;
 if(!Array.isArray(questions)||questions.length!==c.count)throw Error('实际细目表题量不符');
 const rows=[],matrix=new Map();let pos=0;
 for(const [i,g] of c.groups.entries()){
  const qs=questions.slice(pos,pos+g.count);pos+=g.count;
  const issues=qs.filter(q=>q.kind!==g.kind||q.points!==g.points||q.difficulty<g.low||q.difficulty>g.high||g.topic&&q.topic!==g.topic).map(q=>q.number);
  const points=qs.reduce((n,q)=>n+q.points,0);
  rows.push({row:i+1,kind:g.kind,topic:g.topic||'不限',low:g.low,high:g.high,targetCount:g.count,targetPoints:g.count*g.points,actualCount:qs.length,actualPoints:points,bank:qs.filter(q=>q.provenance?.origin==='certified_bank').length,ai:qs.filter(q=>q.provenance?.origin!=='certified_bank').length,issues,pass:!issues.length&&points===g.count*g.points});
 }
 for(const q of questions){if(!Number.isInteger(q.difficulty)||q.difficulty<1||q.difficulty>5)throw Error('实际难度无效');if(!matrix.has(q.topic))matrix.set(q.topic,Array.from({length:5},()=>({count:0,points:0})));const cell=matrix.get(q.topic)[q.difficulty-1];cell.count++;cell.points+=q.points}
 const topics=[...matrix].map(([topic,cells])=>({topic,cells,count:cells.reduce((n,x)=>n+x.count,0),points:cells.reduce((n,x)=>n+x.points,0)}));
 return {schema:'rhmath-exam-blueprint-audit-v1',rows,topics,pass:rows.every(x=>x.pass),scope:'核对结构与标注，非知识内容真实性、实际难度或考纲认证'};
}
export function answerSheetSpec(paper){
 const c=config(paper.config),blocks=[{kind:'paragraph',text:'姓名：________________  班级：________________  学号：________________'},{kind:'paragraph',text:'满分 '+c.total+' 分；考试时间 '+c.duration+' 分钟。请按题号作答。'}];
 if(paper.questions.length!==c.count)throw Error('答题卡题量不匹配');
 for(const q of paper.questions){
  const objective=['single','multiple','truefalse'].includes(q.kind);
  blocks.push({kind:'heading',text:q.number+'. '+KINDS[q.kind]+'（'+q.points+'分）'});
  if(objective)blocks.push({kind:'paragraph',text:q.kind==='truefalse'?'□ 正确    □ 错误':'□ A    □ B    □ C    □ D'});
  else{const lines=q.kind==='blank'?1:Math.min(5,Math.max(2,Math.ceil(q.points/5)));for(let n=0;n<lines;n++)blocks.push({kind:'paragraph',text:'____________________________________________________________'})}
 }
 if(blocks.length>150)throw Error('答题卡超过当前Word段落上限，请分卷生成');
 return {title:'考试答题卡',blocks,theme:'academic',pageNumbers:true,footer:'RHMath · 本答题卡不含参考答案；非机器光学阅卷模板'};
}
