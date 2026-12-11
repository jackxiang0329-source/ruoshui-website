// 对实际部署的同源资源逐个流式核验：不能用R2元数据替代完整字节。
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {ASSETS,PREFIX,RELEASE,bridgeReport} from '../cloudflare-rh/latex-workbench/quick/unified-runtime-pins.mjs';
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
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 if(process.argv.length!==3)throw Error('用法: node scripts/verify-rh-unified-remote.mjs <同源地址>');
 console.log(await verifyRemoteUnified(process.argv[2]));
}
