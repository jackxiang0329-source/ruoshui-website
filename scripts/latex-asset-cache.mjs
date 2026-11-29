import {createHash,randomUUID} from 'node:crypto';
import {readFile,writeFile,mkdir,rename,rm} from 'node:fs/promises';
import {join} from 'node:path';
export const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
export function validDigest(digest){return typeof digest==='string'&&/^[a-f0-9]{64}$/.test(digest)}
export async function verifiedAsset({digest,cacheDir,offline=false,download}){
 if(!validDigest(digest))throw Error('Missing pinned SHA-256');
 const path=cacheDir?join(cacheDir,digest):null;
 if(path){
  try{const bytes=await readFile(path);if(hash(bytes)===digest)return bytes; if(offline)throw Error('Offline cache SHA-256 mismatch: '+digest)}
  catch(e){if(e.code!=='ENOENT')throw e}
 }
 if(offline)throw Error('Offline cache miss: '+digest);
 const bytes=await download();
 if(hash(bytes)!==digest)throw Error('Downloaded asset SHA-256 mismatch: '+digest);
 if(path){
  await mkdir(cacheDir,{recursive:true});
  const temp=path+'.'+randomUUID()+'.tmp';
  try{await writeFile(temp,bytes,{flag:'wx'});await rename(temp,path)}finally{await rm(temp,{force:true})}
 }
 return bytes;
}
