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
