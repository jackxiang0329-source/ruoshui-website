// 对实际部署的同源资源逐个流式核验：不能用R2元数据替代完整字节。
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {ASSETS,PREFIX,RELEASE} from '../cloudflare-rh/latex-workbench/quick/unified-runtime-pins.mjs';
export async function verifyRemoteUnified(origin,fetcher=fetch){
 const u=new URL(origin);
 if(u.origin!==origin||u.protocol!=='https:'&&!(u.protocol==='http:'&&['localhost','127.0.0.1'].includes(u.hostname)))throw Error('仅支持明确HTTPS同源或回环验收');
 const opts={redirect:'error',cache:'no-store',headers:{'Accept-Encoding':'identity'},signal:AbortSignal.timeout(300000)};
 const report=await fetcher(origin+PREFIX+'rhmath-chinese-overlay.json',opts);
 if(report.status!==200||!report.body)throw Error('统一资源未就绪');
 const reader=report.body.getReader();let body='',size=0;const decoder=new TextDecoder('utf-8',{fatal:true});
 try{for(;;){const r=await reader.read();if(r.done)break;size+=r.value.length;if(size>16384)throw Error('资源就绪清单过大');body+=decoder.decode(r.value,{stream:true})}body+=decoder.decode()}finally{try{await reader.cancel()}catch{}reader.releaseLock()}
 if(JSON.parse(body).runtime!==RELEASE)throw Error('实际远端资源版本不一致');
 let total=0;
 for(const [name,pin] of Object.entries(ASSETS)){
  const response=await fetcher(origin+PREFIX+name,{...opts,signal:AbortSignal.timeout(300000)});
  const mime=name.endsWith('.wasm')?'application/wasm':name.endsWith('.js')?'application/javascript':'application/octet-stream';
  if(response.status!==200||!response.body||response.headers.get('Content-Length')!==String(pin.bytes)||response.headers.get('Content-Type')?.split(';')[0]!==mime)throw Error('远端资源响应身份错误：'+name);
  const hash=createHash('sha256'),stream=response.body.getReader();let bytes=0;
  try{for(;;){const chunk=await stream.read();if(chunk.done)break;bytes+=chunk.value.length;if(bytes>pin.bytes)throw Error('远端资源长度超限：'+name);hash.update(chunk.value)}}finally{try{await stream.cancel()}catch{}stream.releaseLock()}
  if(bytes!==pin.bytes||hash.digest('hex')!==pin.sha256)throw Error('远端资源字节摘要错误：'+name);
  total+=bytes;console.log('PASS: remote fixed asset',name,bytes,pin.sha256);
 }
 return {release:RELEASE,totalBytes:total,assets:Object.keys(ASSETS).length};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 if(process.argv.length!==3)throw Error('用法: node scripts/verify-rh-unified-remote.mjs <明确同源地址>');
 console.log(await verifyRemoteUnified(process.argv[2]));
}
