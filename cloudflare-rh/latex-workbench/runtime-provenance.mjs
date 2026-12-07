// Build-only evidence for the already hash-verified upstream archive extraction.
import {createHash} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {readFile,stat,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
const dir=process.argv[2],pinsFile=process.argv[3];
if(!dir||!pinsFile)throw Error('Expected runtime directory and fixed version manifest');
const pins=JSON.parse(await readFile(pinsFile,'utf8'));
if(pins.schema!==1||pins.busytex.version!=='assets-v1.4.1'||pins.busytex.texlive!==2026||!/^[a-f0-9]{64}$/.test(pins.busytex.sha256))throw Error('Invalid pinned BusyTeX release');
const names=['busytex_worker.js','busytex_pipeline.js','busytex.js','busytex.wasm','texlive-basic.js','texlive-basic.data','texlive-recommended.js','texlive-recommended.data','texlive-extra.js','texlive-extra.data','biber.js','biber.wasm','biber.data'];
const assets={};
for(const name of names){
 const path=join(dir,name),size=(await stat(path)).size;
 if(!Number.isSafeInteger(size)||size<=0)throw Error('Invalid asset size: '+name);
 const hash=createHash('sha256');let bytes=0;
 for await(const chunk of createReadStream(path)){hash.update(chunk);bytes+=chunk.length}
 if(bytes!==size)throw Error('Asset changed during hashing: '+name);
 assets[name]={bytes,sha256:hash.digest('hex')};
}
await writeFile(join(dir,'rhmath-runtime-provenance.json'),JSON.stringify({schema:1,kind:'texlyre-busytex',release:pins.busytex.version,upstreamArchiveSha256:pins.busytex.sha256,texlyreCommit:pins.primary.commit,assets},null,2)+'\n');
