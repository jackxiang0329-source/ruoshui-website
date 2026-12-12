// 只读公共编译资源服务。没有任意 URL、上传、列表、代理或稿件入口。
import {RELEASE,PREFIX,ASSETS,objectKey,bridgeReport} from '../latex-workbench/quick/unified-runtime-pins.mjs';
const fail=(status,message,extra={})=>new Response(message,{status,headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...extra}});
const mime=name=>name.endsWith('.js')?'application/javascript':name.endsWith('.wasm')?'application/wasm':'application/octet-stream';
function identity(o,name){
 const p=ASSETS[name];
 const metadata=o?.customMetadata,http=o?.httpMetadata;
 // Match the fixed installer contract; do not relabel encoded or wrong-type objects.
 return o?.size===p.bytes&&metadata?.sha256===p.sha256&&metadata?.release===RELEASE&&Object.keys(metadata).length===2&&http?.contentType===mime(name)&&(http.contentEncoding==null||http.contentEncoding==='identity');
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
export async function unifiedAssetResponse(request,env){
 const url=new URL(request.url),name=url.pathname.slice(PREFIX.length);
 if(!url.pathname.startsWith(PREFIX))return null;
 if(!['GET','HEAD'].includes(request.method))return fail(405,'只允许读取',{Allow:'GET, HEAD'});
 if(url.search||(!Object.hasOwn(ASSETS,name)&&name!=='rhmath-chinese-overlay.json'))return fail(404,'资源不在固定名单');
 const bucket=env.RHMATH_BUSYTEXT_ASSETS;
 if(env.RHMATH_BUSYTEXT_RELEASE!==RELEASE||!bucket?.head||!bucket?.get)return fail(503,'统一资源服务未启用');
 try{
  if(name==='rhmath-chinese-overlay.json'){
   // 所有对象必须已就绪才允许主站桥接握手；不把元数据当作字节读回证据。
   for(const n of Object.keys(ASSETS))if(!identity(await bucket.head(objectKey(n)),n))return fail(503,'固定资源尚未完整安装');
   const body=JSON.stringify(bridgeReport());
   return new Response(request.method==='HEAD'?null:body,{headers:{'Content-Type':'application/json; charset=utf-8','Content-Length':String(new TextEncoder().encode(body).length),'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
  }
  const p=ASSETS[name],etag='"'+p.sha256+'"';
  const head=await bucket.head(objectKey(name));
  if(!identity(head,name))return fail(503,'资源身份不一致');
  const rangeHeader=request.headers.get('Range'),ifRange=request.headers.get('If-Range');
  const range=request.method==='GET'&&(!ifRange||ifRange===etag)?parseRange(rangeHeader,p.bytes):null;
  if(range===false)return fail(416,'无效字节范围',{'Content-Range':'bytes */'+p.bytes});
  const headers={'Content-Type':mime(name),'Content-Length':String(range?.length??p.bytes),'Accept-Ranges':'bytes','ETag':etag,'Cache-Control':'no-cache','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin'};
  if(request.method==='HEAD')return new Response(null,{headers});
  const obj=await bucket.get(objectKey(name),range?{range}:{});
  if(!identity(obj,name)||!obj.body){await obj?.body?.cancel?.();return fail(503,'资源读取失败')}
  if(range){
   if(obj.range?.offset!==range.offset||obj.range?.length!==range.length){await obj.body.cancel();return fail(503,'资源范围不一致')}
   headers['Content-Range']='bytes '+range.offset+'-'+(range.offset+range.length-1)+'/'+p.bytes;
  }
  return new Response(obj.body,{status:range?206:200,headers});
 }catch{return fail(503,'统一资源服务暂不可用')}
}
