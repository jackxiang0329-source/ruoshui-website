// Build-only identity for verified upstream extraction and final served bytes.
import {createHash} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {readFile,lstat,writeFile,open} from 'node:fs/promises';
import {join} from 'node:path';
import {auditPackageLoader,MAX_LOADER_BYTES} from './package-inventory.mjs';
const [source,dist,pinsFile]=process.argv.slice(2);
if(!source||!dist||!pinsFile||process.argv.length!==5)throw Error('Expected upstream directory, served directory and fixed version manifest');
const pins=JSON.parse(await readFile(pinsFile,'utf8'));
const validDigest=(s,n)=>typeof s==='string'&&s.length===n&&/^[a-f0-9]+$/.test(s);
const names=pins.busytex?.runtimeAssets;
if(pins.schema!==1||pins.busytex?.version!=='assets-v1.4.1'||pins.busytex.texlive!==2026||
 !validDigest(pins.busytex.sha256,64)||!validDigest(pins.primary?.commit,40)||
 !Array.isArray(names)||names.length!==13||new Set(names).size!==13||
 !names.every(n=>typeof n==='string'&&/^[a-z][a-z0-9_-]*\.(js|wasm|data)$/.test(n))||
 !names.includes('busytex.wasm')||!names.includes('biber.wasm'))throw Error('Invalid pinned BusyTeX release or asset inventory');
async function identity(path,name){
 const info=await lstat(path);
 if(!info.isFile()||!Number.isSafeInteger(info.size)||info.size<=0)throw Error('Invalid asset file: '+name);
 if(name.endsWith('.wasm')){
  const fd=await open(path,'r');try{const head=Buffer.alloc(8),{bytesRead}=await fd.read(head,0,8,0);if(bytesRead!==8||head.toString('hex')!=='0061736d01000000')throw Error('Invalid WASM header: '+name)}finally{await fd.close()}
 }
 const hash=createHash('sha256');let bytes=0;
 for await(const chunk of createReadStream(path)){hash.update(chunk);bytes+=chunk.length}
 if(bytes!==info.size)throw Error('Asset changed during hashing: '+name);
 return {bytes,sha256:hash.digest('hex')};
}
const assets={};
for(const name of names){
 const a=await identity(join(source,name),name),b=await identity(join(dist,name),name);
 if(a.bytes!==b.bytes||a.sha256!==b.sha256)throw Error('Served asset differs from verified extraction: '+name);
 assets[name]=b;
}
const publicationInventory={};
for(const collection of ['basic','recommended','extra']){
 const name='texlive-'+collection+'.js';
 if(!assets[name])throw Error('Missing pinned collection loader: '+name);
 publicationInventory[collection]=assets[name].bytes>MAX_LOADER_BYTES?{status:'unavailable',reason:'loader-size'}:auditPackageLoader(await readFile(join(dist,name),'utf8'));
}
console.log('Publication loader inventory (static metadata only):',JSON.stringify(publicationInventory));
await writeFile(join(dist,'rhmath-runtime-provenance.json'),JSON.stringify({schema:1,kind:'texlyre-busytex',release:pins.busytex.version,upstreamArchiveSha256:pins.busytex.sha256,texlyreCommit:pins.primary.commit,assets,publicationInventory},null,2)+'\n',{flag:'wx'});
