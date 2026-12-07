// CI only: fixed original class and license, shared original RHMath fixture.
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {join,isAbsolute} from 'node:path';
import {createHash} from 'node:crypto';
import {elegantFixture,proof,references} from './elegant-fixtures.mjs';
const dest=process.argv[2];
if(!dest||!isAbsolute(dest))throw Error('Expected new absolute fixture directory');
const manifest=JSON.parse(await readFile(new URL('./elegant-versions.json',import.meta.url),'utf8'));
if(manifest.schema!==1||manifest.templates.length!==3)throw Error('Invalid Elegant manifest');
await mkdir(dest);
async function download(url){
 const r=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(60000)});
 if(!r.ok||!r.body)throw Error('Pinned Elegant download HTTP '+r.status);
 const reader=r.body.getReader(),chunks=[];let n=0;
 try{while(true){const {value,done}=await reader.read();if(done)break;n+=value.length;if(n>2*1024*1024)throw Error('Source exceeds 2 MiB');chunks.push(value)}}finally{await reader.cancel().catch(()=>{});reader.releaseLock()}
 return Buffer.concat(chunks);
}
const seen=new Set();
for(const entry of manifest.templates){
 const {name,commit,classFile,classBlob,repository,license}=entry;
 if(!['ElegantBook','ElegantNote','ElegantPaper'].includes(name)||seen.has(name)||classFile!==name.toLowerCase()+'.cls'||repository!=='https://github.com/ElegantLaTeX/'+name||! /^[a-f0-9]{40}$/.test(commit)||! /^[a-f0-9]{40}$/.test(classBlob)||license!=='LPPL-1.3c')throw Error('Invalid fixed template identity');
 seen.add(name);
 const base='https://raw.githubusercontent.com/ElegantLaTeX/'+name+'/'+commit+'/';
 const [cls,lic]=await Promise.all([download(base+classFile),download(base+'License')]);
 if(createHash('sha1').update('blob '+cls.length+'\0').update(cls).digest('hex')!==classBlob||!/LPPL Version 1\.3c/.test(lic.toString('utf8')))throw Error('Original class or license mismatch: '+name);
 const folder=join(dest,name);await mkdir(join(folder,'sections'),{recursive:true});
 for(const [file,body] of [[classFile,cls],['License',lic],['main.tex',elegantFixture(name.toLowerCase())],['sections/proof.tex',proof],['references.bib',references]])await writeFile(join(folder,file),body);
 console.log('Verified original Elegant class',name,commit,classBlob);
}
