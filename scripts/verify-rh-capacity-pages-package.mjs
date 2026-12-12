// A complete Pages candidate is a static build, not an R2 installer or deployment.
import {createHash} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {lstat,readdir,readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {verifyStagedBridge} from './stage-rh-unified-bridge.mjs';
import {isCapacityPreviewOrigin,CAPACITY_PREVIEW_RELEASE,CAPACITY_PREVIEW_ASSETS,CAPACITY_PRODUCTION_RELEASE,capacityProductionObjectKey} from '../cloudflare-rh/latex-workbench/quick/unified-runtime-pins.mjs';
import {verifyCapacityPreviewRemote} from './verify-rh-unified-remote.mjs';
import {verifyPreviewStaticAsset,isPreviewStaticAsset} from './ruoshui-release-readback.mjs';
const MAX=25*1024*1024;
const sha=/^[a-f0-9]{64}$/;
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
async function regular(path,limit=MAX){
 const s=await lstat(path);
 if(!s.isFile()||s.size>limit)throw Error('Invalid Pages file: '+path);
 const hash=createHash('sha256');let bytes=0;
 for await(const part of createReadStream(path)){bytes+=part.length;if(bytes>s.size)throw Error('File changed');hash.update(part)}
 if(bytes!==s.size)throw Error('File changed');
 return {bytes,sha256:hash.digest('hex')};
}
export async function inventoryPages(root){
 const rows={};
 async function walk(dir=''){
  if(!(await lstat(join(root,dir))).isDirectory())throw Error('Invalid Pages directory');
  for(const name of (await readdir(join(root,dir))).sort()){
   if(/[\\\x00-\x1f\x7f]/.test(name))throw Error('Invalid Pages path');
   const path=dir?dir+'/'+name:name;
   if(path==='texlyre/core'||path.startsWith('texlyre/core/'))throw Error('R2 resources must not be packaged into Pages');
   const s=await lstat(join(root,path));
   if(s.isDirectory())await walk(path);
   else {
    if(Object.keys(rows).length>=20000)throw Error('Pages file count limit');
    rows[path]=await regular(join(root,path));
   }
  }
 }
 await walk();return rows;
}
export function verifyPagesContract({release,routes,html},checkout){
 if(release?.revision!==checkout||release.openMathSchema!=='0009'||release.homepage!=='ruoshui-toolbox'||release.rhCollection!=='retired')throw Error('Pages revision mismatch');
 if(routes?.version!==1||!Array.isArray(routes.include)||!routes.include.includes('/texlyre/core/busytex/*')||!routes.include.includes('/api/*')||!Array.isArray(routes.exclude)||routes.exclude.length)throw Error('Pages Worker route missing or excluded');
 const inputs=[...html.matchAll(/<input\b[^>]*\bid="unifiedBusytex"[^>]*>/gi)];
 if(inputs.length!==1||/\schecked(?:\s|=|\/?>)/i.test(inputs[0][0]))throw Error('Preview package must not enable unified engine globally');
}
const fields=(value,names)=>value!==null&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===names.length&&names.every(x=>Object.hasOwn(value,x));
const fonts=['FandolSong-Regular','FandolSong-Bold','FandolHei-Regular','FandolHei-Bold','FandolKai-Regular','FandolFang-Regular'];
export function verifyCompletePagesTls(report,checkout,htmlSha256,{productionCandidate=false}={}){
 if(typeof productionCandidate!=='boolean')throw Error('Invalid TLS evidence mode');
 const scope=productionCandidate?'isolated-production-candidate-tls-not-cloudflare':'isolated-complete-pages-tls-not-cloudflare';
 const origin=productionCandidate?'https://rhmath.pages.dev':'https://capacity-fixture.rhmath.pages.dev';
 if(!fields(report,['scope','origin','releaseReady','remoteWriteAllowed','complete','siteIdentity','trials'])
 ||report.scope!==scope||report.origin!==origin
 ||report.releaseReady!==false||report.remoteWriteAllowed!==false||report.complete!==true
 ||!fields(report.siteIdentity,['checkout','htmlSha256'])||report.siteIdentity.checkout!==checkout||report.siteIdentity.htmlSha256!==htmlSha256
 ||!fields(report.trials,['preview-xe','preview-lua','reject-baseline'])
 ||!fields(report.trials['reject-baseline'],['status'])||report.trials['reject-baseline'].status!=='pass')throw Error('Complete Pages TLS identity or scope mismatch');
 for(const [name,engine,width,height] of [['preview-xe','xelatex',1280,900],['preview-lua','lualatex',390,844]]){
  const t=report.trials[name];
  if(!fields(t,['status','pdfBytes','pdfSha256','cancelledBeforeRetry','engine','viewport','elapsedMs','embeddedFonts'])
   ||t.status!=='pass'||t.engine!==engine||t.cancelledBeforeRetry!==false
   ||!fields(t.viewport,['width','height'])||t.viewport.width!==width||t.viewport.height!==height
   ||!Number.isSafeInteger(t.pdfBytes)||t.pdfBytes<=8||t.pdfBytes>256*1024*1024
   ||typeof t.pdfSha256!=='string'||!sha.test(t.pdfSha256)||!Number.isSafeInteger(t.elapsedMs)||t.elapsedMs<1||t.elapsedMs>3600000
   ||!Array.isArray(t.embeddedFonts)||!fonts.every(font=>t.embeddedFonts.includes(font)))throw Error('Complete Pages TLS trial invalid: '+name);
 }
}
export async function verifyPagesPackage(root,handoff,checkout,run,manifestSha,tlsPath){
 if(!/^[a-f0-9]{40}$/.test(checkout)||!/^[1-9][0-9]{0,19}$/.test(run)||!sha.test(manifestSha))throw Error('Expected fixed CI identity');
 const original=await readFile(join(handoff,'handoff.json'));
 if(digest(original)!==manifestSha)throw Error('Handoff identity mismatch');
 const receipt=JSON.parse(original);
 if(receipt.checkout!==checkout||receipt.workflowRun!==run||receipt.scope!=='verified-preview-handoff-not-release'||receipt.releaseReady!==false||receipt.remoteWriteAllowed!==false)throw Error('Handoff scope mismatch');
 const sourceBridge=await verifyStagedBridge(join(handoff,'bridge')),builtBridge=await verifyStagedBridge(join(root,'texlyre/rhmath-bridge'));
 if(JSON.stringify(sourceBridge)!==JSON.stringify(builtBridge))throw Error('Built bridge differs from verified handoff');
 verifyPagesContract({release:JSON.parse(await readFile(join(root,'open-math-release.json'),'utf8')),routes:JSON.parse(await readFile(join(root,'_routes.json'),'utf8')),html:await readFile(join(root,'latex.html'),'utf8')},checkout);
 const files=await inventoryPages(root);
 for(const name of ['index.html','_worker.js','_routes.json','_headers','latex.html','static/latex/workbench.js','texlyre/rhmath-bridge/installation.json','open-math-release.json']){
  if(!files[name]?.bytes)throw Error('Missing required Pages file: '+name);
 }
 for(const [name,meta] of Object.entries(builtBridge.files)){
  const original=receipt.files?.['bridge/'+name],built=files['texlyre/rhmath-bridge/'+name];
  if(!original||original.bytes!==meta.bytes||original.sha256!==meta.sha256||built?.bytes!==meta.bytes||built?.sha256!==meta.sha256)throw Error('Bridge evidence mismatch');
 }
 const tlsIdentity=await regular(tlsPath,131072),tlsRaw=await readFile(tlsPath);
 if(tlsRaw.length!==tlsIdentity.bytes||digest(tlsRaw)!==tlsIdentity.sha256)throw Error('TLS report changed');
 verifyCompletePagesTls(JSON.parse(tlsRaw),checkout,files['latex.html'].sha256);
 return {schema:1,scope:'complete-pages-preview-package-not-release',checkout,workflowRun:run,handoffManifestSha256:manifestSha,tlsReport:{name:'complete-pages-tls.json',...tlsIdentity},
  releaseReady:false,remoteWriteAllowed:false,files,totalBytes:Object.values(files).reduce((n,x)=>n+x.bytes,0)};
}
// Read only a separately approved, already extracted complete Pages candidate.
// Verify the entire local inventory and browser receipt before issuing any public GET.
export async function verifyPreviewSite({root,inventoryPath,tlsPath,approvedSha,origin,checkout,run},fetcher=fetch){
 if(!isCapacityPreviewOrigin(origin)||!/^[a-f0-9]{40}$/.test(checkout)||!/^[1-9][0-9]{0,19}$/.test(run)||!sha.test(approvedSha))throw Error('Expected fixed preview origin and approved inventory identity');
 const inventoryIdentity=await regular(inventoryPath,8*1024*1024),raw=await readFile(inventoryPath);
 if(inventoryIdentity.sha256!==approvedSha||raw.length!==inventoryIdentity.bytes||digest(raw)!==approvedSha)throw Error('Approved Pages inventory mismatch');
 const report=JSON.parse(raw);
 if(!fields(report,['schema','scope','checkout','workflowRun','handoffManifestSha256','tlsReport','releaseReady','remoteWriteAllowed','files','totalBytes'])
 ||report.schema!==1||report.scope!=='complete-pages-preview-package-not-release'||report.checkout!==checkout||report.workflowRun!==run||!sha.test(report.handoffManifestSha256)
 ||report.releaseReady!==false||report.remoteWriteAllowed!==false)throw Error('Approved Pages scope mismatch');
 const files=await inventoryPages(root);
 if(JSON.stringify(files)!==JSON.stringify(report.files)||Object.values(files).reduce((n,x)=>n+x.bytes,0)!==report.totalBytes)throw Error('Local Pages inventory mismatch');
 const tlsIdentity=await regular(tlsPath,131072),tlsRaw=await readFile(tlsPath);
 if(!fields(report.tlsReport,['name','bytes','sha256'])||report.tlsReport.name!=='complete-pages-tls.json'||report.tlsReport.bytes!==tlsIdentity.bytes||report.tlsReport.sha256!==tlsIdentity.sha256||tlsRaw.length!==tlsIdentity.bytes||digest(tlsRaw)!==tlsIdentity.sha256)throw Error('Approved TLS report mismatch');
 verifyCompletePagesTls(JSON.parse(tlsRaw),checkout,files['latex.html']?.sha256);
 verifyPagesContract({release:JSON.parse(await readFile(join(root,'open-math-release.json'),'utf8')),routes:JSON.parse(await readFile(join(root,'_routes.json'),'utf8')),html:await readFile(join(root,'latex.html'),'utf8')},checkout);
 const bridge=await verifyStagedBridge(join(root,'texlyre/rhmath-bridge'));
 const names=['latex.html','open-math-release.json','static/latex/workbench.js','texlyre/rhmath-bridge/bridge.html','texlyre/rhmath-bridge/installation.json',...Object.keys(bridge.files).filter(name=>name.startsWith('assets/')).map(name=>'texlyre/rhmath-bridge/'+name)];
 if(names.length<6||!names.every(name=>isPreviewStaticAsset(name)&&files[name]?.bytes>0&&files[name].bytes<=8*1024*1024))throw Error('Invalid public preview asset inventory');
 const checked=[];
 for(const name of names){
  const bytes=await readFile(join(root,name));
  if(bytes.length!==files[name].bytes||digest(bytes)!==files[name].sha256)throw Error('Local asset changed: '+name);
  checked.push(await verifyPreviewStaticAsset(origin,name,bytes,fetcher));
 }
 return {scope:'verified-preview-public-static-bytes-only',checkout,workflowRun:run,inventorySha256:approvedSha,assets:checked,releaseReady:false,remoteWriteAllowed:false};
}
// Proposed immutable production namespace. This is deliberately NOT a runtime
// selector, an installer, or a release authorization. The old and preview keys
// stay unchanged, even for identical objects.
export const PROPOSED_PRODUCTION_RELEASE=CAPACITY_PRODUCTION_RELEASE;
export function buildProductionCandidatePlan(pages,handoff,verifiedRuntime,productionTlsBytes){
 if(pages?.scope!=='complete-pages-preview-package-not-release'||pages.releaseReady!==false||pages.remoteWriteAllowed!==false
 ||handoff?.scope!=='verified-preview-handoff-not-release'||handoff.releaseReady!==false||handoff.remoteWriteAllowed!==false
 ||pages.checkout!==handoff.checkout||pages.workflowRun!==handoff.workflowRun
 ||!/^[a-f0-9]{40}$/.test(pages.checkout)||!/^[1-9][0-9]{0,19}$/.test(pages.workflowRun)
 ||!sha.test(pages.handoffManifestSha256)||!sha.test(pages.tlsReport?.sha256))throw Error('Production candidate evidence identity mismatch');
 if(!Buffer.isBuffer(productionTlsBytes)||!productionTlsBytes.length||productionTlsBytes.length>131072||!sha.test(pages.files?.['latex.html']?.sha256))throw Error('Production candidate TLS evidence required');
 verifyCompletePagesTls(JSON.parse(productionTlsBytes),pages.checkout,pages.files['latex.html'].sha256,{productionCandidate:true});
 const names=Object.keys(CAPACITY_PREVIEW_ASSETS);
 if(!fields(verifiedRuntime,names))throw Error('Production candidate runtime inventory mismatch');
 const objects=names.map(name=>{
  const pin=CAPACITY_PREVIEW_ASSETS[name],retained=handoff.files?.['runtime/'+name],actual=verifiedRuntime[name];
  if(!fields(retained,['bytes','sha256'])||!fields(actual,['bytes','sha256'])||retained.bytes!==pin.bytes||retained.sha256!==pin.sha256||actual.bytes!==pin.bytes||actual.sha256!==pin.sha256)throw Error('Production candidate resource identity mismatch: '+name);
  return {name,key:capacityProductionObjectKey(name),bytes:pin.bytes,sha256:pin.sha256,
   contentType:name.endsWith('.js')?'application/javascript':name.endsWith('.wasm')?'application/wasm':'application/octet-stream',
   customMetadata:{sha256:pin.sha256,release:PROPOSED_PRODUCTION_RELEASE}};
 });
 return {schema:1,scope:'proposed-production-resource-plan-not-release',release:PROPOSED_PRODUCTION_RELEASE,
  sourceRuntime:CAPACITY_PREVIEW_RELEASE,checkout:pages.checkout,workflowRun:pages.workflowRun,
  handoffManifestSha256:pages.handoffManifestSha256,pagesInventorySha256:digest(Buffer.from(JSON.stringify(pages,null,2)+'\n')),
  tlsReportSha256:pages.tlsReport.sha256,productionTlsReport:{name:'production-candidate-tls.json',bytes:productionTlsBytes.length,sha256:digest(productionTlsBytes)},totalBytes:objects.reduce((n,x)=>n+x.bytes,0),objects,
  releaseReady:false,remoteWriteAllowed:false};
}
export async function verifyProductionCandidatePlan(pages,handoffRoot,productionTlsPath){
 const tlsIdentity=await regular(productionTlsPath,131072),tlsBytes=await readFile(productionTlsPath);
 if(tlsBytes.length!==tlsIdentity.bytes||digest(tlsBytes)!==tlsIdentity.sha256)throw Error('Production candidate TLS report changed');
 verifyCompletePagesTls(JSON.parse(tlsBytes),pages.checkout,pages.files?.['latex.html']?.sha256,{productionCandidate:true});
 const manifestPath=join(handoffRoot,'handoff.json'),meta=await regular(manifestPath,131072),raw=await readFile(manifestPath);
 if(meta.sha256!==pages.handoffManifestSha256||raw.length!==meta.bytes||digest(raw)!==meta.sha256)throw Error('Production candidate handoff changed');
 const receipt=JSON.parse(raw),runtime=join(handoffRoot,'runtime');
 if(!(await lstat(runtime)).isDirectory())throw Error('Invalid candidate runtime directory');
 const names=Object.keys(CAPACITY_PREVIEW_ASSETS);
 if(!fields(Object.fromEntries((await readdir(runtime)).map(name=>[name,true])),names))throw Error('Production candidate runtime inventory mismatch');
 const actual={};
 for(const name of names)actual[name]=await regular(join(runtime,name),CAPACITY_PREVIEW_ASSETS[name].bytes);
 return buildProductionCandidatePlan(pages,receipt,actual,tlsBytes);
}

// Check the same approved static package before AND after the complete runtime
// readback. This detects observed deployment drift, not an atomic Cloudflare snapshot.
// The optional runtime reader is a unit-test seam only; CLI always uses the fixed verifier.
export async function verifyPreviewDelivery(args,fetcher=fetch,readRuntime=verifyCapacityPreviewRemote){
 const before=await verifyPreviewSite(args,fetcher);
 const runtime=await readRuntime(args.origin,fetcher);
 if(runtime.release!==CAPACITY_PREVIEW_RELEASE||runtime.assets!==Object.keys(CAPACITY_PREVIEW_ASSETS).length
 ||runtime.totalBytes!==Object.values(CAPACITY_PREVIEW_ASSETS).reduce((n,x)=>n+x.bytes,0)||runtime.wrapperRangeVerified!==true)throw Error('Unexpected preview runtime receipt');
 const after=await verifyPreviewSite(args,fetcher);
 if(JSON.stringify(before)!==JSON.stringify(after))throw Error('Preview static receipt drift');
 return {schema:1,scope:'verified-preview-static-and-runtime-http-bytes-only',origin:args.origin,
  checkout:before.checkout,workflowRun:before.workflowRun,inventorySha256:before.inventorySha256,
  staticAssets:before.assets,runtime,staticBeforeAndAfter:true,releaseReady:false,remoteWriteAllowed:false};
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 if(['--verify-preview','--verify-preview-delivery'].includes(process.argv[2])){
  if(process.argv.length!==10)throw Error('Usage: verifier --verify-preview[-delivery] <extracted site> <inventory> <TLS report> <approved inventory SHA256> <preview origin> <checkout> <run>');
  const [root,inventoryPath,tlsPath,approvedSha,origin,checkout,run]=process.argv.slice(3);
  const verify=process.argv[2]==='--verify-preview-delivery'?verifyPreviewDelivery:verifyPreviewSite;
  console.log(JSON.stringify(await verify({root,inventoryPath,tlsPath,approvedSha,origin,checkout,run}),null,2));
 }else{
 if(![9,11].includes(process.argv.length))throw Error('Usage: verifier <site> <handoff> <checkout> <run> <manifestSha> <complete TLS report> <new inventory> [production TLS report and new proposed production plan]');
 const [root,handoff,checkout,run,manifestSha,tlsPath,out,productionTlsPath,productionPlan]=process.argv.slice(2);
 const report=await verifyPagesPackage(root,handoff,checkout,run,manifestSha,tlsPath);
 const plan=productionPlan?await verifyProductionCandidatePlan(report,handoff,productionTlsPath):null;
 await writeFile(out,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
 if(plan){
  await writeFile(productionPlan,JSON.stringify(plan,null,2)+'\n',{flag:'wx'});
  console.log('PASS: proposed production namespace plan',plan.release,plan.objects.length,plan.totalBytes,'bytes; no upload or activation');
 }
 console.log('PASS: complete Pages candidate',Object.keys(report.files).length,report.totalBytes,'bytes; no remote writes');
 }
}
