import {apiSecurityGate} from './api-security-gate.mjs';
import {createCatalogStore} from './catalog-store.mjs';
import {createCatalogAdmission} from './catalog-query-budget.mjs';
import {createHyperdriveCatalog} from './catalog-hyperdrive.mjs';
const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
const json=(data,status=200,extra={})=>new Response(JSON.stringify(data),{status,headers:{...headers,...extra}});
const deny=(status,error,extra)=>json({error},status,extra);
const ID=/^[a-z0-9][a-z0-9-]{0,63}$/;
const SUBJECTS=new Set(['math','physics','chemistry']);
// Per-isolate counter only; never retain a binding or a query promise across requests.
const admit=createCatalogAdmission(8);
export function isCatalogRoute(path){return path==='/api/public-catalog'||path.startsWith('/api/public-catalog/')}
// Invoke only after the site's outer API security gate has accepted the request.
// Client is injected by trusted Worker code, never derived from request input.
export async function catalogApi(request,env={}, {Client}={}){
 const url=new URL(request.url);
 if(url.pathname!=='/api/public-catalog')return deny(404,'Catalog not found');
 const backend=env.RUOSHUI_CATALOG_BACKEND;
 if(backend===undefined||backend==='disabled')return deny(404,'Catalog not found');
 if(env.RUOSHUI_API_GATE!=='1'||!['d1','hyperdrive'].includes(backend))return deny(503,'Catalog unavailable');
 if(request.method!=='GET')return deny(405,'Method not allowed',{Allow:'GET'});
 if(url.href.length>2048)return deny(414,'Request URL too long');
 const q=Object.create(null);
 for(const [key,value] of url.searchParams){if(!['id','subject','after','limit'].includes(key)||Object.hasOwn(q,key))return deny(400,'Invalid catalog query');q[key]=value}
 const isGet=Object.hasOwn(q,'id');
 if(isGet?Object.keys(q).length!==1||!ID.test(q.id):!SUBJECTS.has(q.subject)||(q.after!==undefined&&q.after!==''&&!ID.test(q.after))||(q.limit!==undefined&&!/^(?:[1-9]|[1-4][0-9]|50)$/.test(q.limit)))return deny(400,'Invalid catalog query');
 try{
  let store;
  if(backend==='d1'){
   if(!env.CATALOG_DB||env.CATALOG_DB===env.DB||env.CATALOG_DB===env.ACCOUNT_DB||env.CATALOG_HYPERDRIVE)throw Error('Invalid binding');
   store=createCatalogStore({backend:'d1',d1:env.CATALOG_DB,maxInFlight:1,admit});
  }else{
   if(env.CATALOG_DB)throw Error('Conflicting binding');
   store=createHyperdriveCatalog({binding:env.CATALOG_HYPERDRIVE,Client,admit});
  }
  if(isGet){const item=await store.get(q.id);return item?json({item}):deny(404,'Catalog item not found')}
  return json(await store.list({subject:q.subject,after:q.after,limit:q.limit===undefined?20:Number(q.limit)}));
 }catch{return deny(503,'Catalog unavailable')}
}
// Shared Worker boundary: gate every request first, reserve catalog routes, then let other routes continue.
export async function routeCatalogBoundary(request,env={},gateOptions){
 const blocked=await apiSecurityGate(request,env,gateOptions);
 if(blocked)return blocked;
 if(isCatalogRoute(new URL(request.url).pathname))return catalogApi(request,env);
 return null;
}
