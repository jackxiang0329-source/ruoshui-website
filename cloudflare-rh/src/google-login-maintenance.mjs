// Trusted maintenance only. No route, automatic provisioning, or scheduled deletion.
const ID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const SUBJECT=/^[!-~]{1,255}$/;
const GRACE=300000;
function requireDb(db){if(typeof db?.prepare!=='function')throw Error('Account storage unavailable')}
// Subject must have been independently verified against Google OIDC before calling.
// Never bind on email or accept a subject supplied by a public request.
export async function bindVerifiedGoogleMember(db,{accountId,subject,confirmAccountId,confirmSubject}={}){
 requireDb(db);
 if(typeof accountId!=='string'||!ID.test(accountId)||typeof subject!=='string'||!SUBJECT.test(subject)||confirmAccountId!==accountId||confirmSubject!==subject)throw Error('Explicit verified binding confirmation required');
 let result;try{result=await db.prepare("INSERT INTO rs_google_identities(subject,account_id) SELECT ?,id FROM rs_accounts WHERE id=? AND role='member' AND status='active' ON CONFLICT DO NOTHING").bind(subject,accountId).run()}catch{throw Error('Google binding unavailable')}
 const changes=result.meta?.changes;if(changes!==0&&changes!==1)throw Error('Google binding unavailable');
 return {bound:changes===1};
}
const CANDIDATES='SELECT state_hash FROM rs_google_attempts WHERE expires_at<=? ORDER BY expires_at,state_hash LIMIT ?';
export async function maintainExpiredGoogleAttempts(db,{now=Date.now(),limit=100,apply=false,confirmCutoff}={}){
 requireDb(db);
 if(!Number.isSafeInteger(now)||now<GRACE||!Number.isInteger(limit)||limit<1||limit>100||typeof apply!=='boolean')throw Error('Invalid maintenance parameters');
 const cutoff=now-GRACE;
 if(!apply){const r=await db.prepare('SELECT count(*) AS n FROM ('+CANDIDATES+')').bind(cutoff,limit).first();if(!Number.isInteger(r?.n)||r.n<0||r.n>limit)throw Error('Invalid maintenance result');return {mode:'preview',cutoff,limit,eligibleInBatch:r.n}}
 if(confirmCutoff!==cutoff)throw Error('Explicit matching cutoff confirmation required');
 const r=await db.prepare('DELETE FROM rs_google_attempts WHERE expires_at<=? AND state_hash IN ('+CANDIDATES+')').bind(cutoff,cutoff,limit).run();const deleted=r.meta?.changes;
 if(!Number.isInteger(deleted)||deleted<0||deleted>limit)throw Error('Invalid maintenance result');return {mode:'apply',cutoff,limit,deleted};
}
