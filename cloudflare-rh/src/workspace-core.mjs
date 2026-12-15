// Trusted-server primitives only. No automatic upload or public route.
const ID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const MAX=65536;
const SELECT="SELECT a.id FROM rs_sessions s JOIN rs_accounts a ON a.id=s.account_id WHERE s.token_hash=? AND s.revoked_at IS NULL AND s.created_at<=? AND s.expires_at>? AND a.status='active' AND a.auth_epoch=s.auth_epoch";
function error(status,message){return Object.assign(new Error(message),{status})}
function id(value){if(typeof value!=='string'||!ID.test(value))throw error(400,'Invalid item or revision');return value}
async function credential(db,authorization,now){
 if(!db||typeof db.prepare!=='function')throw error(503,'Workspace unavailable');
 if(!Number.isSafeInteger(now)||now<0)throw error(400,'Invalid clock');
 if(typeof authorization!=='string'||!/^Bearer rs1_[0-9a-f]{64}$/.test(authorization))throw error(401,'Unauthorized');
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(authorization.slice(7)))),x=>x.toString(16).padStart(2,'0')).join('');
 return [hash,now,now];
}
async function current(db,cred){if(!await db.prepare(SELECT).bind(...cred).first())throw error(401,'Unauthorized')}
function encode(body){
 if(!body||typeof body!=='object'||Array.isArray(body))throw error(400,'Expected JSON object');
 let text;try{text=JSON.stringify(body)}catch{throw error(400,'Invalid JSON')}
 if(typeof text!=='string'||!text.startsWith('{'))throw error(400,'Expected JSON object');
 if(new TextEncoder().encode(text).length>MAX)throw error(413,'Workspace item too large');return text;
}
export async function listWorkspace(db,authorization,now=Date.now()){
 const c=await credential(db,authorization,now);await current(db,c);
 const result=await db.prepare('SELECT item_id,revision,updated_at FROM rs_workspace WHERE account_id=('+SELECT+') ORDER BY updated_at DESC,item_id LIMIT 16').bind(...c).all();
 return result.results.map(x=>({id:x.item_id,revision:x.revision,updatedAt:x.updated_at}));
}
export async function getWorkspace(db,authorization,item,now=Date.now()){
 const c=await credential(db,authorization,now);id(item);
 const row=await db.prepare('SELECT item_id,revision,body,updated_at FROM rs_workspace WHERE item_id=? AND account_id=('+SELECT+')').bind(item,...c).first();
 if(!row){await current(db,c);throw error(404,'Item not found')}
 return {id:row.item_id,revision:row.revision,body:JSON.parse(row.body),updatedAt:row.updated_at};
}
export async function createWorkspace(db,authorization,body,now=Date.now()){
 const c=await credential(db,authorization,now),text=encode(body),item=crypto.randomUUID(),revision=crypto.randomUUID();
 let r;try{r=await db.prepare('INSERT INTO rs_workspace(account_id,item_id,revision,body,updated_at) SELECT id,?,?,?,? FROM ('+SELECT+')').bind(item,revision,text,now,...c).run()}catch(e){if(String(e.message).includes('workspace quota'))throw error(409,'Workspace quota reached');throw error(503,'Workspace unavailable')}
 if(r.meta?.changes!==1)throw error(401,'Unauthorized');return {id:item,revision,updatedAt:now};
}
export async function updateWorkspace(db,authorization,item,expected,body,now=Date.now()){
 const c=await credential(db,authorization,now),text=encode(body),revision=crypto.randomUUID();id(item);id(expected);
 const r=await db.prepare('UPDATE rs_workspace SET revision=?,body=?,updated_at=? WHERE item_id=? AND revision=? AND account_id=('+SELECT+')').bind(revision,text,now,item,expected,...c).run();
 if(r.meta?.changes!==1){await current(db,c);throw error(409,'Item missing or revision changed')}
 return {id:item,revision,updatedAt:now};
}
export async function deleteWorkspace(db,authorization,item,expected,now=Date.now()){
 const c=await credential(db,authorization,now);id(item);id(expected);
 const r=await db.prepare('DELETE FROM rs_workspace WHERE item_id=? AND revision=? AND account_id=('+SELECT+')').bind(item,expected,...c).run();
 if(r.meta?.changes!==1){await current(db,c);throw error(409,'Item missing or revision changed')}return true;
}
