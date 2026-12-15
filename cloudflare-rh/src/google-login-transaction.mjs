// Trusted server transaction core. No HTTP route, automatic provisioning or external key input.
import {beginGoogleAttempt,verifyGoogleIdentityToken} from './google-identity.mjs';
import {googleAuthorizationUrl,exchangeGoogleCode,fetchGoogleKeys} from './google-transport.mjs';
const NAME='__Host-ruoshui-google',HEX=/^[a-f0-9]{64}$/;
const random=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');
const sha=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),x=>x.toString(16).padStart(2,'0')).join('');
const attrs='; Path=/; Secure; HttpOnly; SameSite=Lax';
export const clearGoogleAttemptCookie=NAME+'='+attrs+'; Max-Age=0';
function clock(now){if(!Number.isSafeInteger(now)||now<0||now>Number.MAX_SAFE_INTEGER-43200000)throw Error('Invalid login clock');return now}
function configuration(config){if(!/^[A-Za-z0-9_-]{1,200}\.apps\.googleusercontent\.com$/.test(config?.clientId||'')||typeof config.clientSecret!=='string'||!/^[!-~]{1,512}$/.test(config.clientSecret))throw Error('Invalid Google configuration')}
export async function startGoogleLogin(db,config,{now=Date.now()}={}){
 configuration(config);clock(now);const browser=random(),a=await beginGoogleAttempt(db,browser,{now});
 return {location:googleAuthorizationUrl({clientId:config.clientId,...a}),cookie:NAME+'='+[browser,a.nonce,a.verifier].join('.')+attrs+'; Max-Age=300'};
}
function attemptCookie(raw){
 if(typeof raw!=='string'||raw.length>8192)throw Error('Invalid login attempt');
 const matches=raw.split(';').map(s=>s.trim()).filter(s=>s.startsWith(NAME+'='));
 if(matches.length!==1)throw Error('Invalid login attempt');
 const parts=matches[0].slice(NAME.length+1).split('.');if(parts.length!==3||parts.some(x=>!HEX.test(x)))throw Error('Invalid login attempt');return parts;
}
export async function finishGoogleLogin(db,config,{state,code,cookie},{now=Date.now,fetcher=fetch}={}){
 configuration(config);const at=clock(now());
 if(typeof state!=='string'||!HEX.test(state)||typeof code!=='string'||!/^[!-~]{1,4096}$/.test(code))throw Error('Invalid login attempt');
 const [browser,nonce,verifier]=attemptCookie(cookie);
 // Consume before any outbound request. Failed or interrupted attempts must restart.
 const consumed=await db.prepare('DELETE FROM rs_google_attempts WHERE state_hash=? AND browser_hash=? AND nonce_hash=? AND verifier_hash=? AND created_at<=? AND expires_at>?').bind(await sha(state),await sha(browser),await sha(nonce),await sha(verifier),at,at).run();
 if(consumed.meta?.changes!==1)throw Error('Invalid or expired login attempt');
 const token=await exchangeGoogleCode({...config,code,verifier},{fetcher});
 const jwks=await fetchGoogleKeys({fetcher});
 const verifiedAt=clock(now());if(verifiedAt<at||verifiedAt-at>30000)throw Error('Login deadline exceeded');
 const subject=await verifyGoogleIdentityToken(token,{jwks,clientId:config.clientId,nonce,now:verifiedAt});
 const session='rs1_'+random(),digest=await sha(session),issuedAt=clock(now());
 if(issuedAt<verifiedAt||issuedAt-at>30000)throw Error('Login deadline exceeded');
 // Bind the verified subject to an active account in the insertion statement itself.
 const expiresAt=issuedAt+43200000;
 const inserted=await db.prepare("INSERT INTO rs_sessions(token_hash,account_id,auth_epoch,created_at,expires_at) SELECT ?,a.id,a.auth_epoch,?,? FROM rs_google_identities i JOIN rs_accounts a ON a.id=i.account_id WHERE i.subject=? AND a.status='active'").bind(digest,issuedAt,expiresAt,subject).run();
 if(inserted.meta?.changes!==1)return null;
 return {token:session,expiresAt};
}
