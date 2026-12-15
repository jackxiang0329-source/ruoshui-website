import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {verifyResponse,verifyUnifiedReadback} from './verify-rh-unified-readback.mjs';
import {verifyRemoteUnified,verifyCapacityPreviewRemote,verifyCapacityProductionRemote} from './verify-rh-unified-remote.mjs';
import {ASSETS,PREFIX,RELEASE,bridgeReport,validateBridgeReport,capacityPreviewReport,CAPACITY_PREVIEW_ASSETS,capacityProductionReport,CAPACITY_PRODUCTION_PREFIX,CAPACITY_PRODUCTION_ASSETS} from '../cloudflare-rh/latex-workbench/quick/unified-runtime-pins.mjs';
const body=Buffer.from('fixture bytes'),sha256=createHash('sha256').update(body).digest('hex'),pin={bytes:body.length,sha256},etag='"'+sha256+'"';
let count=0,requests=0;const eq=(a,b)=>{assert.deepEqual(a,b);count++};
const server=createServer((req,res)=>{
 requests++;
 const h={'Content-Length':String(body.length),'Content-Type':'application/wasm','ETag':etag};
 if(req.url.startsWith('/range-')){
  const expected='bytes=0-'+(body.length-1);
  // Undici appends identity automatically for a Range request even when supplied explicitly.
  // Accept repeated identity tokens, but never a missing token or another encoding.
  const encodings=(req.headers['accept-encoding']||'').split(',').map(x=>x.trim().toLowerCase());
  if(req.headers.range!==expected||req.headers['if-range']!==etag||!encodings.every(x=>x==='identity')){res.writeHead(400);res.end();return;}
  const partial={...h,'Content-Range':'bytes 0-'+(body.length-1)+'/'+body.length};
  switch(req.url){
   case '/range-fallback':res.writeHead(200,h);res.end(body);return;
   case '/range-wrong-total':partial['Content-Range']='bytes 0-'+(body.length-1)+'/'+(body.length+1);break;
   case '/range-no-header':delete partial['Content-Range'];break;
   case '/range-wrong-etag':partial.ETag='"wrong"';break;
   case '/range-wrong-length':partial['Content-Length']=String(body.length+1);break;
  }
  res.writeHead(206,partial);res.end(req.url==='/range-corrupt'?Buffer.alloc(body.length,65):body);return;
 }
 switch(req.url){
  case '/redirect':res.writeHead(302,{Location:'/ok'});res.end();return;
  case '/status':res.writeHead(503,h);res.end(body);return;
  case '/partial':res.writeHead(206,{...h,'Content-Range':'bytes 0-12/13'});res.end(body);return;
  case '/length':h['Content-Length']='99';break;
  case '/type':h['Content-Type']='text/plain';break;
  case '/etag':h.ETag='"wrong"';break;
  case '/encoding':h['Content-Encoding']='gzip';break;
  case '/range':h['Content-Range']='bytes 0-12/13';break;
  case '/stall':res.writeHead(200,h);res.flushHeaders();return;
 }
 res.writeHead(200,h);res.end(req.url==='/corrupt'?Buffer.alloc(body.length,65):body);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
try{
 const origin='http://127.0.0.1:'+server.address().port,options={contentType:'application/wasm',etag,timeoutMs:2000};
 eq(await verifyResponse(origin+'/ok',pin,options),pin);
 for(const path of ['redirect','status','partial','length','type','etag','encoding','range','corrupt']){await assert.rejects(verifyResponse(origin+'/'+path,pin,options));count++}
 await assert.rejects(verifyResponse(origin+'/stall',pin,{...options,timeoutMs:80}));count++;
 eq(requests,11);
 for(const bad of [0,-1,300001,NaN]){await assert.rejects(verifyResponse(origin+'/ok',pin,{...options,timeoutMs:bad}));count++}
 eq(requests,11);
 const manifest=JSON.stringify(bridgeReport()),calls=[];
 await assert.rejects(verifyUnifiedReadback({fetcher:async(url,opts)=>{
  calls.push(url);eq(opts.redirect,'error');eq(opts.credentials,'omit');eq(opts.method,'GET');
  const r=calls.length===1?new Response(manifest,{headers:{'Content-Type':'application/json','Content-Length':String(Buffer.byteLength(manifest))}}):new Response('missing',{status:503});
  Object.defineProperty(r,'url',{value:url});return r;
 },onVerified:()=>{throw Error('unexpected success')}}),/身份异常/);count++;
 eq(calls,['https://rhmath.pages.dev'+PREFIX+'rhmath-chinese-overlay.json','https://rhmath.pages.dev'+PREFIX+Object.keys(ASSETS)[0]]);
 for(const bad of ['http://example.org','https://rhmath.pages.dev/','https://user@rhmath.pages.dev']){await assert.rejects(verifyRemoteUnified(bad,()=>{throw Error('unexpected request')}),/仅支持/);count++}
 for(const host of ['https://rhmath.pages.dev','http://127.0.0.1:12345']){
  const seen=[];
  await assert.rejects(verifyRemoteUnified(host,async(url,opts)=>{
   seen.push(url);eq(opts.credentials,'omit');
   const response=seen.length===1?new Response(manifest,{headers:{'Content-Type':'application/json','Content-Length':String(Buffer.byteLength(manifest))}}):new Response('missing',{status:503});
   Object.defineProperty(response,'url',{value:url});return response;
  }),/身份异常/);count++;
  eq(seen,[host+PREFIX+'rhmath-chinese-overlay.json',host+PREFIX+Object.keys(ASSETS)[0]]);
 }
 // Same runtime label alone cannot authenticate a staging or production manifest.
 const corruptManifest=manifest.replace('"schema":1','"schema":2');
 const wrongAssets=JSON.stringify({...bridgeReport(),assets:{}});
 const wrongRoot=JSON.stringify({...bridgeReport(),resourceRoot:'/other/'});
 for(const host of ['https://rhmath.pages.dev','http://127.0.0.1:12345']){
  for(const [value,type] of [[corruptManifest,'application/json'],[wrongAssets,'application/json'],[wrongRoot,'application/json'],[manifest,'text/plain'],[manifest+' ','application/json']]){
   const seen=[];
   await assert.rejects(verifyRemoteUnified(host,async(url,opts)=>{
    seen.push(url);eq(opts.redirect,'error');eq(opts.credentials,'omit');
    const r=new Response(value,{headers:{'Content-Type':type,'Content-Length':String(Buffer.byteLength(value))}});
    Object.defineProperty(r,'url',{value:url});return r;
   }));count++;
   eq(seen,[host+PREFIX+'rhmath-chinese-overlay.json']);
  }
 }
 const fixed=bridgeReport(),{runtime,...base}=fixed;
 const candidate={...base,status:'candidate-not-compiled',nativeImage:'fixture',baseLoader:ASSETS['texlive-extra.js'],packageDatabaseSha256:'a'.repeat(64),packages:[],files:{},required:[]};
 eq(validateBridgeReport(fixed),'fixed-runtime');
 eq(validateBridgeReport(candidate),'candidate-build');
 for(const bad of [null,[],{...fixed,schema:2},{...fixed,runtime:'wrong'},{...fixed,status:'candidate-not-compiled'},{...fixed,assets:{...fixed.assets,extra:{}}},{...fixed,assets:{...fixed.assets,'texlive-rhmath-zh.js':{...fixed.assets['texlive-rhmath-zh.js'],bytes:1}}},{...candidate,status:'compiled'},{...candidate,baseLoader:{...candidate.baseLoader,sha256:'0'.repeat(64)}},{...candidate,runtime:RELEASE},{...candidate,resourceRoot:'/wrong'},{...candidate,assets:[]}]){
  assert.throws(()=>validateBridgeReport(bad));count++;
 }
 const preview='https://abc123.rhmath.pages.dev',previewManifest=JSON.stringify(capacityPreviewReport());
 for(const bad of ['https://rhmath.pages.dev','https://abc123.rhmath.pages.dev/','http://abc123.rhmath.pages.dev','https://abc123.rhmath.pages.dev.evil.example']){
  await assert.rejects(verifyCapacityPreviewRemote(bad,()=>{throw Error('unexpected request')}),/独立Pages/);count++;
 }
 for(const value of [manifest,previewManifest]){
  const seen=[];
  await assert.rejects(verifyCapacityPreviewRemote(preview,async(url,opts)=>{
   seen.push(url);eq(opts.method,'GET');eq(opts.credentials,'omit');eq(opts.redirect,'error');
   const r=seen.length===1?new Response(value,{headers:{'Content-Type':'application/json','Content-Length':String(Buffer.byteLength(value))}}):new Response('missing',{status:503});
   Object.defineProperty(r,'url',{value:url});return r;
  }));count++;
  eq(seen,value===manifest?[preview+PREFIX+'rhmath-chinese-overlay.json']:[preview+PREFIX+'rhmath-chinese-overlay.json',preview+PREFIX+Object.keys(CAPACITY_PREVIEW_ASSETS)[0]]);
 }
 // Production candidate has a separate namespace; no legacy or preview fallback.
 const production='https://rhmath.pages.dev',productionManifest=JSON.stringify(capacityProductionReport());
 for(const bad of [preview,production+'/',production+'.evil.example','http://rhmath.pages.dev','https://user@rhmath.pages.dev',origin]){
  let requested=false;
  await assert.rejects(verifyCapacityProductionRemote(bad,()=>{requested=true;throw Error('unexpected request')}),/固定生产域名/);count++;
  eq(requested,false);
 }
 for(const value of [manifest,previewManifest,productionManifest+' ',productionManifest]){
  const seen=[];
  await assert.rejects(verifyCapacityProductionRemote(production,async(url,opts)=>{
   seen.push(url);eq(opts.method,'GET');eq(opts.credentials,'omit');eq(opts.redirect,'error');eq(opts.cache,'no-store');
   const r=seen.length===1?new Response(value,{headers:{'Content-Type':'application/json','Content-Length':String(Buffer.byteLength(value))}}):new Response('missing',{status:503});
   Object.defineProperty(r,'url',{value:url});return r;
  }));count++;
  eq(seen,value===productionManifest?[production+CAPACITY_PRODUCTION_PREFIX+'rhmath-chinese-overlay.json',production+CAPACITY_PRODUCTION_PREFIX+Object.keys(CAPACITY_PRODUCTION_ASSETS)[0]]:[production+CAPACITY_PRODUCTION_PREFIX+'rhmath-chinese-overlay.json']);
 }
 console.log('PASS: production candidate exact origin, versioned readback and legacy/preview manifest refusal (mock remote; no public requests)');
 // Real HTTP 206 full-span responses must independently match the pinned bytes.
 eq(await verifyResponse(origin+'/range-ok',pin,{...options,fullRange:true}),pin);
 for(const suffix of ['fallback','wrong-total','no-header','wrong-etag','wrong-length','corrupt']){
  await assert.rejects(verifyResponse(origin+'/range-'+suffix,pin,{...options,fullRange:true}));count++;
 }
 const beforeRangeInvalid=requests;
 for(const extra of [{etag:undefined,fullRange:true},{etag:'"wrong"',fullRange:true},{fullRange:'true'}]){
  await assert.rejects(verifyResponse(origin+'/range-ok',pin,{...options,...extra}),/范围核验参数/);count++;
 }
 eq(requests,beforeRangeInvalid);
 eq(Object.keys(ASSETS).length,15);
 console.log('Unified runtime readback:',count,'assertions passed (real loopback HTTP; synthetic bytes; no production requests)');
}finally{server.closeAllConnections();await new Promise(r=>server.close(r))}
