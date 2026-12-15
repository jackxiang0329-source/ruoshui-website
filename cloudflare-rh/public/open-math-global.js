// 独立全球目录：本地编号索引优先，原站实时接口仅在用户主动选择时使用。
import {readCatalog,catalogNotice,catalogPage} from "./open-math-offline.js";
const norm=x=>String(x??"").normalize("NFKC").toLowerCase().trim();
const sources=["/open-math-erdos-index.json","/open-math-global-index.json","/open-math-thesis-index.json"];
let indexPromise=null;
function validRow(x){return x&&typeof x.id==="string"&&/^source-[a-z]+-[a-z0-9-]+$/.test(x.id)&&typeof x.title==="string"&&typeof x.titleZh==="string"&&typeof x.source==="string"&&Array.isArray(x.fields)&&typeof x.url==="string"&&x.url.startsWith("https://")}
const subjectMap={"Algebra & Representation Theory":"Algebra","Combinatorics & Graph Theory":"Combinatorics","Geometry & Differential Geometry":"Geometry","Theory of Computation & Algorithms":"Computer Science","Logic, Foundations & Set Theory":"Set Theory","Topology":"General Topology","Probability & Stochastic Processes":"Probability","Functional Analysis & Operator Theory":"Analysis","Differential Equations & Dynamical Systems":"Analysis","Linear Algebra & Matrix Theory":"Algebra"};
function expand(d){
 if(d?.schema!==1)throw Error("索引版本异常");
 if(d.format==="thesis-index-v1"){
  if(!Array.isArray(d.paths)||!Array.isArray(d.subjects)||!Array.isArray(d.entries)||d.source!=="10m-u/open-problems-catalog"||!/^[a-f0-9]{40}$/.test(d.revision))throw Error("文献索引格式异常");
  return d.entries.map(([n,p,s])=>{const path=d.paths[p],subject=d.subjects[s];if(!Number.isSafeInteger(n)||n<1||typeof subject!=="string"||typeof path!=="string"||!/^[a-z0-9_-]+\/[a-z0-9_-]+\.md$/.test(path))throw Error("文献索引条目异常");return {id:"source-thesis-"+n,number:n,title:"Research problem Q"+n+" · "+subject,titleZh:"研究文献问题 Q"+n,source:"Thesis and Paper Problems",fields:[...new Set([subjectMap[subject]||subject,subject])],url:"https://github.com/"+d.source+"/blob/"+d.revision+"/problems/"+path+"#q"+n,locator:"Q"+n,license:"CC0 original metadata only; third-party statements not copied"}});
 }
 return d.rows;
}
// Only collapse demonstrably identical source identifiers, never mathematical variants.
function identityKey(r){
 if(r.source==="Hilbert's Problems"){
  const n=r.id.match(/^source-hilbert-(\d+)$/)?.[1]||String(r.sourceNumber||"").match(/^HILBERT-(\d+)$/i)?.[1];
  if(n&&Number(n)>=1&&Number(n)<=23)return "hilbert:"+Number(n);
 }
 let u;try{u=new URL(r.url)}catch{return null}
 if(u.username||u.password||u.protocol!=="https:")return null;
 const host=u.hostname.replace(/^www\./,"");
 if(host==="openproblemgarden.org"&&r.source==="Open Problem Garden"&&/^\/op\/[A-Za-z0-9_.%+-]+\/?$/.test(u.pathname))return "opg:"+u.pathname.replace(/\/$/,"");
 if(host==="mathoverflow.net"&&r.source==="MathOverflow"){
  const n=u.pathname.match(/^\/(?:questions|q)\/([1-9]\d*)(?:\/|$)/)?.[1];
  if(n&&(r.id==="source-mo-"+n||r.id==="source-link-mo-"+n||r.locator===n))return "mo:"+n;
 }
 if(host==="oeis.org"&&r.source==="OEIS"){
  const n=u.pathname.match(/^\/(A\d{6})\/?$/)?.[1];
  if(n&&r.locator===n&&(r.id==="source-oeis-"+n.toLowerCase()||r.id==="source-link-oeis-"+n.toLowerCase()))return "oeis:"+n;
 }
 // A paper may contain multiple conjectures; never merge distinct conjecture records by paper URL.
 if(host==="arxiv.org"&&r.source==="arXiv"){
  const n=u.pathname.match(/^\/abs\/((?:\d{4}\.\d{4,5}|[a-z-]+(?:\.[A-Z]{2})?\/\d{7}))(?:v\d+)?$/)?.[1];
  if(n&&r.locator===n&&(r.id==="source-arxiv-"+n.replace(/[./]/g,"-")||r.id==="source-link-arxiv-"+n.toLowerCase().replace(/[./]/g,"-")))return "arxiv-paper:"+n;
 }
 return null
}
export function deduplicateSourceRows(rows){
 const retained=[],byKey=new Map(),aliases=[];
 for(const row of rows){
  const key=identityKey(row),existing=key&&byKey.get(key);
  if(!existing){const copy={...row};retained.push(copy);if(key)byKey.set(key,copy);continue}
  aliases.push({from:row.id,to:existing.id,key});
  existing.aliasIds=[...new Set([...(existing.aliasIds||[]),row.id,...(row.aliasIds||[])])];
  existing.fields=[...new Set([...existing.fields,...row.fields])];
  existing.additionalSources=[...(existing.additionalSources||[]),{id:row.id,title:row.title,locator:row.locator,url:row.url,metadataUrl:row.metadataUrl,attribution:row.attribution,license:row.license},...(row.additionalSources||[])];
  if(row.formalFiles?.length)existing.formalFiles=[...new Map([...(existing.formalFiles||[]),...row.formalFiles].map(f=>[f.path,f])).values()];
  if(row.formalUpstream){const asArray=x=>Array.isArray(x)?x:x?[x]:[];const all=[...asArray(existing.formalUpstream),...asArray(row.formalUpstream)];existing.formalUpstream=[...new Map(all.map(f=>[f.path,f])).values()]}
  if(row.hasExcerpt){existing.hasExcerpt=true;existing.originalTitle||=row.originalTitle}
 }
 return {rows:retained,aliases,before:rows.length,removed:aliases.length}
}
function localCategories(r){
 const cats=new Set((r.formalFiles||[]).flatMap(f=>(f.declarations||[]).map(d=>d.category)));
 return {open:cats.has("research open"),known:cats.has("research solved"),warmup:cats.has("test")&&!cats.has("research open")&&!cats.has("research solved"),unformalized:!r.formalFiles?.length}
}

export function mergeIndexes(files,formal=null,unsolved=null,research=null,links=null,textSearch=null){
 const rows=[],seen=new Set(),collections=[];for(const d of files){const entries=expand(d);if(!Array.isArray(entries)||!entries.every(validRow))throw Error("本地索引格式异常");for(const r of entries){if(seen.has(r.id))throw Error("重复来源编号："+r.id);seen.add(r.id);rows.push({...r})}if(Array.isArray(d.collections))collections.push(...d.collections)}
 let unsolvedCount=0,unsolvedAliases=0;
 if(unsolved){
  if(unsolved.schema!==1||unsolved.source!=="ulamai/UnsolvedMath"||unsolved.revision!=="d371ee917ac9647fbb06cd6fc529deec6f3dda82"||!Array.isArray(unsolved.rows)||!Array.isArray(unsolved.aliases)||unsolved.published!==unsolved.rows.length+unsolved.aliases.length)throw Error("综合元数据版本异常");
  const byId=new Map(rows.map(x=>[x.id,x])),sourceIds=new Set();
  const opgKey=r=>{if(r.source!=="Open Problem Garden")return null;try{const u=new URL(r.url);return /^(www\.)?openproblemgarden\.org$/.test(u.hostname)&&/^\/op\/[A-Za-z0-9_.%+-]+\/?$/.test(u.pathname)?u.pathname.replace(/\/$/,""):null}catch{return null}};
  const opgByUrl=new Map(rows.map(r=>[opgKey(r),r]).filter(([key])=>key));
  for(const r of [...unsolved.rows,...unsolved.aliases]){
   if(!validRow(r)||sourceIds.has(r.id))throw Error("综合元数据编号异常");sourceIds.add(r.id);
   const existing=(r.canonicalId?byId.get(r.canonicalId):null)||opgByUrl.get(opgKey(r));
   if(existing){existing.aliasIds=[...new Set([...(existing.aliasIds||[]),r.id])];existing.additionalSources=[...(existing.additionalSources||[]),{id:r.id,title:r.title,locator:r.locator,url:r.url,metadataUrl:r.metadataUrl,attribution:r.attribution,license:r.license}];existing.fields=[...new Set([...existing.fields,...r.fields])];unsolvedAliases++}
   else{if(seen.has(r.id))throw Error("重复综合来源编号："+r.id);seen.add(r.id);const added={...r};rows.push(added);const key=opgKey(added);if(key)opgByUrl.set(key,added)}
  }
  unsolvedCount=unsolved.published;for(const col of unsolved.collections||[])if(!collections.some(x=>x.title===col.title))collections.push(col);
 }
 let mathoverflowCount=0,mathoverflowAliases=0;
 if(research){
  if(research.schema!==1||research.source!=="MathOverflow data dump"||!/^\d{4}-\d{2}-\d{2}$/.test(research.snapshot)||!Array.isArray(research.rows)||research.total!==research.rows.length)throw Error("MathOverflow 快照格式异常");
  const moKey=r=>{try{const u=new URL(r.url);return u.hostname==="mathoverflow.net"?u.pathname.match(/^\/(?:questions|q)\/(\d+)(?:\/|$)/)?.[1]:null}catch{return null}};
  const moById=new Map(rows.map(r=>[moKey(r),r]).filter(([k])=>k));
  const moSeen=new Set();
  for(const row of research.rows){
   const key=moKey(row);
   if(!validRow(row)||row.source!=="MathOverflow"||!key||row.id!=="source-mo-"+key||moSeen.has(key)||!row.attribution||!/^CC BY-SA (?:2\.5|3\.0|4\.0)$/.test(row.license)||row.reviewStatus!=="candidate-unreviewed")throw Error("MathOverflow 条目异常");
   moSeen.add(key);mathoverflowCount++;
   const existing=moById.get(key);
   if(existing){existing.aliasIds=[...new Set([...(existing.aliasIds||[]),row.id])];existing.additionalSources=[...(existing.additionalSources||[]),{id:row.id,title:row.title,url:row.url,attribution:row.attribution,license:row.license,locator:row.locator}];mathoverflowAliases++}
   else{if(seen.has(row.id))throw Error("重复MathOverflow编号");seen.add(row.id);rows.push({...row})}
  }
 }
 let researchLinkCount=0,researchLinkAliases=0,researchLinkCounts={};
 if(links){
  if(links.schema!==1||links.format!=="research-links-v1"||links.revision!=="8a101c5fad18e9e9a9f57880e9d725ab7a7cfe93"||!Array.isArray(links.rows)||links.total!==links.rows.length)throw Error("研究来源链接快照异常");
  const keyOf=url=>{try{const u=new URL(url);let id;if(u.hostname==="mathoverflow.net"&&(id=u.pathname.match(/^\/(?:questions|q)\/(\d+)(?:\/|$)/)?.[1]))return "mo:"+id;if(u.hostname==="oeis.org"&&(id=u.pathname.match(/^\/(A\d{6})\/?$/)?.[1]))return "oeis:"+id;if(u.hostname==="arxiv.org"&&(id=u.pathname.match(/^\/abs\/(.+)$/)?.[1]))return "arxiv:"+id.replace(/v\d+$/,"");return null}catch{return null}};
  const byKey=new Map(rows.map(r=>[keyOf(r.url),r]).filter(([k])=>k));
  const linkSeen=new Set(),counts={mo:0,oeis:0,arxiv:0};
  for(const item of links.rows){
   if(!Array.isArray(item)||item.length!==2)throw Error("研究来源记录异常");
   const [kind,id]=item,key=kind+":"+id;
   if(typeof id!=="string"||!((kind==="mo"&&/^[1-9]\d*$/.test(id))||(kind==="oeis"&&/^A\d{6}$/.test(id))||(kind==="arxiv"&&/^(?:\d{4}\.\d{4,5}|[a-z-]+(?:\.[A-Z]{2})?\/\d{7})$/.test(id)))||linkSeen.has(key))throw Error("研究来源编号异常");
   linkSeen.add(key);counts[kind]++;researchLinkCount++;
   const existing=byKey.get(key);
   if(existing){const alias="source-link-"+kind+"-"+id.toLowerCase().replace(/[./]/g,"-");existing.aliasIds=[...new Set([...(existing.aliasIds||[]),alias])];researchLinkAliases++;continue}
   const source=kind==="mo"?"MathOverflow":kind==="oeis"?"OEIS":"arXiv";
   const url=kind==="mo"?"https://mathoverflow.net/questions/"+id:kind==="oeis"?"https://oeis.org/"+id:"https://arxiv.org/abs/"+id;
   const row={id:"source-link-"+kind+"-"+id.toLowerCase().replace(/[./]/g,"-"),title:source+" "+id,titleZh:source+" 研究来源 "+id,source,fields:[],url,locator:id,license:"仅原始来源编号及链接，不转载题目正文",reviewStatus:"candidate-unreviewed",metadataUrl:links.source+"/tree/"+links.revision+"/data"};
   if(seen.has(row.id))throw Error("重复研究来源编号");seen.add(row.id);rows.push(row);byKey.set(key,row);
  }
  for(const kind of Object.keys(counts))if(links.counts?.[kind]!==counts[kind])throw Error("研究来源计数不一致");
  researchLinkCounts=counts;
 }
 let textCount=0;
 if(textSearch){
  if(textSearch.schema!==1||textSearch.revision!=="8a101c5fad18e9e9a9f57880e9d725ab7a7cfe93"||!Array.isArray(textSearch.rows)||textSearch.total!==textSearch.rows.length)throw Error("研究文本索引异常");
  const byKey=new Map();
  for(const row of rows){try{const u=new URL(row.url);const mo=u.hostname==="mathoverflow.net"&&u.pathname.match(/^\/(?:questions|q)\/([1-9]\d*)(?:\/|$)/);const oe=u.hostname==="oeis.org"&&u.pathname.match(/^\/(A\d{6})\/?$/);if(mo||oe){const key=mo?"mo:"+mo[1]:"oeis:"+oe[1];if(!byKey.has(key))byKey.set(key,[]);byKey.get(key).push(row)}}catch{}}
  const seenText=new Set();
  for(const record of textSearch.rows){
   if(!Array.isArray(record)||record.length!==3)throw Error("研究文本记录异常");
   const [kind,id,title]=record,key=kind+":"+id;
   if(typeof id!=="string"||!((kind==="mo"&&/^[1-9]\d*$/.test(id))||(kind==="oeis"&&/^A\d{6}$/.test(id)))||typeof title!=="string"||!title.trim()||title.length>1000||seenText.has(key))throw Error("研究文本编号异常");
   seenText.add(key);const matched=byKey.get(key);if(!matched?.length)throw Error("研究文本缺少目录关联 "+key);
   for(const row of matched){row.originalTitle=title;row.hasExcerpt=true}
   textCount++;
  }
 }
 const byErdos=new Map(rows.filter(x=>x.source==="Erdős Problems").map(x=>[x.number,x]));
 const byArxivPath=new Map(rows.filter(x=>x.source==="arXiv"&&Array.isArray(x.formalUpstream)).flatMap(r=>r.formalUpstream.map(f=>[f.path,r])));
 const byOeis=new Map(rows.filter(x=>x.source==="OEIS").map(x=>[x.number,x]));
 const byGreen=new Map(rows.filter(x=>x.source==="Green\'s 100 Open Problems").map(x=>[x.number,x]));
 let formalCount=0,formalComplete=false,formalExpectedCount=0,formalSupportCount=0;
 const declarationCounts={total:0,researchOpen:0,researchSolved:0,other:0};
 const formalGroups={};
 if(formal?.schema===1&&formal.repository==="google-deepmind/formal-conjectures"&&/^[a-f0-9]{40}$/.test(formal.revision)&&Array.isArray(formal.files)){
  const fSeen=new Set();for(const f of formal.files){if(typeof f.path!=="string"||!/^FormalConjectures(?:ForMathlib)?\/[A-Za-z0-9_./-]+\.lean$/.test(f.path)||f.path.split("/").some(x=>x===".."||x===".")||typeof f.id!=="string"||!/^source-formal-[a-f0-9]{24}$/.test(f.id)||fSeen.has(f.path)||fSeen.has(f.id))throw Error("形式化源索引异常");fSeen.add(f.path);fSeen.add(f.id);
   formalCount++;const group=f.path.split("/").slice(0,2).join("/");formalGroups[group]=(formalGroups[group]||0)+1;
   if(f.path.startsWith("FormalConjecturesForMathlib/")){formalSupportCount++;continue}
   const declarations=f.declarations??[];
   if(!Array.isArray(declarations)||declarations.some(d=>typeof d.name!=="string"||!Number.isSafeInteger(d.line)||d.line<1||!["theorem","lemma"].includes(d.kind)||!["research open","research solved","test","textbook","undergraduate","graduate"].includes(d.category)||d.verification!=="not-checked"))throw Error("形式化陈述索引异常");
   for(const d of declarations){declarationCounts.total++;if(d.category==="research open")declarationCounts.researchOpen++;else if(d.category==="research solved")declarationCounts.researchSolved++;else declarationCounts.other++}
   const entry={path:f.path,declarations,revision:formal.revision,local:"/open-math-formal/"+f.path,url:"https://github.com/google-deepmind/formal-conjectures/blob/"+formal.revision+"/"+f.path};const n=Number(f.path.match(/^FormalConjectures\/ErdosProblems\/(\d+)\.lean$/)?.[1]),erdos=byErdos.get(n);
   const green=byGreen.get(Number(f.path.match(/^FormalConjectures\/GreensOpenProblems\/(\d+)\.lean$/)?.[1]));const oeis=byOeis.get(Number(f.path.match(/^FormalConjectures\/OEIS\/(\d{1,6})\.lean$/)?.[1]));const canonical=erdos||green||oeis||byArxivPath.get(f.path);
   if(canonical){canonical.formalFiles=[...(canonical.formalFiles||[]),entry]}else{if(seen.has(f.id))throw Error("重复形式化编号");seen.add(f.id);const title=f.path.split("/").at(-1).replace(/\.lean$/,"");rows.push({id:f.id,title,titleZh:title,source:"Formal Conjectures",fields:[],url:entry.url,locator:f.path,formalCollection:group,formalFiles:[entry],license:"Apache-2.0",sourceRecord:true})}
  }formalExpectedCount=Number.isSafeInteger(formal.expectedFiles)&&formal.expectedFiles>=formalCount?formal.expectedFiles:0;
  formalComplete=formal.complete===true&&formalExpectedCount>0&&formalExpectedCount===formalCount;
 }
 const dedup=deduplicateSourceRows(rows);return {rows:dedup.rows,sourceDedup:dedup.aliases,sourceDedupBefore:dedup.before,sourceDedupRemoved:dedup.removed,collections,complete:files.length===sources.length,formalCount,formalComplete,formalExpectedCount,formalSupportCount,formalGroups,declarationCounts,unsolvedCount,unsolvedAliases,mathoverflowCount,mathoverflowAliases,researchLinkCount,researchLinkAliases,researchLinkCounts,textCount};
}
async function getIndex(path){const r=await fetch(path,{signal:AbortSignal.timeout(12000)});if(!r.ok)throw Error("HTTP "+r.status);return r.json()}
const indexPaths=[...sources,"/open-math-formal-manifest.json","/open-math-unsolved-index.json","/open-math-mathoverflow-index.json","/open-math-research-links.json","/open-math-text-search.json"];
export async function loadGlobalIndex(){
 if(!indexPromise)indexPromise=(async()=>{
  const result=await Promise.allSettled(indexPaths.map(getIndex));
  const files=result.slice(0,sources.length).filter(x=>x.status==="fulfilled").map(x=>x.value);
  const value=i=>result[sources.length+i].status==="fulfilled"?result[sources.length+i].value:null;
  const data=mergeIndexes(files,value(0),value(1),value(2),value(3),value(4));
  data.missingIndexes=indexPaths.filter((_,i)=>result[i].status!=="fulfilled");
  if(!data.complete||data.missingIndexes.length)indexPromise=null;
  return data;
 })().catch(e=>{indexPromise=null;throw e});
 return indexPromise
}

const fieldMap={"Number Theory":["数论","组合数论","解析数论","代数数论"],"Combinatorics":["组合数学","组合数论"],"Graph Theory":["图论"],"Geometry":["几何","离散几何"],"Computer Science":["计算复杂性","计算机科学"],"Quantum Theory":["量子数学","量子信息"],"Harmonic Analysis":["调和分析"],"Algebraic Geometry":["代数几何"],"General Topology":["拓扑","一般拓扑学"],"Analysis":["分析学","实分析","复分析","偏微分方程"],"Group Theory":["群论"],"Set Theory":["集合论"],"Probability":["概率论"],"Algebra":["代数","抽象代数"]};
const zhTags={"number theory":"数论","additive combinatorics":"加法组合","graph theory":"图论","combinatorics":"组合数学","geometry":"几何","set theory":"集合论","group theory":"群论","analysis":"分析学","algebra":"代数","probability":"概率论","topology":"拓扑","primes":"素数","ramsey theory":"Ramsey 理论","arithmetic progressions":"等差数列"};
export function relatedGuides(row,guides){
 if(row.source==="Erdős Problems"&&Number.isSafeInteger(row.number))return Object.entries(guides).filter(([id])=>id.startsWith("Erdos"+row.number+"."));
 if(row.formalFiles?.length)return Object.entries(guides).filter(([,g])=>row.formalFiles.some(f=>g.source?.endsWith("/"+f.path)));return row.guideId&&Object.hasOwn(guides,row.guideId)?[[row.guideId,guides[row.guideId]]]:[];
}
export function globalCatalog(guides,index,params,rawQuery=""){
 const source=params.get("source")||"",field=params.get("field")||"",kind=params.get("kind")||"",sort=params.get("sort")||"famous",q=norm(rawQuery||params.get("q"));
 const unavailable=(!!kind&&!["open","known","warmup","unformalized"].includes(kind))||params.get("unsolved")==="1"||sort==="prize";
 const byGuidePath=new Map(),byErdosGuide=new Map();for(const entry of Object.entries(guides)){const [id,g]=entry,m=id.match(/^Erdos(\d+)\./);if(m){const n=Number(m[1]);if(!byErdosGuide.has(n))byErdosGuide.set(n,[]);byErdosGuide.get(n).push(entry)}const path=g.source?.match(/\/(FormalConjectures(?:ForMathlib)?\/[^?#]+\.lean)(?:[?#]|$)/)?.[1];if(path){if(!byGuidePath.has(path))byGuidePath.set(path,[]);byGuidePath.get(path).push(entry)}}
 const groups=index.rows.map(r=>({r,related:r.source==="Erdős Problems"&&Number.isSafeInteger(r.number)?byErdosGuide.get(r.number)||[]:r.formalFiles?.length?[...new Map(r.formalFiles.flatMap(f=>byGuidePath.get(f.path)||[])).entries()]:r.guideId&&Object.hasOwn(guides,r.guideId)?[[r.guideId,guides[r.guideId]]]:[]})),covered=new Set(groups.flatMap(x=>x.related.map(([id])=>id)));
 const guideRows=Object.entries(guides).filter(([id,g])=>source==="Formal Conjectures"?!!g.source:!covered.has(id)).map(([id,g])=>({id,title:g.title,titleZh:g.title,source:g.source?"Formal Conjectures":"本站中文资料",fields:[g.field],excerpt:g.summary,offline:true,mode:g.mode||"guide",guide:true,hay:[id,g.title,g.field,g.summary,g.caution].join(" ")}));
 const indexed=groups.map(({r,related})=>({...r,title:r.originalTitle||r.titleZh,offline:true,sourceRecord:true,localCategories:localCategories(r),relatedCount:related.length,hay:[r.id,...(r.aliasIds||[]),r.title,r.titleZh,r.originalTitle,r.source,r.number,r.locator,r.formalCollection,...(r.formalFiles||[]).flatMap(f=>(f.declarations||[]).map(d=>d.name)),...(r.additionalSources||[]).flatMap(x=>[x.title,x.locator]),...r.fields,...(r.tags||[]).map(t=>zhTags[t]||t),...(r.tags||[]),...(r.oeis||[]),...related.flatMap(([id,g])=>[id,g.title,g.field,g.summary])].join(" ")}));
 const all=[...indexed,...guideRows];
 const words=q.split(/\s+/).filter(Boolean);
 const rows=unavailable?[]:all.filter(r=>{
 if(source&&r.source!==source&&!(source==="Formal Conjectures"&&r.formalFiles?.length))return false;
 if(kind&&!r.localCategories?.[kind])return false;
 if(field&&!r.fields.some(f=>f===field||(fieldMap[field]||[]).includes(f)))return false;
 const h=norm(r.hay);return words.every(w=>h.includes(w)||(/^(埃尔德什|erd[oő]s)$/i.test(w)&&r.source==="Erdős Problems"));
 });
 const {limit,offset}=catalogPage(params,rows.length);
 return {total:rows.length,items:rows.slice(offset,offset+limit).map(({hay,...r})=>r),offline:true,independent:true,localTotal:all.length,indexedCount:index.rows.length,sourceDedupRemoved:index.sourceDedupRemoved||0,formalCount:index.formalCount||0,formalComplete:!!index.formalComplete,formalExpectedCount:index.formalExpectedCount||0,formalSupportCount:index.formalSupportCount||0,formalGroups:index.formalGroups||{},declarationCounts:index.declarationCounts||{},unsolvedCount:index.unsolvedCount||0,unsolvedAliases:index.unsolvedAliases||0,mathoverflowCount:index.mathoverflowCount||0,mathoverflowAliases:index.mathoverflowAliases||0,researchLinkCount:index.researchLinkCount||0,researchLinkAliases:index.researchLinkAliases||0,researchLinkCounts:index.researchLinkCounts||{},textCount:index.textCount||0,guideTotal:Object.keys(guides).length,coveredGuideCount:covered.size,partialIndex:!index.complete||!!index.missingIndexes?.length,missingIndexes:[...(index.missingIndexes||[])],unsupported:unavailable,sortUnavailable:!["famous","relevance"].includes(sort)};
}
export function globalNotice(d){
 if(!d.independent)return catalogNotice(d);
 return "本站独立目录：已装载 "+d.indexedCount+" 条来源索引（本轮同源归并 "+(d.sourceDedupRemoved||0)+" 条）；本地原始 Lean 文件 "+d.formalCount+" 份"+(d.formalExpectedCount?" / "+d.formalExpectedCount+" 份上游原件":"")+(d.formalSupportCount?"，其中支持库 "+d.formalSupportCount+" 份不计为研究问题":"")+(d.formalComplete?"（完整固定版本源文件快照）":"（部分收录）")+"；源码标记研究陈述 "+((d.declarationCounts?.researchOpen||0)+(d.declarationCounts?.researchSolved||0))+" 条（开放 "+(d.declarationCounts?.researchOpen||0)+"，上游标记已解决 "+(d.declarationCounts?.researchSolved||0)+"；未由本站验证）；综合数据集已加载 "+d.unsolvedCount+" 条（关联去重 "+d.unsolvedAliases+" 条）；MathOverflow 快照候选 "+(d.mathoverflowCount||0)+" 条（关联去重 "+(d.mathoverflowAliases||0)+" 条，未经逐题数学复审）；新增研究来源链接 "+(d.researchLinkCount||0)+" 条（关联去重 "+(d.researchLinkAliases||0)+" 条，非已核实未解问题）；可检索原文题名 "+(d.textCount||0)+" 条；已有 "+d.guideTotal+" 条中文资料（部分关联至同一来源问题）。"+(d.partialIndex?" 部分本地索引读取失败"+(d.missingIndexes?.length?"（"+d.missingIndexes.length+" 个索引文件）":"")+"，下次读取将重新尝试。":"")+(d.unsupported?" 当前筛选要求实时状态或奖金，请切换实时模式或清除筛选。":d.sortUnavailable?" 本地模式不提供实时难度、活跃度排序。":"")+" 本地类型筛选仅依据上游源码分类或本地原件覆盖，不代表实时解题状态；未采集正文请查看来源。";
}
export async function readGlobalCatalog(guides,params,{signal,rawQuery="",mode="local"}={}){
 signal?.throwIfAborted();
 if(mode==="live"){const d=await readCatalog(guides,params,{signal,rawQuery});signal?.throwIfAborted();if(!d.offline)return d}
 // Cancellation is caller-scoped; do not abort the shared loader.
 let index;try{index=await loadGlobalIndex()}catch(e){signal?.throwIfAborted();if(e?.name==="AbortError")throw e;index={rows:[],collections:[],complete:false}}
 signal?.throwIfAborted();
 const d=globalCatalog(guides,index,params,rawQuery);signal?.throwIfAborted();d.upstreamFallback=mode==="live";return d;
}
export async function globalRecord(id){const d=await loadGlobalIndex();return d.rows.find(r=>r.id===id||r.aliasIds?.includes(id))||null}
