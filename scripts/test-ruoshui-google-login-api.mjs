import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFile} from 'node:fs/promises';
import {generateKeyPairSync,sign} from 'node:crypto';
import {googleLoginApi} from '../cloudflare-rh/src/google-login-api.mjs';
import {apiSecurityGate} from '../cloudflare-rh/src/api-security-gate.mjs';
import {accountSessionApi} from '../cloudflare-rh/src/account-session-api.mjs';
let n=0;const eq=(a,b)=>{assert.deepEqual(a,b);n++};const ok=x=>{assert.ok(x);n++};
const sqlite=new DatabaseSync(':memory:');
try{
 for(const name of ['0001_accounts.sql','0005_google_identity.sql'])sqlite.exec(await readFile(new URL('../cloudflare-rh/account-migrations/'+name,import.meta.url),'utf8'));
 const db={prepare(sql){let v=[];const s={bind(...a){v=a;return s},async first(){return sqlite.prepare(sql).get(...v)||null},async run(){return {meta:{changes:Number(sqlite.prepare(sql).run(...v).changes)}}}};return s}};
 const now=1800000000000,base='https://rhmath.pages.dev',start='/api/auth/google/start',callback='/api/auth/google/callback',id='11111111-1111-1111-1111-111111111111';
 sqlite.prepare('INSERT INTO rs_accounts(id,created_at) VALUES(?,?)').run(id,now);sqlite.prepare('INSERT INTO rs_google_identities VALUES(?,?)').run('subject',id);
 const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048}),jwk={...publicKey.export({format:'jwk'}),kid:'fixture',alg:'RS256',use:'sig'};
 let limits=0,calls=0,nonce='';const env={RUOSHUI_GOOGLE_LOGIN:'1',RUOSHUI_ACCOUNT_SESSION_API:'1',RUOSHUI_API_GATE:'1',RUOSHUI_SENSITIVE_LIMITER:{limit:async()=>{limits++;return {success:true}}},ACCOUNT_DB:db,GOOGLE_CLIENT_ID:'fixture.apps.googleusercontent.com',GOOGLE_CLIENT_SECRET:'synthetic-secret'};
 const fetcher=async(url)=>{calls++;const p=Buffer.from(JSON.stringify({alg:'RS256',kid:'fixture'})).toString('base64url')+'.'+Buffer.from(JSON.stringify({iss:'https://accounts.google.com',aud:env.GOOGLE_CLIENT_ID,sub:'subject',nonce,iat:now/1000,exp:now/1000+3600})).toString('base64url');return new Response(JSON.stringify(url.endsWith('/token')?{id_token:p+'.'+sign('RSA-SHA256',Buffer.from(p),privateKey).toString('base64url')}:{keys:[jwk]}),{headers:{'content-type':'application/json'}})};
 const opts={now:()=>now,fetcher};const go=(r,e=env)=>googleLoginApi(r,e,opts);
 const launch=(headers={},body)=>new Request(base+start,{method:'POST',headers:{Origin:base,'Sec-Fetch-Site':'same-origin','CF-Connecting-IP':'192.0.2.1',...headers},...(body===undefined?{}:{body})});
 const cb=(query,headers={},path=callback,host=base)=>new Request(host+path+'?'+query,{headers:{'Sec-Fetch-Site':'cross-site','Sec-Fetch-Mode':'navigate','Sec-Fetch-Dest':'document','CF-Connecting-IP':'192.0.2.1',...headers}});
 eq((await go(launch(),{})).status,404);eq((await go(launch(),{...env,RUOSHUI_API_GATE:'0'})).status,503);eq((await go(launch(),{...env,GOOGLE_CLIENT_SECRET:undefined})).status,503);
 eq((await go(new Request(base+start))).status,405);eq((await go(launch({Origin:'https://evil.test'}))).status,403);eq((await go(launch({'Sec-Fetch-Site':'cross-site'}))).status,403);eq((await go(launch({},'x'))).status,400);eq((await go(launch({'Content-Length':'4'}))).status,400);eq((await go(launch({Cookie:'__Host-ruoshui-session=anything'}))).status,409);
 const a=await go(launch({'Content-Length':'0'},''));eq(a.status,303);eq(a.headers.get('cache-control'),'no-store');eq(a.headers.get('referrer-policy'),'no-referrer');const u=new URL(a.headers.get('location'));eq(u.origin,'https://accounts.google.com');ok(!u.href.includes(env.GOOGLE_CLIENT_SECRET));nonce=u.searchParams.get('nonce');const state=u.searchParams.get('state'),cookie=a.headers.getSetCookie()[0].split(';')[0];ok(cookie.startsWith('__Host-ruoshui-google='));
 const q='code=synthetic&state='+state,headers={Cookie:cookie};eq(await apiSecurityGate(cb(q,headers),env),null);eq(limits,1);
 for(const r of [cb(q,headers,callback+'/'),cb(q,headers,callback,'https://preview.example'),cb(q,{...headers,'Sec-Fetch-Mode':'cors'}),cb(q,{...headers,'Sec-Fetch-Dest':'iframe'}),cb(q,{...headers,Origin:'https://accounts.google.com'}),cb(q,headers,'/api/account/session')])eq((await apiSecurityGate(r,env)).status,403);
 eq((await apiSecurityGate(cb(q,headers),{...env,RUOSHUI_GOOGLE_LOGIN:'0'})).status,403);eq((await apiSecurityGate(cb(q,headers),{...env,RUOSHUI_SENSITIVE_LIMITER:{limit:async()=>({success:false})}})).status,429);
 for(const query of [q+'&state='+state,q+'&next=https://evil.test',q+'&iss=https://evil.test','error=access_denied&state='+state,'code=synthetic',q+'&error_description=secret']){const r=await go(cb(query,headers));eq(r.headers.get('location'),'/account-center.html?login=failed');eq(r.headers.getSetCookie().length,1);ok(r.headers.getSetCookie()[0].endsWith('Max-Age=0'))}
 eq((await go(cb(q,{...headers,'Sec-Fetch-Dest':'iframe'}))).status,403);eq(calls,0);
 const good=await go(cb(q,headers));eq(good.status,303);eq(good.headers.get('location'),'/account-center.html?login=ok');eq(good.headers.getSetCookie().length,2);const session=good.headers.getSetCookie()[1];ok(session.includes('SameSite=Strict'));ok(session.includes('HttpOnly'));eq(calls,2);
 const me=await accountSessionApi(new Request(base+'/api/account/session',{headers:{Cookie:session.split(';')[0]}}),env,now);eq(me.status,200);eq((await me.json()).account.id,id);
 const repeat=await go(cb(q,headers));eq(repeat.headers.get('location'),'/account-center.html?login=failed');eq(repeat.headers.getSetCookie().length,1);eq(calls,2);eq(sqlite.prepare('SELECT count(*) AS n FROM rs_sessions').get().n,1);eq(sqlite.prepare('PRAGMA foreign_key_check').all(),[]);
 // Two callbacks race for one state: at most one may exchange the code and issue a session.
 const second=await go(launch());eq(second.status,303);const secondUrl=new URL(second.headers.get('location'));nonce=secondUrl.searchParams.get('nonce');
 const secondQuery='code=synthetic&state='+secondUrl.searchParams.get('state'),secondHeaders={Cookie:second.headers.getSetCookie()[0].split(';')[0]};
 const beforeCalls=calls;
 const results=await Promise.all([go(cb(secondQuery,secondHeaders)),go(cb(secondQuery,secondHeaders))]);
 eq(results.map(r=>r.headers.get('location')).sort(),['/account-center.html?login=failed','/account-center.html?login=ok']);eq(calls-beforeCalls,2);
 const winner=results.find(r=>r.headers.get('location').endsWith('login=ok')),loser=results.find(r=>r!==winner);
 eq(winner.headers.getSetCookie().length,2);eq(loser.headers.getSetCookie().length,1);
 eq(sqlite.prepare('SELECT count(*) AS n FROM rs_sessions').get().n,2);eq(sqlite.prepare('SELECT count(*) AS n FROM rs_google_attempts').get().n,0);
 const cookies=[session.split(';')[0],winner.headers.getSetCookie()[1].split(';')[0]];
 const sessionRequest=c=>new Request(base+'/api/account/session',{headers:{Cookie:c,'CF-Connecting-IP':'192.0.2.1','Sec-Fetch-Site':'same-origin'}});
 for(const c of cookies){const r=sessionRequest(c);eq(await apiSecurityGate(r,env),null);eq((await accountSessionApi(r,env,now)).status,200)}
 // Logging out everywhere revokes both sessions, including the concurrently issued one.
 const logout=new Request(base+'/api/account/logout-all',{method:'POST',headers:{Cookie:cookies[1],Origin:base,'Sec-Fetch-Site':'same-origin','CF-Connecting-IP':'192.0.2.1'}});
 eq(await apiSecurityGate(logout,env),null);const loggedOut=await accountSessionApi(logout,env,now);eq(loggedOut.status,200);ok(loggedOut.headers.getSetCookie()[0].endsWith('Max-Age=0'));
 for(const c of cookies){const expired=await accountSessionApi(sessionRequest(c),env,now);eq(expired.status,401);ok(expired.headers.getSetCookie()[0].endsWith('Max-Age=0'))}
 eq(sqlite.prepare('SELECT auth_epoch FROM rs_accounts WHERE id=?').get(id).auth_epoch,1);eq(sqlite.prepare('PRAGMA foreign_key_check').all(),[]);
 console.log('Google HTTP回调与安全网关：'+n+' 项真实 Node/SQLite/RSA 断言通过（模拟 Google HTTP/限流）');
}finally{sqlite.close()}
