const SOURCES=Object.freeze({
"data.json":["https://rh-shrink.github.io/data.json","https://raw.githubusercontent.com/rh-shrink/rh-shrink.github.io/main/site/data.json"],
"graph.json":["https://rh-shrink.github.io/graph.json"],
"mathlib.json":["https://rh-shrink.github.io/mathlib.json","https://raw.githubusercontent.com/rh-shrink/rh-shrink.github.io/main/site/mathlib.json"],
"clusters.json":["https://riemannhypothesissolved.com/api/clusters.json"],
"themes.json":["https://riemannhypothesissolved.com/api/themes.json"],
"proof-index.json":["https://aavishkar331.github.io/riemann-hypothesis-explorer/data.json","https://raw.githubusercontent.com/aavishkar331/riemann-hypothesis-explorer/main/docs/data.json"]
});
function json(v,status=200){return new Response(JSON.stringify(v),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}})}
export default {async fetch(request,env){
const u=new URL(request.url);
if(u.pathname==="/api/health")return json({ok:true,service:"ruoshui-rh",release:"1.2.0",refreshSeconds:60});
if(u.pathname.startsWith("/api/upstream/")){
if(!["GET","HEAD"].includes(request.method))return json({error:"Method not allowed"},405);
const name=u.pathname.slice("/api/upstream/".length);if(!Object.hasOwn(SOURCES,name))return json({error:"Unknown source"},404);
const errors=[];for(const source of SOURCES[name]){try{
const r=await fetch(source,{redirect:"error",headers:{Accept:"application/json"},signal:AbortSignal.timeout(7500),cf:{cacheEverything:true,cacheTtlByStatus:{"200-299":60,"400-499":0,"500-599":0}}});
if(!r.ok)throw Error("HTTP "+r.status);
const type=r.headers.get("content-type")||"";if(!/json|octet-stream|text\/plain/i.test(type))throw Error("Unexpected type "+type);
if(Number(r.headers.get("content-length")||0)>24*1024*1024)throw Error("Too large");
return new Response(request.method==="HEAD"?null:r.body,{headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff","X-RH-Source":new URL(source).hostname}});
}catch(e){errors.push(String(e.message||e))}}
return json({error:"Upstream unavailable",details:errors},502)}
if(!env.ASSETS)return json({error:"Static assets binding missing"},503);
return env.ASSETS.fetch(request)
}};
