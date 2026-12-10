// 对实际部署的同源资源逐个流式核验：不能用R2元数据替代完整字节。
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {ASSETS,PREFIX,RELEASE} from '../cloudflare-rh/latex-workbench/quick/unified-runtime-pins.mjs';
import {verifyResponse,verifyUnifiedReadback} from './verify-rh-unified-readback.mjs';
export async function verifyRemoteUnified(origin,fetcher=fetch){
 const u=new URL(origin);
 if(u.origin!==origin||u.protocol!=='https:'&&!(u.protocol==='http:'&&['localhost','127.0.0.1'].includes(u.hostname)))throw Error('仅支持明确HTTPS同源或回环验收');
 const onVerified=({name,bytes,sha256})=>console.log('PASS: remote fixed asset',name,bytes,sha256);
 if(origin==='https://rhmath.pages.dev'){
  const result=await verifyUnifiedReadback({fetcher,onVerified});
  return {release:result.release,totalBytes:result.totalBytes,assets:result.objects.length};
 }
 const opts={redirect:'error',credentials:'omit',cache:'no-store',headers:{'Accept-Encoding':'identity'},signal:AbortSignal.timeout(300000)};
 const url=origin+PREFIX+'rhmath-chinese-overlay.json',report=await fetcher(url,opts);
 let reader,body='',size=0;const decoder=new TextDecoder('utf-8',{fatal:true});
 try{
  if(report.status!==200||report.url!==url||report.redirected||!report.body)throw Error('统一资源未就绪');
  reader=report.body.getReader();
  for(;;){opts.signal.throwIfAborted();const r=await reader.read();if(r.done)break;size+=r.value.length;if(size>16384)throw Error('资源就绪清单过大');body+=decoder.decode(r.value,{stream:true})}body+=decoder.decode();
  if(JSON.parse(body).runtime!==RELEASE)throw Error('实际远端资源版本不一致');
 }finally{try{const cancel=reader?reader.cancel():report.body?.cancel();cancel?.catch(()=>{})}catch{}reader?.releaseLock()}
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
