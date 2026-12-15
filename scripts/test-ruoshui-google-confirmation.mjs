import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {stageGoogleConfirmation,redeemGoogleConfirmation,clearGoogleConfirmation} from '../cloudflare-rh/src/google-confirmation.mjs';
let n=0;const eq=(a,b)=>{assert.deepEqual(a,b);n++};const ok=x=>{assert.ok(x);n++};const bad=async(f,re)=>{await assert.rejects(f,re);n++};
const sqlite=new DatabaseSync(':memory:');
try{
 for(const name of ['0001_accounts.sql','0005_google_identity.sql','0006_google_confirmation.sql']){const s=await readFile(new URL('../cloudflare-rh/account-migrations/'+name,import.meta.url),'utf8');sqlite.exec(s);sqlite.exec(s)}
 let beforeInsert=null;
 const db={prepare(sql){let v=[];const s={bind(...a){v=a;return s},async first(){return sqlite.prepare(sql).get(...v)||null},async run(){if(sql.startsWith('INSERT INTO rs_sessions')&&beforeInsert){const f=beforeInsert;beforeInsert=null;f()}return {meta:{changes:Number(sqlite.prepare(sql).run(...v).changes)}}}};return s}};
 const now=1800000000000,base='https://rhmath.pages.dev',path='/api/auth/google/confirm',id=i=>String(i).repeat(8)+'-1111-1111-1111-111111111111';
 for(const [i,status] of [[1,'active'],[2,'active'],[3,'disabled']]){sqlite.prepare('INSERT INTO rs_accounts(id,status,created_at) VALUES(?,?,?)').run(id(i),status,now);sqlite.prepare('INSERT INTO rs_google_identities VALUES(?,?)').run('subject-'+i,id(i))}
 const count=table=>sqlite.prepare('SELECT count(*) AS n FROM '+table).get().n;
 const make=async(subject='subject-1')=>(await stageGoogleConfirmation(db,subject,now)).split(';')[0];
 const request=(cookie,headers={},url=base+path,method='POST',body)=>new Request(url,{method,headers:{Cookie:cookie,Origin:base,'Sec-Fetch-Site':'same-origin',...headers},...(body===undefined?{}:{body})});
 const redeem=(cookie,at=now)=>redeemGoogleConfirmation(db,request(cookie),at);
 eq(await stageGoogleConfirmation(db,'unknown',now),null);eq(await stageGoogleConfirmation(db,'subject-3',now),null);await bad(()=>stageGoogleConfirmation(db,'invalid subject',now),/subject/);
 const full=await stageGoogleConfirmation(db,'subject-1',now),cookie=full.split(';')[0];ok(full.includes('; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=60'));ok(!full.includes('Domain='));ok(clearGoogleConfirmation.endsWith('Max-Age=0'));eq(count('rs_sessions'),0);eq(count('rs_google_confirmations'),1);
 const raw=cookie.split('=')[1],row=sqlite.prepare('SELECT * FROM rs_google_confirmations').get();eq(row.grant_hash,createHash('sha256').update(raw).digest('hex'));ok(!JSON.stringify(row).includes(raw));eq(row.expires_at,now+60000);
 for(const r of [request(cookie,{Origin:'https://evil.test'}),request(cookie,{'Sec-Fetch-Site':'cross-site'}),request(cookie,{},base+path+'?next=x'),request(cookie,{},'https://preview.example'+path),request(cookie,{},base+path,'GET'),request(cookie,{},base+path,'POST','x'),request(cookie,{Authorization:'Bearer x'})])await bad(()=>redeemGoogleConfirmation(db,r,now),/request/);
 await bad(()=>redeem(cookie+'; __Host-ruoshui-session=existing'),/Existing session/);await bad(()=>redeem(cookie+'; '+cookie),/cookie/);await bad(()=>redeem('__Host-ruoshui-confirm=bad'),/cookie/);eq(count('rs_sessions'),0);eq(count('rs_google_confirmations'),1);
 const session=await redeem(cookie);ok(/^rs1_[a-f0-9]{64}$/.test(session.token));eq(session.expiresAt,now+43200000);eq(count('rs_google_confirmations'),0);eq(count('rs_sessions'),1);eq(await redeem(cookie),null);
 const stored=sqlite.prepare('SELECT * FROM rs_sessions').get();eq(stored.account_id,id(1));eq(stored.token_hash,createHash('sha256').update(session.token).digest('hex'));
 const concurrent=await make();const results=await Promise.all([redeem(concurrent),redeem(concurrent)]);eq(results.filter(Boolean).length,1);eq(count('rs_sessions'),2);
 const expired=await make();eq(await redeem(expired,now+60000),null);
 const changed=await make();sqlite.prepare('UPDATE rs_accounts SET auth_epoch=auth_epoch+1 WHERE id=?').run(id(1));eq(await redeem(changed),null);eq(await redeem(changed),null);
 const disabled=await make();beforeInsert=()=>sqlite.prepare("UPDATE rs_accounts SET status='disabled' WHERE id=?").run(id(1));eq(await redeem(disabled),null);sqlite.prepare("UPDATE rs_accounts SET status='active' WHERE id=?").run(id(1));
 const moved=await make();beforeInsert=()=>{sqlite.prepare('DELETE FROM rs_google_identities WHERE subject=?').run('subject-1');sqlite.prepare('DELETE FROM rs_google_identities WHERE subject=?').run('subject-2');sqlite.prepare('INSERT INTO rs_google_identities VALUES(?,?)').run('subject-1',id(2))};eq(await redeem(moved),null);eq(count('rs_sessions'),2);eq(sqlite.prepare('PRAGMA foreign_key_check').all(),[]);
 console.log('Google二阶段确认：'+n+' 项真实 Node/SQLite 断言通过');
}finally{sqlite.close()}
