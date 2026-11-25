const SOURCES=Object.freeze({
"data.json":"https://rh-shrink.github.io/data.json",
"graph.json":"https://rh-shrink.github.io/graph.json",
"mathlib.json":"https://rh-shrink.github.io/mathlib.json",
"clusters.json":"https://riemannhypothesissolved.com/api/clusters.json",
"themes.json":"https://riemannhypothesissolved.com/api/themes.json",
"proof-index.json":"https://aavishkar331.github.io/riemann-hypothesis-explorer/data.json"
});
function json(v,status=200){return new Response(JSON.stringify(v),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}})}
export default {async fetch(request,env){
const u=new URL(request.url);
if(u.pathname==="/api/health")return json({ok:true,service:"ruoshui-rh",release:"1.1.0"});
if(u.pathname.startsWith("/api/upstream/")){
if(!["GET","HEAD"].includes(request.method))return json({error:"Method not allowed"},405);
const name=u.pathname.slice("/api/upstream/".length);
if(!Object.hasOwn(SOURCES,name))return json({error:"Unknown source"},404);
try{
const r=await fetch(SOURCES[name],{redirect:"error",headers:{Accept:"application/json"},signal:AbortSignal.timeout(20000),cf:{cacheEverything:true,cacheTtl:300}});
if(!r.ok)return json({error:"Upstream unavailable",status:r.status},502);
const type=r.headers.get("content-type")||"";
if(!type.includes("json")&&!type.includes("octet-stream"))return json({error:"Unexpected content type"},502);
if(Number(r.headers.get("content-length")||0)>24*1024*1024)return json({error:"Upstream too large"},502);
return new Response(request.method==="HEAD"?null:r.body,{headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"public, max-age=300","X-Content-Type-Options":"nosniff"}});
}catch{return json({error:"Upstream request failed"},502)}
}
if(!env.ASSETS)return json({error:"Static assets binding missing"},503);
return env.ASSETS.fetch(request)
}};
