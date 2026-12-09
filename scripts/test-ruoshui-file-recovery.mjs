import assert from 'node:assert/strict';
import {DatabaseSync,backup} from 'node:sqlite';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createMemberAccount,issueAccountSession,authenticateAccount} from '../cloudflare-rh/src/account-core.mjs';
import {auditFileRows,auditBucketObjects} from '../cloudflare-rh/src/private-files-audit.mjs';
let n=0;const eq=(a,b)=>{assert.deepEqual(a,b);n++};const bad=async(f,re)=>{await assert.rejects(f,re);n++};
const dir=await mkdtemp(join(tmpdir(),'rs-recovery-'));let dbFile,restored;
try{
 dbFile=new DatabaseSync(join(dir,'source.sqlite'));
 for(const name of ['0001_accounts.sql','0002_workspace.sql','0003_sync_consent.sql','0004_private_files.sql'])dbFile.exec(await readFile(new URL('../cloudflare-rh/account-migrations/'+name,import.meta.url),'utf8'));
 const adapt=sqlite=>({prepare(sql){let v=[];const s={bind(...a){v=a;return s},async first(){return sqlite.prepare(sql).get(...v)||null},async all(){return {results:sqlite.prepare(sql).all(...v)}},async run(){return {meta:{changes:Number(sqlite.prepare(sql).run(...v).changes)}}}};return s}});
 const db=adapt(dbFile),now=1800000000000,owner=await createMemberAccount(db,now),session=await issueAccountSession(db,owner.id,{now});
 const id=n=>String(n).padStart(8,'0')+'-0000-0000-0000-000000000000';
 for(const [i,state] of [[1,'ready'],[2,'pending'],[3,'deleting'],[4,'ready'],[5,'ready']])dbFile.prepare('INSERT INTO rs_private_files VALUES(?,?,?,?,?,?)').run(id(i),owner.id,3,'a'.repeat(64),state,now);
 const prefix='rs-private/v1/',map=new Map([[id(1),3],[id(2),3],[id(4),2],[id(6),3]]);let heads=0,lists=0;
 const bucket={async head(key){heads++;const x=key.slice(prefix.length);if(x===id(5))throw Error('private error');return map.has(x)?{size:map.get(x)}:null},async list(opts){lists++;eq(opts.prefix,prefix);return opts.cursor?{objects:[{key:prefix+id(6),size:3},{key:prefix+'unsafe',size:3}],truncated:false}:{objects:[{key:prefix+id(1),size:3},{key:prefix+id(4),size:2}],truncated:true,cursor:'next'}}};
 const a=await auditFileRows(db,bucket,{limit:2});eq(a,{observations:[{id:id(1),state:'ready',observation:'size-match'},{id:id(2),state:'pending',observation:'size-match'}],nextAfter:id(2)});
 const b=await auditFileRows(db,bucket,{after:a.nextAfter,limit:2});eq(b.observations.map(x=>x.observation),['missing','size-mismatch']);eq(b.nextAfter,id(4));
 const c=await auditFileRows(db,bucket,{after:b.nextAfter,limit:2});eq(c.observations,[{id:id(5),state:'ready',observation:'unavailable'}]);eq(c.nextAfter,null);eq(heads,5);
 const d=await auditBucketObjects(db,bucket,{limit:2});eq(d.observations.map(x=>x.observation),['size-match','size-mismatch']);eq(d.nextCursor,'next');
 const e=await auditBucketObjects(db,bucket,{cursor:d.nextCursor,limit:2});eq(e.observations,[{id:id(6),observation:'no-row',state:null}]);eq(e.invalidKeys,1);eq(e.nextCursor,null);eq(lists,2);
 await bad(()=>auditFileRows(db,bucket,{limit:33}),/limit/);await bad(()=>auditFileRows(db,bucket,{after:'../bad'}),/cursor/);await bad(()=>auditBucketObjects(db,bucket,{cursor:''}),/cursor/);await bad(()=>auditBucketObjects(db,{list:async()=>({objects:[],truncated:true,cursor:'next'})},{cursor:'next'}),/page/);
 eq(dbFile.prepare('SELECT count(*) AS n FROM rs_private_files').get().n,5);eq(map.size,4);
 // Synthetic database only. Restore into a separate file, invalidate all copied sessions before use.
 await backup(dbFile,join(dir,'snapshot.sqlite'));
 dbFile.prepare('DELETE FROM rs_private_files WHERE id=?').run(id(1));
 restored=new DatabaseSync(join(dir,'snapshot.sqlite'));eq(restored.prepare('PRAGMA integrity_check').get().integrity_check,'ok');eq(restored.prepare('PRAGMA foreign_key_check').all(),[]);eq(restored.prepare('SELECT count(*) AS n FROM rs_private_files').get().n,5);eq(dbFile.prepare('SELECT count(*) AS n FROM rs_private_files').get().n,4);
 restored.exec('UPDATE rs_accounts SET auth_epoch=auth_epoch+1');eq(await authenticateAccount(adapt(restored),'Bearer '+session.token,now),null);eq((await authenticateAccount(db,'Bearer '+session.token,now)).id,owner.id);
 eq((await readFile(join(dir,'snapshot.sqlite'))).includes(Buffer.from(session.token)),false);
 console.log('私有文件一致性与隔离备份恢复：'+n+' 项断言通过（真实 SQLite，模拟 R2）');
}finally{restored?.close();dbFile?.close();await rm(dir,{recursive:true,force:true})}
