// 独立全球目录：本地编号索引优先，原站实时接口仅在用户主动选择时使用。
import {readCatalog,catalogNotice} from "./open-math-offline.js";
const norm=x=>String(x??"").normalize("NFKC").toLowerCase().trim();
const sources=["/open-math-erdos-index.json","/open-math-global-index.json"];
let indexPromise=null;
function validRow(x){return x&&typeof x.id==="string"&&/^source-[a-z]+-[a-z0-9-]+$/.test(x.id)&&typeof x.title==="string"&&typeof x.titleZh==="string"&&typeof x.source==="string"&&Array.isArray(x.fields)&&typeof x.url==="string"&&x.url.startsWith("https://")}
export function mergeIndexes(files){
 const rows=[],seen=new Set(),collections=[];for(const d of files){if(d?.schema!==1||!Array.isArray(d.rows)||!d.rows.every(validRow))throw Error("本地索引格式异常");for(const r of d.rows){if(seen.has(r.id))throw Error("重复来源编号："+r.id);seen.add(r.id);rows.push(r)}if(Array.isArray(d.collections))collections.push(...d.collections)}
 return {rows,collections,complete:files.length===sources.length};
}
export async function loadGlobalIndex(){
 if(!indexPromise)indexPromise=(async()=>{const result=await Promise.allSettled(sources.map(async path=>{const r=await fetch(path,{signal:AbortSignal.timeout(8000)});if(!r.ok)throw Error("HTTP "+r.status);return r.json()}));const files=result.filter(x=>x.status==="fulfilled").map(x=>x.value);const data=mergeIndexes(files);if(!data.complete)indexPromise=null;return data})().catch(e=>{indexPromise=null;throw e});
 return indexPromise
}
const fieldMap={"Number Theory":["数论","组合数论","解析数论","代数数论"],"Combinatorics":["组合数学","组合数论"],"Graph Theory":["图论"],"Geometry":["几何","离散几何"],"Computer Science":["计算复杂性","计算机科学"],"Quantum Theory":["量子数学","量子信息"],"Harmonic Analysis":["调和分析"],"Algebraic Geometry":["代数几何"],"General Topology":["拓扑","一般拓扑学"],"Analysis":["分析学","实分析","复分析","偏微分方程"],"Group Theory":["群论"],"Set Theory":["集合论"],"Probability":["概率论"],"Algebra":["代数","抽象代数"]};
const zhTags={"number theory":"数论","additive combinatorics":"加法组合","graph theory":"图论","combinatorics":"组合数学","geometry":"几何","set theory":"集合论","group theory":"群论","analysis":"分析学","algebra":"代数","probability":"概率论","topology":"拓扑","primes":"素数","ramsey theory":"Ramsey 理论","arithmetic progressions":"等差数列"};
export function relatedGuides(row,guides){
 if(row.source==="Erdős Problems"&&Number.isSafeInteger(row.number))return Object.entries(guides).filter(([id])=>id.startsWith("Erdos"+row.number+"."));
 return row.guideId&&Object.hasOwn(guides,row.guideId)?[[row.guideId,guides[row.guideId]]]:[];
}
export function globalCatalog(guides,index,params,rawQuery=""){
 const source=params.get("source")||"",field=params.get("field")||"",kind=params.get("kind")||"",sort=params.get("sort")||"famous",q=norm(rawQuery||params.get("q"));
 const unavailable=!!kind||params.get("unsolved")==="1"||sort==="prize";
 const groups=index.rows.map(r=>({r,related:relatedGuides(r,guides)})),covered=new Set(groups.flatMap(x=>x.related.map(([id])=>id)));
 const guideRows=Object.entries(guides).filter(([id,g])=>source==="Formal Conjectures"?!!g.source:!covered.has(id)).map(([id,g])=>({id,title:g.title,titleZh:g.title,source:g.source?"Formal Conjectures":"本站中文资料",fields:[g.field],excerpt:g.summary,offline:true,mode:g.mode||"guide",guide:true,hay:[id,g.title,g.field,g.summary,g.caution].join(" ")}));
 const indexed=groups.map(({r,related})=>({...r,title:r.titleZh,offline:true,sourceRecord:true,relatedCount:related.length,hay:[r.id,r.title,r.titleZh,r.source,r.number,r.locator,...r.fields,...(r.tags||[]).map(t=>zhTags[t]||t),...(r.tags||[]),...(r.oeis||[]),...related.flatMap(([id,g])=>[id,g.title,g.field,g.summary])].join(" ")}));
 const all=[...indexed,...guideRows];
 const words=q.split(/\s+/).filter(Boolean);
 const rows=unavailable?[]:all.filter(r=>{
 if(source&&r.source!==source)return false;
 if(field&&!r.fields.some(f=>f===field||(fieldMap[field]||[]).includes(f)))return false;
 const h=norm(r.hay);return words.every(w=>h.includes(w)||(/^(埃尔德什|erd[oő]s)$/i.test(w)&&r.source==="Erdős Problems"));
 });
 const limit=Math.max(1,Math.min(100,Number(params.get("limit"))||30)),offset=Math.max(0,Number(params.get("offset"))||0);
 return {total:rows.length,items:rows.slice(offset,offset+limit).map(({hay,...r})=>r),offline:true,independent:true,localTotal:all.length,indexedCount:index.rows.length,guideTotal:Object.keys(guides).length,coveredGuideCount:covered.size,partialIndex:!index.complete,unsupported:unavailable,sortUnavailable:!["famous","relevance"].includes(sort)};
}
export function globalNotice(d){
 if(!d.independent)return catalogNotice(d);
 return "本站独立目录：已装载 "+d.indexedCount+" 条来源索引；已有 "+d.guideTotal+" 条中文资料（部分关联至同一来源问题）。"+(d.partialIndex?" 部分本地索引读取失败。":"")+(d.unsupported?" 当前筛选要求实时状态或奖金，请切换实时模式或清除筛选。":d.sortUnavailable?" 本地模式不提供实时难度、活跃度排序。":"")+" 不代表所有条目均为未解问题；未采集的正文请查看来源。";
}
export async function readGlobalCatalog(guides,params,{signal,rawQuery="",mode="local"}={}){
 if(mode==="live"){const d=await readCatalog(guides,params,{signal,rawQuery});if(!d.offline)return d}
 let index;try{index=await loadGlobalIndex()}catch{index={rows:[],collections:[],complete:false}}
 const d=globalCatalog(guides,index,params,rawQuery);d.upstreamFallback=mode==="live";return d;
}
export async function globalRecord(id){const d=await loadGlobalIndex();return d.rows.find(r=>r.id===id)||null}
