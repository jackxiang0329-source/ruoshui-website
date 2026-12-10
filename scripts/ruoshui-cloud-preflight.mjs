// Production metadata only. No writes, SQL, resource creation or secret output.
// Inspect the Pages API metadata, never infer live connectivity from configuration.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const validId=x=>typeof x==='string'&&x.length===36&&UUID.test(x);
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const map=x=>x==null?{}:object(x)?x:null;
const plain=x=>x?.type==='plain_text'&&typeof x.value==='string'?x.value:null;
export function inspectCatalogMetadata(configs){
 function inspect(config,other){
  const result=(status,reason)=>({status,reason});
  if(!object(config))return result('unknown','environment-missing');
  const vars=map(config.env_vars);
  if(!vars)return result('unknown','variables-invalid');
  const flag=vars.RUOSHUI_CATALOG_BACKEND;
  const backend=flag==null?'disabled':plain(flag);
  if(backend==='disabled')return result('disabled','catalog-disabled');
  if(backend===null)return result('blocked','backend-not-plain-text');
  if(backend==='hyperdrive')return result('blocked','worker-driver-not-integrated');
  if(backend!=='d1')return result('blocked','unsupported-runtime-backend');
  if(plain(vars.RUOSHUI_API_GATE)!=='1')return result('blocked','security-gate-not-enabled');
  if(config.fail_open===true)return result('blocked','configuration-fail-open');
  const local=map(config.d1_databases),hyperdrive=map(config.hyperdrive_bindings);
  if(!local||!hyperdrive)return result('unknown','bindings-invalid');
  if(hyperdrive.CATALOG_HYPERDRIVE!=null)return result('blocked','conflicting-catalog-bindings');
  const id=local.CATALOG_DB?.id;
  if(!validId(id))return result('blocked','catalog-d1-binding-invalid');
  if(!object(other))return result('unknown','other-environment-missing');
  const remote=map(other.d1_databases);
  if(!remote)return result('unknown','bindings-invalid');
  const all=[...Object.entries(local).filter(([name])=>name!=='CATALOG_DB').map(([,binding])=>binding),...Object.values(remote)];
  for(const binding of all){
   if(!validId(binding?.id))return result('unknown','binding-identity-unverified');
   if(binding.id.toLowerCase()===id.toLowerCase())return result('blocked','catalog-d1-resource-overlap');
  }
  return result('candidate','metadata-only');
 }
 return {production:inspect(configs?.production,configs?.preview),preview:inspect(configs?.preview,configs?.production)};
}
export async function verifyCloudConfig({account,token,database},fetcher=fetch){
 const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
 if(!/^[0-9a-f]{32}$/i.test(account||'')||!uuid.test(database||'')||typeof token!=='string'||!token.trim()||/[\r\n]/.test(token))throw Error('缺少有效的账户、只读令牌或目标数据库 UUID');
 async function get(path){
  let r;try{r=await fetcher('https://api.cloudflare.com/client/v4/accounts/'+account+path,{method:'GET',redirect:'error',headers:{Authorization:'Bearer '+token,Accept:'application/json'},signal:AbortSignal.timeout(15000)})}catch{throw Error('Cloudflare 元数据请求失败')}
  if(!r.ok)throw Error('Cloudflare 元数据读取失败 HTTP '+r.status);
  let data;try{data=await r.json()}catch{throw Error('Cloudflare 响应无效')}
  if(data?.success!==true||!data.result||typeof data.result!=='object')throw Error('Cloudflare 响应无效');
  return data.result;
 }
 const p=await get('/pages/projects/rhmath');
 if(p.name!=='rhmath'||p.production_branch!=='main'||p.subdomain!=='rhmath.pages.dev')throw Error('生产项目身份不符');
 const prod=p.deployment_configs?.production;
 if(prod?.d1_databases?.DB?.id!==database)throw Error('生产 DB 绑定与目标 UUID 不符');
 const d=await get('/d1/database/'+database);
 if(d.uuid!==database)throw Error('D1 元数据身份不符');
 const vars=prod.env_vars||{};
 return {ok:true,projectVerified:true,databaseVerified:true,previewSharesDatabase:p.deployment_configs?.preview?.d1_databases?.DB?.id===database,adminSecretConfigured:vars.ADMIN_TOKEN?.type==='secret_text',strictAdminRateRequested:vars.RESEARCH_ADMIN_REQUIRE_LIMITER?.value==='1',r2BindingCount:Object.keys(prod.r2_buckets||{}).length,catalogMetadata:inspectCatalogMetadata(p.deployment_configs),scope:'仅配置元数据；未验证数据库内容、备份、运行权限、WAF或实际限流'};
}
