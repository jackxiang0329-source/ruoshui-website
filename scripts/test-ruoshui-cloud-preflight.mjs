import {RELEASE,CAPACITY_PREVIEW_RELEASE,CAPACITY_PRODUCTION_RELEASE} from '../cloudflare-rh/latex-workbench/quick/unified-runtime-pins.mjs';
import assert from 'node:assert/strict';
import {verifyCloudConfig,inspectUnifiedMetadata,inspectCapacityPreviewMetadata,inspectCapacityProductionActivation,verifyCapacityPreviewDeploymentGate,verifyCapacityCloudMetadata,verifyShortLinkCloudConfig,verifyShortLinkDeploymentGate,shortLinkActivation} from './ruoshui-cloud-preflight.mjs';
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
// Report only fixed configuration names, never supplied values; reject before any network request.
let invalidRequests=0;
for(const [bad,fields] of [
 [{...input,account:''},['CF_ACCOUNT']],
 [{...input,token:''},['CF_READ_TOKEN']],
 [{...input,database:''},['EXPECTED_DB']],
 [{},['CF_ACCOUNT','CF_READ_TOKEN','EXPECTED_DB']],
 [{...input,account:account+'\n'},['CF_ACCOUNT']],
 [{...input,database:database+'\n'},['EXPECTED_DB']],
 [{...input,token:token+'\n'},['CF_READ_TOKEN']],
 [{...input,account:42},['CF_ACCOUNT']],
 [{...input,database:42},['EXPECTED_DB']]
]){
 await assert.rejects(()=>verifyCloudConfig(bad,()=>{invalidRequests++;throw Error('unexpected request')}),error=>{
  assert.ok(fields.every(field=>error.message.includes(field)));
  assert.ok(![account,token,database].some(value=>error.message.includes(value)));
  return true;
 });n++;
}
eq(invalidRequests,0);
for(const field of ['name','production_branch','subdomain'])await rejects(()=>verifyCloudConfig(input,mock({...project,[field]:'other'})),/项目身份/);
await rejects(()=>verifyCloudConfig(input,mock({...project,deployment_configs:{production:{}}})),/DB 绑定/);
await rejects(()=>verifyCloudConfig(input,mock(project,{uuid:'other'})),/D1 元数据身份/);
await rejects(()=>verifyCloudConfig(input,async()=>({ok:false,status:403})),/HTTP 403/);
await rejects(()=>verifyCloudConfig(input,async()=>{throw Error(token)}),/^Error: Cloudflare 元数据请求失败$/);
await rejects(()=>verifyCloudConfig(input,async()=>({ok:true,json:async()=>{throw Error(token)}})),/响应无效/);
await rejects(()=>verifyCloudConfig(input,async()=>({ok:true,json:async()=>({success:false,result:project})})),/响应无效/);
const separate=await verifyCloudConfig(input,mock({...project,deployment_configs:{production:{d1_databases:{DB:{id:database}}}}}));
eq(separate.previewSharesDatabase,false);eq(separate.adminSecretConfigured,false);eq(separate.strictAdminRateRequested,false);eq(separate.r2BindingCount,0);
// UUID identity is case-insensitive, but every returned identifier must still be valid.
const upperDb=database.toUpperCase(),otherDb='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const withDb=(productionId,previewId)=>({...project,deployment_configs:{
 production:{...project.deployment_configs.production,d1_databases:{DB:{id:productionId}}},
 preview:{d1_databases:{DB:{id:previewId}}}
}});
for(const [configured,productionId,previewId,metadataId,shared] of [
 [database,database,upperDb,database,true],
 [upperDb,database,database,upperDb,true],
 [database,upperDb,database,upperDb,true],
 [database,database,otherDb,database,false],
 [database,database,undefined,database,false],
 [database,database,database+'\n',database,false],
 [database,database,42,database,false]
]){
 const start=calls.length;
 const report=await verifyCloudConfig({...input,database:configured},mock(withDb(productionId,previewId),{uuid:metadataId}));
 eq(report.previewSharesDatabase,shared);
 eq(calls.slice(start).map(c=>[c.url,c.opts.method,c.opts.redirect]),[
  ['https://api.cloudflare.com/client/v4/accounts/'+account+'/pages/projects/rhmath','GET','error'],
  ['https://api.cloudflare.com/client/v4/accounts/'+account+'/d1/database/'+database,'GET','error']
 ]);
 eq(JSON.stringify(report).includes(database)||JSON.stringify(report).includes(upperDb),false);
}
for(const id of [otherDb,42,database+'\n']){
 const start=calls.length;
 await rejects(()=>verifyCloudConfig(input,mock(withDb(id,database))),/生产 DB 绑定/);
 eq(calls.length-start,1);
 await rejects(()=>verifyCloudConfig(input,mock(project,{uuid:id})),/D1 元数据身份/);
 eq(calls.length-start,3);
}
// Require explicit preview metadata; aliases cannot hide a shared production D1.
for(const [preview,expected] of [
 [undefined,'unknown'],[null,'unknown'],[{},'unknown'],
 [{d1_databases:null},'unknown'],[{d1_databases:[]},'unknown'],
 [{d1_databases:{}},'isolated'],[{d1_databases:{OTHER:{id:otherDb}}},'isolated'],
 [{d1_databases:{ALIAS:{id:upperDb}}},'shared'],
 [{d1_databases:{DB:{id:otherDb},ALIAS:{id:database}}},'shared'],
 [{d1_databases:{BROKEN:{id:42}}},'unknown'],
 [{d1_databases:{BROKEN:null,ALIAS:{id:database}}},'shared']
]){
 const report=await verifyCloudConfig(input,mock({...project,deployment_configs:{
  production:project.deployment_configs.production,preview
 }}));
 eq(report.previewDatabaseIsolation,expected);
 eq(report.previewSharesDatabase,expected==='shared');
 eq(JSON.stringify(report).includes(database)||JSON.stringify(report).includes(upperDb),false);
}
const status=(status,reason)=>({status,reason});
const pinned={type:'plain_text',value:RELEASE};
const prod={env_vars:{RHMATH_BUSYTEXT_RELEASE:pinned},r2_buckets:{RHMATH_BUSYTEXT_ASSETS:{name:'runtime-prod'},MEDIA:{name:'media-prod'}}};
const preview={r2_buckets:{MEDIA:{name:'media-preview'}}};
const inspect=(p=prod,v=preview)=>inspectUnifiedMetadata({production:p,preview:v}).production;
eq(inspect(),status('candidate','metadata-only'));
eq(inspectUnifiedMetadata({production:prod,preview}),{production:status('candidate','metadata-only'),preview:status('disabled','unified-not-configured')});
eq(inspectUnifiedMetadata(),{production:status('unknown','environment-missing'),preview:status('unknown','environment-missing')});
eq(inspect({}),status('disabled','unified-not-configured'));
for(const value of [null,{type:'secret_text',value:RELEASE},{type:'plain_text',value:'old-release'},{type:'plain_text',value:RELEASE+'\n'}])eq(inspect({...prod,env_vars:{RHMATH_BUSYTEXT_RELEASE:value}}),status('blocked','release-not-pinned'));
for(const value of [null,{name:'x'},{name:'UPPER'},{name:'bad-'},{name:'a'.repeat(64)},{name:'runtime-prod',jurisdiction:'invalid'},{name:'runtime-prod\n'}])eq(inspect({...prod,r2_buckets:{RHMATH_BUSYTEXT_ASSETS:value}}),status('blocked','runtime-bucket-invalid'));
eq(inspect({...prod,fail_open:true}),status('blocked','configuration-fail-open'));
eq(inspect({...prod,env_vars:[]}),status('unknown','configuration-invalid'));
eq(inspect({...prod,r2_buckets:[]}),status('unknown','configuration-invalid'));
eq(inspect(prod,null),status('unknown','other-environment-missing'));
eq(inspect(prod,{r2_buckets:[]}),status('unknown','configuration-invalid'));
eq(inspect({...prod,r2_buckets:{...prod.r2_buckets,MEDIA:{name:'runtime-prod',jurisdiction:'default'}}}),status('blocked','runtime-bucket-overlap'));
for(const name of ['MEDIA','RHMATH_BUSYTEXT_ASSETS','PRIVATE'])eq(inspect(prod,{r2_buckets:{[name]:{name:'runtime-prod'}}}),status('blocked','runtime-bucket-overlap'));
eq(inspect(prod,{r2_buckets:{MEDIA:{name:'runtime-prod',jurisdiction:'eu'}}}),status('candidate','metadata-only'));
eq(inspect(prod,{r2_buckets:{MEDIA:{name:'invalid!'}}}),status('unknown','bucket-identity-unverified'));
eq(inspect({...prod,r2_buckets:{...prod.r2_buckets,UNKNOWN:{}}}),status('unknown','bucket-identity-unverified'));
const both={production:prod,preview:{...prod,r2_buckets:{RHMATH_BUSYTEXT_ASSETS:{name:'runtime-prod'}}}};
eq(inspectUnifiedMetadata(both),{production:status('blocked','runtime-bucket-overlap'),preview:status('blocked','runtime-bucket-overlap')});
const configured=await verifyCloudConfig(input,mock({...project,deployment_configs:{production:{...prod,d1_databases:{DB:{id:database}}},preview}}));
eq(configured.unifiedMetadata,inspectUnifiedMetadata({production:prod,preview}));
eq(configured.ok,true);
eq(/runtime-prod|media-prod|media-preview|fixture-token/.test(JSON.stringify(configured)),false);
eq(result.unifiedMetadata,{production:status('disabled','unified-not-configured'),preview:status('disabled','unified-not-configured')});
const candidatePreview={env_vars:{
 RHMATH_BUSYTEXT_PREVIEW_ORIGIN:{type:'plain_text',value:'https://abc123.rhmath.pages.dev'},
 RHMATH_BUSYTEXT_PREVIEW_RELEASE:{type:'plain_text',value:CAPACITY_PREVIEW_RELEASE}
},r2_buckets:{RHMATH_BUSYTEXT_PREVIEW_ASSETS:{name:'capacity-preview'},MEDIA:{name:'media-preview'}}};
const capacity=(p=prod,v=candidatePreview)=>inspectCapacityPreviewMetadata({production:p,preview:v});
eq(capacity(),status('candidate','metadata-only'));
eq(capacity(prod,{}),status('disabled','capacity-preview-not-configured'));
eq(capacity(prod,null),status('unknown','environment-missing'));
eq(capacity({...prod,r2_buckets:[]}),status('unknown','configuration-invalid'));
for(const key of Object.keys(candidatePreview.env_vars))eq(capacity({...prod,env_vars:{...prod.env_vars,[key]:null}}),status('blocked','preview-config-in-production'));
eq(capacity({...prod,r2_buckets:{...prod.r2_buckets,RHMATH_BUSYTEXT_PREVIEW_ASSETS:{name:'other'}}}),status('blocked','preview-config-in-production'));
for(const origin of ['https://rhmath.pages.dev','https://abc123.rhmath.pages.dev.evil.example','http://abc123.rhmath.pages.dev'])eq(capacity(prod,{...candidatePreview,env_vars:{...candidatePreview.env_vars,RHMATH_BUSYTEXT_PREVIEW_ORIGIN:{type:'plain_text',value:origin}}}),status('blocked','preview-origin-invalid'));
eq(capacity(prod,{...candidatePreview,env_vars:{...candidatePreview.env_vars,RHMATH_BUSYTEXT_PREVIEW_RELEASE:pinned}}),status('blocked','preview-release-not-pinned'));
eq(capacity(prod,{...candidatePreview,fail_open:true}),status('blocked','configuration-fail-open'));
eq(capacity(prod,{...candidatePreview,r2_buckets:{}}),status('blocked','preview-bucket-invalid'));
eq(capacity({...prod,r2_buckets:{MEDIA:{name:'capacity-preview',jurisdiction:'eu'}}}),status('blocked','preview-bucket-overlap'));
eq(capacity(prod,{...candidatePreview,r2_buckets:{...candidatePreview.r2_buckets,OTHER:{name:'capacity-preview'}}}),status('blocked','preview-bucket-overlap'));
eq(capacity({...prod,r2_buckets:{UNKNOWN:{}}}),status('unknown','bucket-identity-unverified'));
const candidateAudit=await verifyCloudConfig(input,mock({...project,deployment_configs:{production:{...prod,d1_databases:{DB:{id:database}}},preview:candidatePreview}}));
eq(candidateAudit.capacityPreviewMetadata,status('candidate','metadata-only'));
eq(/capacity-preview|abc123|fixture-token/.test(JSON.stringify(candidateAudit)),false);
const gateProject=(production=prod,preview=candidatePreview)=>({...project,deployment_configs:{production,preview}});
eq(verifyCapacityPreviewDeploymentGate(gateProject()).status,'candidate');
eq(verifyCapacityPreviewDeploymentGate(gateProject(prod,{})).status,'disabled');
for(const p of [
 {...gateProject(),name:'other'}, {...gateProject(),subdomain:'other.pages.dev'}, {...gateProject(),production_branch:'preview'},
 gateProject(prod,null),gateProject({...prod,r2_buckets:[]}),
 gateProject({...prod,r2_buckets:{...prod.r2_buckets,RHMATH_BUSYTEXT_PREVIEW_ASSETS:{name:'other'}}}),
 gateProject({...prod,r2_buckets:{MEDIA:{name:'capacity-preview'}}}),
 gateProject(prod,{...candidatePreview,fail_open:true}),
 gateProject(prod,{...candidatePreview,env_vars:{}}),
 gateProject({...prod,r2_buckets:{UNKNOWN:{}}})
]){assert.throws(()=>verifyCapacityPreviewDeploymentGate(p));n++}
eq(/capacity-preview|abc123|runtime-prod/.test(JSON.stringify(verifyCapacityPreviewDeploymentGate(gateProject()))),false);
const activationKey='RHMATH_BUSYTEXT_PRODUCTION_CANDIDATE_RELEASE';
const inactive=status('disabled','production-candidate-flag-absent');
eq(inspectCapacityProductionActivation(gateProject().deployment_configs),inactive);
eq(result.capacityProductionActivation,inactive);
for(const env of ['production','preview']){
 for(const value of [null,{type:'plain_text',value:CAPACITY_PRODUCTION_RELEASE},{type:'plain_text',value:'0'},{type:'secret_text',value:'never-output'}]){
  const p=gateProject(),conf=p.deployment_configs[env];
  p.deployment_configs[env]={...conf,env_vars:{...conf.env_vars,[activationKey]:value}};
  const expected=status('blocked',env==='preview'?'production-candidate-flag-in-preview':'production-candidate-activation-not-implemented');
  eq(inspectCapacityProductionActivation(p.deployment_configs),expected);
  assert.throws(()=>verifyCapacityPreviewDeploymentGate(p),/正式候选内核配置阻塞发布/);n++;
  const audit=await verifyCapacityCloudMetadata({account,token},mock(p));
  eq(audit.capacityProductionActivation,expected);
  eq(/never-output|fixture-token/.test(JSON.stringify(audit)),false);
 }
}
for(const cfg of [{production:prod},{production:prod,preview:{env_vars:[]}}]){
 eq(inspectCapacityProductionActivation(cfg).status,'unknown');
 assert.throws(()=>verifyCapacityPreviewDeploymentGate({...project,deployment_configs:cfg}),/正式候选内核配置阻塞发布/);n++;
}
console.log('PASS: dormant production candidate switch fails closed in both environments, eight flag fixtures and two malformed configurations; read-only mock API');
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

const disabledProject=edit(p=>{p.deployment_configs.preview.env_vars={};delete p.deployment_configs.preview.d1_databases.SHORT_LINK_DB;delete p.deployment_configs.production.d1_databases.SHORT_LINK_DB});
const untouched=await verifyShortLinkDeploymentGate(disabledProject,{},()=>{throw Error('must not call')});
eq(untouched.status,'disabled');eq(untouched.production,false);eq(untouched.preview,false);
const activated=await verifyShortLinkDeploymentGate(shortProject,shortInput,shortMock());
eq(activated.status,'metadata-verified');eq(activated.preview,true);eq(activated.isolatedDatabases,true);
await rejects(()=>verifyShortLinkDeploymentGate(shortProject,{},shortMock()),/独立生产及预览/);
await rejects(()=>verifyShortLinkDeploymentGate(shortProject,shortInput,shortMock(disabledProject)),/元数据请求失败/);
await rejects(()=>verifyShortLinkDeploymentGate(shortProject,shortInput,shortMock(edit(p=>p.deployment_configs.preview.fail_open=true))),/故障放行/);
for(const v of [{type:'secret_text',value:'1'},{type:'plain_text',value:'true'},null]){
 assert.throws(()=>shortLinkActivation(edit(p=>p.deployment_configs.preview.env_vars.RUOSHUI_SHORT_LINKS=v)),/开关无法核验/);
}
assert.throws(()=>shortLinkActivation(edit(p=>delete p.deployment_configs.preview)),/元数据不完整/);
assert.throws(()=>shortLinkActivation(edit(p=>delete p.deployment_configs.preview.env_vars.RUOSHUI_SHORT_LINKS)),/主开关未启用/);
console.log('短链发布前开关与独立数据库门禁模拟通过；未访问远程配置');

 // A switch change must fail even when the aggregate active state is unchanged.
 const noMembers=edit(p=>p.deployment_configs.preview.env_vars.RUOSHUI_SHORT_LINK_MEMBERS={type:'plain_text',value:'0'});
 eq(shortLinkActivation(noMembers),shortLinkActivation(shortProject));
 await rejects(()=>verifyShortLinkDeploymentGate(shortProject,shortInput,shortMock(noMembers)),/元数据请求失败/);
 const mainOnly=edit(p=>{const v=p.deployment_configs.preview.env_vars;for(const k of ['RUOSHUI_SHORT_LINK_MEMBERS','RUOSHUI_SHORT_LINK_MODERATION','RUOSHUI_SHORT_LINK_TURNSTILE','RUOSHUI_SHORT_LINK_REPUTATION'])v[k]={type:'plain_text',value:'0'};});
 eq((await verifyShortLinkDeploymentGate(mainOnly,shortInput,shortMock(mainOnly))).status,'metadata-verified');
 for(const key of ['RUOSHUI_SHORT_LINK_MODERATION','RUOSHUI_SHORT_LINK_TURNSTILE','RUOSHUI_SHORT_LINK_REPUTATION']){
  const changed=structuredClone(mainOnly);changed.deployment_configs.preview.env_vars[key]=flag;
  eq(shortLinkActivation(changed),shortLinkActivation(mainOnly));
  await rejects(()=>verifyShortLinkDeploymentGate(mainOnly,shortInput,shortMock(changed)),/元数据请求失败/);
 }
 for(const invalid of [null,{}, {id:'invalid'}, {id:42}]){
  await rejects(()=>verifyShortLinkCloudConfig(shortInput,shortMock(edit(p=>p.deployment_configs.production.d1_databases.EXTRA=invalid))),/绑定身份无法核验/);
 }
 await rejects(()=>verifyShortLinkCloudConfig(shortInput,shortMock(edit(p=>p.deployment_configs.preview.env_vars.RUOSHUI_SHORT_LINK_MEMBERS={type:'secret_text',value:'1'}))),/开关无法核验/);
 await rejects(()=>verifyShortLinkCloudConfig(shortInput,shortMock(edit(p=>p.deployment_configs.preview.d1_databases.SHORT_LINK_DB.id=42))),/绑定不符/);
 // Missing and explicit zero both represent a disabled switch.
 const zero=edit(p=>p.deployment_configs.production.env_vars.RUOSHUI_SHORT_LINKS={type:'plain_text',value:'0'});
 eq((await verifyShortLinkDeploymentGate(shortProject,shortInput,shortMock(zero))).status,'metadata-verified');
 console.log('短链逐项快照漂移与 D1 绑定身份回归通过：'+n+' 项累计计数');

const auditCalls=[];
const auditFetch=async(url,opts)=>{
 auditCalls.push({url,opts});
 return {ok:true,json:async()=>({success:true,result:gateProject()})};
};
const actualAudit=await verifyCapacityCloudMetadata({account,token},auditFetch);
eq(actualAudit.projectVerified,true);
eq(actualAudit.capacityPreviewMetadata,status('candidate','metadata-only'));
eq(auditCalls.length,1);
eq(auditCalls[0].url,'https://api.cloudflare.com/client/v4/accounts/'+account+'/pages/projects/rhmath');
eq(auditCalls[0].opts.method,'GET');eq(auditCalls[0].opts.redirect,'error');
eq(auditCalls[0].opts.headers.Authorization,'Bearer '+token);
eq(/capacity-preview|abc123|runtime-prod|fixture-token/.test(JSON.stringify(actualAudit)),false);
for(const bad of [{account:'x',token},{account,token:''},{account,token:'a\nb'}])await rejects(()=>verifyCapacityCloudMetadata(bad,()=>{throw Error('must not call')}),/缺少有效/);
await rejects(()=>verifyCapacityCloudMetadata({account,token},async()=>({ok:false,status:403})),/HTTP 403/);
await rejects(()=>verifyCapacityCloudMetadata({account,token},async()=>{throw Error(token)}),/^Error: Cloudflare 元数据请求失败$/);
await rejects(()=>verifyCapacityCloudMetadata({account,token},async()=>({ok:true,json:async()=>({success:false})})),/响应无效/);
await rejects(()=>verifyCapacityCloudMetadata({account,token},async()=>({ok:true,json:async()=>({success:true,result:{...gateProject(),name:'other'}})})),/项目身份/);
console.log('独立预览云端只读审计模拟断言通过');

const target={bucket:'capacity-preview',productionBucket:'runtime-prod',origin:'https://abc123.rhmath.pages.dev'};
const targetFetch=p=>async(url,opts)=>{
 eq(opts.method,'GET');eq(opts.redirect,'error');
 return {ok:true,json:async()=>({success:true,result:p})};
};
const verifiedTarget=await verifyCapacityCloudMetadata({account,token,previewTarget:target},targetFetch(gateProject()));
eq(verifiedTarget.previewTargetVerified,true);
eq(/capacity-preview|runtime-prod|abc123|fixture-token/.test(JSON.stringify(verifiedTarget)),false);
for(const bad of [null,{}, {...target,bucket:'wrong'}, {...target,productionBucket:'wrong'}, {...target,origin:'https://other.rhmath.pages.dev'}])
 await rejects(()=>verifyCapacityCloudMetadata({account,token,previewTarget:bad},targetFetch(gateProject())),/实际桶绑定/);
for(const project of [gateProject(prod,{}),gateProject(prod,{...candidatePreview,r2_buckets:{...candidatePreview.r2_buckets,RHMATH_BUSYTEXT_PREVIEW_ASSETS:{name:'capacity-preview',jurisdiction:'eu'}}}),gateProject({...prod,r2_buckets:{...prod.r2_buckets,RHMATH_BUSYTEXT_ASSETS:{name:'runtime-prod',jurisdiction:'eu'}}}),gateProject({...prod,r2_buckets:{MEDIA:{name:'capacity-preview'}}})])
 await rejects(()=>verifyCapacityCloudMetadata({account,token,previewTarget:target},targetFetch(project)),/实际桶绑定/);
console.log('实际Pages目标绑定只读模拟回归通过；不返回桶名或凭据');
