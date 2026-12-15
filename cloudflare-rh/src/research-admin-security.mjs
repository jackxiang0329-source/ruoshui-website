// No credential, IP, request body or subject identifier is stored in audit records.
const EVENTS=new Set('agent_created agent_revoked target_approved target_updated translation_created translation_updated publication_created credit_created verification_created submission_reviewed'.split(' '));
const TRIGGERS='agent_created agent_revoked target_created target_updated translation_created translation_updated publication_created credit_created verification_created submission_reviewed'.split(' ').map(x=>'rs_audit_'+x);
export async function adminRateGate(request,env={}){
 const binding=env.RESEARCH_ADMIN_LIMITER;
 if(!binding)return env.RESEARCH_ADMIN_REQUIRE_LIMITER==='1'?{status:503,message:'管理员限流尚未配置'}:null;
 const ip=request.headers.get('CF-Connecting-IP');
 if(!ip||ip.length>64||!/^[0-9a-f:.]+$/i.test(ip))return {status:503,message:'无法确认请求来源'};
 try{const r=await binding.limit({key:'research-admin:'+ip});return r?.success===true?null:r?.success===false?{status:429,message:'请求过于频繁',retryAfter:'60'}:{status:503,message:'管理员限流不可用'}}catch{return {status:503,message:'管理员限流不可用'}}
}
export async function readResearchAudit(db,query){
 const unavailable=()=>({ok:false,error:'研究审计尚未配置或结构不完整'});
 if(!db)return {status:503,body:unavailable()};
 const limit=query.get('limit')??'30',before=query.get('before')??String(Number.MAX_SAFE_INTEGER);
 if(!/^\d{1,3}$/.test(limit)||Number(limit)<1||Number(limit)>100||!/^\d{1,16}$/.test(before)||!Number.isSafeInteger(Number(before))||Number(before)<1)return {status:400,body:{ok:false,error:'审计分页参数无效'}};
 try{
  const rows=(await db.prepare("SELECT name,type FROM sqlite_master WHERE name='rs_research_audit' OR name LIKE 'rs_audit_%'").all()).results;
  const found=new Set(rows.map(x=>x.type+':'+x.name));
  if(!found.has('table:rs_research_audit')||TRIGGERS.some(t=>!found.has('trigger:'+t)))return {status:503,body:unavailable()};
  const items=(await db.prepare('SELECT id,event,at FROM rs_research_audit WHERE id<? ORDER BY id DESC LIMIT ?').bind(Number(before),Number(limit)).all()).results;
  if(!Array.isArray(items)||items.some(x=>!Number.isSafeInteger(x.id)||x.id<1||!EVENTS.has(x.event)||!Number.isSafeInteger(x.at)||x.at<0))return {status:503,body:unavailable()};
  return {status:200,body:{ok:true,items:items.map(({id,event,at})=>({id,event,at})),nextBefore:items.length===Number(limit)?items.at(-1).id:null,scope:'数据库变更类型；不证明操作者身份，不包含请求正文'}};
 }catch{return {status:503,body:unavailable()}}
}
