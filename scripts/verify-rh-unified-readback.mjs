// 只读发布预检：固定生产入口、逐对象流式核验，不上传、不信任对象元数据。
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {ASSETS,RELEASE,PREFIX,bridgeReport} from '../cloudflare-rh/latex-workbench/quick/unified-runtime-pins.mjs';
const ORIGIN='https://rhmath.pages.dev';
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const mime=name=>name.endsWith('.js')?'application/javascript':name.endsWith('.wasm')?'application/wasm':'application/octet-stream';
export async function verifyResponse(url,pin,{fetcher=fetch,timeoutMs=180000,contentType,etag,fullRange=false}={}){
 if(!Number.isSafeInteger(timeoutMs)||timeoutMs<1||timeoutMs>300000||!Number.isSafeInteger(pin.bytes)||pin.bytes<1||!/^[a-f0-9]{64}$/.test(pin.sha256))throw Error('无效核验参数');
 if(typeof fullRange!=='boolean'||fullRange&&etag!=='"'+pin.sha256+'"')throw Error('无效范围核验参数');
 // Request the complete span of a small pinned object so the 206 body can be hashed independently.
 const requestHeaders={'Accept-Encoding':'identity'};
 if(fullRange){requestHeaders.Range='bytes=0-'+(pin.bytes-1);requestHeaders['If-Range']=etag;}
 const signal=AbortSignal.timeout(timeoutMs);let response,reader,done=false;
 try{
  response=await fetcher(url,{method:'GET',redirect:'error',credentials:'omit',cache:'no-store',headers:requestHeaders,signal});
  if(response.status!==(fullRange?206:200)||response.url!==url||response.redirected||!response.body)throw Error('读回响应身份异常');
  const length=response.headers.get('Content-Length'),encoding=response.headers.get('Content-Encoding');
  if(length!==String(pin.bytes)||encoding&&encoding.toLowerCase()!=='identity'||(fullRange?response.headers.get('Content-Range')!=='bytes 0-'+(pin.bytes-1)+'/'+pin.bytes:response.headers.has('Content-Range')))throw Error('读回长度、范围或编码异常');
  if(response.headers.get('Content-Type')?.split(';')[0].trim()!==contentType||etag&&response.headers.get('ETag')!==etag)throw Error('读回类型或标签异常');
  const digest=createHash('sha256');let bytes=0;reader=response.body.getReader();
  for(;;){signal.throwIfAborted();const part=await reader.read();if(part.done)break;if(!(part.value instanceof Uint8Array)||!part.value.length)throw Error('无效读回数据块');bytes+=part.value.length;if(bytes>pin.bytes)throw Error('读回体积越界');digest.update(part.value)}
  signal.throwIfAborted();if(bytes!==pin.bytes||digest.digest('hex')!==pin.sha256)throw Error('读回完整字节摘要不匹配');
  done=true;return {bytes,sha256:pin.sha256};
 }finally{if(!done){try{const cancel=reader?reader.cancel():response?.body?.cancel();cancel?.catch(()=>{})}catch{}}reader?.releaseLock()}
}
export async function verifyUnifiedReadback({fetcher=fetch,timeoutMs=180000,onVerified=()=>{}}={}){
 const body=Buffer.from(JSON.stringify(bridgeReport()));
 await verifyResponse(ORIGIN+PREFIX+'rhmath-chinese-overlay.json',{bytes:body.length,sha256:hash(body)},{fetcher,timeoutMs,contentType:'application/json'});
 const objects=[];
 for(const [name,pin] of Object.entries(ASSETS)){
  const result=await verifyResponse(ORIGIN+PREFIX+name,pin,{fetcher,timeoutMs,contentType:mime(name),etag:'"'+pin.sha256+'"'});
  const row={name,...result};objects.push(row);onVerified(row);
 }
 return {schema:1,release:RELEASE,objects,totalBytes:objects.reduce((n,x)=>n+x.bytes,0),scope:'verified-public-http-bytes-only; not deployment authorization'};
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 if(process.argv.length!==3||process.argv[2]!=='--verify-production')throw Error('用法: node scripts/verify-rh-unified-readback.mjs --verify-production（下载全部固定资源并核验，不修改生产）');
 const result=await verifyUnifiedReadback({onVerified:row=>console.log('PASS:',row.name,row.bytes)});
 console.log(JSON.stringify(result,null,2));
}
