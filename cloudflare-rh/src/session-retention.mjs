// Trusted maintenance only. No public route or automatic schedule.
export const SESSION_RETENTION_MS=30*86400000;
const CANDIDATES='SELECT token_hash FROM rs_sessions WHERE expires_at<=? ORDER BY expires_at,token_hash LIMIT ?';
export async function maintainExpiredSessions(db,{now=Date.now(),limit=100,apply=false,confirmCutoff}={}){
 if(!db||typeof db.prepare!=='function')throw Error('Account storage unavailable');
 if(!Number.isSafeInteger(now)||now<SESSION_RETENTION_MS||!Number.isInteger(limit)||limit<1||limit>100||typeof apply!=='boolean')throw Error('Invalid retention parameters');
 const cutoff=now-SESSION_RETENTION_MS;
 if(!apply){
  const row=await db.prepare('SELECT count(*) AS n FROM ('+CANDIDATES+')').bind(cutoff,limit).first();
  if(!Number.isInteger(row?.n)||row.n<0||row.n>limit)throw Error('Invalid retention result');
  return {mode:'preview',cutoff,limit,eligibleInBatch:row.n};
 }
 if(confirmCutoff!==cutoff)throw Error('Explicit matching cutoff confirmation required');
 // Select and delete in one statement; repeat the expiry predicate on the target.
 const result=await db.prepare('DELETE FROM rs_sessions WHERE expires_at<=? AND token_hash IN ('+CANDIDATES+')').bind(cutoff,cutoff,limit).run();
 const deleted=result.meta?.changes;
 if(!Number.isInteger(deleted)||deleted<0||deleted>limit)throw Error('Invalid retention result');
 return {mode:'apply',cutoff,limit,deleted};
}
