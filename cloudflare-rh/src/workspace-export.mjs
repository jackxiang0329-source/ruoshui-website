// Trusted-server primitives. Export a consistent owner-scoped snapshot; never transmit it.
const ACTIVE="SELECT a.id FROM rs_sessions s JOIN rs_accounts a ON a.id=s.account_id WHERE s.token_hash=? AND s.revoked_at IS NULL AND s.created_at<=? AND s.expires_at>? AND a.status='active' AND a.auth_epoch=s.auth_epoch";
function fail(status,message){return Object.assign(new Error(message),{status})}
async function credentials(db,authorization,now){
 if(!db||typeof db.prepare!=='function')throw fail(503,'Workspace unavailable');
 if(!Number.isSafeInteger(now)||now<0)throw fail(400,'Invalid clock');
 if(typeof authorization!=='string'||!/^Bearer rs1_[0-9a-f]{64}$/.test(authorization))throw fail(401,'Unauthorized');
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(authorization.slice(7)))),v=>v.toString(16).padStart(2,'0')).join('');return [hash,now,now];
}
export async function getSyncConsent(db,authorization,now=Date.now()){
 const c=await credentials(db,authorization,now);
 const row=await db.prepare('SELECT coalesce(c.enabled,0) AS enabled,c.updated_at FROM ('+ACTIVE+') a LEFT JOIN rs_sync_consent c ON c.account_id=a.id').bind(...c).first();
 if(!row)throw fail(401,'Unauthorized');return {enabled:row.enabled===1,updatedAt:row.updated_at??null};
}
export async function setSyncConsent(db,authorization,enabled,now=Date.now()){
 if(typeof enabled!=='boolean')throw fail(400,'Explicit boolean consent required');
 const c=await credentials(db,authorization,now);
 const r=await db.prepare('INSERT INTO rs_sync_consent(account_id,enabled,updated_at) SELECT id,?,? FROM ('+ACTIVE+') WHERE 1 ON CONFLICT(account_id) DO UPDATE SET enabled=excluded.enabled,updated_at=excluded.updated_at WHERE rs_sync_consent.updated_at<=excluded.updated_at').bind(enabled?1:0,now,...c).run();
 if(r.meta?.changes!==1){await getSyncConsent(db,authorization,now);throw fail(409,'Consent revision changed')}
 return {enabled,updatedAt:now};
}
export async function exportWorkspace(db,authorization,{purpose='export',now=Date.now()}={}){
 if(!['export','sync'].includes(purpose))throw fail(400,'Invalid purpose');
 const c=await credentials(db,authorization,now);
 // Single statement: session, consent and rows share one SQLite snapshot.
 const rows=(await db.prepare('SELECT coalesce(c.enabled,0) AS enabled,w.item_id,w.revision,w.body,w.updated_at FROM ('+ACTIVE+') a LEFT JOIN rs_sync_consent c ON c.account_id=a.id LEFT JOIN rs_workspace w ON w.account_id=a.id ORDER BY w.item_id LIMIT 17').bind(...c).all()).results;
 if(!Array.isArray(rows))throw fail(503,'Workspace unavailable');if(!rows.length)throw fail(401,'Unauthorized');
 if(purpose==='sync'&&rows[0].enabled!==1)throw fail(403,'Sync consent required');
 if(rows.length>16)throw fail(503,'Workspace quota inconsistent');
 const items=rows.filter(x=>x.item_id!==null).map(x=>({id:x.item_id,revision:x.revision,body:JSON.parse(x.body),updatedAt:x.updated_at}));
 return {schema:1,kind:'ruoshui-workspace-export',exportedAt:now,items};
}
