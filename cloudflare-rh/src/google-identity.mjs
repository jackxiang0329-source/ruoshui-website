// Trusted server primitives only. No HTTP routes, auto-signup, or session issuance.
const SECRET=/^[a-f0-9]{64}$/, SUBJECT=/^[!-~]{1,255}$/, B64=/^[A-Za-z0-9_-]+$/;
const encode=new TextEncoder(), decoder=new TextDecoder('utf-8',{fatal:true});
const random=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');
const sha=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',encode.encode(value))),x=>x.toString(16).padStart(2,'0')).join('');
function clock(now){if(!Number.isSafeInteger(now)||now<0||now>Number.MAX_SAFE_INTEGER-300000)throw Error('Invalid clock')}
function secret(x){if(typeof x!=='string'||!SECRET.test(x))throw Error('Invalid login attempt')}
function base64url(bytes){return btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')}
function decode(s){if(!B64.test(s)||s.length%4===1)throw Error('Invalid identity token');const b=Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));if(base64url(b)!==s)throw Error('Invalid identity token');return b}
function object(s){const x=JSON.parse(decoder.decode(decode(s)));if(!x||typeof x!=='object'||Array.isArray(x))throw Error('Invalid identity token');return x}
export async function beginGoogleAttempt(db,browser,{now=Date.now()}={}){
 clock(now);secret(browser);const state=random(),nonce=random(),verifier=random();
 const r=await db.prepare('INSERT INTO rs_google_attempts VALUES(?,?,?,?,?,?)').bind(await sha(state),await sha(browser),await sha(nonce),await sha(verifier),now,now+300000).run();
 if(r.meta?.changes!==1)throw Error('Login attempt unavailable');
 return {state,nonce,verifier,challenge:base64url(new Uint8Array(await crypto.subtle.digest('SHA-256',encode.encode(verifier)))),expiresAt:now+300000};
}
// jwks MUST be supplied by trusted server code from Google's pinned HTTPS key endpoint.
// Never use token-supplied key URLs or caller-provided public keys in a route.
export async function verifyGoogleIdentityToken(token,{jwks,clientId,nonce,now=Date.now()}={}){
 clock(now);secret(nonce);
 if(typeof clientId!=='string'||!clientId.endsWith('.apps.googleusercontent.com')||clientId.length>255||typeof token!=='string'||token.length>16384)throw Error('Invalid identity token');
 try{
  const parts=token.split('.');if(parts.length!==3)throw Error();const h=object(parts[0]);
  if(h.alg!=='RS256'||typeof h.kid!=='string'||!h.kid||h.kid.length>256||['crit','jku','jwk','x5u','x5c','b64'].some(k=>Object.hasOwn(h,k)))throw Error();
  if(!Array.isArray(jwks?.keys)||jwks.keys.length>32)throw Error();
  const keys=jwks.keys.filter(k=>k?.kid===h.kid);if(keys.length!==1)throw Error();const k=keys[0];
  if(k.kty!=='RSA'||k.alg&&k.alg!=='RS256'||k.use&&k.use!=='sig'||typeof k.n!=='string'||typeof k.e!=='string'||k.n.length>1024||k.e.length>16||decode(k.n).length<256)throw Error();
  const key=await crypto.subtle.importKey('jwk',{kty:'RSA',n:k.n,e:k.e,alg:'RS256',ext:true},{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
  if(!await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,decode(parts[2]),encode.encode(parts[0]+'.'+parts[1])))throw Error();
  const p=object(parts[1]),seconds=Math.floor(now/1000);
  if(!['https://accounts.google.com','accounts.google.com'].includes(p.iss)||p.aud!==clientId||(p.azp!==undefined&&p.azp!==clientId)||typeof p.sub!=='string'||!SUBJECT.test(p.sub)||p.nonce!==nonce||!Number.isSafeInteger(p.iat)||p.iat>seconds+60||p.iat<seconds-300||!Number.isSafeInteger(p.exp)||p.exp<=seconds||p.exp<=p.iat||p.exp-p.iat>7200||(p.nbf!==undefined&&(!Number.isSafeInteger(p.nbf)||p.nbf>seconds)))throw Error();
  return p.sub;
 }catch{throw Error('Invalid identity token')}
}
export async function resolveGoogleAttempt(db,{state,browser,nonce,verifier,token,jwks,clientId,now=Date.now()}={}){
 clock(now);for(const x of [state,browser,nonce,verifier])secret(x);
 const subject=await verifyGoogleIdentityToken(token,{jwks,clientId,nonce,now});
 // Consume atomically even if subject is unbound. A concurrent callback cannot reuse it.
 const result=await db.prepare('DELETE FROM rs_google_attempts WHERE state_hash=? AND browser_hash=? AND nonce_hash=? AND verifier_hash=? AND created_at<=? AND expires_at>?').bind(await sha(state),await sha(browser),await sha(nonce),await sha(verifier),now,now).run();
 if(result.meta?.changes!==1)throw Error('Invalid or expired login attempt');
 const row=await db.prepare("SELECT a.id,a.role FROM rs_google_identities i JOIN rs_accounts a ON a.id=i.account_id WHERE i.subject=? AND a.status='active'").bind(subject).first();
 if(!row)return null;return {id:row.id,role:row.role};
}
