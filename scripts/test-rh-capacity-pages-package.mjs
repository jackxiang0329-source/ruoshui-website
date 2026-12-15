import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,symlink,rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {createHash} from 'node:crypto';
import {stageBridge} from './stage-rh-unified-bridge.mjs';
import {verifyPreviewStaticAsset} from './ruoshui-release-readback.mjs';
import {CAPACITY_PREVIEW_RELEASE,CAPACITY_PREVIEW_ASSETS,capacityPreviewReport} from '../cloudflare-rh/latex-workbench/quick/unified-runtime-pins.mjs';
import {inventoryPages,verifyPagesContract,verifyCompletePagesTls,verifyPreviewSite,verifyPreviewDelivery,buildProductionCandidatePlan,PROPOSED_PRODUCTION_RELEASE} from './verify-rh-capacity-pages-package.mjs';
const checkout='a'.repeat(40),release={revision:checkout,openMathSchema:'0009',homepage:'ruoshui-toolbox',rhCollection:'retired'},routes={version:1,include:['/api/*','/texlyre/core/busytex/*'],exclude:[]},html='<input id="unifiedBusytex" type="checkbox">';
verifyPagesContract({release,routes,html},checkout);
for(const fixture of [{release:{...release,openMathSchema:'0006'},routes,html},{release:{...release,revision:'b'.repeat(40)},routes,html},{release,routes:{...routes,include:['/api/*']},html},{release,routes:{...routes,exclude:['/texlyre/*']},html},{release,routes,html:html.replace('>',' checked>')},{release,routes,html:html+html}]){
 assert.throws(()=>verifyPagesContract(fixture,checkout));
}
const htmlSha='c'.repeat(64),fontNames=['FandolSong-Regular','FandolSong-Bold','FandolHei-Regular','FandolHei-Bold','FandolKai-Regular','FandolFang-Regular'];
const trial=(engine,width,height)=>({status:'pass',pdfBytes:1024,pdfSha256:'d'.repeat(64),cancelledBeforeRetry:false,engine,viewport:{width,height},elapsedMs:1000,embeddedFonts:fontNames});
const tls={scope:'isolated-complete-pages-tls-not-cloudflare',origin:'https://capacity-fixture.rhmath.pages.dev',releaseReady:false,remoteWriteAllowed:false,complete:true,siteIdentity:{checkout,htmlSha256:htmlSha},trials:{'preview-xe':trial('xelatex',1280,900),'preview-lua':trial('lualatex',390,844),'reject-baseline':{status:'pass'}}};
verifyCompletePagesTls(tls,checkout,htmlSha);
const productionTls={...tls,scope:'isolated-production-candidate-tls-not-cloudflare',origin:'https://rhmath.pages.dev'};
verifyCompletePagesTls(productionTls,checkout,htmlSha,{productionCandidate:true});
assert.throws(()=>verifyCompletePagesTls(productionTls,checkout,htmlSha));
assert.throws(()=>verifyCompletePagesTls(tls,checkout,htmlSha,{productionCandidate:true}));
assert.throws(()=>verifyCompletePagesTls({...productionTls,releaseReady:true},checkout,htmlSha,{productionCandidate:true}));
assert.throws(()=>verifyCompletePagesTls(productionTls,checkout,htmlSha,{productionCandidate:'true'}));

for(const mutate of [
 x=>x.scope='isolated-local-tls-preview-not-cloudflare',x=>x.origin='https://rhmath.pages.dev',x=>x.releaseReady=true,x=>x.remoteWriteAllowed=true,x=>x.complete=false,x=>x.siteIdentity.checkout='b'.repeat(40),x=>x.siteIdentity.htmlSha256='e'.repeat(64),x=>delete x.trials['preview-lua'],x=>x.trials['reject-baseline'].status='fail',x=>x.trials['preview-xe'].embeddedFonts.pop(),x=>x.trials['preview-lua'].engine='xelatex',x=>x.trials['preview-lua'].viewport.width=1280,x=>x.trials['preview-xe'].pdfSha256='invalid',x=>x.trials['preview-xe'].pdfBytes=0,x=>x.trials['preview-xe'].cancelledBeforeRetry=true,x=>x.trials['preview-lua'].elapsedMs=0]){
 const bad=structuredClone(tls);mutate(bad);assert.throws(()=>verifyCompletePagesTls(bad,checkout,htmlSha));
}
console.log('PASS: complete Pages TLS evidence identity, six fonts, PDF digest, three trials, 16 tamper cases');
const pinnedRuntime=structuredClone(CAPACITY_PREVIEW_ASSETS);
const productionPages={scope:'complete-pages-preview-package-not-release',checkout,workflowRun:'123',handoffManifestSha256:'a'.repeat(64),tlsReport:{sha256:'b'.repeat(64)},files:{'latex.html':{sha256:htmlSha}},releaseReady:false,remoteWriteAllowed:false};
const productionHandoff={scope:'verified-preview-handoff-not-release',checkout,workflowRun:'123',releaseReady:false,remoteWriteAllowed:false,files:Object.fromEntries(Object.entries(pinnedRuntime).map(([n,p])=>['runtime/'+n,p]))};
const productionTlsBytes=Buffer.from(JSON.stringify(productionTls));
const proposed=buildProductionCandidatePlan(productionPages,productionHandoff,pinnedRuntime,productionTlsBytes);
assert.deepEqual(proposed.productionTlsReport,{name:'production-candidate-tls.json',bytes:productionTlsBytes.length,sha256:createHash('sha256').update(productionTlsBytes).digest('hex')});
assert.notEqual(proposed.release,CAPACITY_PREVIEW_RELEASE);
assert.equal(proposed.release,PROPOSED_PRODUCTION_RELEASE);
assert.equal(proposed.objects.length,16);
assert.equal(proposed.totalBytes,854861787);
assert.equal(proposed.releaseReady,false);assert.equal(proposed.remoteWriteAllowed,false);
assert.ok(proposed.objects.every(o=>o.key===PROPOSED_PRODUCTION_RELEASE+'/'+o.sha256+'/'+o.name&&o.customMetadata.release===PROPOSED_PRODUCTION_RELEASE));
assert.ok(proposed.objects.some(o=>o.name==='busytex_biber.js'));
for(const [p,h,a] of [
 [{...productionPages,releaseReady:true},productionHandoff,pinnedRuntime],
 [productionPages,{...productionHandoff,checkout:'c'.repeat(40)},pinnedRuntime],
 [productionPages,{...productionHandoff,workflowRun:'124'},pinnedRuntime],
 [productionPages,productionHandoff,{...pinnedRuntime,'busytex.wasm':{...pinnedRuntime['busytex.wasm'],sha256:'0'.repeat(64)}}],
 [productionPages,productionHandoff,{...pinnedRuntime,'busytex_biber.js':undefined}],
 [productionPages,productionHandoff,{...pinnedRuntime,extra:{bytes:1,sha256:'0'.repeat(64)}}],
 [productionPages,{...productionHandoff,files:{}},pinnedRuntime]
])assert.throws(()=>buildProductionCandidatePlan(p,h,a,productionTlsBytes));
for(const invalid of [undefined,Buffer.alloc(0),Buffer.alloc(131073),Buffer.from(JSON.stringify(tls)),Buffer.from(JSON.stringify({...productionTls,siteIdentity:{...productionTls.siteIdentity,checkout:'b'.repeat(40)}})),Buffer.from(JSON.stringify({...productionTls,siteIdentity:{...productionTls.siteIdentity,htmlSha256:'e'.repeat(64)}})),Buffer.from(JSON.stringify({...productionTls,complete:false})),Buffer.from(JSON.stringify({...productionTls,remoteWriteAllowed:true}))]){
 assert.throws(()=>buildProductionCandidatePlan(productionPages,productionHandoff,pinnedRuntime,invalid));
}
const changed=Buffer.concat([productionTlsBytes,Buffer.from('\n')]);
assert.notEqual(buildProductionCandidatePlan(productionPages,productionHandoff,pinnedRuntime,changed).productionTlsReport.sha256,proposed.productionTlsReport.sha256);
console.log('PASS: proposed production namespace, sixteen fixed resources, seven mixed-evidence and eight production TLS evidence rejections; raw report digest bound; no authorization');

const root=await mkdtemp(join(tmpdir(),'rhmath-pages-contract-'));
try{
 await writeFile(join(root,'index.html'),'fixture');
 const result=await inventoryPages(root);
 assert.equal(result['index.html'].bytes,7);
 await symlink(join(root,'index.html'),join(root,'link'));
 await assert.rejects(inventoryPages(root),/Invalid Pages file/);
 await rm(join(root,'link'));
 await mkdir(join(root,'texlyre/core'),{recursive:true});
 await assert.rejects(inventoryPages(root),/R2 resources/);
}finally{await rm(root,{recursive:true,force:true})}
console.log('PASS: Pages candidate revision, routes, disabled global default, inventory and R2 exclusion');

const folder=await mkdtemp(join(tmpdir(),'rhmath-preview-readback-'));
try{
 const site=join(folder,'site'),source=join(folder,'bridge-source'),tlsPath=join(folder,'tls.json'),inventoryPath=join(folder,'inventory.json');
 const put=async(path,body)=>{await mkdir(dirname(path),{recursive:true});await writeFile(path,body);};
 await put(join(site,'latex.html'),html);
 await put(join(site,'open-math-release.json'),JSON.stringify(release));
 await put(join(site,'_routes.json'),JSON.stringify(routes));
 await put(join(site,'static/latex/workbench.js'),'export {};');
 await put(join(site,'_worker.js'),'private fixture');
 await put(join(source,'bridge.html'),'<script type="module" crossorigin src="/texlyre/rhmath-bridge/assets/bridge-test.js"></script>');
 await put(join(source,'assets/bridge-test.js'),'export {};');
 for(const name of ['rhmath-quick-source.tar.gz','texlyre-source.tar.gz','texlyre-LICENSE.txt','texlyre-source.txt'])await put(join(source,name),'source fixture');
 await mkdir(join(site,'texlyre'),{recursive:true});
 await stageBridge(source,join(site,'texlyre/rhmath-bridge'));
 const hash=b=>createHash('sha256').update(b).digest('hex');
 const files=await inventoryPages(site);
 const tlsBytes=Buffer.from(JSON.stringify({...tls,siteIdentity:{checkout,htmlSha256:files['latex.html'].sha256}}));
 await writeFile(tlsPath,tlsBytes);
 const report={schema:1,scope:'complete-pages-preview-package-not-release',checkout,workflowRun:'123',handoffManifestSha256:'f'.repeat(64),tlsReport:{name:'complete-pages-tls.json',bytes:tlsBytes.length,sha256:hash(tlsBytes)},releaseReady:false,remoteWriteAllowed:false,files,totalBytes:Object.values(files).reduce((n,x)=>n+x.bytes,0)};
 const reportBytes=Buffer.from(JSON.stringify(report));
 await writeFile(inventoryPath,reportBytes);
 const origin='https://fixture.rhmath.pages.dev',args={root:site,inventoryPath,tlsPath,approvedSha:hash(reportBytes),origin,checkout,run:'123'},calls=[];
 const fetcher=async(url,opts)=>{
  calls.push(url);assert.equal(opts.credentials,'omit');assert.equal(opts.method,'GET');assert.equal(opts.redirect,'manual');
  let path=new URL(url).pathname.slice(1);
  if(path==='latex.html')return new Response(null,{status:308,headers:{Location:'/latex'}});
  if(path==='latex')path='latex.html';
  assert.ok(!path.startsWith('_')&&!path.endsWith('.tar.gz'));
  const body=await readFile(join(site,path));
  return new Response(body,{headers:{'Content-Type':path.endsWith('.html')?'text/html':path.endsWith('.json')?'application/json':'text/javascript','X-Content-Type-Options':'nosniff'}});
 };
 const verified=await verifyPreviewSite(args,fetcher);
 assert.equal(verified.assets.length,6);assert.equal(calls.length,7);assert.equal(verified.releaseReady,false);assert.equal(verified.remoteWriteAllowed,false);
 for(const extra of [{origin:'https://rhmath.pages.dev'},{origin:'https://fixture.rhmath.pages.dev.evil.example'},{approvedSha:'0'.repeat(64)},{checkout:'b'.repeat(40)},{run:'124'}]){
  calls.length=0;await assert.rejects(()=>verifyPreviewSite({...args,...extra},fetcher));assert.equal(calls.length,0);
 }
 await writeFile(tlsPath,Buffer.concat([tlsBytes,Buffer.from(' ')]));calls.length=0;await assert.rejects(()=>verifyPreviewSite(args,fetcher),/TLS report mismatch/);assert.equal(calls.length,0);await writeFile(tlsPath,tlsBytes);
 // Synthetic runtime receipt is injected only here; the CLI has no override.
 const runtimeReceipt={release:CAPACITY_PREVIEW_RELEASE,totalBytes:Object.values(CAPACITY_PREVIEW_ASSETS).reduce((n,x)=>n+x.bytes,0),assets:16,wrapperRangeVerified:true};
 calls.length=0;let runtimeCalls=0;
 const fakeRuntime=async(url,fetchArg)=>{runtimeCalls++;assert.equal(url,origin);assert.equal(fetchArg,fetcher);assert.equal(calls.length,7);return runtimeReceipt;};
 const delivery=await verifyPreviewDelivery(args,fetcher,fakeRuntime);
 assert.equal(calls.length,14);assert.equal(runtimeCalls,1);assert.equal(delivery.staticBeforeAndAfter,true);
 assert.deepEqual(delivery.runtime,runtimeReceipt);assert.equal(delivery.releaseReady,false);assert.equal(delivery.remoteWriteAllowed,false);
 calls.length=0;runtimeCalls=0;
 await assert.rejects(()=>verifyPreviewDelivery({...args,approvedSha:'0'.repeat(64)},fetcher,fakeRuntime),/inventory mismatch/);assert.equal(runtimeCalls,0);assert.equal(calls.length,0);
 for(const wrong of [{...runtimeReceipt,release:'wrong'},{...runtimeReceipt,assets:15},{...runtimeReceipt,totalBytes:1},{...runtimeReceipt,wrapperRangeVerified:false}]){
  calls.length=0;await assert.rejects(()=>verifyPreviewDelivery(args,fetcher,async()=>wrong),/Unexpected preview runtime receipt/);assert.equal(calls.length,7);
 }
 calls.length=0;const networkDrift=async(url,opts)=>{if(calls.length===7){calls.push(url);return new Response('wrong',{status:503});}return fetcher(url,opts);};
 await assert.rejects(()=>verifyPreviewDelivery(args,networkDrift,async()=>runtimeReceipt));assert.equal(calls.length,8);
 calls.length=0;
 // Use the real fixed runtime verifier: successful manifest then first object missing.
 await assert.rejects(()=>verifyPreviewDelivery(args,async(url,opts)=>{
  if(!url.includes('/texlyre/core/busytex/'))return fetcher(url,opts);
  calls.push(url);assert.equal(opts.credentials,'omit');assert.equal(opts.redirect,'error');
  const body=Buffer.from(JSON.stringify(capacityPreviewReport()));
  const res=url.endsWith('rhmath-chinese-overlay.json')?new Response(body,{headers:{'Content-Type':'application/json','Content-Length':String(body.length)}}):new Response('missing',{status:503});
  Object.defineProperty(res,'url',{value:url});return res;
 }));assert.equal(calls.length,9);
 console.log('PASS: joint preview readback ordering, fixed runtime receipt, after-read drift and real verifier failure; synthetic HTTP only');
 await writeFile(join(site,'_worker.js'),'changed private fixture');calls.length=0;await assert.rejects(()=>verifyPreviewSite(args,fetcher),/Local Pages inventory mismatch/);assert.equal(calls.length,0);
 for(const file of ['_worker.js','../latex.html','texlyre/core/busytex/busytex.js','texlyre/rhmath-bridge/texlyre-source.tar.gz'])await assert.rejects(()=>verifyPreviewStaticAsset(origin,file,Buffer.from('x'),()=>{throw Error('unexpected request')}),/Invalid isolated/);
 const original=Buffer.from(html);
 for(const response of [new Response(null,{status:302,headers:{Location:'https://rhmath.pages.dev/latex'}}),new Response('wrong',{headers:{'Content-Type':'text/html','X-Content-Type-Options':'nosniff'}}),new Response(original,{headers:{'Content-Type':'text/html'}}),new Response(original,{headers:{'Content-Type':'text/plain','X-Content-Type-Options':'nosniff'}})]){
  await assert.rejects(()=>verifyPreviewStaticAsset(origin,'latex.html',original,async()=>response));
 }
 console.log('PASS: approved complete Pages inventory and TLS, six public assets, same-origin canonical redirect and fail-closed drift; synthetic HTTP only');
}finally{await rm(folder,{recursive:true,force:true})}
