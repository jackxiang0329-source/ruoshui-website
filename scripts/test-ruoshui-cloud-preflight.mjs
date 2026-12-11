import assert from 'node:assert/strict';
import {verifyCloudConfig,verifyShortLinkCloudConfig} from './ruoshui-cloud-preflight.mjs';
let n=0;const eq=(a,b)=>{assert.deepEqual(a,b);n++};const rejects=async(f,r)=>{await assert.rejects(f,r);n++};
const account='a'.repeat(32),database='12345678-1234-1234-1234-123456789abc',token='fixture-token';
const input={account,database,token};
const project={name:'rhmath',production_branch:'main',subdomain:'rhmath.pages.dev',deployment_configs:{production:{d1_databases:{DB:{id:database}},env_vars:{ADMIN_TOKEN:{type:'secret_text',value:'never-output'},RESEARCH_ADMIN_REQUIRE_LIMITER:{type:'plain_text',value:'1'}},r2_buckets:{MEDIA:{name:'private-bucket'}}},preview:{d1_databases:{DB:{id:database}}}}};
const calls=[];
const mock=(p=project,d={uuid:database})=>async(url,opts)=>{calls.push({url,opts});return {ok:true,json:async()=>({success:true,result:url.endsWith('/pages/projects/rhmath')?p:d})}};
const result=await verifyCloudConfig(input,mock());
eq(result.ok,true);eq(result.databaseVerified,true);eq(result.previewSharesDatabase,true);eq(result.adminSecretConfigured,true);eq(result.strictAdminRateRequested,true);eq(result.r2BindingCount,1);
eq(calls.map(x=>x.url),['https://api.cloudflare.com/client/v4/accounts/'+account+'/pages/projects/rhmath','https://api.cloudflare.com/client/v4/accounts/'+account+'/d1/database/'+database]);
eq(calls.every(x=>x.opts.method==='GET'&&x.opts.redirect==='error'&&x.opts.headers.Authorization==='Bearer '+token),true);
eq(/never-output|private-bucket|fixture-token|12345678/.test(JSON.stringify(result)),false);
for(const [key,value] of [['account','x'],['database','other'],['token',''],['token','a\nb']])await rejects(()=>verifyCloudConfig({...input,[key]:value},()=>{throw Error('must not call')}),/缺少有效/);
for(const field of ['name','production_branch','subdomain'])await rejects(()=>verifyCloudConfig(input,mock({...project,[field]:'other'})),/项目身份/);
await rejects(()=>verifyCloudConfig(input,mock({...project,deployment_configs:{production:{}}})),/DB 绑定/);
await rejects(()=>verifyCloudConfig(input,mock(project,{uuid:'other'})),/D1 元数据身份/);
await rejects(()=>verifyCloudConfig(input,async()=>({ok:false,status:403})),/HTTP 403/);
await rejects(()=>verifyCloudConfig(input,async()=>{throw Error(token)}),/^Error: Cloudflare 元数据请求失败$/);
await rejects(()=>verifyCloudConfig(input,async()=>({ok:true,json:async()=>{throw Error(token)}})),/响应无效/);
await rejects(()=>verifyCloudConfig(input,async()=>({ok:true,json:async()=>({success:false,result:project})})),/响应无效/);
const separate=await verifyCloudConfig(input,mock({...project,deployment_configs:{production:{d1_databases:{DB:{id:database}}}}}));
eq(separate.previewSharesDatabase,false);eq(separate.adminSecretConfigured,false);eq(separate.strictAdminRateRequested,false);eq(separate.r2BindingCount,0);
console.log('生产云端配置只读预检：'+n+' 项模拟 API 断言通过（未访问生产）');

const prodShort='22345678-1234-1234-1234-123456789abc',prevShort='32345678-1234-1234-1234-123456789abc';
const shortInput={account,token,productionDatabase:prodShort,previewDatabase:prevShort};
const flag={type:'plain_text',value:'1'},secret={type:'secret_text',value:'never-output'};
const shortProject={...project,deployment_configs:{
 production:{d1_databases:{DB:{id:database},SHORT_LINK_DB:{id:prodShort}},env_vars:{}},
 preview:{d1_databases:{ACCOUNT_DB:{id:database},SHORT_LINK_DB:{id:prevShort}},env_vars:{
 RUOSHUI_SHORT_LINKS:flag,RUOSHUI_API_GATE:flag,RUOSHUI_SHORT_LINK_MEMBERS:flag,RUOSHUI_ACCOUNT_SESSION_API:flag,RUOSHUI_SHORT_LINK_MODERATION:flag,RUOSHUI_SHORT_LINK_TURNSTILE:flag,RUOSHUI_SHORT_LINK_REPUTATION:flag,SHORT_LINK_ADMIN_TOKEN:secret,SHORT_LINK_MODERATOR_TOKEN:secret,SHORT_LINK_TURNSTILE_SECRET:secret,SHORT_LINK_TURNSTILE_SITE_KEY:{type:'plain_text',value:'test-site-key'},SHORT_LINK_WEB_RISK_KEY:secret
 }}
}};
const shortCalls=[];
const shortMock=(p=shortProject,badMetadata=false)=>async(url,opts)=>{shortCalls.push({url,opts});return {ok:true,json:async()=>({success:true,result:url.endsWith('/pages/projects/rhmath')?p:{uuid:badMetadata?database:url.split('/').at(-1)}})}};
const shortResult=await verifyShortLinkCloudConfig(shortInput,shortMock());
eq(shortResult.isolatedDatabases,true);eq(shortResult.production.enabled,false);eq(shortResult.preview.members,true);
eq(shortCalls.length,3);eq(shortCalls.every(x=>x.opts.method==='GET'&&x.opts.redirect==='error'),true);
eq(/never-output|fixture-token|12345678|test-site-key/.test(JSON.stringify(shortResult)),false);
await rejects(()=>verifyShortLinkCloudConfig({...shortInput,previewDatabase:prodShort},()=>{throw Error('must not call')}),/独立生产及预览/);
const edit=fn=>{const p=structuredClone(shortProject);fn(p);return p};
await rejects(()=>verifyShortLinkCloudConfig(shortInput,shortMock(edit(p=>p.deployment_configs.preview.d1_databases.SHORT_LINK_DB.id=prodShort))),/绑定不符/);
await rejects(()=>verifyShortLinkCloudConfig(shortInput,shortMock(edit(p=>p.deployment_configs.production.d1_databases.ACCOUNT_DB={id:prevShort}))),/其他业务绑定重用/);
await rejects(()=>verifyShortLinkCloudConfig(shortInput,shortMock(edit(p=>delete p.deployment_configs.preview.env_vars.SHORT_LINK_ADMIN_TOKEN))),/管理安全配置缺失/);
await rejects(()=>verifyShortLinkCloudConfig(shortInput,shortMock(edit(p=>delete p.deployment_configs.preview.env_vars.RUOSHUI_SHORT_LINK_TURNSTILE))),/成员开放门禁/);
await rejects(()=>verifyShortLinkCloudConfig(shortInput,shortMock(edit(p=>delete p.deployment_configs.preview.env_vars.SHORT_LINK_TURNSTILE_SECRET))),/Turnstile 配置缺失/);
await rejects(()=>verifyShortLinkCloudConfig(shortInput,shortMock(edit(p=>delete p.deployment_configs.preview.env_vars.SHORT_LINK_WEB_RISK_KEY))),/Web Risk 密钥缺失/);
await rejects(()=>verifyShortLinkCloudConfig(shortInput,shortMock(shortProject,true)),/D1 元数据身份不符/);
console.log('短链 Cloudflare 只读预检：生产预览隔离、成员开放门禁、密钥不输出及数据库身份模拟断言通过');
