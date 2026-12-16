// 仅在CI回环环境使用真实workerd/R2模拟器；不使用任何生产账户或密钥。
// Historical run 47859513749 verified transport and nine ranges, then failed browser initialization.
// Retain the browser hard gate; this test is not proof of production readiness.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resolve,join} from 'node:path';
import {open,readFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {spawn} from 'node:child_process';
import {build} from 'esbuild';
import {ASSETS,PREFIX,RELEASE,CAPACITY_PREVIEW_ASSETS,CAPACITY_PREVIEW_RELEASE,capacityPreviewObjectKey} from '../cloudflare-rh/latex-workbench/quick/unified-runtime-pins.mjs';
import {verifyUnifiedAssets} from './stage-rh-unified-assets.mjs';
import {verifyRemoteUnified,verifyCapacityPreviewRemote} from './verify-rh-unified-remote.mjs';
const ORIGIN='http://127.0.0.1:4180',STATIC='http://127.0.0.1:4173',PART=16*1024*1024;
const preview=process.argv[2]==='--capacity-preview',PREVIEW_ORIGIN='https://local-r2.rhmath.pages.dev';
if(process.argv.length!==5)throw Error('用法：资源目录 Miniflare安装目录 Playwright Python路径，或 --capacity-preview 资源目录 Miniflare安装目录');
const [directory,toolDir,python]=process.argv.slice(preview?3:2).map(x=>resolve(x));
const require=createRequire(join(toolDir,'package.json'));
const {Miniflare,Response:MFResponse}=require('miniflare');
// The preview input is the independently verified handoff runtime. Pin every
// object to the same immutable inventory; the full readback rehashes its bytes.
function previewPlan(){
 const objects=Object.entries(CAPACITY_PREVIEW_ASSETS).map(([name,pin])=>({name,...pin,key:capacityPreviewObjectKey(name),customMetadata:{sha256:pin.sha256,release:CAPACITY_PREVIEW_RELEASE},contentType:name.endsWith('.js')?'application/javascript':name.endsWith('.wasm')?'application/wasm':'application/octet-stream'}));
 return {objects,totalBytes:objects.reduce((sum,item)=>sum+item.bytes,0)};
}
const plan=preview?previewPlan():await verifyUnifiedAssets(directory);
const temp=await mkdtemp(join(tmpdir(),'rhmath-local-r2-'));
let mf;
async function install(bucket,item){
 const options={customMetadata:item.customMetadata,httpMetadata:{contentType:item.contentType}};
 const path=join(directory,item.name);
 if(item.bytes<=PART){
  await bucket.put(item.key,await readFile(path),options);
 }else{
  const upload=await bucket.createMultipartUpload(item.key,options);
  const parts=[],file=await open(path,'r');
  try{
   for(let pos=0;pos<item.bytes;pos+=PART){
    const length=Math.min(PART,item.bytes-pos),buf=Buffer.alloc(length);
    const {bytesRead}=await file.read(buf,0,length,pos);
    assert.equal(bytesRead,length);
    parts.push(await upload.uploadPart(parts.length+1,buf));
   }
   await upload.complete(parts);
  }catch(e){try{await upload.abort()}catch{}throw e}
  finally{await file.close()}
 }
 const info=await bucket.head(item.key);
 assert.equal(info.size,item.bytes);assert.equal(info.customMetadata.sha256,item.sha256);assert.equal(info.customMetadata.release,item.customMetadata.release);
 console.log('PASS: local R2 object installed',item.name,item.bytes);
}
async function runBrowser(){
 await new Promise((ok,bad)=>{
  const p=spawn(python,['-u','scripts/test-rh-unified-busytex-browser.py'],{stdio:'inherit',env:{...process.env,RHMATH_UNIFIED_TEST_ORIGIN:ORIGIN}});
  p.on('error',bad);p.on('exit',(code,signal)=>code===0?ok():bad(Error('真实浏览器失败：'+(code??signal))));
 });
}
try{
 const compiled=await build({entryPoints:['cloudflare-rh/src/worker.js'],bundle:true,format:'esm',platform:'neutral',target:'es2022',write:false});
 assert.equal(compiled.outputFiles.length,1);
 mf=new Miniflare({modules:true,script:compiled.outputFiles[0].text,host:'127.0.0.1',port:4180,compatibilityDate:'2026-07-30',r2Persist:temp,
  r2Buckets:{RHMATH_BUSYTEXT_ASSETS:'rhmath-local-acceptance-only',...(preview?{RHMATH_BUSYTEXT_PREVIEW_ASSETS:'rhmath-local-preview-only'}:{})},bindings:{RHMATH_BUSYTEXT_RELEASE:RELEASE,...(preview?{RHMATH_BUSYTEXT_PREVIEW_ORIGIN:PREVIEW_ORIGIN,RHMATH_BUSYTEXT_PREVIEW_RELEASE:CAPACITY_PREVIEW_RELEASE}:{})},
  serviceBindings:{async ASSETS(request){
   const url=new URL(request.url);
   if(preview||!['GET','HEAD'].includes(request.method)||url.pathname.startsWith(PREFIX)||url.pathname.startsWith('/rhmath-texlive/')||url.pathname.startsWith('/api/'))return new MFResponse('Blocked local static route',{status:404});
   // 只代理同一CI的固定回环静态服务，不允许重定向或向其他主机请求。
   const response=await fetch(STATIC+url.pathname+url.search,{method:request.method,headers:{'Accept-Encoding':'identity'},redirect:'manual'});
   if(response.status>=300&&response.status<400)return new MFResponse('Unexpected redirect',{status:502});
   const headers=new Headers(response.headers);headers.delete('content-encoding');
   return new MFResponse(request.method==='HEAD'?null:response.body,{status:response.status,headers});
  }}
 });
 await mf.ready;
 if(preview){
  // dispatchFetch is local workerd dispatch, not a DNS or public HTTP request.
  // Do not proxy static files or relax the exact-origin/pin checks.
  const localFetch=(url,init)=>mf.dispatchFetch(url,init);
  const bucket=await mf.getR2Bucket('RHMATH_BUSYTEXT_PREVIEW_ASSETS');
  const baseline=await mf.getR2Bucket('RHMATH_BUSYTEXT_ASSETS');
  const reportUrl=PREVIEW_ORIGIN+PREFIX+'rhmath-chinese-overlay.json';
  const wrapperUrl=PREVIEW_ORIGIN+PREFIX+'busytex_biber.js';
  const wrapper=plan.objects.find(x=>x.name==='busytex_biber.js');
  async function status(url,expected){
   const response=await localFetch(url,{redirect:'error'});
   try{assert.equal(response.status,expected,url)}finally{await response.body?.cancel()}
  }
  await status(reportUrl,503);
  for(const item of plan.objects)await install(bucket,item);
  const report=await verifyCapacityPreviewRemote(PREVIEW_ORIGIN,localFetch);
  assert.deepEqual(report,{release:CAPACITY_PREVIEW_RELEASE,totalBytes:plan.totalBytes,assets:16,wrapperRangeVerified:true});
  await status('https://rhmath.pages.dev'+PREFIX+'busytex_biber.js',404);
  assert.equal(await baseline.head(wrapper.key),null);
  await bucket.delete(wrapper.key);
  await status(reportUrl,503);await status(wrapperUrl,503);
  await install(bucket,wrapper);
  await status(reportUrl,200);
  console.log('PASS: actual local workerd/R2 preview 16 full SHA256 readbacks and wrapper range; missing wrapper fails closed; no browser or remote deployment');
 }else{
 const bucket=await mf.getR2Bucket('RHMATH_BUSYTEXT_ASSETS');
 const reportUrl=ORIGIN+PREFIX+'rhmath-chinese-overlay.json';
 assert.equal((await fetch(reportUrl)).status,503);
 for(const item of plan.objects)await install(bucket,item);
 const report=await verifyRemoteUnified(ORIGIN);
 assert.equal(report.totalBytes,plan.totalBytes);
 assert.equal(report.assets,15);
 assert.equal(report.release,RELEASE);
 // 实际对象存储的头尾、内部范围与本地源文件比对，而非只比较HTTP响应头。
 for(const name of ['busytex.wasm','texlive-extra.data','texlive-rhmath-zh.data']){
  const n=ASSETS[name].bytes,file=await open(join(directory,name),'r');
  try{
   for(const offset of [0,Math.floor(n/2),n-32]){
    const len=32,range='bytes='+offset+'-'+(offset+len-1);
    const response=await fetch(ORIGIN+PREFIX+name,{headers:{Range:range},redirect:'error'});
    assert.equal(response.status,206);assert.equal(response.headers.get('Content-Range'),'bytes '+offset+'-'+(offset+len-1)+'/'+n);
    const want=Buffer.alloc(len);assert.equal((await file.read(want,0,len,offset)).bytesRead,len);
    assert.deepEqual(Buffer.from(await response.arrayBuffer()),want);
   }
  }finally{await file.close()}
 }
 assert.equal((await fetch(ORIGIN+PREFIX+'private.dat')).status,404);
 assert.equal((await fetch(ORIGIN+PREFIX+'busytex.wasm',{method:'POST',body:'fixture'})).status,405);
 // 缺失对象或摘要标记错误均须关闭资源握手。只操作本机测试桶。
 const name='busytex_worker.js',item=plan.objects.find(x=>x.name===name);
 await bucket.delete(item.key);assert.equal((await fetch(reportUrl)).status,503);
 await bucket.put(item.key,await readFile(join(directory,name)),{customMetadata:{...item.customMetadata,sha256:'0'.repeat(64)}});
 assert.equal((await fetch(ORIGIN+PREFIX+name)).status,503);assert.equal((await fetch(reportUrl)).status,503);
 await install(bucket,item);
 assert.equal((await fetch(reportUrl)).status,200);
 console.log('PASS: actual local workerd/R2 full readback, 9 byte ranges, disabled/incomplete/corrupt metadata fail closed');
 await runBrowser();
 console.log('PASS: same-origin main editor through actual local workerd/R2; not production Cloudflare');
 }
}finally{try{await mf?.dispose()}finally{await rm(temp,{recursive:true,force:true})}}
