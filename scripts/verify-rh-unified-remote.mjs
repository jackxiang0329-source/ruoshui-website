// 对实际部署的同源资源逐个流式核验：不能用R2元数据替代完整字节。
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {ASSETS,PREFIX,RELEASE,bridgeReport,CAPACITY_PREVIEW_RELEASE,CAPACITY_PREVIEW_ASSETS,capacityPreviewReport,isCapacityPreviewOrigin,CAPACITY_PRODUCTION_RELEASE,CAPACITY_PRODUCTION_PREFIX,CAPACITY_PRODUCTION_ASSETS,capacityProductionReport} from '../cloudflare-rh/latex-workbench/quick/unified-runtime-pins.mjs';
import {verifyResponse,verifyUnifiedReadback} from './verify-rh-unified-readback.mjs';
export async function verifyRemoteUnified(origin,fetcher=fetch){
 const u=new URL(origin);
 if(u.origin!==origin||u.protocol!=='https:'&&!(u.protocol==='http:'&&['localhost','127.0.0.1'].includes(u.hostname)))throw Error('仅支持明确HTTPS同源或回环验收');
 const onVerified=({name,bytes,sha256})=>console.log('PASS: remote fixed asset',name,bytes,sha256);
 if(origin==='https://rhmath.pages.dev'){
  const result=await verifyUnifiedReadback({fetcher,onVerified});
  return {release:result.release,totalBytes:result.totalBytes,assets:result.objects.length};
 }
 // 候选同源也必须逐字节匹配固定清单，不能仅信任 runtime 字段。
 const body=Buffer.from(JSON.stringify(bridgeReport()));
 const pin={bytes:body.length,sha256:createHash('sha256').update(body).digest('hex')};
 await verifyResponse(origin+PREFIX+'rhmath-chinese-overlay.json',pin,{fetcher,contentType:'application/json',timeoutMs:300000});
 let total=0;
 for(const [name,pin] of Object.entries(ASSETS)){
  const contentType=name.endsWith('.wasm')?'application/wasm':name.endsWith('.js')?'application/javascript':'application/octet-stream';
  const result=await verifyResponse(origin+PREFIX+name,pin,{fetcher,contentType,timeoutMs:300000});
  total+=result.bytes;onVerified({name,...result});
 }
 return {release:RELEASE,totalBytes:total,assets:Object.keys(ASSETS).length};
}
// Explicit preview readback never accepts production origin or the baseline manifest.
export async function verifyCapacityPreviewRemote(origin,fetcher=fetch){
 if(!isCapacityPreviewOrigin(origin))throw Error('仅支持明确独立Pages预览域名');
 return verifyCapacityProfile(origin,PREFIX,CAPACITY_PREVIEW_RELEASE,CAPACITY_PREVIEW_ASSETS,capacityPreviewReport(),fetcher);
}
// Only the exact canonical production origin and versioned candidate namespace.
// This command is read-only and cannot activate a route or upload a resource.
export async function verifyCapacityProductionRemote(origin,fetcher=fetch){
 if(origin!=='https://rhmath.pages.dev')throw Error('仅支持固定生产域名的正式候选资源读回');
 const result=await verifyCapacityProfile(origin,CAPACITY_PRODUCTION_PREFIX,CAPACITY_PRODUCTION_RELEASE,CAPACITY_PRODUCTION_ASSETS,capacityProductionReport(),fetcher);
 return {...result,scope:'verified-production-candidate-http-bytes-only',releaseReady:false,remoteWriteAllowed:false};
}
async function verifyCapacityProfile(origin,prefix,release,assets,report,fetcher){
 const body=Buffer.from(JSON.stringify(report));
 const manifest={bytes:body.length,sha256:createHash('sha256').update(body).digest('hex')};
 await verifyResponse(origin+prefix+'rhmath-chinese-overlay.json',manifest,{fetcher,contentType:'application/json',timeoutMs:300000});
 let totalBytes=0;
 for(const [name,pin] of Object.entries(assets)){
  const contentType=name.endsWith('.wasm')?'application/wasm':name.endsWith('.js')?'application/javascript':'application/octet-stream';
  const result=await verifyResponse(origin+prefix+name,pin,{fetcher,contentType,etag:'"'+pin.sha256+'"',timeoutMs:300000});
  totalBytes+=result.bytes;
  console.log('PASS: capacity remote fixed asset',name,result.bytes,result.sha256);
 }
 // Only repeat the small wrapper, not the hundreds of megabytes of WASM and data.
 const wrapper='busytex_biber.js',pin=assets[wrapper];
 const rangeResult=await verifyResponse(origin+prefix+wrapper,pin,{fetcher,contentType:'application/javascript',etag:'"'+pin.sha256+'"',fullRange:true,timeoutMs:300000});
 console.log('PASS: capacity remote wrapper HTTP 206 full-span SHA256',rangeResult.bytes,rangeResult.sha256);
 return {release,totalBytes,assets:Object.keys(assets).length,wrapperRangeVerified:true};
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 if(process.argv.length===4&&process.argv[2]==='--capacity-preview')console.log(await verifyCapacityPreviewRemote(process.argv[3]));
 else if(process.argv.length===4&&process.argv[2]==='--capacity-production')console.log(await verifyCapacityProductionRemote(process.argv[3]));
 else if(process.argv.length===3)console.log(await verifyRemoteUnified(process.argv[2]));
 else throw Error('用法: node scripts/verify-rh-unified-remote.mjs [--capacity-preview | --capacity-production] <同源地址>');
}
