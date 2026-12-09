'use strict';
// 独立页面与综合页共用控制器；状态、事件和错误严格限制在所属模块根节点。
(()=>{
 const embedded=document.getElementById('rhEvidence');
 const root=embedded||(document.body?.dataset.rhmathModule==='review'?document.body:null);
 if(!root||root.dataset.rhmathMount==='ready')return;
 const prefix=embedded?'rhEvidence-':'';
 const $=id=>root.querySelector('#'+prefix+id);
 const required=["add","canonical","choice","counts","create","criteria","csv","date","design","detail","duplicate","effect","extract","filter","list","meta-confirm","meta-ids","meta-preview","meta-project","meta-result","meta-trace","next","notice","outcome","page","population","prev","protocol","query","question","reason","records","reference","resolve","restore","reviewer","ris","save","screening-csv","event-csv","se","search","selected","source","stage","vote"];
 const api=globalThis.RHMathReview,bib=globalThis.RHMathBibliography;
 const missing=required.filter(id=>!$(id));
 if(missing.length||!["create","replay","addSource","append","csv","screeningCSV","eventCSV","metaPlan","parsePdfCandidates"].every(key=>typeof api?.[key]==='function')||!['parseRIS','parseCSL','exportRIS'].every(key=>typeof bib?.[key]==='function')){
  root.dataset.rhmathMount='error';
  const notice=$('notice');if(notice)notice.textContent='本模块资源不完整，请重新加载或使用独立入口；其他模块不受影响。';
  for(const control of root.querySelectorAll('button,input,select,textarea'))control.disabled=true;
  return;
 }
 let project=null,result=null,selected='',page=0,reading=false;
 const status=t=>{$('notice').textContent=t},need=(ok,m)=>{if(!ok)throw Error(m)},val=id=>$(id).value.trim(),current=()=>{need(project,'请先建立或恢复项目');return project},sel=()=>{need(selected,'请先选择题录');return selected};
 function saveFile(name,content,type){const url=URL.createObjectURL(new Blob([content],{type})),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)}
 function refresh(){if(!project)return;$('meta-result').textContent='';$('meta-confirm').checked=false;result=api.replay(project);$('protocol').textContent=project.question+' ｜ '+project.criteria;$('save').disabled=$('add').disabled=$('screening-csv').disabled=$('event-csv').disabled=false;const c=result.counts;$('counts').textContent=`识别 ${c.identified} ｜ 去重 ${c.duplicates} ｜ 初筛待处理 ${c.titlePending} ｜ 初筛排除 ${c.titleExcluded} ｜ 全文待处理 ${c.fulltextPending} ｜ 全文排除 ${c.fulltextExcluded} ｜ 最终纳入 ${c.included} ｜ 已提取 ${c.extracted} ｜ 分歧 ${c.conflicts}`;list();detail()}
 function list(){const out=$('list');out.replaceChildren();if(!result)return;const q=val('search').toLowerCase(),f=val('filter'),rows=result.rows.filter(r=>(!q||r.record.title.toLowerCase().includes(q)||r.record.doi.includes(q))&&(f==='all'||f==='duplicate'&&r.duplicateOf||f==='included'&&r.fulltextStatus==='include'||f==='conflict'&&(r.titleStatus==='conflict'||r.fulltextStatus==='conflict')||f==='pending'&&(r.titleStatus==='pending'||r.fulltextStatus==='pending')));const pages=Math.max(1,Math.ceil(rows.length/25));page=Math.max(0,Math.min(page,pages-1));$('page').textContent=`${page+1}/${pages} 页，共 ${rows.length} 条`;$('prev').disabled=page===0;$('next').disabled=page>=pages-1;for(const r of rows.slice(page*25,page*25+25)){const li=document.createElement('li'),b=document.createElement('button');b.textContent=r.id+(selected===r.id?' · 当前':'');b.onclick=()=>{selected=r.id;detail();list()};li.append(b,document.createTextNode(r.record.title+' ｜ '+r.source+' ｜ '+r.titleStatus+' / '+r.fulltextStatus));out.append(li)}}
 function detail(){const r=result?.rows.find(x=>x.id===selected);$('selected').textContent=r?r.id+' · '+r.record.title:'未选记录';$('detail').textContent=r?JSON.stringify(r,null,2):'';for(const k of ['design','population','outcome','effect','reference'])$(k).value=r?.extraction?.[k]??'';$('se').value=r?.extraction?.standardError??''}
 function act(fn){return async()=>{if(reading)return;try{await fn()}catch(e){status(String(e.message||e).slice(0,500))}}}
 function update(e){project=api.append(current(),e);refresh();status('已记录；请保存项目备份。')}
 function change(next){project=next;selected='';page=0;refresh();status('已载入项目，请保存备份。')}
 $('create').onclick=act(()=>{if(project&&!confirm('放弃当前内存项目？请先保存。'))return;change(api.create(val('question'),val('criteria')))});
 $('restore').onchange=act(async()=>{const file=$('restore').files[0];if(!file)return;if(project&&!confirm('替换当前项目？请先保存。')){$('restore').value='';return}need(file.size<=3_000_000,'项目文件超限');reading=true;try{const p=JSON.parse(await file.text());api.replay(p);change(p)}finally{reading=false;$('restore').value=''}});
 $('save').onclick=act(()=>saveFile('rhmath-review.json',JSON.stringify(current()),'application/json'));
 $('add').onclick=act(async()=>{const p=current(),file=$('records').files[0],source=val('source'),query=val('query'),date=val('date');need(file&&file.size<=1_000_000,'请选择不超过1 MB的题录文件');reading=true;try{const raw=await file.text();let records;if(/\.ris$/i.test(file.name))records=bib.parseRIS(raw).records;else{const obj=JSON.parse(raw);if(obj?.schema==='rhmath-literature-search/1')records=obj.records;else if(obj?.schema==='rhmath-pdf-literature-candidates/1')records=api.parsePdfCandidates(obj);else records=bib.parseCSL(raw).records}project=api.addSource(p,source,query,date,records);refresh();$('records').value='';status(records.some(r=>r.pdfCandidate)?'PDF 候选已导入；作者、DOI、年份仍待人工核对，不参与 DOI 自动去重。':'来源已导入。')}finally{reading=false}});
 $('vote').onclick=act(()=>update({type:'vote',id:sel(),stage:val('stage'),reviewer:val('reviewer'),choice:val('choice'),reason:val('reason')}));
 $('resolve').onclick=act(()=>update({type:'resolve',id:sel(),stage:val('stage'),choice:val('choice'),reason:val('reason')}));
 $('duplicate').onclick=act(()=>update({type:'duplicate',id:sel(),canonical:val('canonical'),reason:val('reason')}));
 $('extract').onclick=act(()=>update({type:'extract',id:sel(),design:val('design'),population:val('population'),outcome:val('outcome'),effect:val('effect')===''?null:Number(val('effect')),standardError:val('se')===''?null:Number(val('se')),reference:val('reference')}));
 $('screening-csv').onclick=act(()=>saveFile('rhmath-screening-audit.csv','\ufeff'+api.screeningCSV(current()),'text/csv;charset=utf-8'));
 $('event-csv').onclick=act(()=>saveFile('rhmath-review-events.csv','\ufeff'+api.eventCSV(current()),'text/csv;charset=utf-8'));
 $('csv').onclick=act(()=>saveFile('rhmath-evidence.csv','\ufeff'+api.csv(current()),'text/csv;charset=utf-8'));
 $('ris').onclick=act(()=>{current();const r=result.rows.filter(x=>x.fulltextStatus==='include').map(x=>x.record);need(r.length,'暂无纳入研究');saveFile('rhmath-included.ris',bib.exportRIS(r),'text/plain;charset=utf-8')});
 const metaPlan=()=>api.metaPlan(current(),val('meta-ids').split(/[\s,，]+/).filter(Boolean),$('meta-confirm').checked);
 $('meta-ids').oninput=()=>{$('meta-result').textContent='';$('meta-confirm').checked=false};
 $('meta-preview').onclick=act(()=>{const plan=metaPlan();$('meta-result').textContent=JSON.stringify({studies:plan.evidence.length,outcome:plan.evidence[0].outcome,effects:plan.project.jobs[0].parameters.effects,variances:plan.project.jobs[0].parameters.variances,scope:plan.scope},null,2);status('计划结构已核验，尚未执行计算。')});
 $('meta-project').onclick=act(()=>saveFile('rhmath-meta-project.json',JSON.stringify(metaPlan().project),'application/json'));
 $('meta-trace').onclick=act(()=>saveFile('rhmath-meta-trace.json',JSON.stringify(metaPlan()),'application/json'));
 $('prev').onclick=()=>{page--;list()};$('next').onclick=()=>{page++;list()};$('filter').onchange=()=>{page=0;list()};$('search').oninput=()=>{page=0;list()};
 root.dataset.rhmathMount='ready';
})();
