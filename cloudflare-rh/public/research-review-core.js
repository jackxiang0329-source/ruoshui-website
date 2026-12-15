'use strict';
function createReview(){
 const need=(ok,msg)=>{if(!ok)throw Error(msg)},plain=x=>x!==null&&typeof x==='object'&&!Array.isArray(x),keys=(x,k)=>plain(x)&&Object.keys(x).length===k.length&&k.every(a=>Object.hasOwn(x,a)),size=x=>{const s=JSON.stringify(x);return typeof TextEncoder==='function'?new TextEncoder().encode(s).length:encodeURIComponent(s).replace(/%[0-9A-F]{2}/g,'x').length};
 const str=(x,n,required=false)=>{need(typeof x==='string'&&x.length<=n&&!/[\u0000-\u001f\u007f]/.test(x),'文本字段无效');const t=x.trim();need(!required||t.length>0,'缺少必填文本');return t};
 function pdfCandidate(x){
  need(keys(x,['sha256','authorCandidate','doiCandidate','yearCandidate'])&&typeof x.sha256==='string'&&/^[a-f0-9]{64}$/.test(x.sha256),'PDF 候选摘要无效');
  const doiCandidate=str(x.doiCandidate,300);
  need(!doiCandidate||/^10\.\d{4,9}\/\S+$/.test(doiCandidate),'PDF DOI 候选无效');
  need(x.yearCandidate===null||Number.isInteger(x.yearCandidate)&&x.yearCandidate>=1900&&x.yearCandidate<=2099,'PDF 年份候选无效');
  return {sha256:x.sha256,authorCandidate:str(x.authorCandidate,300),doiCandidate,yearCandidate:x.yearCandidate};
 }
 function record(x){
  const baseKeys=['title','authors','year','doi','journal','url'];
  const candidate=keys(x,[...baseKeys,'pdfCandidate']);
  need(candidate||keys(x,baseKeys),'题录字段无效');need(Array.isArray(x.authors)&&x.authors.length<=100,'作者列表无效');
  const doi=str(x.doi,512).replace(/^(https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)/i,'').toLowerCase();need(!doi||/^10\.\d{4,9}\/\S+$/.test(doi),'DOI无效');
  need(x.year===null||Number.isInteger(x.year)&&x.year>=1000&&x.year<=9999,'年份无效');
  const out={title:str(x.title,1000,true),authors:x.authors.map(a=>str(a,200,true)),year:x.year,doi,journal:str(x.journal,500),url:str(x.url,2000)};
  if(candidate){need(!out.authors.length&&out.year===null&&!out.doi&&!out.journal&&!out.url,'PDF 候选不得冒充已核验题录');out.pdfCandidate=pdfCandidate(x.pdfCandidate)}
  return out;
 }
 function parsePdfCandidates(value){
  need(keys(value,['schema','records'])&&value.schema==='rhmath-pdf-literature-candidates/1'&&Array.isArray(value.records)&&value.records.length>=1&&value.records.length<=100&&size(value)<=1_000_000,'PDF 候选清单格式或容量无效');
  const seen=new Set();
  return value.records.map(row=>{
   need(keys(row,['title','sha256','authorCandidate','doiCandidate','yearCandidate']),'PDF 候选字段无效');
   const {title,...metadata}=row,c=pdfCandidate(metadata);
   need(!seen.has(c.sha256),'PDF 候选摘要重复');seen.add(c.sha256);
   return record({title,authors:[],year:null,doi:'',journal:'',url:'',pdfCandidate:c});
  });
 }
 function create(question,criteria){return {schema:'rhmath-systematic-review/1',question:str(question,1000,true),criteria:str(typeof criteria==='string'?criteria.replace(/\r?\n/g,' '):criteria,2000,true),sources:[],events:[]}}
 function replay(p){
  need(keys(p,['schema','question','criteria','sources','events'])&&p.schema==='rhmath-systematic-review/1','综述项目格式无效');str(p.question,1000,true);str(p.criteria,2000,true);
  need(Array.isArray(p.sources)&&p.sources.length<=32&&Array.isArray(p.events)&&p.events.length<=5000&&size(p)<=3_000_000,'项目超出预算');
  const map=new Map(),byDOI=new Map(),hasDuplicates=new Set();
  for(const [i,s] of p.sources.entries()){
   need(keys(s,['name','query','date','records']),'来源字段无效');const name=str(s.name,200,true);str(s.query,300,true);need(typeof s.date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s.date)&&Number.isFinite(Date.parse(s.date+'T00:00:00Z'))&&new Date(s.date+'T00:00:00Z').toISOString().slice(0,10)===s.date,'检索日期无效');
   need(Array.isArray(s.records)&&s.records.length>0&&map.size+s.records.length<=1000,'题录总数上限1000');
   for(const [j,r0] of s.records.entries()){
    const r=record(r0),id=`${i+1}:${j+1}`,duplicateOf=r.doi?byDOI.get(r.doi)||null:null;
    if(r.doi&&!duplicateOf)byDOI.set(r.doi,id);if(duplicateOf)hasDuplicates.add(duplicateOf);
    map.set(id,{id,source:name,record:r,duplicateOf,duplicateReason:duplicateOf?'相同 DOI':'',title:{},fulltext:{},resolved:{},extraction:null});
   }
  }
  const decision=(s,stage)=>{const v=s[stage],a=v.A?.choice,b=v.B?.choice;if(!a||!b)return 'pending';if(a===b&&a!=='uncertain')return a;return s.resolved[stage]?.choice||'conflict'};
  for(const e of p.events){
   need(plain(e)&&typeof e.type==='string'&&map.has(e.id),'事件或记录无效');const s=map.get(e.id);need(!s.duplicateOf,'重复题录不可直接筛选');
   if(e.type==='duplicate'){
    need(keys(e,['type','id','canonical','reason'])&&map.has(e.canonical)&&e.canonical!==e.id,'重复题录目标无效');const target=map.get(e.canonical);
    need(!target.duplicateOf&&!Object.keys(s.title).length&&!Object.keys(s.fulltext).length&&!s.extraction,'已有筛选记录不可合并');
    need(!s.record.doi||!target.record.doi||s.record.doi===target.record.doi,'不同 DOI 不允许合并');need(!hasDuplicates.has(s.id),'该记录已有重复项，请保留为主记录');
    // A DOI-bearing original can receive later imports, so keep it canonical.
    need(!s.record.doi,'含DOI的主记录保持独立；请选择无DOI记录作为人工重复项');
    s.duplicateOf=e.canonical;s.duplicateReason=str(e.reason,500,true);hasDuplicates.add(e.canonical);continue;
   }
   if(e.type==='extract'){
    need(keys(e,['type','id','design','population','outcome','effect','standardError','reference'])&&decision(s,'title')==='include'&&decision(s,'fulltext')==='include','仅可提取两阶段纳入研究');
    const effect=e.effect,se=e.standardError;need(effect===null&&se===null||typeof effect==='number'&&Number.isFinite(effect)&&Math.abs(effect)<=1e12&&typeof se==='number'&&Number.isFinite(se)&&se>0&&se<=1e12,'效应值与标准误须同时为空或有效数值');
    s.extraction={design:str(e.design,300,true),population:str(e.population,500,true),outcome:str(e.outcome,500,true),effect,standardError:se,reference:str(e.reference,500,true)};continue;
   }
   need(['title','fulltext'].includes(e.stage)&&(e.stage==='title'||decision(s,'title')==='include'),'尚未完成前序纳入');
   if(e.type==='vote'){
    need(keys(e,['type','id','stage','reviewer','choice','reason'])&&['A','B'].includes(e.reviewer)&&['include','exclude','uncertain'].includes(e.choice),'筛选决定无效');need(!s[e.stage][e.reviewer],'该评审者已有决定；禁止覆盖审计记录');
    s[e.stage][e.reviewer]={choice:e.choice,reason:str(e.reason,500,e.choice!=='include')};
   }else if(e.type==='resolve'){
    need(keys(e,['type','id','stage','choice','reason'])&&['include','exclude'].includes(e.choice)&&decision(s,e.stage)==='conflict','只有双人分歧或不确定才可裁决');s.resolved[e.stage]={choice:e.choice,reason:str(e.reason,500,true)};
   }else throw Error('未知事件');
  }
  const rows=[...map.values()].map(s=>({...s,titleStatus:s.duplicateOf?'duplicate':decision(s,'title'),fulltextStatus:s.duplicateOf||decision(s,'title')!=='include'?'not-ready':decision(s,'fulltext')}));
  const count=f=>rows.filter(f).length,identified=rows.length,duplicates=count(r=>!!r.duplicateOf),titleExcluded=count(r=>r.titleStatus==='exclude'),titleIncluded=count(r=>r.titleStatus==='include'),titlePending=identified-duplicates-titleExcluded-titleIncluded,fulltextExcluded=count(r=>r.fulltextStatus==='exclude'),included=count(r=>r.fulltextStatus==='include'),fulltextPending=titleIncluded-fulltextExcluded-included;
  return {rows,counts:{identified,duplicates,titlePending,titleExcluded,titleIncluded,fulltextPending,fulltextExcluded,included,extracted:count(r=>!!r.extraction),conflicts:count(r=>r.titleStatus==='conflict'||r.fulltextStatus==='conflict')},scope:'题录与人工双人筛选审计；不是自动系统综述、独立身份认证、全文核验、风险偏倚评估或Meta分析。'};
 }
 function addSource(p,name,query,date,records){need(Array.isArray(records)&&records.length<=1000,'无效题录');const next={...p,sources:[...p.sources,{name,query,date,records:records.map(record)}]};replay(next);return next}
 function append(p,event){const next={...p,events:[...p.events,event]};replay(next);return next}
 function csv(p){
  const quote=x=>{let s=String(x??'');if(/^[\s]*[=+\-@\t\r]/.test(s)&&typeof x!=='number')s="'"+s;return '"'+s.replace(/"/g,'""')+'"'};
  const header=['id','source','title','doi','year','design','population','outcome','effect','standardError','reference'];
  return [header,...replay(p).rows.filter(r=>r.extraction).map(r=>[r.id,r.source,r.record.title,r.record.doi,r.record.year,r.extraction.design,r.extraction.population,r.extraction.outcome,r.extraction.effect,r.extraction.standardError,r.extraction.reference])].map(r=>r.map(quote).join(',')).join('\r\n')+'\r\n';
 }
 // Export all screening decisions, not only included/extracted studies.
 function screeningCSV(p){
  const {rows}=replay(p);
  const quote=x=>{let s=String(x??'');if(/^[\s]*[=+\-@\t\r]/.test(s)||/^[\t\r\n]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'};
  const header=['id','source','searchQuery','searchDate','title','doi','year','duplicateOf','duplicateReason','titleStatus','titleAChoice','titleAReason','titleBChoice','titleBReason','titleResolution','titleResolutionReason','fulltextStatus','fulltextAChoice','fulltextAReason','fulltextBChoice','fulltextBReason','fulltextResolution','fulltextResolutionReason','extracted','pdfCandidateSha256','pdfAuthorCandidate','pdfDoiCandidate','pdfYearCandidate'];
  const stage=(r,k)=>[r[k].A?.choice,r[k].A?.reason,r[k].B?.choice,r[k].B?.reason,r.resolved[k]?.choice,r.resolved[k]?.reason];
  return [header,...rows.map(r=>{const source=p.sources[Number(r.id.split(':')[0])-1];return [r.id,r.source,source.query,source.date,r.record.title,r.record.doi,r.record.year,r.duplicateOf,r.duplicateReason,r.titleStatus,...stage(r,'title'),r.fulltextStatus,...stage(r,'fulltext'),r.extraction?'yes':'no',r.record.pdfCandidate?.sha256,r.record.pdfCandidate?.authorCandidate,r.record.pdfCandidate?.doiCandidate,r.record.pdfCandidate?.yearCandidate]})].map(r=>r.map(quote).join(',')).join('\r\n')+'\r\n';
 }
 // Export the actual append order, including superseded extraction values.
 // Automatic DOI duplicates are derived during replay, not invented audit events.
 function eventCSV(p){
  const rows=new Map(replay(p).rows.map(r=>[r.id,r]));
  const quote=x=>{let s=String(x??'');if(typeof x!=='number'&&(/^[\s]*[=+\-@\t\r]/.test(s)||/^[\t\r\n]/.test(s)))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'};
  const header=['sequence','type','id','source','title','doi','stage','reviewer','choice','reason','canonical','design','population','outcome','effect','standardError','reference'];
  return [header,...p.events.map((e,i)=>{const row=rows.get(e.id);return [i+1,e.type,e.id,row.source,row.record.title,row.record.doi,e.stage,e.reviewer,e.choice,e.reason,e.canonical,e.design,e.population,e.outcome,e.effect,e.standardError,e.reference]})].map(r=>r.map(quote).join(',')).join('\r\n')+'\r\n';
 }
 function metaPlan(p,ids,confirmed){
  need(confirmed===true,'必须确认研究独立性、效应方向和量纲一致性');
  need(Array.isArray(ids)&&ids.length>=3&&ids.length<=512&&new Set(ids).size===ids.length&&ids.every(id=>typeof id==='string'),'选择3–512条不重复的研究');
  const rows=new Map(replay(p).rows.map(r=>[r.id,r]));
  const evidence=ids.map(id=>{const r=rows.get(id),e=r?.extraction;need(r?.fulltextStatus==='include'&&e&&typeof e.effect==='number'&&typeof e.standardError==='number','所选研究必须已纳入并完成数值证据提取');const variance=e.standardError**2;need(Number.isFinite(variance)&&variance>=1e-12&&variance<=1e12,'方差超出Meta引擎范围');return {id:r.id,title:r.record.title,doi:r.record.doi,source:r.source,reference:e.reference,outcome:e.outcome,effect:e.effect,standardError:e.standardError,variance,...(r.record.pdfCandidate?{pdfCandidate:r.record.pdfCandidate}:{})}});
  need(evidence.every(e=>e.outcome===evidence[0].outcome),'结局名称、效应尺度和单位必须完全一致');
  const project={schema:'rhmath-scientific-project/1',jobs:[{schema:'rhmath-external-job/1',operation:'scipy_meta_paule_mandel',engine:'scipy',parameters:{effects:evidence.map(e=>e.effect),variances:evidence.map(e=>e.variance)}}]};
  return {schema:'rhmath-review-meta-plan/1',question:p.question,criteria:p.criteria,evidence,project,scope:'人工确认的共同尺度独立研究；仅生成待运行Paule–Mandel任务，不自动汇总、不验证独立性、风险偏倚或出版偏倚。'};
 }
 return Object.freeze({create,replay,addSource,append,csv,screeningCSV,eventCSV,metaPlan,parsePdfCandidates});
}
Object.defineProperty(globalThis,'RHMathReview',{value:createReview(),writable:false,configurable:false});
