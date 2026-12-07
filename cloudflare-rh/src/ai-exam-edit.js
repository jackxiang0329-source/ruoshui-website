import {validate,config,texText} from './ai-exam-core.js';
const fields=['stem','options','answer','explanation','rubric','topic','difficulty','sources'];
const bank=q=>q.provenance?.origin==='certified_bank';
export function reviseDraft(p,{number,patch,swapWith}){
 if(p?.schema!=='rhmath-ai-exam-draft-v1'||p.status!=='ai_draft_requires_human_review')throw Error('只允许编辑AI待审模拟卷');
 const c=config(p.config),items=p.questions,idx=number-1;
 if(!Number.isInteger(number)||number<1||number>c.count||!Array.isArray(items)||items.length!==c.count||bank(items[idx]))throw Error('认证题内容只读；请到正式组卷页换题或排序');
 let qs=items.map(q=>({...q}));
 if(swapWith!==undefined){
  const j=swapWith-1;if(!Number.isInteger(swapWith)||j<0||j>=qs.length||idx===j||bank(qs[j])||patch!==undefined)throw Error('仅允许互换AI题位置');
  [qs[idx],qs[j]]=[qs[j],qs[idx]];
 }else{
  if(!patch||typeof patch!=='object'||Array.isArray(patch)||!Object.keys(patch).length||Object.keys(patch).some(k=>!fields.includes(k)))throw Error('编辑字段无效；题型、分值和来源类型不可直接改动');
  qs[idx]={...qs[idx],...patch};
  for(const x of [qs[idx].stem,qs[idx].answer,qs[idx].explanation,...(Array.isArray(qs[idx].options)?qs[idx].options:[]),...(Array.isArray(qs[idx].rubric)?qs[idx].rubric.map(r=>r.criterion):[])])texText(x);
 }
 // Existing sources are represented by names/IDs only; no material is invented or sent.
 // Revalidate AI-only source references explicitly when mixed bank questions exist.
 const sources=p.sourceNames.map(x=>({id:x.id,name:x.name,text:'已登记资料编号；原资料未参与此次结构校验'}));
 if(c.mode==='grounded'&&qs.some(q=>!bank(q)&&(!Array.isArray(q.sources)||!q.sources.length)))throw Error('资料限定的AI题必须保留至少一个原资料编号');
 const checked=validate(JSON.stringify({title:p.title,summary:p.summary,questions:qs}),{...c,mode:'original'},sources);
 checked.config=c;checked.questions=checked.questions.map((q,i)=>({...q,...(qs[i].provenance?{provenance:qs[i].provenance}:{})}));
 if(p.bankReceipt){checked.bankReceipt=p.bankReceipt;checked.statistics.origins={certified_bank:checked.questions.filter(bank).length,ai_draft:checked.questions.filter(q=>!bank(q)).length}}
 checked.summary={overview:'试卷已人工编辑或调整顺序；下方考点统计由结构重新计算，原AI资料总结不再视为当前试卷总结。',keyPoints:[...new Set(checked.questions.map(q=>q.topic))],limitations:['旧模型复核已失效；请重新盲解并人工核对。原资料引用仅检查编号存在性，未重新核对语义。']};
 checked.review=null;
 return checked;
}
export function editSnapshot(p,receipt){return {paper:JSON.parse(JSON.stringify(p)),receipt:String(receipt||'').slice(0,8000)}}
