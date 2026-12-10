// Trusted server only. No session is created by staging a verified Google subject.
const NAME='__Host-ruoshui-confirm',HEX=/^[a-f0-9]{64}$/;
const attrs='; Path=/; Secure; HttpOnly; SameSite=Strict';
const random=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');
const sha=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),x=>x.toString(16).padStart(2,'0')).join('');
export const clearGoogleConfirmation=NAME+'='+attrs+'; Max-Age=0';
function clock(now){if(!Number.isSafeInteger(now)||now<0||now>Number.MAX_SAFE_INTEGER-43200000)throw Error('Invalid clock')}
export async function stageGoogleConfirmation(db,subject,now=Date.now()){
 clock(now);if(typeof subject!=='string'||!/^[!-~]{1,255}$/.test(subject))throw Error('Invalid verified subject');
 const token=random(),hash=await sha(token);
 const r=await db.prepare("INSERT INTO rs_google_confirmations(grant_hash,subject,account_id,auth_epoch,created_at,expires_at) SELECT ?,i.subject,a.id,a.auth_epoch,?,? FROM rs_google_identities i JOIN rs_accounts a ON a.id=i.account_id WHERE i.subject=? AND a.status='active'").bind(hash,now,now+60000,subject).run();
 if(r.meta?.changes!==1)return null;return NAME+'='+token+attrs+'; Max-Age=60';
}
export async function redeemGoogleConfirmation(db,request,now=Date.now()){
 clock(now);const url=new URL(request.url),raw=request.headers.get('Cookie')||'';
 if(url.origin!=='https://rhmath.pages.dev'||url.pathname!=='/api/auth/google/confirm'||url.search||request.method!=='POST'||request.headers.get('Origin')!==url.origin||request.headers.get('Sec-Fetch-Site')!=='same-origin'||request.headers.has('Authorization')||request.body!==null||raw.length>8192)throw Error('Invalid confirmation request');
 const cookies=raw.split(';').map(x=>x.trim());
 if(cookies.some(x=>x.startsWith('__Host-ruoshui-session=')))throw Error('Existing session');
 const values=cookies.filter(x=>x.startsWith(NAME+'=')).map(x=>x.slice(NAME.length+1));
 if(values.length!==1||!HEX.test(values[0]))throw Error('Invalid confirmation cookie');
 // Consume first; subsequent failures require a fresh login, never a retry with the same grant.
 const grant=await db.prepare('DELETE FROM rs_google_confirmations WHERE grant_hash=? AND created_at<=? AND expires_at>? RETURNING subject,account_id,auth_epoch').bind(await sha(values[0]),now,now).first();
 if(!grant)return null;
 const token='rs1_'+random(),expiresAt=now+43200000;
 const result=await db.prepare("INSERT INTO rs_sessions(token_hash,account_id,auth_epoch,created_at,expires_at) SELECT ?,a.id,a.auth_epoch,?,? FROM rs_google_identities i JOIN rs_accounts a ON a.id=i.account_id WHERE i.subject=? AND a.id=? AND a.auth_epoch=? AND a.status='active'").bind(await sha(token),now,expiresAt,grant.subject,grant.account_id,grant.auth_epoch).run();
 return result.meta?.changes===1?{token,expiresAt}:null;
}
