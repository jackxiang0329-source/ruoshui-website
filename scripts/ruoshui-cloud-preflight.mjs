import {RELEASE,CAPACITY_PREVIEW_RELEASE,isCapacityPreviewOrigin} from '../cloudflare-rh/latex-workbench/quick/unified-runtime-pins.mjs';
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
// Pages metadata is not proof of object contents, runtime bindings or deployment readiness.
export function inspectUnifiedMetadata(configs){
 const bucketName=x=>typeof x==='string'&&x.length>=3&&x.length<=63&&/^[a-z0-9][a-z0-9-]*[a-z0-9]$/.test(x);
 const identity=x=>object(x)&&bucketName(x.name)&&[undefined,null,'default','eu','us','fedramp','fedramp-high'].includes(x.jurisdiction)?x.name+'\0'+(x.jurisdiction??'default'):null;
 function inspect(config,other){
  const result=(status,reason)=>({status,reason});
  if(!object(config))return result('unknown','environment-missing');
  const vars=map(config.env_vars),buckets=map(config.r2_buckets);
  if(!vars||!buckets)return result('unknown','configuration-invalid');
  const release=vars.RHMATH_BUSYTEXT_RELEASE,binding=buckets.RHMATH_BUSYTEXT_ASSETS;
  if(release==null&&binding==null)return result('disabled','unified-not-configured');
  if(plain(release)!==RELEASE)return result('blocked','release-not-pinned');
  if(config.fail_open===true)return result('blocked','configuration-fail-open');
  const id=identity(binding);
  if(!id)return result('blocked','runtime-bucket-invalid');
  if(!object(other))return result('unknown','other-environment-missing');
  const remote=map(other.r2_buckets);
  if(!remote)return result('unknown','configuration-invalid');
  const local=Object.entries(buckets).filter(([name])=>name!=='RHMATH_BUSYTEXT_ASSETS').map(([,bucket])=>bucket);
  for(const candidate of [...local,...Object.values(remote)]){
   const otherId=identity(candidate);
   if(!otherId)return result('unknown','bucket-identity-unverified');
   if(otherId===id)return result('blocked','runtime-bucket-overlap');
  }
  return result('candidate','metadata-only');
 }
 return {production:inspect(configs?.production,configs?.preview),preview:inspect(configs?.preview,configs?.production)};
}
// The independent candidate has its own binding, not the old runtime binding.
export function inspectCapacityPreviewMetadata(configs){
 const result=(status,reason)=>({status,reason});
 const keys=['RHMATH_BUSYTEXT_PREVIEW_ORIGIN','RHMATH_BUSYTEXT_PREVIEW_RELEASE'];
 const binding='RHMATH_BUSYTEXT_PREVIEW_ASSETS';
 const bucketName=x=>typeof x==='string'&&x.length>=3&&x.length<=63&&/^[a-z0-9][a-z0-9-]*[a-z0-9]$/.test(x);
 const validBucket=x=>object(x)&&bucketName(x.name)&&[undefined,null,'default','eu','us','fedramp','fedramp-high'].includes(x.jurisdiction);
 const prod=configs?.production,preview=configs?.preview;
 if(!object(prod)||!object(preview))return result('unknown','environment-missing');
 const pv=map(prod.env_vars),pb=map(prod.r2_buckets),vv=map(preview.env_vars),vb=map(preview.r2_buckets);
 if(!pv||!pb||!vv||!vb)return result('unknown','configuration-invalid');
 if(keys.some(k=>Object.hasOwn(pv,k))||Object.hasOwn(pb,binding))return result('blocked','preview-config-in-production');
 if(!keys.some(k=>Object.hasOwn(vv,k))&&!Object.hasOwn(vb,binding))return result('disabled','capacity-preview-not-configured');
 if(plain(vv[keys[1]])!==CAPACITY_PREVIEW_RELEASE)return result('blocked','preview-release-not-pinned');
 if(!isCapacityPreviewOrigin(plain(vv[keys[0]])))return result('blocked','preview-origin-invalid');
 if(preview.fail_open===true)return result('blocked','configuration-fail-open');
 const target=vb[binding];
 if(!validBucket(target))return result('blocked','preview-bucket-invalid');
 for(const other of [...Object.values(pb),...Object.entries(vb).filter(([k])=>k!==binding).map(([,v])=>v)]){
  if(!validBucket(other))return result('unknown','bucket-identity-unverified');
  // Conservative: the installer also rejects equal names even in different jurisdictions.
  if(other.name===target.name)return result('blocked','preview-bucket-overlap');
 }
 return result('candidate','metadata-only');
}
// The proposed versioned route is intentionally not mounted. Never allow an
// attempted activation to pass the current deployment gate, including null or
// secret-typed configuration. This is a temporary fail-closed rollout boundary.
export function inspectCapacityProductionActivation(configs){
 const result=(status,reason)=>({status,reason});
 if(!object(configs?.production)||!object(configs?.preview))return result('unknown','environment-missing');
 const prod=map(configs.production.env_vars),preview=map(configs.preview.env_vars);
 if(!prod||!preview)return result('unknown','configuration-invalid');
 const key='RHMATH_BUSYTEXT_PRODUCTION_CANDIDATE_RELEASE';
 if(Object.hasOwn(preview,key))return result('blocked','production-candidate-flag-in-preview');
 if(Object.hasOwn(prod,key))return result('blocked','production-candidate-activation-not-implemented');
 return result('disabled','production-candidate-flag-absent');
}
// Fail closed on malformed or unsafe preview configuration before production writes.
export function verifyCapacityPreviewDeploymentGate(project){
 if(project?.name!=='rhmath'||project?.production_branch!=='main'||project?.subdomain!=='rhmath.pages.dev')throw Error('生产项目身份不符');
 const activation=inspectCapacityProductionActivation(project.deployment_configs);
 if(activation.status!=='disabled')throw Error('正式候选内核配置阻塞发布：'+activation.reason);
 const audit=inspectCapacityPreviewMetadata(project.deployment_configs);
 if(!['disabled','candidate'].includes(audit.status))throw Error('独立预览配置阻塞发布：'+audit.reason);
 return {...audit,scope:'仅配置元数据；未验证远程资源、权限或预览编译，不启用内核'};
}
// Dedicated read-only Pages metadata check, independent of database migrations.
export async function verifyCapacityCloudMetadata({account,token,previewTarget},fetcher=fetch){
 if(typeof account!=='string'||!/^[0-9a-f]{32}$/i.test(account)||typeof token!=='string'||!token.trim()||/[\r\n]/.test(token))throw Error('缺少有效的账户或令牌');
 let response;
 try{
  response=await fetcher('https://api.cloudflare.com/client/v4/accounts/'+account+'/pages/projects/rhmath',{
   method:'GET',redirect:'error',headers:{Authorization:'Bearer '+token,Accept:'application/json'},signal:AbortSignal.timeout(15000)
  });
 }catch{throw Error('Cloudflare 元数据请求失败')}
 if(!response.ok)throw Error('Cloudflare 元数据读取失败 HTTP '+response.status);
 let data;try{data=await response.json()}catch{throw Error('Cloudflare 响应无效')}
 if(data?.success!==true||!object(data.result))throw Error('Cloudflare 响应无效');
 const project=data.result;
 if(project.name!=='rhmath'||project.production_branch!=='main'||project.subdomain!=='rhmath.pages.dev')throw Error('生产项目身份不符');
 if(previewTarget!==undefined){
  // The installer uses the default S3 jurisdiction endpoint. Do not infer its target
  // from locally supplied names alone or accept a jurisdiction it cannot address.
  const config=project.deployment_configs;
  const audit=inspectCapacityPreviewMetadata(config);
  const production=config?.production?.r2_buckets?.RHMATH_BUSYTEXT_ASSETS;
  const preview=config?.preview?.r2_buckets?.RHMATH_BUSYTEXT_PREVIEW_ASSETS;
  const actualOrigin=plain(config?.preview?.env_vars?.RHMATH_BUSYTEXT_PREVIEW_ORIGIN);
  const defaultJurisdiction=b=>b?.jurisdiction==null||b.jurisdiction==='default';
  if(!object(previewTarget)||audit.status!=='candidate'||!production||!preview
   ||previewTarget.bucket!==preview.name||previewTarget.productionBucket!==production.name
   ||previewTarget.origin!==actualOrigin||!defaultJurisdiction(preview)||!defaultJurisdiction(production))
   throw Error('独立预览实际桶绑定、域名或默认管辖区不符');
  return {projectVerified:true,previewTargetVerified:true,scope:'仅只读配置核验；不授权写入、不证明资源内容'};
 }
 return {projectVerified:true,capacityPreviewMetadata:inspectCapacityPreviewMetadata(project.deployment_configs),capacityProductionActivation:inspectCapacityProductionActivation(project.deployment_configs),
  unifiedMetadata:inspectUnifiedMetadata(project.deployment_configs),
  scope:'仅Pages配置元数据；未验证远程资源字节、运行权限或部署状态'};
}
// A missing or malformed binding map is not evidence of preview isolation.
function inspectPreviewDatabaseIsolation(preview,sameDatabase){
 const bindings=preview?.d1_databases;
 if(!object(preview)||!object(bindings))return 'unknown';
 const values=Object.values(bindings);
 if(values.some(binding=>sameDatabase(binding?.id)))return 'shared';
 if(values.some(binding=>!validId(binding?.id)))return 'unknown';
 return 'isolated';
}
export async function verifyCloudConfig({account,token,database},fetcher=fetch){
 const invalid=[];
 if(typeof account!=='string'||account.length!==32||!/^[0-9a-f]{32}$/i.test(account))invalid.push('CF_ACCOUNT（账户 ID）');
 if(typeof token!=='string'||!token.trim()||/[\r\n]/.test(token))invalid.push('CF_READ_TOKEN（只读令牌）');
 if(!validId(database))invalid.push('EXPECTED_DB（目标数据库 UUID）');
 if(invalid.length)throw Error('缺少有效的配置：'+invalid.join('、'));
 async function get(path){
  let r;try{r=await fetcher('https://api.cloudflare.com/client/v4/accounts/'+account+path,{method:'GET',redirect:'error',headers:{Authorization:'Bearer '+token,Accept:'application/json'},signal:AbortSignal.timeout(15000)})}catch{throw Error('Cloudflare 元数据请求失败')}
  if(!r.ok)throw Error('Cloudflare 元数据读取失败 HTTP '+r.status);
  let data;try{data=await r.json()}catch{throw Error('Cloudflare 响应无效')}
  if(data?.success!==true||!data.result||typeof data.result!=='object')throw Error('Cloudflare 响应无效');
  return data.result;
 }
 const p=await get('/pages/projects/rhmath');
 if(p.name!=='rhmath'||p.production_branch!=='main'||p.subdomain!=='rhmath.pages.dev')throw Error('生产项目身份不符');
 const prod=p.deployment_configs?.production,expectedDatabase=database.toLowerCase();
 const sameDatabase=id=>validId(id)&&id.toLowerCase()===expectedDatabase;
 if(!sameDatabase(prod?.d1_databases?.DB?.id))throw Error('生产 DB 绑定与目标 UUID 不符');
 const d=await get('/d1/database/'+expectedDatabase);
 if(!sameDatabase(d.uuid))throw Error('D1 元数据身份不符');
 const vars=prod.env_vars||{},previewDatabaseIsolation=inspectPreviewDatabaseIsolation(p.deployment_configs?.preview,sameDatabase);
 return {ok:true,projectVerified:true,databaseVerified:true,previewSharesDatabase:previewDatabaseIsolation==='shared',previewDatabaseIsolation,adminSecretConfigured:vars.ADMIN_TOKEN?.type==='secret_text',strictAdminRateRequested:vars.RESEARCH_ADMIN_REQUIRE_LIMITER?.value==='1',r2BindingCount:Object.keys(prod.r2_buckets||{}).length,catalogMetadata:inspectCatalogMetadata(p.deployment_configs),unifiedMetadata:inspectUnifiedMetadata(p.deployment_configs),capacityPreviewMetadata:inspectCapacityPreviewMetadata(p.deployment_configs),capacityProductionActivation:inspectCapacityProductionActivation(p.deployment_configs),scope:'仅配置元数据；未验证数据库内容、备份、运行权限、WAF或实际限流'};
}

// Separate short-link database preflight. Requires explicit preview and production IDs.
// Read-only metadata: never changes bindings, switches, secrets, or applies SQL.
export async function verifyShortLinkCloudConfig({account,token,productionDatabase,previewDatabase},fetcher=fetch){
 const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
 if(!/^[0-9a-f]{32}$/i.test(account||'')||!uuid.test(productionDatabase||'')||!uuid.test(previewDatabase||'')||productionDatabase.toLowerCase()===previewDatabase.toLowerCase()||typeof token!=='string'||!token.trim()||/[\r\n]/.test(token))throw Error('缺少独立生产及预览数据库或有效只读凭据');
 const get=async path=>{
  let r;try{r=await fetcher('https://api.cloudflare.com/client/v4/accounts/'+account+path,{method:'GET',redirect:'error',headers:{Authorization:'Bearer '+token,Accept:'application/json'},signal:AbortSignal.timeout(15000)})}catch{throw Error('Cloudflare 元数据请求失败')}
  if(!r.ok)throw Error('Cloudflare 元数据读取失败 HTTP '+r.status);
  let d;try{d=await r.json()}catch{throw Error('Cloudflare 响应无效')}
  if(d?.success!==true||!d.result||typeof d.result!=='object')throw Error('Cloudflare 响应无效');
  return d.result;
 };
 const p=await get('/pages/projects/rhmath');
 if(p.name!=='rhmath'||p.production_branch!=='main'||p.subdomain!=='rhmath.pages.dev')throw Error('生产项目身份不符');
 shortLinkSwitchSnapshot(p);
 const configs=p.deployment_configs||{},expected={production:productionDatabase.toLowerCase(),preview:previewDatabase.toLowerCase()};
 const summaries={};
 for(const name of ['production','preview']){
  const conf=configs[name],bindings=map(conf?.d1_databases),vars=conf.env_vars||{};
  if(!bindings||!validId(bindings.SHORT_LINK_DB?.id)||bindings.SHORT_LINK_DB.id.toLowerCase()!==expected[name])throw Error(name+' 短链数据库绑定不符');
  for(const [key,value] of Object.entries(bindings)){
   if(!validId(value?.id))throw Error(name+' D1 绑定身份无法核验');
   if(key!=='SHORT_LINK_DB'&&Object.values(expected).includes(value.id.toLowerCase()))throw Error('短链数据库与其他业务绑定重用');
  }
  const secret=key=>vars[key]?.type==='secret_text';
  const flag=key=>vars[key]?.type==='plain_text'&&vars[key].value==='1';
  const enabled=flag('RUOSHUI_SHORT_LINKS'),members=flag('RUOSHUI_SHORT_LINK_MEMBERS'),moderation=flag('RUOSHUI_SHORT_LINK_MODERATION'),challenge=flag('RUOSHUI_SHORT_LINK_TURNSTILE'),reputation=flag('RUOSHUI_SHORT_LINK_REPUTATION');
  if(enabled&&conf.fail_open===true)throw Error(name+' 短链禁止故障放行');
  if(enabled&&(!flag('RUOSHUI_API_GATE')||!secret('SHORT_LINK_ADMIN_TOKEN')))throw Error(name+' 短链管理安全配置缺失');
  if(members&&(!enabled||!moderation||!challenge||!reputation||!flag('RUOSHUI_ACCOUNT_SESSION_API')||!bindings.ACCOUNT_DB?.id))throw Error(name+' 成员开放门禁未满足');
  if(moderation&&!secret('SHORT_LINK_MODERATOR_TOKEN'))throw Error(name+' 审核密钥缺失');
  if(challenge&&(!secret('SHORT_LINK_TURNSTILE_SECRET')||vars.SHORT_LINK_TURNSTILE_SITE_KEY?.type!=='plain_text'||!vars.SHORT_LINK_TURNSTILE_SITE_KEY.value))throw Error(name+' Turnstile 配置缺失');
  if(reputation&&!secret('SHORT_LINK_WEB_RISK_KEY'))throw Error(name+' Web Risk 密钥缺失');
  summaries[name]={enabled,members,moderation,challenge,reputation,adminSecretConfigured:secret('SHORT_LINK_ADMIN_TOKEN'),moderatorSecretConfigured:secret('SHORT_LINK_MODERATOR_TOKEN')};
 }
 for(const id of [productionDatabase,previewDatabase]){
  const metadata=await get('/d1/database/'+id);
  if(metadata.uuid?.toLowerCase()!==id.toLowerCase())throw Error('短链 D1 元数据身份不符');
 }
 return {ok:true,projectVerified:true,isolatedDatabases:true,...summaries,scope:'仅配置元数据；未执行迁移，未验证密钥有效性、真实限流、数据库内容或运行时服务'};
}

// The deployment may ship dormant routes without enabling the service.
// Inspect both environments, not only production; reject unknown switch values.
function shortLinkSwitchSnapshot(project){
 if(project?.name!=='rhmath'||project?.production_branch!=='main'||project?.subdomain!=='rhmath.pages.dev')throw Error('生产项目身份不符');
 const flags=['RUOSHUI_SHORT_LINKS','RUOSHUI_SHORT_LINK_MEMBERS','RUOSHUI_SHORT_LINK_MODERATION','RUOSHUI_SHORT_LINK_TURNSTILE','RUOSHUI_SHORT_LINK_REPUTATION'];
 const snapshot={};
 for(const name of ['production','preview']){
  const conf=project.deployment_configs?.[name];
  if(!object(conf)||!map(conf.env_vars))throw Error(name+' 配置元数据不完整');
  const vars=conf.env_vars||{};
  const enabled=flags.map(key=>{
   const v=vars[key];
   if(v===undefined)return false;
   if(v?.type!=='plain_text'||!['0','1'].includes(v.value))throw Error(name+' 短链开关无法核验');
   return v.value==='1';
  });
  if(enabled.slice(1).some(Boolean)&&!enabled[0])throw Error(name+' 短链主开关未启用');
  snapshot[name]=enabled;
 }
 return snapshot;
}
function activationFromSnapshot(snapshot){
 return {production:snapshot.production.some(Boolean),preview:snapshot.preview.some(Boolean)};
}
export function shortLinkActivation(project){return activationFromSnapshot(shortLinkSwitchSnapshot(project))}
export async function verifyShortLinkDeploymentGate(project,input,fetcher=fetch){
 const snapshot=shortLinkSwitchSnapshot(project),initial=activationFromSnapshot(snapshot);
 if(!initial.production&&!initial.preview)return {status:'disabled',...initial,scope:'仅配置元数据；未启用短链，不执行迁移'};
 // Verify a fresh project read and explicit database IDs via the existing GET-only contract.
 let checked=false;
 const result=await verifyShortLinkCloudConfig(input,async(url,opts)=>{
  const response=await fetcher(url,opts);
  if(url.endsWith('/pages/projects/rhmath')&&response.ok){
   const data=await response.json();
   const current=shortLinkSwitchSnapshot(data.result);
   if(['production','preview'].some(name=>current[name].some((value,index)=>value!==snapshot[name][index])))throw Error('短链开关在预检期间发生变化');
   checked=true;
   return {ok:true,json:async()=>data};
  }
  return response;
 });
 if(!checked)throw Error('未重新核验短链配置');
 return {status:'metadata-verified',...initial,isolatedDatabases:result.isolatedDatabases,scope:result.scope};
}
