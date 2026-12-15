// 只读公共编译资源服务。没有任意 URL、上传、列表、代理或稿件入口。
import {RELEASE,PREFIX,ASSETS,objectKey,bridgeReport,CAPACITY_PREVIEW_RELEASE,CAPACITY_PREVIEW_ASSETS,capacityPreviewObjectKey,capacityPreviewReport,isCapacityPreviewOrigin,CAPACITY_PRODUCTION_RELEASE,CAPACITY_PRODUCTION_PREFIX,CAPACITY_PRODUCTION_ASSETS,capacityProductionObjectKey,capacityProductionReport} from '../latex-workbench/quick/unified-runtime-pins.mjs';
const fail=(status,message,extra={})=>new Response(message,{status,headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...extra}});
const mime=name=>name.endsWith('.js')?'application/javascript':name.endsWith('.wasm')?'application/wasm':'application/octet-stream';
function identity(o,name,profile){
 const p=profile.assets[name];
 const metadata=o?.customMetadata,http=o?.httpMetadata;
 // Match the fixed installer contract; do not relabel encoded or wrong-type objects.
 return o?.size===p.bytes&&metadata?.sha256===p.sha256&&metadata?.release===profile.release&&Object.keys(metadata).length===2&&http?.contentType===mime(name)&&(http.contentEncoding==null||http.contentEncoding==='identity');
}
function parseRange(value,size){
 if(!value)return null;
 const m=/^bytes=(\d{0,12})-(\d{0,12})$/.exec(value);
 if(!m||(!m[1]&&!m[2]))return false;
 let start,end;
 if(!m[1]){const n=Number(m[2]);if(n<1)return false;start=Math.max(0,size-n);end=size-1}
 else{start=Number(m[1]);end=m[2]?Math.min(Number(m[2]),size-1):size-1}
 return start>=size||end<start?false:{offset:start,length:end-start+1};
}
const baseline=Object.freeze({release:RELEASE,assets:ASSETS,key:objectKey,report:bridgeReport});
const preview=Object.freeze({release:CAPACITY_PREVIEW_RELEASE,assets:CAPACITY_PREVIEW_ASSETS,key:capacityPreviewObjectKey,report:capacityPreviewReport});
const productionCandidate=Object.freeze({release:CAPACITY_PRODUCTION_RELEASE,assets:CAPACITY_PRODUCTION_ASSETS,key:capacityProductionObjectKey,report:capacityProductionReport});
async function fixedAssetResponse(request,bucket,configuredRelease,profile,prefix=PREFIX){
 const url=new URL(request.url),name=url.pathname.slice(prefix.length);
 if(!url.pathname.startsWith(prefix))return null;
 if(!['GET','HEAD'].includes(request.method))return fail(405,'只允许读取',{Allow:'GET, HEAD'});
 if(url.search||(!Object.hasOwn(profile.assets,name)&&name!=='rhmath-chinese-overlay.json'))return fail(404,'资源不在固定名单');
 if(configuredRelease!==profile.release||!bucket?.head||!bucket?.get)return fail(503,'统一资源服务未启用');
 try{
  if(name==='rhmath-chinese-overlay.json'){
   // 所有对象必须已就绪才允许主站桥接握手；不把元数据当作字节读回证据。
   for(const n of Object.keys(profile.assets))if(!identity(await bucket.head(profile.key(n)),n,profile))return fail(503,'固定资源尚未完整安装');
   const body=JSON.stringify(profile.report());
   return new Response(request.method==='HEAD'?null:body,{headers:{'Content-Type':'application/json; charset=utf-8','Content-Length':String(new TextEncoder().encode(body).length),'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
  }
  const p=profile.assets[name],etag='"'+p.sha256+'"';
  const head=await bucket.head(profile.key(name));
  if(!identity(head,name,profile))return fail(503,'资源身份不一致');
  const rangeHeader=request.headers.get('Range'),ifRange=request.headers.get('If-Range');
  const range=request.method==='GET'&&(!ifRange||ifRange===etag)?parseRange(rangeHeader,p.bytes):null;
  if(range===false)return fail(416,'无效字节范围',{'Content-Range':'bytes */'+p.bytes});
  const headers={'Content-Type':mime(name),'Content-Length':String(range?.length??p.bytes),'Accept-Ranges':'bytes','ETag':etag,'Cache-Control':'no-cache','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin'};
  if(request.method==='HEAD')return new Response(null,{headers});
  const obj=await bucket.get(profile.key(name),range?{range}:{});
  if(!identity(obj,name,profile)||!obj.body){await obj?.body?.cancel?.();return fail(503,'资源读取失败')}
  if(range){
   if(obj.range?.offset!==range.offset||obj.range?.length!==range.length){await obj.body.cancel();return fail(503,'资源范围不一致')}
   headers['Content-Range']='bytes '+range.offset+'-'+(range.offset+range.length-1)+'/'+p.bytes;
  }
  return new Response(obj.body,{status:range?206:200,headers});
 }catch{return fail(503,'统一资源服务暂不可用')}
}

// Existing production dispatch stays fixed. Preview is a separate, unmounted entrypoint.
export function unifiedAssetResponse(request,env){
 return fixedAssetResponse(request,env.RHMATH_BUSYTEXT_ASSETS,env.RHMATH_BUSYTEXT_RELEASE,baseline);
}
export function capacityPreviewAssetResponse(request,env){
 const url=new URL(request.url);
 if(!url.pathname.startsWith(PREFIX))return null;
 // Only an explicitly bound, exact Pages preview origin; never the public production origin.
 const origin=env.RHMATH_BUSYTEXT_PREVIEW_ORIGIN;
 if(!isCapacityPreviewOrigin(origin)||url.origin!==origin)
  return fail(503,'独立预览环境未授权');
 if(!env.RHMATH_BUSYTEXT_PREVIEW_ASSETS||env.RHMATH_BUSYTEXT_PREVIEW_ASSETS===env.RHMATH_BUSYTEXT_ASSETS)
  return fail(503,'独立预览资源桶未配置');
 return fixedAssetResponse(request,env.RHMATH_BUSYTEXT_PREVIEW_ASSETS,env.RHMATH_BUSYTEXT_PREVIEW_RELEASE,preview);
}

// Dormant production-candidate entrypoint. A separate versioned URL permits a
// future switch without relabeling an old URL or sharing the preview bucket.
// Not mounted in configuredAssetResponse until deployment gates are implemented.
export function capacityProductionAssetResponse(request,env){
 const url=new URL(request.url);
 if(!url.pathname.startsWith(CAPACITY_PRODUCTION_PREFIX))return null;
 if(url.origin!=='https://rhmath.pages.dev'||env.RHMATH_BUSYTEXT_PRODUCTION_CANDIDATE_RELEASE!==CAPACITY_PRODUCTION_RELEASE)
  return fail(503,'正式候选资源未授权');
 const bucket=env.RHMATH_BUSYTEXT_ASSETS;
 if(!bucket||bucket===env.RHMATH_BUSYTEXT_PREVIEW_ASSETS)
  return fail(503,'正式候选资源桶未配置');
 return fixedAssetResponse(request,bucket,env.RHMATH_BUSYTEXT_PRODUCTION_CANDIDATE_RELEASE,productionCandidate,CAPACITY_PRODUCTION_PREFIX);
}

// Exact configured preview origin only; wrong preview configuration never falls back to baseline.
export function configuredAssetResponse(request,env){
 const origin=new URL(request.url).origin;
 if(isCapacityPreviewOrigin(origin)&&origin===env.RHMATH_BUSYTEXT_PREVIEW_ORIGIN)return capacityPreviewAssetResponse(request,env);
 return unifiedAssetResponse(request,env);
}
