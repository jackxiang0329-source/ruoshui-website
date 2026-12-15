// 与 BusyTeX 同一只读资源模式，独立绑定、版本和对象命名空间。
export const MEDIA_PREFIX='/static/media-engine/';
export const MEDIA_RELEASE='ffmpeg-0.12.15-core-0.12.10';
export const MEDIA_FILES=Object.freeze(['wrapper/index.js','wrapper/classes.js','wrapper/const.js','wrapper/errors.js','wrapper/types.js','wrapper/utils.js','wrapper/worker.js','core/ffmpeg-core.js','core/ffmpeg-core.wasm']);
export function mediaPins(raw){
 if(typeof raw!=='string'||raw.length>8192)return null;
 try{
  const p=JSON.parse(raw);if(p?.release!==MEDIA_RELEASE||!p.assets||typeof p.assets!=='object'||Array.isArray(p.assets)||Object.keys(p.assets).length!==MEDIA_FILES.length)return null;
  for(const n of MEDIA_FILES){const a=p.assets[n];if(!Object.hasOwn(p.assets,n)||!a||!Number.isSafeInteger(a.bytes)||a.bytes<1||a.bytes>(n.endsWith('.wasm')?64:4)*1024*1024||typeof a.sha256!=='string'||!/^[a-f0-9]{64}$/.test(a.sha256))return null}
  return p.assets;
 }catch{return null}
}
export const mediaObjectKey=(name,pin)=>'rhmath/media/'+MEDIA_RELEASE+'/'+pin.sha256+'/'+name;
const csp="default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'; worker-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'";
const common={'Cache-Control':'no-cache','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin','Content-Security-Policy':csp};
const failure=(status,extra={})=>new Response(null,{status,headers:{...common,'Cache-Control':'no-store',...extra}});
function identity(o,p){return o?.size===p.bytes&&o.customMetadata?.sha256===p.sha256&&o.customMetadata?.release===MEDIA_RELEASE}
export async function mediaAssetResponse(request,env){
 const url=new URL(request.url);if(!url.pathname.startsWith(MEDIA_PREFIX))return null;
 const name=url.pathname.slice(MEDIA_PREFIX.length);
 if(!['GET','HEAD'].includes(request.method))return failure(405,{Allow:'GET, HEAD'});
 if(url.search||(name!=='manifest.json'&&!MEDIA_FILES.includes(name)))return failure(404);
 const pins=mediaPins(env.RHMATH_MEDIA_ENGINE_PINS),bucket=env.RHMATH_MEDIA_ENGINE_ASSETS;
 if(env.RHMATH_MEDIA_ENGINE_ENABLED!=='1'||!pins||!bucket?.head||!bucket?.get)return failure(503);
 try{
  if(name==='manifest.json'){
   const ready=await Promise.all(MEDIA_FILES.map(async n=>identity(await bucket.head(mediaObjectKey(n,pins[n])),pins[n])));
   if(!ready.every(Boolean))return failure(503);
   const body=JSON.stringify({enabled:true,wrapper:'0.12.15',core:'0.12.10',release:MEDIA_RELEASE,wasmBytes:pins['core/ffmpeg-core.wasm'].bytes});
   return new Response(request.method==='HEAD'?null:body,{headers:{...common,'Cache-Control':'no-store','Content-Type':'application/json; charset=utf-8','Content-Length':String(new TextEncoder().encode(body).length)}});
  }
  const p=pins[name],key=mediaObjectKey(name,p),head=request.method==='HEAD',obj=await (head?bucket.head(key):bucket.get(key));
  if(!identity(obj,p)||(!head&&!obj.body)){try{await obj?.body?.cancel()}catch{}return failure(503)}
  const headers={...common,'Content-Type':name.endsWith('.wasm')?'application/wasm':'application/javascript; charset=utf-8','Content-Length':String(p.bytes),ETag:'"'+p.sha256+'"','Accept-Ranges':'none'};
  // 仅提供全对象流，Range 被忽略，不将不完整的 WASM 返回给引擎。
  return new Response(head?null:obj.body,{headers});
 }catch{return failure(503)}
}
