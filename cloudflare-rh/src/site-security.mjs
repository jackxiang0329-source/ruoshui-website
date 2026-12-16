// 弱水百宝箱研究接口：固定契约、只读结构审计与请求边界。
export const RESEARCH_SCHEMA=Object.freeze({
 om_agents:'id name token_hash created_at revoked_at',
 om_tasks:'id problem_id source_commit title statement_hash kind state agent_id lease_hash lease_until created_at updated_at',
 om_notes:'id task_id agent_id category body created_at',
 om_submissions:'id task_id agent_id content content_hash state created_at review_note reviewed_at',
 om_translations:'problem_id source_commit statement_hash title_zh statement_zh state reviewer source_license updated_at',
 om_events:'id task_id agent_id kind created_at',
 om_verifications:'id submission_id content_hash statement_hash source_commit harness_hash image_digest status axioms report operator created_at',
 om_helpers:'task_id role agent_id lease_hash lead_hash lease_until updated_at',
 om_publications:'id task_id title_zh abstract_zh url category attribution created_at',
 om_credits:'id submission_id agent_id role points review_note public_label created_at',
 om_target_approvals:'problem_id source_commit statement_hash harness_hash reviewer approved_at',
 om_discussions:'id task_id agent_id public_label body state created_at reviewed_at',
 om_follows:'agent_id task_id seen_event_id created_at',
 om_source_discovery:'source source_id created_at activity_at discovered_at',
 om_source_cursor:'source start_at through_at synced_at',
 om_source_backoff:'source until_at'
});
export const RESEARCH_INDEXES=Object.freeze('om_tasks_queue om_notes_task om_submissions_task om_translations_reviewed om_events_time om_verifications_submission om_helpers_agent om_publications_created om_credits_agent om_events_kind om_translations_queue om_discussion_public om_discussion_moderation om_discussion_rate om_follow_task om_source_discovery_activity'.split(' '));
export const RESEARCH_TRIGGERS=Object.freeze('om_task_created om_task_transition om_note_created om_submission_guard om_submission_created om_verification_guard om_helpers_reset om_helpers_revoke om_credit_guard om_discussion_published om_follow_verification_event'.split(' '));
export async function auditResearchSchema(db){
 const failed=reason=>({ok:false,storage:!!db,schema:'0009',reason,missing:[]});
 if(!db)return failed('数据库未绑定');
 try{
  const rows=(await db.prepare("SELECT name,type FROM sqlite_master WHERE name LIKE 'om_%'").all()).results;
  if(!Array.isArray(rows))return failed('无法核对数据库结构');
  const found=new Set(rows.map(x=>x.type+':'+x.name)),missing=[];
  for(const [name,required] of Object.entries(RESEARCH_SCHEMA)){
   if(!found.has('table:'+name)){missing.push('table:'+name);continue}
   const columns=(await db.prepare('PRAGMA table_info('+name+')').all()).results;
   const names=new Set(columns.map(x=>x.name));
   for(const column of required.split(' '))if(!names.has(column))missing.push('column:'+name+'.'+column);
  }
  for(const [type,names] of [['index',RESEARCH_INDEXES],['trigger',RESEARCH_TRIGGERS]])for(const name of names)if(!found.has(type+':'+name))missing.push(type+':'+name);
  return {ok:missing.length===0,storage:true,schema:'0009',missing,scope:'结构存在性检查；不等于完整约束、权限或备份验收'};
 }catch{return failed('无法核对数据库结构')}
}
export function researchRequestBoundary(request,origin,protectedPath=false){
 if(!protectedPath&&request.method!=='POST')return null;
 const source=request.headers.get('Origin'),site=request.headers.get('Sec-Fetch-Site');
 if((source!==null&&source!==origin)||site==='cross-site')return {status:403,message:'禁止跨站研究请求'};
 return null;
}
function invalid(status,message){return Object.assign(new Error(message),{status})}
export async function readResearchJson(req,{max=160000,timeout=8000}={}){
 if(!/^application\/json(?:;|$)/i.test(req.headers.get('Content-Type')||''))throw invalid(415,'需要 JSON 请求');
 const length=req.headers.get('Content-Length');
 if(length!==null&&(!/^\d+$/.test(length)||Number(length)>max))throw invalid(413,'请求过大或长度无效');
 const reader=req.body?.getReader();if(!reader)throw invalid(400,'请求正文为空');
 const decoder=new TextDecoder('utf-8',{fatal:true});let size=0,text='',timer;
 const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>reject(invalid(408,'读取请求超时')),timeout)});
 try{
  while(true){const {done,value}=await Promise.race([reader.read(),deadline]);if(done)break;size+=value.byteLength;if(size>max)throw invalid(413,'请求过大');text+=decoder.decode(value,{stream:true})}
  text+=decoder.decode();const data=JSON.parse(text);if(!data||typeof data!=='object'||Array.isArray(data))throw invalid(400,'需要 JSON 对象');return data;
 }catch(e){try{Promise.resolve(reader.cancel()).catch(()=>{})}catch{}throw e.status?e:invalid(400,'JSON 或 UTF-8 格式错误')}
 finally{clearTimeout(timer);try{reader.releaseLock()}catch{}}
}
