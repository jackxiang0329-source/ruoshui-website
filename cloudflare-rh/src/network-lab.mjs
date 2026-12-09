import {lookupRdap} from './network-lab-rdap.mjs';
import {canonical,riskData} from '../public/network-lab-core.mjs';
// 固定路径、固定测试负载；不接受用户输入的任意主机或 IP。
const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
const json=(v,status=200)=>new Response(JSON.stringify(v),{status,headers:{...headers,'Content-Type':'application/json; charset=utf-8'}});
const allow=(request,method)=>request.method===method&&(!request.headers.has('Sec-Fetch-Site')||request.headers.get('Sec-Fetch-Site')==='same-origin')&&(!request.headers.has('Origin')||request.headers.get('Origin')===new URL(request.url).origin);
// 可选边缘限流；已配置时失败关闭。WAF 仍需在生产项目单独配置。
async function enforceLimit(binding,ip,key){
 if(!binding)return null;
 if(!canonical(ip))return json({error:'Client IP unavailable'},503);
 try{const result=await binding.limit({key:key+':'+canonical(ip)});if(result?.success===true)return null;if(result?.success===false)return new Response(JSON.stringify({error:'Rate limited'}),{status:429,headers:{...headers,'Content-Type':'application/json','Retry-After':'60'}});return json({error:'Rate limiter unavailable'},503)}catch{return json({error:'Rate limiter unavailable'},503)}
}
async function boundedJson(response,max=131072){
 if(Number(response.headers.get('Content-Length')||0)>max)throw Error('Response too large');
 if(!response.body)throw Error('Response missing');
 const reader=response.body.getReader(),decoder=new TextDecoder();let bytes=0,text='';
 try{while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>max)throw Error('Response too large');text+=decoder.decode(value,{stream:true})}return JSON.parse(text+decoder.decode())}finally{await reader.cancel().catch(()=>{})}
}
// 仅报告配置存在性，不把绑定存在误报为生产 WAF 已生效。
export function networkCapabilities(env={}){
 const bound=k=>typeof env[k]?.limit==='function';
 const strict=env.NETWORK_LAB_REQUIRE_LIMITS==='1'||env.NETWORK_LAB_REQUIRE_LIMITS===true;
 return {strict,requestLimiter:bound('NETWORK_LAB_REQUEST_LIMITER'),transferLimiter:bound('NETWORK_LAB_TRANSFER_LIMITER'),intel:!!env.NETWORK_LAB_IPNET_KEY&&bound('NETWORK_LAB_LIMITER'),rdap:bound('NETWORK_LAB_RDAP_LIMITER')};
}
// 总读取时限，防止慢速或无限上传占用执行资源。结束时主动取消 reader。
export async function readUpload(reader,max,timeoutMs=8000){
 let timer,bytes=0;
 const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('deadline')),timeoutMs)});
 try{
  while(true){
   const {value,done}=await Promise.race([reader.read(),deadline]);
   if(done)return {status:bytes===max?200:400,bytes};
   bytes+=value.byteLength;if(bytes>max)return {status:413,bytes};
  }
 }catch(e){return {status:e?.message==='deadline'?408:400,bytes}}
 finally{clearTimeout(timer);try{const pending=reader.cancel();pending?.catch(()=>{})}catch{}}
}
export async function networkLab(request,env){
 const url=new URL(request.url),path=url.pathname,cf=request.cf||{},ip=request.headers.get('CF-Connecting-IP')||null;
 const method={'/api/network-lab/info':'GET','/api/network-lab/ping':'GET','/api/network-lab/download':'GET','/api/network-lab/upload':'POST','/api/network-lab/intel':'POST','/api/network-lab/rdap':'POST'}[path];
 if(!method)return json({error:'Not found'},404);
 if(!allow(request,method))return json({error:'Method or origin not allowed'},403);
 const capability=networkCapabilities(env);
 if(capability.strict&&((path.endsWith('/download')||path.endsWith('/upload'))&&!capability.transferLimiter||path.endsWith('/ping')&&!capability.requestLimiter))return json({error:'Required rate limiter not configured'},503);
 if(path.endsWith('/download')||path.endsWith('/upload')){const rejection=await enforceLimit(env.NETWORK_LAB_TRANSFER_LIMITER,ip,'transfer');if(rejection)return rejection}
 if(path.endsWith('/ping')||path.endsWith('/info')){const rejection=await enforceLimit(env.NETWORK_LAB_REQUEST_LIMITER,ip,'request');if(rejection)return rejection}
 if(path==='/api/network-lab/info'){if(!allow(request,'GET'))return json({error:'Method or origin not allowed'},403);return json({ip,country:cf.country??null,asn:cf.asn??null,asOrganization:cf.asOrganization??null,colo:cf.colo??null,timezone:cf.timezone??null,httpProtocol:cf.httpProtocol??null,tlsVersion:cf.tlsVersion??null,capability})}
 if(path==='/api/network-lab/ping'){if(!allow(request,'GET'))return json({error:'Method or origin not allowed'},403);return new Response('ok',{headers:{...headers,'Content-Type':'text/plain'}})}
 if(path==='/api/network-lab/download'){if(!allow(request,'GET'))return json({error:'Method or origin not allowed'},403);const size=url.searchParams.get('bytes')??'1048576';if(!['65536','262144','1048576','4194304'].includes(size))return json({error:'Invalid download size'},400);const b=new Uint8Array(Number(size));for(let i=0;i<b.length;i+=65536)crypto.getRandomValues(b.subarray(i,i+65536));return new Response(b,{headers:{...headers,'Content-Type':'application/octet-stream','Cache-Control':'no-store, no-transform'}})}
 if(path==='/api/network-lab/upload'){if(!allow(request,'POST'))return json({error:'Method or origin not allowed'},403);const size=url.searchParams.get('bytes')??'262144';if(!['65536','262144','1048576'].includes(size))return json({error:'Invalid upload size'},400);const max=Number(size);if(request.headers.get('Content-Type')!=='application/octet-stream'&&request.headers.has('Content-Type'))return json({error:'Unsupported media type'},415);if(Number(request.headers.get('Content-Length')||0)>max)return json({error:'Too large'},413);const reader=request.body?.getReader();if(!reader)return json({error:'Body required'},400);const result=await readUpload(reader,max);return result.status===200?json({received:result.bytes}):json({error:result.status===408?'Upload timeout':result.status===413?'Too large':'Incorrect size or read failed'},result.status)}

 if(path==='/api/network-lab/rdap'){
  if(!env.NETWORK_LAB_RDAP_LIMITER||!canonical(ip))return json({available:false,reason:'尚未配置 RDAP 专用限流或出口不可用'});
  const rejected=await enforceLimit(env.NETWORK_LAB_RDAP_LIMITER,ip,'rdap');if(rejected)return rejected;
  return json(await lookupRdap(ip,boundedJson));
 }
 if(path==='/api/network-lab/intel'){if(!allow(request,'POST'))return json({error:'Method or origin not allowed'},403);if(!env.NETWORK_LAB_IPNET_KEY||!env.NETWORK_LAB_LIMITER||!canonical(ip))return json({available:false,reason:'站点尚未启用授权情报服务或限流绑定'});try{const rejection=await enforceLimit(env.NETWORK_LAB_LIMITER,ip,'intel');if(rejection)return rejection;const r=await fetch('https://ipnet.coffee/api/v1/ip/'+encodeURIComponent(ip)+'?locale=zh',{headers:{Authorization:'Bearer '+env.NETWORK_LAB_IPNET_KEY,Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(8000)});if(!r.ok)return json({available:false,reason:'情报服务 HTTP '+r.status});const d=riskData(await boundedJson(r));return d?json(d):json({available:false,reason:'情报格式异常'})}catch{return json({available:false,reason:'情报服务不可用'})}}
 return json({error:'Not found'},404);
}
