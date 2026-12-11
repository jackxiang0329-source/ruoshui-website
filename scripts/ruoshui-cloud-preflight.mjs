// Production metadata only. No writes, SQL, resource creation or secret output.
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
 return {ok:true,projectVerified:true,databaseVerified:true,previewSharesDatabase:p.deployment_configs?.preview?.d1_databases?.DB?.id===database,adminSecretConfigured:vars.ADMIN_TOKEN?.type==='secret_text',strictAdminRateRequested:vars.RESEARCH_ADMIN_REQUIRE_LIMITER?.value==='1',r2BindingCount:Object.keys(prod.r2_buckets||{}).length,scope:'仅配置元数据；未验证数据库内容、备份、运行权限、WAF或实际限流'};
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
 const configs=p.deployment_configs||{},expected={production:productionDatabase.toLowerCase(),preview:previewDatabase.toLowerCase()};
 const summaries={};
 for(const name of ['production','preview']){
  const conf=configs[name],bindings=conf?.d1_databases||{},vars=conf?.env_vars||{};
  if(bindings.SHORT_LINK_DB?.id?.toLowerCase()!==expected[name])throw Error(name+' 短链数据库绑定不符');
  for(const other of Object.values(configs))for(const [key,value] of Object.entries(other?.d1_databases||{})){
   if(key!=='SHORT_LINK_DB'&&typeof value?.id==='string'&&Object.values(expected).includes(value.id.toLowerCase()))throw Error('短链数据库与其他业务绑定重用');
  }
  const secret=key=>vars[key]?.type==='secret_text';
  const flag=key=>vars[key]?.type==='plain_text'&&vars[key].value==='1';
  const enabled=flag('RUOSHUI_SHORT_LINKS'),members=flag('RUOSHUI_SHORT_LINK_MEMBERS'),moderation=flag('RUOSHUI_SHORT_LINK_MODERATION'),challenge=flag('RUOSHUI_SHORT_LINK_TURNSTILE'),reputation=flag('RUOSHUI_SHORT_LINK_REPUTATION');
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
