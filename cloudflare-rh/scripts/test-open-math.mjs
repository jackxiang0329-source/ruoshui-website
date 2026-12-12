import assert from 'node:assert/strict';
import worker from '../src/worker.js';
import {readFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
const html=await readFile(new URL('../public/open-math.html',import.meta.url),'utf8');
const js=await readFile(new URL('../public/open-math-workspace.js',import.meta.url),'utf8');
const script=html.match(/<script type="module">([\s\S]*?)<\/script>/)?.[1];
assert.ok(script,'main module missing');
const syntax=spawnSync(process.execPath,['--input-type=module','--check'],{input:script,encoding:'utf8'});
assert.equal(syntax.status,0,syntax.stderr);
const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
assert.equal(ids.length,new Set(ids).size,'duplicate HTML IDs');
for(const m of js.matchAll(/\$\("([^"]+)"\)/g))assert.ok(ids.includes(m[1]),'missing HTML ID: '+m[1]);
assert.ok(html.includes('import {openProblem,initialize} from "/open-math-workspace.js"'));
assert.ok(html.includes('readGlobalCatalog(guides,params'));
assert.ok(html.includes('initialize();'));
const research=await readFile(new URL('../public/open-math-research.js',import.meta.url),'utf8');
for(const m of research.matchAll(/\$\("([^"]+)"\)/g))assert.ok(ids.includes(m[1]),'missing research HTML ID: '+m[1]);
const collaboration=await readFile(new URL('../public/open-math-collaboration.js',import.meta.url),'utf8');
assert.ok(js.includes('import {initializeCollaboration} from "/open-math-collaboration.js"'));
assert.ok(ids.includes('omCollab'));
for(const m of collaboration.matchAll(/\$\("([^"]+)"\)/g)){
 assert.ok(ids.includes('omC'+m[1]),'missing collaboration HTML ID: '+m[1]);
}
const adminHtml=await readFile(new URL('../public/open-math-admin.html',import.meta.url),'utf8');
const adminJs=await readFile(new URL('../public/open-math-admin.js',import.meta.url),'utf8');
const adminIds=[...adminHtml.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
assert.equal(adminIds.length,new Set(adminIds).size,'duplicate admin IDs');
for(const m of adminJs.matchAll(/\$\("([^"]+)"\)/g))assert.ok(adminIds.includes(m[1]),'missing admin HTML ID: '+m[1]);
const guideSource=await readFile(new URL('../public/open-math-guides.js',import.meta.url),'utf8');
const {guides,guideFor,searchGuides}=await import('data:text/javascript;base64,'+Buffer.from(guideSource).toString('base64'));
assert.ok(Object.keys(guides).length>=293);
for(const [id,g] of Object.entries(guides)){
 assert.match(id,/^[A-Za-z0-9._'-]{1,300}$/);
 for(const key of ['title','field','summary','caution'])assert.ok(typeof g[key]==='string'&&/[\u3400-\u9fff]/.test(g[key]),id+': missing Chinese '+key);
 assert.equal(guideFor(id),g);
 assert.equal((g.summary.match(/\\\(/g)||[]).length,(g.summary.match(/\\\)/g)||[]).length,id+': unmatched inline math');
}
assert.equal(guideFor('__proto__'),null);
assert.equal(guideFor('missing'),null);
assert.ok(searchGuides("ＥＲＤＯＳ５　素数").some(([id])=>id==="Erdos5.erdos_5"));
assert.ok(searchGuides("哥德巴赫","数论",true).some(([id])=>id==="GoldbachConjecture.goldbach"));
assert.ok(searchGuides("","",true).length>=244);
assert.ok(searchGuides("","不存在的学科").length===0);
assert.ok(searchGuides("埃尔德什第17题").some(([id])=>id==="Erdos17.erdos_17"));
assert.ok(searchGuides("埃尔德什第32题").some(([id])=>id==="Erdos32.erdos_32"));
assert.ok(searchGuides("Sidon","组合数论",true).some(([id])=>id==="Erdos30.erdos_30"));
assert.ok(searchGuides("向日葵","组合数学",true).some(([id])=>id==="Erdos20.erdos_20"));
assert.ok(guideFor("Erdos28.erdos_28").summary.includes("limsup"));
const drafts=searchGuides("","",false,"statement-draft");
assert.ok(drafts.length>=129);
assert.equal(drafts.length+searchGuides("","",false,"guide").length,Object.keys(guides).length);
assert.ok(drafts.every(([id,g])=>g.license&&g.source&&g.caution.includes("未独立审校")));
assert.ok(searchGuides("Sidon","组合数论",true,"statement-draft").some(([id])=>id==="Erdos44.erdos_44"));
assert.ok(searchGuides("Euler","数论",true,"statement-draft").some(([id])=>id==="Erdos51.erdos_51"));
assert.ok(searchGuides("Ramsey","图论",true,"statement-draft").some(([id])=>id==="Erdos78.erdos_78"));
assert.ok(searchGuides("单位距离","离散几何",true,"statement-draft").some(([id])=>id==="Erdos90.erdos_90"));
assert.ok(guideFor("Erdos90.erdos_90.variants.sawin_explicit").summary.includes("1.014114"));
assert.ok(guideFor("Erdos61.erdos_61").summary.includes("充分大"));
assert.ok(searchGuides("三元","集合论",true,"statement-draft").some(([id])=>id==="Erdos70.erdos_70"));

assert.ok(searchGuides("","",false,"unknown-mode").length===0);
assert.ok(html.includes('id="omGuideMode"'));
assert.ok(js.includes('正式 Lean 陈述中文译稿'));
const license=await readFile(new URL('../public/open-math-source-license.txt',import.meta.url),'utf8');
assert.ok(license.includes('The Formal Conjectures Authors')&&license.includes('Apache License')&&license.includes('Version 2.0'));
for(const m of script.matchAll(/\$\(["']([^"']+)["']\)/g))assert.ok(ids.includes(m[1]),'missing inline HTML ID: '+m[1]);


assert.ok(guideFor("DedekindNumber.M_eq").title.includes("闭式"));
assert.ok(guideFor("DedekindNumber.M_eq_M'").title.includes("反链"));
for(const [id,g] of Object.entries(guides))if(g.source&&/^Erdos\d+\./.test(id)){const n=id.match(/^Erdos(\d+)\./)[1];assert.ok(g.source.endsWith("/ErdosProblems/"+n+".lean"),id+": mismatched source number");}

for(const g of Object.values(guides)){if(g.source)assert.match(g.source,/^https:\/\/github\.com\/google-deepmind\/formal-conjectures\/blob\/[a-f0-9]{40}\/FormalConjectures\//);}

assert.ok(html.includes('import {guides,guideFor,searchGuides} from "/open-math-guides.js"'));
assert.ok(js.includes('import {guideFor,guides} from "/open-math-guides.js"'));

const routeSource=await readFile(new URL('../public/open-math-pages.js',import.meta.url),'utf8');
const {pages,routeFor,routePath,legacy}=await import('data:text/javascript;base64,'+Buffer.from(routeSource).toString('base64'));
const ui=await readFile(new URL('../public/open-math-ui.js',import.meta.url),'utf8');
const css=await readFile(new URL('../public/open-math-ui.css',import.meta.url),'utf8');
assert.equal(Object.keys(pages).length,26);
assert.equal(new Set(Object.keys(pages).map(routePath)).size,26);
assert.equal(routePath('discovery'),'/open-math/discovery/');
assert.deepEqual(pages.discovery.sections,['source-discovery']);
assert.equal(pages.discovery.upstream,null);
for(const [key,p] of Object.entries(pages)){
 assert.equal(routeFor(routePath(key)),key,key+': route');
 assert.equal(routeFor(routePath(key),'#detail','Example.id'),'detail');
 assert.ok(p.sections.every(id=>ids.includes(id)),key+': missing section');
 if(key!=='home')assert.equal(routeFor(routePath(key)+'index.html'),key,key+': static entry');
}
for(const [hash,key] of Object.entries(legacy))assert.equal(routeFor('/open-math.html','#'+hash),key);
for(const m of ui.matchAll(/\$\(["']([^"']+)["']\)/g))assert.ok(ids.includes(m[1]),'missing UI ID: '+m[1]);
assert.ok(html.includes('/open-math-ui.css')&&html.includes('initializeUI();'));
assert.ok(css.includes('@media(max-width:640px)')&&css.includes('[data-theme="dark"]')&&css.includes('[hidden]{display:none!important}'));
assert.ok(ui.includes('matrixSize=100')&&ui.includes('omMatrixNext')&&ui.includes('omMatrixPrev'));
assert.ok(js.includes('new Event("om:navigate")'));
assert.ok(Object.keys(guides).length>=293,'既有数学资料不得丢失');


assert.equal(routeFor('/','#compression'),'archive');
assert.equal(routeFor('/','#verification'),'archive');
assert.equal(routeFor('/','#problems'),'problems');
assert.equal(routeFor('/'),'home');
assert.ok(html.includes('om-home-hero')&&html.includes('黎曼猜想形式化研究档案'));
const archive=await readFile(new URL('../public/open-math-archive.js',import.meta.url),'utf8');
for(const m of archive.matchAll(/\$\(["']([^"']+)["']\)/g))assert.ok(ids.includes(m[1]),'missing archive ID: '+m[1]);
assert.ok(!archive.includes('/api/upstream/')&&!archive.includes('setInterval('));
const analyticsSource=await readFile(new URL('../public/open-math-analytics.js',import.meta.url),'utf8');
const {instant,utcDay,filterRecords,summarize,rank,groupDays,monthCells,csvValue,exportCSV}=await import('data:text/javascript;base64,'+Buffer.from(analyticsSource).toString('base64'));
const sample=[
 {problem_id:'A',title:'Prime Graph',outcome:'open',handle:'Alice',points:12,created_at:'2026-11-28 09:20:00',model:'M1'},
 {problem_id:'A',title:'Prime Graph',outcome:'pending',handle:'alice',points:8,created_at:'2026-11-28T09:45:00Z',model:'M2'},
 {problem_id:'B',title:'Other',outcome:'known',handle:'Bob',points:15,created_at:'2026-11-27T23:30:00-02:00'},
 {problem_id:'C',title:'Other',outcome:'unexpected',created_at:'bad'}
];
assert.equal(instant('2026-11-28 09:20:00'),Date.UTC(2026,10,28,9,20));
assert.equal(utcDay(sample[2].created_at),'2026-11-28');
assert.equal(instant('bad'),null);
assert.equal(filterRecords(sample,{query:'ＰＲＩＭＥ graph'}).length,2);
assert.equal(filterRecords(sample,{handle:'ALICE',outcome:'open'}).length,1);
assert.equal(filterRecords(sample,{hours:1,now:Date.UTC(2026,10,28,10)}).length,2);
assert.equal(summarize(sample).problems,3);
assert.equal(summarize(sample).contributors,2);
assert.equal(summarize(sample).other,1);
assert.equal(rank(sample)[0].points,20);
assert.equal(rank(sample)[0].model,'M2');
assert.equal(groupDays(sample).get('2026-11-28').length,3);
assert.equal(monthCells(2024,2).filter(Boolean).length,29);
assert.equal(monthCells(2026,11).length%7,0);
assert.equal(monthCells(2026,11)[6],'2026-11-01');
assert.equal(csvValue('=1+1'),'"\'=1+1"');
assert.ok(exportCSV(sample).includes('Prime Graph'));


const offlineSource=await readFile(new URL('../public/open-math-offline.js',import.meta.url),'utf8');
const {offlineCatalog,catalogNotice,readCatalog}=await import('data:text/javascript;base64,'+Buffer.from(offlineSource).toString('base64'));
const allLocal=offlineCatalog(guides,new URLSearchParams({limit:'30',offset:'0'}));
assert.equal(allLocal.total,Object.keys(guides).length);
assert.equal(allLocal.items.length,30);
assert.ok(allLocal.items.every(x=>x.offline&&!Object.hasOwn(x,'solved')&&!Object.hasOwn(x,'liveAgents')));
assert.ok(offlineCatalog(guides,new URLSearchParams(),'黎曼猜想').items.length);
assert.ok(offlineCatalog(guides,new URLSearchParams({source:'Erdős Problems',limit:'100'})).items.every(x=>/^Erdos\d+\./.test(x.id)));
assert.equal(offlineCatalog(guides,new URLSearchParams({kind:'open'})).unsupported,true);
assert.equal(offlineCatalog(guides,new URLSearchParams({sort:'prize'})).total,0);
assert.ok(catalogNotice(allLocal).includes('非完整原站目录'));
const offlineResponse=await readCatalog(guides,new URLSearchParams({limit:'5'}),{fetcher:async()=>new Response('{}',{status:502})});
assert.equal(offlineResponse.items.length,5);
assert.equal(offlineResponse.offline,true);
await assert.rejects(()=>readCatalog(guides,new URLSearchParams(),{fetcher:async()=>new Response('{}',{status:400})}),/HTTP 400/);
const staleResponse=await readCatalog(guides,new URLSearchParams(),{fetcher:async()=>Response.json({total:1,items:[{id:'A'}]},{headers:{'X-Open-Math-Cache':'stale','X-Open-Math-Cached-At':'2026-11-28T00:00:00Z'}})});
assert.ok(staleResponse.stale&&catalogNotice(staleResponse).includes('此前成功'));

// Offline fallback must not turn user cancellation into stale results.
{
 const sampleGuides={
  a:{title:'拓扑',field:'拓扑学'},b:{title:'辛几何',field:'辛几何'},
  c:{title:'信息',field:'信息论'},d:{title:'偏微分方程',field:'偏微分方程'}
 };
 for(const [field,want] of [['General Topology','a'],[' general topology ','a'],['拓扑学','a'],['Geometry','b'],['Computer Science','c'],['Analysis','d']])
  assert.deepEqual(offlineCatalog(sampleGuides,new URLSearchParams({field})).items.map(x=>x.id),[want]);
 for(const [params,want] of [[{limit:'1',offset:'1'},['b']],[{limit:'1.5',offset:'-1'},['a','b','c','d']],[{offset:'Infinity'},['a','b','c','d']],[{offset:'9'},[]],[{limit:'1e2'},['a','b','c','d']],[{offset:'9007199254740992'},['a','b','c','d']]])
  assert.deepEqual(offlineCatalog(sampleGuides,new URLSearchParams(params)).items.map(x=>x.id),want);
 const cancelled=new AbortController();cancelled.abort();let called=false;
 await assert.rejects(readCatalog(sampleGuides,new URLSearchParams(),{signal:cancelled.signal,fetcher:async()=>{called=true;throw Error('unexpected request')}}),{name:'AbortError'});
 assert.equal(called,false);
 await assert.rejects(readCatalog(sampleGuides,new URLSearchParams(),{fetcher:async()=>{throw new DOMException('cancelled','AbortError')}}),{name:'AbortError'});
 const during=new AbortController();
 await assert.rejects(readCatalog(sampleGuides,new URLSearchParams(),{signal:during.signal,fetcher:async()=>({ok:true,json:async()=>{during.abort();return {total:1,items:[{id:'a'}]}}})}),{name:'AbortError'});
 assert.equal((await readCatalog(sampleGuides,new URLSearchParams(),{fetcher:async()=>{throw Error('network')}})).offline,true);
 console.log('开放数学离线学科、分页与请求取消17项回归通过');
}


const req=(p,method='GET')=>worker.fetch(new Request('https://example.test'+p,{method}),{},{}); 
const original=globalThis.fetch;let calls=[];let mode='ok';
globalThis.fetch=async (url,options)=>{
 const u=new URL(url);calls.push(u);
 assert.equal(u.origin,'https://lefttosolve.com');
 assert.equal(options.redirect,'error');
 if(mode==='nonjson')return new Response('<html>',{headers:{'Content-Type':'text/html'}});
 if(mode==='badjson')return new Response('{',{headers:{'Content-Type':'application/json'}});
 if(mode==='big')return new Response('x',{headers:{'Content-Type':'application/json','Content-Length':'9000000'}});
 if(mode==='404')return Response.json({error:'not_found'},{status:404});
 return Response.json({test:true});
};
try{
 for(const p of ['/api/open-math/stats','/api/open-math/solved','/api/open-math/problems?q=Goldbach&limit=30&offset=0','/api/open-math/problems/ComplexityTheory.P_ne_NP']){
  const r=await req(p);assert.equal(r.status,200);assert.equal((await r.json()).test,true);assert.equal(r.headers.get('X-Open-Math-Source'),'lefttosolve.com');
 }
 assert.equal(calls.at(-1).pathname,'/api/problems/ComplexityTheory.P_ne_NP');
 assert.equal(calls[2].searchParams.get('q'),'Goldbach');
 const before=calls.length;
 for(const p of ['/api/open-math/problems?limit=101','/api/open-math/problems?offset=-1','/api/open-math/problems?url=https%3A%2F%2Fevil.example','/api/open-math/problems/%2Ffoo','/api/open-math/problems?limit=0'])assert.equal((await req(p)).status,400,p);
 assert.equal((await req('/api/open-math/not-supported')).status,404);
 assert.equal((await req('/api/open-math/stats','POST')).status,405);
 assert.equal(calls.length,before,'invalid requests must not reach upstream');
 for(const m of ['nonjson','badjson','big']){mode=m;assert.equal((await req('/api/open-math/stats')).status,502,m)}
 mode='404';assert.equal((await req('/api/open-math/problems/missing')).status,404);
 const retiredBefore=calls.length;
 assert.equal((await req('/api/admin/collect','POST')).status,410);
 assert.equal((await req('/api/upstream/graph.json')).status,410);
 assert.equal((await (await req('/api/status')).json()).retired,true);
 await worker.scheduled({}, {DB:{prepare(){throw Error('retired collection must never access DB')}}}, {waitUntil(){throw Error('retired collection must never schedule work')}});
 assert.equal(calls.length,retiredBefore,'retired collection must never fetch upstream');
}finally{globalThis.fetch=original}
console.log('开放数学代理、页面模块语法、DOM 标识及接口边界测试通过（模拟数据，不代表生产联通或 Lean 校验）');


// Independent corpus: verify exact snapshots, source coverage, provenance, local search and no network dependency.
const globalSrc=await readFile(new URL('../public/open-math-global.js',import.meta.url),'utf8');
const offlineModuleURL='data:text/javascript;base64,'+Buffer.from(await readFile(new URL('../public/open-math-offline.js',import.meta.url),'utf8')).toString('base64');
const globalModule=await import('data:text/javascript;base64,'+Buffer.from(globalSrc.replace('./open-math-offline.js',offlineModuleURL)).toString('base64'));
const indexFiles=await Promise.all(['open-math-erdos-index.json','open-math-global-index.json'].map(async f=>JSON.parse(await readFile(new URL('../public/'+f,import.meta.url),'utf8'))));
const merged=globalModule.mergeIndexes(indexFiles);
assert.equal(merged.rows.length,2101);
assert.equal(indexFiles[0].rows.length,1221);
assert.equal(indexFiles[0].rows.reduce((s,r)=>s+r.oeis.length,0),564);
assert.equal(merged.rows.filter(x=>x.source==="Green's 100 Open Problems").length,100);
assert.equal(merged.rows.filter(x=>x.source==="Hilbert's Problems").length,23);
assert.equal(merged.rows.filter(x=>x.source==="Millennium Prize").length,7);
assert.equal(new Set(merged.rows.map(r=>r.id)).size,2101);
assert.throws(()=>globalModule.mergeIndexes([indexFiles[0],indexFiles[0]]),/重复/);
const cat=(q={},raw="")=>globalModule.globalCatalog(guides,merged,new URLSearchParams(q),raw);
assert.equal(cat({source:'Erdős Problems'}).total,1221);
assert.equal(cat({source:'Millennium Prize'}).total,7);
assert.equal(cat({source:"Green's 100 Open Problems"}).total,100);
assert.equal(cat({source:"Hilbert's Problems"}).total,23);
assert.ok(cat({},'黎曼猜想').items.some(x=>x.id==='source-clay-riemann'));
assert.ok(cat({source:'Erdős Problems'},'埃尔德什 142').items.some(x=>x.id==='source-erdos-142'));
assert.equal(cat({source:'Erdős Problems',limit:'30',offset:'30'}).items.length,30);
assert.equal(cat({kind:'open'}).unsupported,false);assert.equal(cat({kind:'open'}).total,0);
assert.ok(cat({source:'Formal Conjectures'}).total>=244);
assert.ok(cat().items.every(x=>!Object.hasOwn(x,'solved')&&!Object.hasOwn(x,'liveAgents')));
assert.ok(globalModule.relatedGuides(merged.rows.find(x=>x.id==='source-erdos-5'),guides).length>0);
assert.ok(html.includes('id="catalogMode"')&&html.includes('id="omGlobalSources"'));
console.log('Independent multi-source index regression checks passed');

// Independent catalog uses the same pagination and cancellation rules as fallback.
{
 const sampleGuides={a:{title:'甲',field:'数论'},b:{title:'乙',field:'数论'},c:{title:'丙',field:'数论'}};
 const sampleIndex={rows:[],complete:true};
 const query=p=>globalModule.globalCatalog(sampleGuides,sampleIndex,new URLSearchParams(p));
 for(const [params,want] of [[{limit:'1',offset:'1'},['b']],[{limit:'1.5',offset:'-1'},['a','b','c']],[{limit:'1e2'},['a','b','c']],[{offset:'Infinity'},['a','b','c']],[{offset:'9'},[]],[{offset:'9007199254740992'},['a','b','c']],[{limit:'0'},['a']]]){
  assert.deepEqual(query(params).items.map(x=>x.id),want);
  assert.deepEqual(query(params).items.map(x=>x.id),offlineCatalog(sampleGuides,new URLSearchParams(params)).items.map(x=>x.id));
 }
 const partial=globalModule.globalCatalog(sampleGuides,{...sampleIndex,missingIndexes:['/open-math-formal-manifest.json']},new URLSearchParams());
 assert.equal(partial.partialIndex,true);assert.deepEqual(partial.missingIndexes,['/open-math-formal-manifest.json']);
 assert.ok(globalModule.globalNotice(partial).includes('下次读取将重新尝试'));
 assert.equal(query({}).partialIndex,false);
 const fresh=await import('data:text/javascript;base64,'+Buffer.from(globalSrc.replace('./open-math-offline.js',offlineModuleURL)+'\n// partial-cache-test').toString('base64'));
 const oldFetch=globalThis.fetch;let requests=0,abort=null;
 try{
  globalThis.fetch=async path=>{
   requests++;abort?.abort();
   if(['/open-math-erdos-index.json','/open-math-global-index.json','/open-math-thesis-index.json'].includes(path))return Response.json({schema:1,rows:[]});
   return new Response('{}',{status:503});
  };
  const pre=new AbortController();pre.abort();
  await assert.rejects(fresh.readGlobalCatalog(sampleGuides,new URLSearchParams(),{signal:pre.signal}),{name:'AbortError'});
  assert.equal(requests,0);
  abort=new AbortController();
  const cancelled=fresh.readGlobalCatalog(sampleGuides,new URLSearchParams(),{signal:abort.signal});
  const shared=fresh.readGlobalCatalog(sampleGuides,new URLSearchParams());
  await assert.rejects(cancelled,{name:'AbortError'});
  const result=await shared;
  assert.equal(requests,8);
  assert.equal(result.partialIndex,true);assert.equal(result.missingIndexes.length,5);
  assert.equal(result.total,3);
  abort=null;
  await fresh.readGlobalCatalog(sampleGuides,new URLSearchParams());
  assert.equal(requests,16);
 }finally{globalThis.fetch=oldFetch}
 console.log('独立目录分页、部分索引重试与共享读取取消26项回归通过');
}



const thesisIndex=JSON.parse(await readFile(new URL('../public/open-math-thesis-index.json',import.meta.url),'utf8'));
const formalSeed=JSON.parse(await readFile(new URL('../public/open-math-formal-seed.json',import.meta.url),'utf8'));
const formalManifest={schema:1,repository:formalSeed.repository,revision:formalSeed.revision,complete:false,files:formalSeed.records.map((f,i)=>({id:"source-formal-"+i.toString(16).padStart(24,"0"),path:f.path}))};
const expanded=globalModule.mergeIndexes([...indexFiles,thesisIndex],formalManifest);
assert.equal(expanded.rows.length,7136);
assert.equal(expanded.formalCount,12);
assert.equal(expanded.formalComplete,false);
assert.equal(expanded.complete,true);
assert.equal(expanded.rows.filter(r=>r.source==="Thesis and Paper Problems").length,5035);
assert.equal(new Set(thesisIndex.entries.map(x=>x[2])).size,33);
assert.equal(new Set(expanded.rows.map(r=>r.id)).size,7136);
assert.ok(expanded.rows.find(r=>r.id==="source-erdos-91").formalFiles[0].local.endsWith("/91.lean"));
assert.ok(expanded.rows.find(r=>r.id==="source-thesis-17").url.endsWith("#q17"));
assert.ok(formalSeed.records.every(f=>f.source.includes("theorem ")));
const thesisResults=globalModule.globalCatalog(guides,expanded,new URLSearchParams({source:"Thesis and Paper Problems",limit:"30"}));
assert.equal(thesisResults.total,5035);
assert.equal(thesisResults.items.length,30);
assert.ok(globalModule.globalCatalog(guides,expanded,new URLSearchParams({source:"Thesis and Paper Problems"}),"Q5049").items.some(r=>r.id==="source-thesis-5049"));
assert.ok(globalModule.globalNotice(thesisResults).includes("部分收录"));
assert.equal(spawnSync(process.execPath,['cloudflare-rh/scripts/import-open-math-formal.mjs','--self-test'],{encoding:'utf8'}).status,0);
console.log('Expanded literature and formal-source regression checks passed');


const seedNames=["open-math-formal-seed.json",...["001-015","016-030","031-045","046-060","061-075","076-090","103-118","119-135","136-150","151-164","165-181","182-195","green-001-015","oeis-001-010","oeis-011-024","arxiv-001-011","arxiv-012-024"].map(x=>"open-math-formal-seed-"+x+".json")];
const seedParts=await Promise.all(seedNames.map(async name=>JSON.parse(await readFile(new URL('../public/'+name,import.meta.url),'utf8'))));
const allSeeds=seedParts.flatMap(x=>x.records);
const sourceLock=JSON.parse(await readFile(new URL("./formal-source-lock.json",import.meta.url),"utf8"));
assert.equal(sourceLock.count,2168);
assert.equal(sourceLock.files.length,2168);
assert.equal(new Set(sourceLock.files.map(f=>f.path)).size,2168);
assert.equal(sourceLock.files.reduce((n,f)=>n+f.bytes,0),8503351);
const lockedByPath=new Map(sourceLock.files.map(f=>[f.path,f]));
const {createHash}=await import("node:crypto");
for(const seed of allSeeds){const f=lockedByPath.get(seed.path),bytes=Buffer.from(seed.source,"utf8");assert.ok(f,seed.path);assert.equal(f.blob,seed.blob);assert.equal(f.bytes,bytes.length);assert.equal(createHash("sha1").update("blob "+bytes.length+"\0").update(bytes).digest("hex"),f.blob,seed.path)}
assert.equal(allSeeds.length,228);
assert.equal(new Set(allSeeds.map(x=>x.path)).size,228);
assert.ok(seedParts.every(x=>x.revision===formalSeed.revision&&x.license==="Apache-2.0"));
assert.ok(allSeeds.every(x=>x.source.includes("Apache License")&&/\b(?:theorem|lemma)\s/.test(x.source)));
assert.deepEqual(Array.from({length:195},(_,i)=>i+1).filter(n=>!allSeeds.some(f=>f.path.startsWith("FormalConjectures/ErdosProblems/")&&f.number===n)),[8,27,37,54,55,62,76,84,106,112,117,122,129,132,135,140,144,149,167,169,176,177,179,182,187]);
const allFormal={...formalManifest,files:allSeeds.map((f,i)=>({id:"source-formal-"+i.toString(16).padStart(24,"0"),path:f.path}))};
const unsolvedFixture={schema:1,source:"ulamai/UnsolvedMath",revision:"d371ee917ac9647fbb06cd6fc529deec6f3dda82",published:2,rows:[{id:"source-unsolved-2",title:"Test KOU",titleZh:"库罗夫卡问题",source:"Kourovka Notebook",fields:["Group Theory"],url:"https://example.org/"}],aliases:[{canonicalId:"source-erdos-1",id:"source-unsolved-1",title:"Test EP",titleZh:"埃尔德什问题",source:"Erdős Problems",fields:["Number Theory"],url:"https://example.org/"}],collections:[]};
const combinedIndex=globalModule.mergeIndexes([...indexFiles,thesisIndex],allFormal,unsolvedFixture);
assert.equal(combinedIndex.formalCount,228);
assert.equal(combinedIndex.rows.length,7137);
assert.equal(combinedIndex.unsolvedCount,2);
assert.equal(combinedIndex.unsolvedAliases,1);
assert.equal(combinedIndex.rows.find(x=>x.id==="source-erdos-1").additionalSources.length,1);
assert.equal(globalModule.globalCatalog(guides,combinedIndex,new URLSearchParams({source:"Kourovka Notebook"})).total,1);
assert.equal(spawnSync(process.execPath,['cloudflare-rh/scripts/import-open-math-unsolved.mjs','--self-test'],{encoding:'utf8'}).status,0);
console.log('228 source files and cross-dataset metadata merge tests passed');

// Full corpus files are not equivalent to mathematical problem records.
const helperFixture={...formalManifest,complete:true,expectedFiles:formalManifest.files.length+1,files:[...formalManifest.files,{id:"source-formal-ffffffffffffffffffffffff",path:"FormalConjecturesForMathlib/Combinatorics/Example.lean"}]};
const withHelper=globalModule.mergeIndexes([...indexFiles,thesisIndex],helperFixture);
assert.equal(withHelper.formalCount,formalManifest.files.length+1);
assert.equal(withHelper.formalSupportCount,1);
assert.equal(withHelper.formalExpectedCount,formalManifest.files.length+1);
assert.equal(withHelper.formalGroups["FormalConjecturesForMathlib/Combinatorics"],1);
assert.equal(withHelper.formalComplete,true);
assert.equal(withHelper.rows.length,expanded.rows.length);
assert.equal(globalModule.mergeIndexes([...indexFiles,thesisIndex],{...helperFixture,expectedFiles:999}).formalComplete,false);
assert.equal(globalModule.mergeIndexes([...indexFiles,thesisIndex],{...helperFixture,expectedFiles:undefined}).formalComplete,false);
console.log("Verified corpus coverage and separate support-library counts");

const greenSeeds=allSeeds.filter(f=>f.path.startsWith("FormalConjectures/GreensOpenProblems/"));
assert.equal(greenSeeds.length,10);
for(const f of greenSeeds){const row=combinedIndex.rows.find(r=>r.id==="source-green-"+f.number);assert.ok(row?.formalFiles.some(x=>x.path===f.path),f.path)}
assert.equal(combinedIndex.rows.filter(r=>r.source==="Green's 100 Open Problems").length,100);
console.log("Green collection source linking and deduplication passed");

const opgRows=merged.rows.filter(r=>r.source==="Open Problem Garden");
assert.equal(opgRows.length,351);
assert.equal(new Set(opgRows.map(r=>r.url)).size,351);
assert.ok(opgRows.every(r=>r.url.startsWith("https://www.openproblemgarden.org/op/")&&r.metadataUrl.includes("8a101c5fad18e9e9a9f57880e9d725ab7a7cfe93")));
const opgAlias={schema:1,source:"ulamai/UnsolvedMath",revision:"d371ee917ac9647fbb06cd6fc529deec6f3dda82",published:1,rows:[{...opgRows[0],id:"source-unsolved-999999",url:opgRows[0].url.replace("www.","")+"/"}],aliases:[],collections:[]};
const opgMerged=globalModule.mergeIndexes(indexFiles,null,opgAlias);
assert.equal(opgMerged.rows.length,merged.rows.length);
assert.equal(opgMerged.unsolvedAliases,1);
assert.equal(opgMerged.rows.find(r=>r.id===opgRows[0].id).additionalSources.length,1);
console.log("351 Open Problem Garden links and exact URL alias deduplication passed");

const moRow={id:"source-mo-123",number:123,title:"Example title",titleZh:"Example title",source:"MathOverflow",fields:["Number Theory"],url:"https://mathoverflow.net/questions/123",locator:"123",license:"CC BY-SA 4.0",attribution:"Example Author",reviewStatus:"candidate-unreviewed"};
const moFixture={schema:1,source:"MathOverflow data dump",snapshot:"2026-01-01",total:1,rows:[moRow]};
const moIndex=globalModule.mergeIndexes(indexFiles,null,null,moFixture);
assert.equal(moIndex.mathoverflowCount,1);
assert.equal(moIndex.rows.length,merged.rows.length+1);
assert.equal(globalModule.globalCatalog(guides,moIndex,new URLSearchParams({source:"MathOverflow"})).total,1);
assert.throws(()=>globalModule.mergeIndexes(indexFiles,null,null,{...moFixture,rows:[{...moRow,attribution:""}]}));
console.log("MathOverflow metadata fixture integration checks passed");

const oeisRows=merged.rows.filter(r=>r.source==="OEIS");
assert.equal(oeisRows.length,357);
assert.equal(new Set(oeisRows.map(r=>r.locator)).size,357);
assert.ok(oeisRows.every(r=>/^A\d{6}$/.test(r.locator)&&r.url==="https://oeis.org/"+r.locator&&!r.formalFiles));
const oeisSeeds=allSeeds.filter(f=>f.path.startsWith("FormalConjectures/OEIS/"));
assert.equal(oeisSeeds.length,24);
for(const f of oeisSeeds){const row=combinedIndex.rows.find(r=>r.id==="source-oeis-a"+String(f.number).padStart(6,"0"));assert.ok(row?.formalFiles.some(x=>x.path===f.path),f.path)}
assert.equal(combinedIndex.rows.filter(r=>r.source==="OEIS").length,357);
console.log("OEIS sequence reference and local-source linkage checks passed");

const arxivRows=merged.rows.filter(r=>r.source==="arXiv");
assert.equal(arxivRows.length,42);
assert.equal(arxivRows.reduce((n,r)=>n+r.formalUpstream.length,0),47);
assert.equal(new Set(arxivRows.flatMap(r=>r.formalUpstream.map(f=>f.path))).size,47);
assert.ok(arxivRows.every(r=>r.url==="https://arxiv.org/abs/"+r.locator&&!r.formalFiles));
const arxivSeeds=allSeeds.filter(f=>f.path.startsWith("FormalConjectures/Arxiv/"));
assert.equal(arxivSeeds.length,24);
for(const f of arxivSeeds){const row=combinedIndex.rows.find(r=>r.source==="arXiv"&&r.formalUpstream.some(x=>x.path===f.path));assert.ok(row?.formalFiles.some(x=>x.path===f.path),f.path)}
assert.equal(combinedIndex.rows.filter(r=>r.source==="arXiv").length,42);
console.log("arXiv paper grouping and exact local source linkage checks passed");

const linkFixture={schema:1,format:"research-links-v1",revision:"8a101c5fad18e9e9a9f57880e9d725ab7a7cfe93",source:"https://github.com/lefttosolve2/open-math-agents",total:3,counts:{mo:1,oeis:1,arxiv:1},rows:[["mo","123"],["oeis",oeisRows[0].locator],["arxiv",arxivRows[0].locator]]};
const linkIndex=globalModule.mergeIndexes(indexFiles.concat(thesisIndex),null,null,moFixture,linkFixture);
assert.equal(linkIndex.researchLinkCount,3);assert.equal(linkIndex.researchLinkAliases,3);
assert.throws(()=>globalModule.mergeIndexes(indexFiles,null,null,null,{...linkFixture,total:4}));
console.log("Research source identifier merge fixture passed");

const declaredFixture={...formalManifest,files:formalManifest.files.map((f,i)=>i?f:{...f,declarations:[{name:"sample.research",kind:"theorem",line:12,category:"research open",ams:["11"],verification:"not-checked"}]})};
const declarationIndex=globalModule.mergeIndexes([...indexFiles,thesisIndex],declaredFixture);
assert.equal(declarationIndex.declarationCounts.researchOpen,1);
assert.equal(declarationIndex.declarationCounts.total,1);
assert.ok(globalModule.globalCatalog(guides,declarationIndex,new URLSearchParams({}),"sample.research").items.some(r=>r.id==="source-erdos-91"));
assert.throws(()=>globalModule.mergeIndexes(indexFiles,{...declaredFixture,files:[{...declaredFixture.files[0],declarations:[{...declaredFixture.files[0].declarations[0],verification:"verified"}]}]}));
console.log("Source declaration lookup and unverified proof boundary passed");

const textFixture={schema:1,revision:"8a101c5fad18e9e9a9f57880e9d725ab7a7cfe93",total:1,rows:[["mo","123","Unique research title for text indexing"]]};
const textIndex=globalModule.mergeIndexes(indexFiles,null,null,moFixture,null,textFixture);
assert.equal(textIndex.textCount,1);assert.equal(textIndex.rows.find(r=>r.id==="source-mo-123").originalTitle,textFixture.rows[0][2]);
assert.equal(globalModule.globalCatalog(guides,textIndex,new URLSearchParams({}),"Unique research title for text indexing").total,1);
assert.throws(()=>globalModule.mergeIndexes(indexFiles,null,null,null,null,textFixture));
console.log("Licensed research title indexing passed");

const dedupTest=globalModule.deduplicateSourceRows([{id:"source-hilbert-1",source:"Hilbert's Problems",title:"H1",fields:[],url:"https://example.org/hilbert"},{id:"source-unsolved-123",source:"Hilbert's Problems",sourceNumber:"HILBERT-1",title:"H1 alias",fields:["Set Theory"],url:"https://example.org/hilbert"},{id:"source-hilbert-2",source:"Hilbert's Problems",title:"H2",fields:[],url:"https://example.org/hilbert"}]);
assert.equal(dedupTest.removed,1);assert.equal(dedupTest.rows.length,2);assert.deepEqual(dedupTest.rows[0].aliasIds,["source-unsolved-123"]);assert.deepEqual(dedupTest.rows[0].fields,["Set Theory"]);
assert.equal(globalModule.globalCatalog(guides,declarationIndex,new URLSearchParams({kind:"open"})).total,1);
console.log("Source identity deduplication and source-category filtering passed");

assert.ok(combinedIndex.rows.find(r=>r.id==="source-erdos-1").aliasIds.includes("source-unsolved-1"));
assert.ok(linkIndex.rows.find(r=>r.id==="source-mo-123").aliasIds.includes("source-link-mo-123"));
console.log("Existing cross-source alias preservation passed");

 
// The production context review is a historical source audit, not equivalence proof.
{
 const raw=await readFile(new URL('../vendor/research-text-context-review.json',import.meta.url));
 const review=JSON.parse(raw.toString('utf8'));
 assert.equal(review.schema,1);
 assert.equal(review.revision,'8a101c5fad18e9e9a9f57880e9d725ab7a7cfe93');
 assert.equal(review.scope,'Source-context review, not formal equivalence proof. No deletion is authorized.');
 // Exact reviewed source snapshot: updating this pin requires a reviewed replacement.
 assert.equal(createHash('sha1').update('blob '+raw.length+'\0').update(raw).digest('hex'),'e072267de854a9789ed621a863ab021c7fc43005');
 assert.equal(review.decisions.length,55);
 const groups=new Set(),records=new Set();
 for(const group of review.decisions){
  assert.match(group.id,/^[a-f0-9]{24}$/);assert.ok(!groups.has(group.id));groups.add(group.id);
  assert.equal(group.decision,'retain-pending-equivalence');
  assert.ok(typeof group.noteZh==='string'&&/[\u3400-\u9fff]/.test(group.noteZh));
  assert.ok(Array.isArray(group.records)&&group.records.length>=2);
  for(const record of group.records){assert.match(record,/^oeis:A\d{6}$/);assert.ok(!records.has(record));records.add(record)}
 }
 assert.equal(records.size,125);
 console.log('生产数学上下文审校：55组、125条原始来源记录完整保留；未认证数学等价或授权删除');
}
