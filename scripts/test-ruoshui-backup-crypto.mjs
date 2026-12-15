import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {DatabaseSync,backup} from 'node:sqlite';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {encryptAccountBackup,decryptAccountBackup} from './ruoshui-backup-crypto.mjs';
import {createMemberAccount,issueAccountSession,authenticateAccount} from '../cloudflare-rh/src/account-core.mjs';
let n=0;const eq=(a,b)=>{assert.deepEqual(a,b);n++};const ok=x=>{assert.ok(x);n++};const bad=(f,re)=>{assert.throws(f,re);n++};
const old={key:randomBytes(32),keyId:'backup-key-00001'},next={key:randomBytes(32),keyId:'backup-key-00002'};
const data=Buffer.from('synthetic private backup 中文');const a=encryptAccountBackup(data,old),b=encryptAccountBackup(data,old);
eq(decryptAccountBackup(a,old),data);eq(decryptAccountBackup(b,old),data);ok(!a.equals(b));ok(!a.includes(data));ok(!a.includes(old.key));eq(a.length,data.length+52);
bad(()=>decryptAccountBackup(a,next),/envelope/);bad(()=>decryptAccountBackup(a,{...old,key:next.key}),/authentication/);
for(const i of [0,4,20,32,36,a.length-1]){const x=Buffer.from(a);x[i]^=1;bad(()=>decryptAccountBackup(x,old),/envelope|authentication/)}
for(const x of [a.subarray(0,-1),Buffer.concat([a,Buffer.from([0])]),new Uint8Array(1)])bad(()=>decryptAccountBackup(x,old),/envelope/);
for(const key of [Buffer.alloc(31),null,'password'])bad(()=>encryptAccountBackup(data,{...old,key}),/key/);
bad(()=>encryptAccountBackup(data,{...old,keyId:'../bad'}),/key/);bad(()=>encryptAccountBackup(new Uint8Array(0),old),/size/);bad(()=>encryptAccountBackup(new Uint8Array(16*1024*1024+1),old),/size/);
const max=Buffer.alloc(16*1024*1024,7);eq(decryptAccountBackup(encryptAccountBackup(max,old),old),max);
const rotated=encryptAccountBackup(decryptAccountBackup(a,old),next);eq(decryptAccountBackup(rotated,next),data);bad(()=>decryptAccountBackup(rotated,old),/envelope/);
const dir=await mkdtemp(join(tmpdir(),'rs-encrypted-backup-'));let source,restored;
try{
 source=new DatabaseSync(join(dir,'source.sqlite'));
 for(const name of ['0001_accounts.sql','0002_workspace.sql','0003_sync_consent.sql','0004_private_files.sql'])source.exec(await readFile(new URL('../cloudflare-rh/account-migrations/'+name,import.meta.url),'utf8'));
 const adapt=sqlite=>({prepare(sql){let v=[];const s={bind(...a){v=a;return s},async first(){return sqlite.prepare(sql).get(...v)||null},async run(){return {meta:{changes:Number(sqlite.prepare(sql).run(...v).changes)}}}};return s}});
 const now=1800000000000,owner=await createMemberAccount(adapt(source),now),session=await issueAccountSession(adapt(source),owner.id,{now});
 await backup(source,join(dir,'snapshot.sqlite'));const plain=await readFile(join(dir,'snapshot.sqlite')),sealed=encryptAccountBackup(plain,old);await writeFile(join(dir,'sealed.rsb'),sealed,{mode:0o600,flag:'wx'});await rm(join(dir,'snapshot.sqlite'));
 ok(!sealed.includes(Buffer.from('SQLite format 3')));eq(decryptAccountBackup(await readFile(join(dir,'sealed.rsb')),old),plain);
 await writeFile(join(dir,'restore.sqlite'),decryptAccountBackup(sealed,old),{mode:0o600,flag:'wx'});restored=new DatabaseSync(join(dir,'restore.sqlite'));
 eq(restored.prepare('PRAGMA integrity_check').get().integrity_check,'ok');eq(restored.prepare('PRAGMA foreign_key_check').all(),[]);
 restored.exec('UPDATE rs_accounts SET auth_epoch=auth_epoch+1');eq(await authenticateAccount(adapt(restored),'Bearer '+session.token,now),null);eq((await authenticateAccount(adapt(source),'Bearer '+session.token,now)).id,owner.id);
}finally{restored?.close();source?.close();await rm(dir,{recursive:true,force:true})}
console.log('加密备份与隔离恢复：'+n+' 项真实 Node/SQLite 断言通过');
