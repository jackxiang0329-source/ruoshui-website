import {ASR_PREFIX,ASR_VERSION,ASR_MODEL,ASR_REVISION,ASR_RELEASE,ASR_FILES,validAsrManifest} from '../public/toolbox/media-asr-contract.js';
const cap=n=>n.endsWith('.onnx')?64*1024*1024:n.endsWith('.wasm')?32*1024*1024:4*1024*1024;
const totalCap=160*1024*1024;
export function asrPins(raw){
 if(typeof raw!=='string'||raw.length>16384)return null;
 try{const p=JSON.parse(raw),a=p?.assets;if(p.release!==ASR_RELEASE||!a||typeof a!=='object'||Array.isArray(a)||Object.keys(a).length!==ASR_FILES.length)return null;
  let bytes=0;for(const n of ASR_FILES){const v=a[n];if(!Object.hasOwn(a,n)||!Number.isSafeInteger(v?.bytes)||v.bytes<1||v.bytes>cap(n)||typeof v.sha256!=='string'||!/^[a-f0-9]{64}$/.test(v.sha256))return null;bytes+=v.bytes}
  return bytes<=totalCap?{assets:a,bytes}:null;
 }catch{return null}
}
export const asrObjectKey=(name,pin)=>'rhmath/asr/'+ASR_RELEASE+'/'+pin.sha256+'/'+name;
const headers={'Cache-Control':'no-cache','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin','Content-Security-Policy':"default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'; worker-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"};
const fail=(status,extra={})=>new Response(null,{status,headers:{...headers,'Cache-Control':'no-store',...extra}});
const identity=(o,p)=>o?.size===p.bytes&&o.customMetadata?.sha256===p.sha256&&o.customMetadata?.release===ASR_RELEASE;
function mime(name){return name.endsWith('.wasm')?'application/wasm':name.endsWith('.js')||name.endsWith('.mjs')?'application/javascript; charset=utf-8':name.endsWith('.json')?'application/json; charset=utf-8':name.endsWith('.txt')?'text/plain; charset=utf-8':'application/octet-stream'}
export async function asrAssetResponse(request,env){
 const u=new URL(request.url);if(!u.pathname.startsWith(ASR_PREFIX))return null;
 const name=u.pathname.slice(ASR_PREFIX.length),head=request.method==='HEAD';
 if(!head&&request.method!=='GET')return fail(405,{Allow:'GET, HEAD'});
 if(u.search||(name!=='manifest.json'&&!ASR_FILES.includes(name)))return fail(404);
 const pins=asrPins(env.RHMATH_ASR_ENGINE_PINS),bucket=env.RHMATH_ASR_ENGINE_ASSETS;
 if(env.RHMATH_ASR_ENGINE_ENABLED!=='1'||!pins||!bucket?.head||!bucket?.get)return fail(503);
 try{
  if(name==='manifest.json'){
   const ready=await Promise.all(ASR_FILES.map(async n=>identity(await bucket.head(asrObjectKey(n,pins.assets[n])),pins.assets[n])));
   if(!ready.every(Boolean))return fail(503);
   const manifest={enabled:true,release:ASR_RELEASE,version:ASR_VERSION,model:ASR_MODEL,revision:ASR_REVISION,bytes:pins.bytes};if(!validAsrManifest(manifest))return fail(503);
   const body=JSON.stringify(manifest);return new Response(head?null:body,{headers:{...headers,'Content-Type':'application/json; charset=utf-8','Content-Length':String(new TextEncoder().encode(body).length),'Cache-Control':'no-store'}});
  }
  const p=pins.assets[name],key=asrObjectKey(name,p),obj=await(head?bucket.head(key):bucket.get(key));
  if(!identity(obj,p)||(!head&&!obj.body)){try{await obj?.body?.cancel()}catch{}return fail(503)}
  return new Response(head?null:obj.body,{headers:{...headers,'Content-Type':mime(name),'Content-Length':String(p.bytes),ETag:'"'+p.sha256+'"','Accept-Ranges':'none'}});
 }catch{return fail(503)}
}
