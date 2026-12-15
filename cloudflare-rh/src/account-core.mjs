// Trusted-server-only account primitives. No public signup or login endpoint.
const ID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const TOKEN=/^rs1_[0-9a-f]{64}$/;
const MAX_TTL=604800000;
const PERMISSIONS=Object.freeze({member:Object.freeze(['workspace:read','workspace:write','session:revoke']),operator:Object.freeze(['workspace:read','workspace:write','session:revoke','platform:audit'])});
function clock(now){if(!Number.isSafeInteger(now)||now<0||now>Number.MAX_SAFE_INTEGER-MAX_TTL)throw Error('Invalid clock');return now}
function requiredDb(db){if(!db||typeof db.prepare!=='function')throw Error('Account storage unavailable')}
async function digest(token){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))),v=>v.toString(16).padStart(2,'0')).join('')}
function randomToken(){return 'rs1_'+Array.from(crypto.getRandomValues(new Uint8Array(32)),v=>v.toString(16).padStart(2,'0')).join('')}
export async function createMemberAccount(db,now=Date.now()){
 requiredDb(db);clock(now);const id=crypto.randomUUID();
 const r=await db.prepare("INSERT INTO rs_accounts(id,role,status,created_at) VALUES(?,'member','active',?)").bind(id,now).run();
 if(r.meta?.changes!==1)throw Error('Account creation failed');return {id,role:'member'};
}
export async function issueAccountSession(db,accountId,{now=Date.now(),ttl=43200000}={}){
 requiredDb(db);clock(now);if(typeof accountId!=='string'||!ID.test(accountId)||!Number.isSafeInteger(ttl)||ttl<1000||ttl>MAX_TTL)throw Error('Invalid session request');
 const token=randomToken(),hash=await digest(token),expiresAt=now+ttl;
 const r=await db.prepare("INSERT INTO rs_sessions(token_hash,account_id,auth_epoch,created_at,expires_at) SELECT ?,id,auth_epoch,?,? FROM rs_accounts WHERE id=? AND status='active'").bind(hash,now,expiresAt,accountId).run();
 if(r.meta?.changes!==1)throw Error('Account unavailable');return {token,expiresAt};
}
export async function authenticateAccount(db,authorization,now=Date.now()){
 if(typeof authorization!=='string'||!authorization.startsWith('Bearer ')||!TOKEN.test(authorization.slice(7)))return null;
 requiredDb(db);clock(now);const hash=await digest(authorization.slice(7));
 const row=await db.prepare("SELECT a.id,a.role,s.expires_at FROM rs_sessions s JOIN rs_accounts a ON a.id=s.account_id WHERE s.token_hash=? AND s.revoked_at IS NULL AND s.created_at<=? AND s.expires_at>? AND a.status='active' AND a.auth_epoch=s.auth_epoch").bind(hash,now,now).first();
 if(!row||typeof row.id!=='string'||!ID.test(row.id)||!Object.hasOwn(PERMISSIONS,row.role)||!Number.isSafeInteger(row.expires_at)||row.expires_at<=now)return null;
 return {id:row.id,role:row.role,expiresAt:row.expires_at};
}
export function accountCan(identity,permission,ownerId){
 if(!identity||typeof identity.id!=='string'||!ID.test(identity.id)||!Object.hasOwn(PERMISSIONS,identity.role)||!PERMISSIONS[identity.role].includes(permission))return false;
 // Operators do not gain access to another user's workspace or sessions.
 if(permission==='platform:audit')return ownerId===undefined;
 return typeof ownerId==='string'&&identity.id===ownerId;
}
export async function revokeAccountSession(db,authorization,now=Date.now()){
 if(typeof authorization!=='string'||!authorization.startsWith('Bearer ')||!TOKEN.test(authorization.slice(7)))return false;
 requiredDb(db);clock(now);const hash=await digest(authorization.slice(7));
 const r=await db.prepare('UPDATE rs_sessions SET revoked_at=? WHERE token_hash=? AND revoked_at IS NULL AND created_at<=?').bind(now,hash,now).run();return r.meta?.changes===1;
}
export async function revokeAllAccountSessions(db,authorization,now=Date.now()){
 if(typeof authorization!=='string'||!authorization.startsWith('Bearer ')||!TOKEN.test(authorization.slice(7)))return false;
 requiredDb(db);clock(now);const hash=await digest(authorization.slice(7));
 const r=await db.prepare("UPDATE rs_accounts SET auth_epoch=auth_epoch+1 WHERE status='active' AND EXISTS(SELECT 1 FROM rs_sessions s WHERE s.token_hash=? AND s.account_id=rs_accounts.id AND s.auth_epoch=rs_accounts.auth_epoch AND s.revoked_at IS NULL AND s.created_at<=? AND s.expires_at>?)").bind(hash,now,now).run();return r.meta?.changes===1;
}
