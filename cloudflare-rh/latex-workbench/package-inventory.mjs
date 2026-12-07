// Static Emscripten loader metadata audit. Never evaluate loader JavaScript.
export const requiredPublicationFiles=Object.freeze([
 'article.cls','ctexbook.cls','ctexart.cls','fontspec.sty','xeCJK.sty','luatexja.sty',
 'biblatex.sty','makeidx.sty','busytex-fontindex.txt',
 'FandolSong-Regular.otf','FandolSong-Bold.otf','FandolHei-Regular.otf',
 'FandolHei-Bold.otf','FandolKai-Regular.otf','FandolFang-Regular.otf',
 'elegantbook.cls','elegantnote.cls','elegantpaper.cls'
]);
export const MAX_LOADER_BYTES=32*1024*1024;
const unknown=reason=>({status:'unavailable',reason});
function jsonObject(source,start){
 let depth=0,quoted=false,escaped=false;
 for(let i=start;i<source.length;i++){
  const ch=source[i];
  if(quoted){if(escaped)escaped=false;else if(ch==='\\')escaped=true;else if(ch==='"')quoted=false;continue}
  if(ch==='"'){quoted=true;continue}
  if(ch==='{')depth++;
  else if(ch==='}'&&--depth===0)return {raw:source.slice(start,i+1),end:i+1};
 }
 throw Error('Unterminated package metadata');
}
export function auditPackageLoader(source){
 if(typeof source!=='string'||!source.length||Buffer.byteLength(source)>MAX_LOADER_BYTES)return unknown('loader-size');
 // Emscripten file_packager emits loadPackage(<JSON metadata>).
 // Unknown or ambiguous syntax is not evidence of absent resources.
 const matches=[...source.matchAll(/(?:^|[;\n])\s*loadPackage\s*\(\s*(?=\{)/g)];
 if(matches.length!==1)return unknown('metadata-call');
 let metadata;
 try{
  const at=matches[0].index+matches[0][0].length,object=jsonObject(source,at);
  if(!/^\s*\)\s*;?/.test(source.slice(object.end,object.end+100)))return unknown('metadata-call');
  metadata=JSON.parse(object.raw);
 }catch{return unknown('metadata-json')}
 if(!Array.isArray(metadata?.files)||!metadata.files.length||metadata.files.length>200000)return unknown('file-list');
 const seen=new Set(),coverage=Object.fromEntries(requiredPublicationFiles.map(n=>[n,0]));
 for(const row of metadata.files){
  const name=row?.filename;
  if(typeof name!=='string'||name.length>1024||!name.startsWith('/')||/[\x00-\x1f\x7f\\]/.test(name)||
    name.slice(1).split('/').some(p=>!p||p==='.'||p==='..')||seen.has(name)||
    !Number.isSafeInteger(row.start)||!Number.isSafeInteger(row.end)||row.start<0||row.end<row.start)return unknown('file-entry');
  seen.add(name);
  if(!name.startsWith('/texlive/')||row.end===row.start)continue;
  const basename=name.split('/').at(-1);
  if(Object.hasOwn(coverage,basename))coverage[basename]++;
 }
 return {status:'listed',files:seen.size,coverage,missing:requiredPublicationFiles.filter(n=>coverage[n]===0),scope:'Nonempty entries declared by loader metadata; not decompressed bytes or engine lookup evidence.'};
}
