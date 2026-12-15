import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFile} from 'node:fs/promises';
import {bindVerifiedGoogleMember,maintainExpiredGoogleAttempts} from '../cloudflare-rh/src/google-login-maintenance.mjs';
let n=0;const eq=(a,b)=>{assert.deepEqual(a,b);n++};const bad=async(f,re)=>{await assert.rejects(f,re);n++};
const sqlite=new DatabaseSync(':memory:');
try{
 for(const name of ['0001_accounts.sql','0005_google_identity.sql']){const s=await readFile(new URL('../cloudflare-rh/account-migrations/'+name,import.meta.url),'utf8');sqlite.exec(s);sqlite.exec(s)}
 const db={prepare(sql){let v=[];const s={bind(...a){v=a;return s},async first(){return sqlite.prepare(sql).get(...v)},async run(){return {meta:{changes:Number(sqlite.prepare(sql).run(...v).changes)}}}};return s}};
 const now=1800000000000,cutoff=now-300000,id=i=>String(i).repeat(8)+'-1111-1111-1111-111111111111';
 for(const [i,role,status] of [[1,'member','active'],[2,'member','active'],[3,'operator','active'],[4,'member','disabled']])sqlite.prepare('INSERT INTO rs_accounts(id,role,status,created_at) VALUES(?,?,?,?)').run(id(i),role,status,now);
 const bind=(i,subject,extra={})=>bindVerifiedGoogleMember(db,{accountId:id(i),subject,confirmAccountId:id(i),confirmSubject:subject,...extra});
 await bad(()=>bind(1,'subject-1',{confirmSubject:'wrong'}),/confirmation/);await bad(()=>bind(1,'subject-1',{confirmAccountId:id(2)}),/confirmation/);await bad(()=>bind(1,'bad subject'),/confirmation/);await bad(()=>bind(1,'subject-1',{accountId:'invalid'}),/confirmation/);
 eq(await bind(1,'subject-1'),{bound:true});eq(await bind(1,'subject-1'),{bound:false});eq(await bind(2,'subject-1'),{bound:false});eq(await bind(1,'subject-2'),{bound:false});eq(await bind(3,'subject-3'),{bound:false});eq(await bind(4,'subject-4'),{bound:false});eq(await bind(5,'subject-5'),{bound:false});eq(await bind(2,'subject-2'),{bound:true});
 eq(sqlite.prepare('SELECT subject,account_id FROM rs_google_identities ORDER BY subject').all().map(x=>({...x})),[{subject:'subject-1',account_id:id(1)},{subject:'subject-2',account_id:id(2)}]);
 eq(sqlite.prepare('SELECT count(*) AS n FROM rs_sessions').get().n,0);eq(sqlite.prepare('SELECT count(*) AS n FROM rs_accounts').get().n,4);
 const hash=i=>i.toString(16).padStart(64,'0'),insert=(i,expires)=>sqlite.prepare('INSERT INTO rs_google_attempts VALUES(?,?,?,?,?,?)').run(hash(i),hash(9),hash(10),hash(11),expires-300000,expires);
 for(const [i,expires] of [[1,cutoff-1],[2,cutoff],[3,cutoff-2],[4,cutoff+1],[5,now+1]])insert(i,expires);
 const ids=()=>sqlite.prepare('SELECT state_hash FROM rs_google_attempts ORDER BY state_hash').all().map(x=>x.state_hash);
 eq(await maintainExpiredGoogleAttempts(db,{now,limit:2}),{mode:'preview',cutoff,limit:2,eligibleInBatch:2});eq(ids(),[1,2,3,4,5].map(hash));
 await bad(()=>maintainExpiredGoogleAttempts(db,{now,apply:true}),/confirmation/);await bad(()=>maintainExpiredGoogleAttempts(db,{now,apply:true,confirmCutoff:cutoff+1}),/confirmation/);
 for(const extra of [{limit:0},{limit:101},{now:NaN},{apply:'true'}])await bad(()=>maintainExpiredGoogleAttempts(db,{now,...extra}),/parameters/);
 eq(await maintainExpiredGoogleAttempts(db,{now,limit:2,apply:true,confirmCutoff:cutoff}),{mode:'apply',cutoff,limit:2,deleted:2});eq(ids(),[2,4,5].map(hash));
 eq(await maintainExpiredGoogleAttempts(db,{now,apply:true,confirmCutoff:cutoff}),{mode:'apply',cutoff,limit:100,deleted:1});eq(ids(),[4,5].map(hash));
 eq(await maintainExpiredGoogleAttempts(db,{now,apply:true,confirmCutoff:cutoff}),{mode:'apply',cutoff,limit:100,deleted:0});eq(sqlite.prepare('SELECT count(*) AS n FROM rs_google_identities').get().n,2);eq(sqlite.prepare('PRAGMA foreign_key_check').all(),[]);
 console.log('Google 登录维护：'+n+' 项真实 SQLite 断言通过');
}finally{sqlite.close()}
