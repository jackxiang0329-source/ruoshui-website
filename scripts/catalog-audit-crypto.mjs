// Offline catalog archive encryption. Distinct format/domain from account backups.
import {createCipheriv,createDecipheriv,createHash,randomBytes} from 'node:crypto';
import {exportCatalogArchive,restoreCatalogArchive} from './catalog-audit-archive.mjs';
const MAGIC=Buffer.from('RSC1'),SCOPE=Buffer.from('ruoshui/catalog-audit/backup/v1\0');
const HEADER=36,TAG=16,MAX=32*1024*1024;
const fail=code=>Object.assign(Error('Catalog backup rejected: '+code),{code});
const sha=text=>createHash('sha256').update(text,'utf8').digest('hex');
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
function check({key,keyId}={}){
 if(!(key instanceof Uint8Array)||key.length!==32||typeof keyId!=='string'||!/^[a-z0-9_-]{16}$/.test(keyId))throw fail('invalid-key');
 return {key,keyId};
}
export function encryptCatalogArchive(archive,config){
 const {key,keyId}=check(config);
 const text=archive?.text;
 if(typeof text!=='string'||!text.length||text.length>MAX||!text.isWellFormed()||Buffer.byteLength(text,'utf8')>MAX)throw fail('archive-budget');
 if(!hex(archive.sha256)||sha(text)!==archive.sha256)throw fail('checksum-mismatch');
 const bytes=Buffer.from(text,'utf8'),header=Buffer.alloc(HEADER);
 MAGIC.copy(header);header.write(keyId,4,16,'ascii');randomBytes(12).copy(header,20);header.writeUInt32BE(bytes.length,32);
 const cipher=createCipheriv('aes-256-gcm',key,header.subarray(20,32),{authTagLength:TAG});
 cipher.setAAD(Buffer.concat([SCOPE,header]));
 return Buffer.concat([header,cipher.update(bytes),cipher.final(),cipher.getAuthTag()]);
}
export function decryptCatalogArchive(envelope,expectedSha256,config){
 const {key,keyId}=check(config);
 if(!hex(expectedSha256))throw fail('checksum-mismatch');
 if(!(envelope instanceof Uint8Array)||envelope.length<HEADER+TAG+1||envelope.length>HEADER+TAG+MAX)throw fail('invalid-envelope');
 const b=Buffer.from(envelope),h=b.subarray(0,HEADER),size=h.readUInt32BE(32);
 if(!h.subarray(0,4).equals(MAGIC)||!h.subarray(4,20).equals(Buffer.from(keyId,'ascii'))||size<1||size>MAX||b.length!==HEADER+size+TAG)throw fail('invalid-envelope');
 let text;
 try{
  const d=createDecipheriv('aes-256-gcm',key,h.subarray(20,32),{authTagLength:TAG});d.setAAD(Buffer.concat([SCOPE,h]));d.setAuthTag(b.subarray(-TAG));
  text=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(Buffer.concat([d.update(b.subarray(HEADER,-TAG)),d.final()]));
 }catch{throw fail('authentication-failed')}
 if(sha(text)!==expectedSha256)throw fail('checksum-mismatch');
 return Object.freeze({text,sha256:expectedSha256});
}
export function sealCatalogBackup(db,config){
 check(config);const archive=exportCatalogArchive(db);
 return Object.freeze({envelope:encryptCatalogArchive(archive,config),archiveSha256:archive.sha256});
}
export function restoreEncryptedCatalogBackup(db,envelope,expectedSha256,config){
 const archive=decryptCatalogArchive(envelope,expectedSha256,config);
 return restoreCatalogArchive(db,archive.text,archive.sha256);
}
