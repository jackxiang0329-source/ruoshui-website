import {certifiedItems,slotsOf,matches,makePins,verifyPaper} from './basket.js';
const SCHEMA='rhmath-certified-paper-reference-v1';
const string=(v,n,required=true)=>{if(typeof v!=='string'||v.length>n||required&&!v.trim()||/[\u0000-\u001f\u007f]/.test(v))throw Error('保存参数无效');return v};
const integer=(v,a,b)=>{if(!Number.isInteger(v)||v<a||v>b)throw Error('保存数值无效');return v};
const list=(v,n,max)=>{if(!Array.isArray(v)||v.length>n)throw Error('筛选参数无效');return v.map(x=>string(x,max))};
export function cleanReferenceConfig(c){
 if(!c||typeof c!=='object')throw Error('无卷式');
 const low=integer(c.difficultyMin,1,5),high=integer(c.difficultyMax,low,5);
 if(!Array.isArray(c.groups)||!c.groups.length||c.groups.length>12)throw Error('卷式组数无效');
 const out={track:string(c.track,40),seed:string(c.seed,60),duration:integer(c.duration,10,360),difficultyMin:low,difficultyMax:high,topics:list(c.topics??[],20,100),knowledgeCodes:list(c.knowledgeCodes??[],20,100),groups:c.groups.map(g=>({subject:string(g.subject,40),kind:string(g.kind,20),count:integer(g.count,1,30),points:integer(g.points,1,40),...(g.topic?{topic:string(g.topic,160)}:{}),...(g.difficultyMin!==undefined?{difficultyMin:integer(g.difficultyMin,low,high)}:{}),...(g.difficultyMax!==undefined?{difficultyMax:integer(g.difficultyMax,g.difficultyMin??low,high)}:{})}))};
 if(!/^[A-Za-z0-9_-]+$/.test(out.seed))throw Error('种子无效');
 const slots=slotsOf(out);
 if(!Array.isArray(c.pins)||c.pins.length!==slots.length)throw Error('版本必须锁定全部题目');
 const seen=new Set();
 out.pins=c.pins.map((p,i)=>{if(p.slot!==i+1||seen.has(p.id)||!/^[a-f0-9]{64}$/.test(p.contentSha256||''))throw Error('版本锁题回执无效');seen.add(p.id);return {slot:i+1,id:string(p.id,200),certificationId:integer(p.certificationId,1,Number.MAX_SAFE_INTEGER),contentSha256:p.contentSha256}});
 return out;
}
export function fullPinConfig(current,order,seed){
 const qs=certifiedItems({ok:true,paper:current.paper}),slots=slotsOf(current.config);
 if(!Array.isArray(order)||order.length!==qs.length||new Set(order).size!==qs.length||order.some(n=>!Number.isInteger(n)||n<1||n>qs.length))throw Error('排序必须为完整题号排列');
 const entries=order.map((n,i)=>({slot:i+1,item:qs[n-1]}));
 if(entries.some((e,i)=>!matches(e.item,slots[i],current.config)))throw Error('排序违反原细目表；只能在匹配题位之间移动');
 return cleanReferenceConfig({...current.config,seed,pins:makePins(current.config,entries)});
}
export function swapPositions(current,a,b,seed){const order=current.paper.questions.map(q=>q.number);if(!Number.isInteger(a)||!Number.isInteger(b)||a<1||b<1||a>order.length||b>order.length||a===b)throw Error('排序题位无效');[order[a-1],order[b-1]]=[order[b-1],order[a-1]];return fullPinConfig(current,order,seed)}
export function captureReference(current,{id,name,createdAt,favorite=false}){
 const cfg=fullPinConfig(current,current.paper.questions.map(q=>q.number),current.config.seed);
 return {schema:SCHEMA,id:string(id,80),name:string(name,100),createdAt:string(createdAt,40),favorite:favorite===true,config:cfg};
}
export function readReferences(raw){
 if(!raw)return [];if(typeof raw!=='string'||raw.length>300000)throw Error('版本库超限');
 const rows=JSON.parse(raw);if(!Array.isArray(rows)||rows.length>20)throw Error('最多20个保存版本');
 const seen=new Set();return rows.map(v=>{if(v.schema!==SCHEMA||seen.has(v.id)||typeof v.favorite!=='boolean')throw Error('版本记录无效');seen.add(v.id);return {schema:SCHEMA,id:string(v.id,80),name:string(v.name,100),createdAt:string(v.createdAt,40),favorite:v.favorite,config:cleanReferenceConfig(v.config)}});
}

export function publicationReference(current){
 const c=current.config,p=current.paper;
 verifyPaper({ok:true,paper:p},c);
 const ref={track:c.track,seed:c.seed,duration:c.duration,difficultyMin:c.difficultyMin,difficultyMax:c.difficultyMax,topics:[...(c.topics||[])],knowledgeCodes:[...(c.knowledgeCodes||[])],groups:c.groups.map(g=>({subject:g.subject,kind:g.kind,count:g.count,points:g.points,...(g.topic?{topic:g.topic}:{}),...(g.difficultyMin!==undefined?{difficultyMin:g.difficultyMin}:{}),...(g.difficultyMax!==undefined?{difficultyMax:g.difficultyMax}:{})})),...(c.excludeQuestionIds?.length?{excludeQuestionIds:[...c.excludeQuestionIds]}:{}),...(c.pins?.length?{pins:c.pins.map(x=>({slot:x.slot,id:x.id,certificationId:x.certificationId,contentSha256:x.contentSha256}))}:{})};
 return {schema:'rhmath-teaching-publication-v1',config:ref,digest:p.practice_digest};
}
