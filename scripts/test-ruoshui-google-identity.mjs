import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFile} from 'node:fs/promises';
import {generateKeyPairSync,sign,createHash} from 'node:crypto';
import {beginGoogleAttempt,verifyGoogleIdentityToken,resolveGoogleAttempt} from '../cloudflare-rh/src/google-identity.mjs';
let n=0;const eq=(a,b)=>{assert.deepEqual(a,b);n++};const ok=x=>{assert.ok(x);n++};const bad=async(f,re)=>{await assert.rejects(f,re);n++};
const sqlite=new DatabaseSync(':memory:');
try{
 for(const name of ['0001_accounts.sql','0005_google_identity.sql']){const s=await readFile(new URL('../cloudflare-rh/account-migrations/'+name,import.meta.url),'utf8');sqlite.exec(s);sqlite.exec(s)}
 const db={prepare(sql){let v=[];const s={bind(...a){v=a;return s},async first(){return sqlite.prepare(sql).get(...v)||null},async run(){return {meta:{changes:Number(sqlite.prepare(sql).run(...v).changes)}}}};return s}};
 const now=1800000000000,seconds=now/1000,browser='a'.repeat(64),clientId='fixture.apps.googleusercontent.com',id='11111111-1111-1111-1111-111111111111';
 sqlite.prepare('INSERT INTO rs_accounts(id,created_at) VALUES(?,?)').run(id,now);sqlite.prepare('INSERT INTO rs_google_identities VALUES(?,?)').run('google-sub-1',id);
 const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048}),jwk={...publicKey.export({format:'jwk'}),kid:'fixture',alg:'RS256',use:'sig'},jwks={keys:[jwk]};
 const jwt=(claims,header={alg:'RS256',kid:'fixture'})=>{const s=Buffer.from(JSON.stringify(header)).toString('base64url')+'.'+Buffer.from(JSON.stringify(claims)).toString('base64url');return s+'.'+sign('RSA-SHA256',Buffer.from(s),privateKey).toString('base64url')};
 const attempt=await beginGoogleAttempt(db,browser,{now});eq(attempt.expiresAt,now+300000);eq(attempt.challenge,createHash('sha256').update(attempt.verifier).digest('base64url'));ok(attempt.state!==attempt.nonce&&attempt.nonce!==attempt.verifier);
 const stored=JSON.stringify(sqlite.prepare('SELECT * FROM rs_google_attempts').all());for(const s of [attempt.state,attempt.nonce,attempt.verifier,browser])ok(!stored.includes(s));
 const claims={iss:'https://accounts.google.com',aud:clientId,sub:'google-sub-1',iat:seconds,exp:seconds+3600,nonce:attempt.nonce,email:'ignored@example.test',role:'operator'};
 const opts={jwks,clientId,nonce:attempt.nonce,now};eq(await verifyGoogleIdentityToken(jwt(claims),opts),'google-sub-1');eq(await verifyGoogleIdentityToken(jwt({...claims,iss:'accounts.google.com',azp:clientId}),opts),'google-sub-1');
 for(const changed of [{iss:'https://evil.test'},{aud:'other'},{aud:[clientId]},{azp:'other'},{exp:seconds},{iat:seconds-301},{iat:seconds+61},{nonce:browser},{sub:''},{sub:'a b'},{nbf:seconds+1}])await bad(()=>verifyGoogleIdentityToken(jwt({...claims,...changed}),opts),/Invalid identity token/);
 for(const header of [{alg:'none',kid:'fixture'},{alg:'RS256',kid:'other'},{alg:'RS256',kid:'fixture',jku:'https://evil.test'},{alg:'RS256',kid:'fixture',crit:[]}])await bad(()=>verifyGoogleIdentityToken(jwt(claims,header),opts),/Invalid identity token/);
 const good=jwt(claims),parts=good.split('.');parts[1]=Buffer.from(JSON.stringify({...claims,sub:'attacker'})).toString('base64url');await bad(()=>verifyGoogleIdentityToken(parts.join('.'),opts),/Invalid identity token/);await bad(()=>verifyGoogleIdentityToken(good,{...opts,jwks:{keys:[jwk,jwk]}}),/Invalid identity token/);
 const args={...attempt,browser,token:good,jwks,clientId,now};for(const field of ['browser','state','verifier'])await bad(()=>resolveGoogleAttempt(db,{...args,[field]:'b'.repeat(64)}),/attempt/);
 eq(await resolveGoogleAttempt(db,args),{id,role:'member'});await bad(()=>resolveGoogleAttempt(db,args),/attempt/);
 async function fresh(sub='google-sub-1'){const a=await beginGoogleAttempt(db,browser,{now});return {...a,browser,jwks,clientId,now,token:jwt({...claims,sub,nonce:a.nonce})}}
 const unknown=await fresh('unknown');eq(await resolveGoogleAttempt(db,unknown),null);await bad(()=>resolveGoogleAttempt(db,unknown),/attempt/);
 const concurrent=await fresh();const results=await Promise.allSettled([resolveGoogleAttempt(db,concurrent),resolveGoogleAttempt(db,concurrent)]);eq(results.filter(r=>r.status==='fulfilled').length,1);
 const expired=await fresh();await bad(()=>resolveGoogleAttempt(db,{...expired,now:now+300000}),/attempt/);
 sqlite.prepare("UPDATE rs_accounts SET status='disabled' WHERE id=?").run(id);eq(await resolveGoogleAttempt(db,await fresh()),null);
 eq(sqlite.prepare('SELECT count(*) AS n FROM rs_accounts').get().n,1);eq(sqlite.prepare('SELECT count(*) AS n FROM rs_sessions').get().n,0);eq(sqlite.prepare('PRAGMA foreign_key_check').all(),[]);
 console.log('Google身份验证与一次性事务：'+n+' 项真实 Node/SQLite/RSA 断言通过');
}finally{sqlite.close()}
