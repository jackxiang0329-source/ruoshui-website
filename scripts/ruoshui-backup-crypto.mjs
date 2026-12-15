// Offline maintenance primitive; no Cloudflare access, disk writes or key discovery.
import {createCipheriv,createDecipheriv,randomBytes} from 'node:crypto';
const MAGIC=Buffer.from('RSB1'), HEADER=36, TAG=16, MAX=16*1024*1024;
const KEY_ID=/^[a-z0-9_-]{16}$/;
const SCOPE=Buffer.from('ruoshui/account-db/backup/v1\0');
function keyCheck(key,id){if(!(key instanceof Uint8Array)||key.length!==32||typeof id!=='string'||!KEY_ID.test(id))throw Error('Invalid backup key or key id')}
export function encryptAccountBackup(bytes,{key,keyId}={}){
 keyCheck(key,keyId);if(!(bytes instanceof Uint8Array)||bytes.length<1||bytes.length>MAX)throw Error('Invalid backup size');
 const header=Buffer.alloc(HEADER);MAGIC.copy(header);header.write(keyId,4,16,'ascii');randomBytes(12).copy(header,20);header.writeUInt32BE(bytes.length,32);
 const cipher=createCipheriv('aes-256-gcm',key,header.subarray(20,32),{authTagLength:TAG});cipher.setAAD(Buffer.concat([SCOPE,header]));
 return Buffer.concat([header,cipher.update(bytes),cipher.final(),cipher.getAuthTag()]);
}
export function decryptAccountBackup(envelope,{key,keyId}={}){
 keyCheck(key,keyId);if(!(envelope instanceof Uint8Array)||envelope.length<HEADER+TAG+1||envelope.length>HEADER+TAG+MAX)throw Error('Invalid backup envelope');
 const b=Buffer.from(envelope),h=b.subarray(0,HEADER),size=h.readUInt32BE(32);
 if(!h.subarray(0,4).equals(MAGIC)||!h.subarray(4,20).equals(Buffer.from(keyId,'ascii'))||size<1||size>MAX||b.length!==HEADER+size+TAG)throw Error('Invalid backup envelope');
 try{const decipher=createDecipheriv('aes-256-gcm',key,h.subarray(20,32),{authTagLength:TAG});decipher.setAAD(Buffer.concat([SCOPE,h]));decipher.setAuthTag(b.subarray(-TAG));return Buffer.concat([decipher.update(b.subarray(HEADER,-TAG)),decipher.final()])}catch{throw Error('Backup authentication failed')}
}
