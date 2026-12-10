import assert from 'node:assert/strict';
import {createHash,randomBytes} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {encryptCatalogArchive as encrypt,decryptCatalogArchive as decrypt,sealCatalogBackup as seal,restoreEncryptedCatalogBackup as restore} from './catalog-audit-crypto.mjs';
import {exportCatalogArchive as snapshot} from './catalog-audit-archive.mjs';
import {applyCatalogSqliteRelease as apply} from './catalog-sqlite-writer.mjs';
import {compareCatalogReleases} from './catalog-release-diff.mjs';
let n=0;const eq=(a,b)=>{assert.deepEqual(a,b);n++};const bad=(f,code)=>{assert.throws(f,{code});n++};
const config={key:randomBytes(32),keyId:'catalog-key-0001'},nextKey={key:randomBytes(32),keyId:'catalog-key-0002'};
const sha=t=>createHash('sha256').update(t,'utf8').digest('hex');
const pack=text=>({text,sha256:sha(text)});
const text=pack('合成测试归档，不含真实审批数据');const a=encrypt(text,config),b=encrypt(text,config);
eq(decrypt(a,text.sha256,config),text);eq(decrypt(b,text.sha256,config),text);eq(a.equals(b),false);eq(a.includes(Buffer.from(text.text)),false);eq(a.length,Buffer.byteLength(text.text)+52);
for(const key of [null,'password',Buffer.alloc(31),Buffer.alloc(33)])bad(()=>encrypt(text,{...config,key}),'invalid-key');
bad(()=>encrypt(text,{...config,keyId:'../bad'}),'invalid-key');bad(()=>decrypt(a,text.sha256,nextKey),'invalid-envelope');bad(()=>decrypt(a,text.sha256,{...config,key:nextKey.key}),'authentication-failed');bad(()=>decrypt(a,'0'.repeat(64),config),'checksum-mismatch');bad(()=>decrypt(a,'bad',config),'checksum-mismatch');
for(const i of [0,4,20,32,36,a.length-1]){const c=Buffer.from(a);c[i]^=1;bad(()=>decrypt(c,text.sha256,config),i===0||i===4||i===32?'invalid-envelope':'authentication-failed')}
for(const c of [a.subarray(0,-1),Buffer.concat([a,Buffer.from([0])]),null,new Uint8Array(1)])bad(()=>decrypt(c,text.sha256,config),'invalid-envelope');
const otherScope=Buffer.from(a);otherScope.write('RSB1',0);bad(()=>decrypt(otherScope,text.sha256,config),'invalid-envelope');
bad(()=>encrypt({...text,sha256:'0'.repeat(64)},config),'checksum-mismatch');for(const s of ['', '\ud800','中'.repeat(12*1024*1024)])bad(()=>encrypt({text:s,sha256:text.sha256},config),'archive-budget');
const max=pack('x'.repeat(32*1024*1024));eq(decrypt(encrypt(max,config),max.sha256,config),max);
const rotated=encrypt(decrypt(a,text.sha256,config),nextKey);eq(decrypt(rotated,text.sha256,nextKey),text);bad(()=>decrypt(rotated,text.sha256,config),'invalid-envelope');
const dir=mkdtempSync(join(tmpdir(),'rs-crypto-'));let source,target;
const migrations=['0001_public_catalog.sql','0002_catalog_audit.sql'].map(f=>readFileSync(new URL('../cloudflare-rh/catalog-migrations/d1/'+f,import.meta.url),'utf8'));
const open=path=>{const db=new DatabaseSync(path);db.exec('PRAGMA foreign_keys=ON');for(const sql of migrations)db.exec(sql);return db};
try{
 source=open(':memory:');const previous={schema:1,items:[]},next={schema:1,items:[{source:'ruoshui-physics-bank',revision:'a'.repeat(40),sourceId:'A',title:'合成测试',publishedAt:'2026-12-10T00:00:00Z',review:'human-approved',rights:'metadata-redistribution-approved',approvalRef:'synthetic-a'}]};
 apply(source,{previous,next,expectedVersion:0,expectedDigest:compareCatalogReleases(previous,previous).nextDigest});
 const original=snapshot(source),sealed=seal(source,config);eq(sealed.archiveSha256,original.sha256);eq(decrypt(sealed.envelope,sealed.archiveSha256,config),original);
 const path=join(dir,'restore.sqlite');target=open(path);const empty=snapshot(target);
 bad(()=>restore(target,sealed.envelope,sealed.archiveSha256,{...config,key:nextKey.key}),'authentication-failed');eq(snapshot(target),empty);
 bad(()=>restore(target,sealed.envelope,'0'.repeat(64),config),'checksum-mismatch');eq(snapshot(target),empty);
 eq(restore(target,sealed.envelope,sealed.archiveSha256,config).version,1);eq(snapshot(target),original);eq(snapshot(source),original);
 target.close();target=open(path);eq(snapshot(target),original);bad(()=>restore(target,sealed.envelope,sealed.archiveSha256,config),'target-not-empty');eq(snapshot(target),original);
}finally{target?.close();source?.close();rmSync(dir,{recursive:true,force:true})}
console.log('Catalog audit crypto: '+n+' assertions passed (AES-GCM and real SQLite)');
