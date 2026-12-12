// No user-provided SQL. Reuse the Worker schema audit with a restricted D1 REST adapter.
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {RESEARCH_SCHEMA,auditResearchSchema} from '../cloudflare-rh/src/site-security.mjs';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const queries=new Set(["SELECT name,type FROM sqlite_master WHERE name LIKE 'om_%'",...Object.keys(RESEARCH_SCHEMA).map(n=>'PRAGMA table_info('+n+')')]);
export function verifyResearchBinding(project,database){
 if(!UUID.test(database||'')||project?.name!=='rhmath'||project.production_branch!=='main'||project.subdomain!=='rhmath.pages.dev'||project.deployment_configs?.production?.d1_databases?.DB?.id!==database)throw Error('Production research DB binding mismatch');
}
export async function verifyResearchDatabase({account,token,database},fetcher=fetch){
 if(!/^[0-9a-f]{32}$/i.test(account||'')||typeof token!=='string'||!token.trim()||/[\r\n]/.test(token)||!UUID.test(database||''))throw Error('Missing research database authorization');
 const base='https://api.cloudflare.com/client/v4/accounts/'+account;
 async function request(path,sql){
  const res=await fetcher(base+path,{method:sql?'POST':'GET',redirect:'error',headers:{Authorization:'Bearer '+token,Accept:'application/json',...(sql?{'Content-Type':'application/json'}:{})},...(sql?{body:JSON.stringify({sql})}:{}),signal:AbortSignal.timeout(12000)});
  if(!res.ok)throw Error('Cloudflare read failed');
  const d=await res.json();
  if(d?.success!==true||!d.result||(Array.isArray(d.errors)&&d.errors.length))throw Error('Cloudflare response invalid');
  return d.result;
 }
 verifyResearchBinding(await request('/pages/projects/rhmath'),database);
 const path='/d1/database/'+database;
 if((await request(path)).uuid!==database)throw Error('Database identity mismatch');
 const adapter={prepare(sql){
  if(!queries.has(sql))throw Error('Unexpected schema query');
  return {all:async()=>{
   const result=await request(path+'/query',sql);
   if(!Array.isArray(result)||result.length!==1||result[0]?.success!==true||!Array.isArray(result[0].results)||result[0].meta?.changed_db===true||Number(result[0].meta?.changes||0)!==0||Number(result[0].meta?.rows_written||0)!==0)throw Error('Invalid read-only schema response');
   return {results:result[0].results};
  }};
 }};
 const report=await auditResearchSchema(adapter);
 if(!report.ok||report.schema!=='0009'||report.storage!==true)throw Error('Research schema incomplete: '+(report.missing||[]).join(','));
 return {ok:true,schema:'0009',scope:'read-only D1 structure, not backup or constraint audit'};
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 try{
  const database=process.env.RHMATH_D1_DATABASE_ID;
  if(process.argv[2]==='--binding-only'&&process.argv.length===3){
   const data=JSON.parse(await readFile('/tmp/rhmath.json','utf8'));
   if(data.success!==true)throw Error('Invalid project metadata');
   verifyResearchBinding(data.result,database);
   console.log('PASS exact existing production research DB binding');
  }else if(process.argv.length===2){
   console.log(JSON.stringify(await verifyResearchDatabase({account:process.env.CLOUDFLARE_ACCOUNT_ID,token:process.env.CLOUDFLARE_API_TOKEN,database})));
  }else throw Error('Unexpected arguments');
 }catch{console.error('Production research database read-only gate failed; no Pages publication permitted. Verify binding, D1 read permission and schema 0009.');process.exitCode=1}
}
