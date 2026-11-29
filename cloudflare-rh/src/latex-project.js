import {zipSync,unzipSync} from 'fflate';
export const MAX_MAIN=1024*1024, MAX_FILES=100, MAX_EXTRAS=20*1024*1024, MAX_ARCHIVE=22*1024*1024;
export function safePath(value){
 const p=String(value).normalize('NFC');
 if(!p||p.length>240||p.startsWith('/')||/[\\:\x00-\x1f\x7f]/.test(p)||p.split('/').some(x=>!x||x==='.'||x==='..'||['__proto__','prototype','constructor'].includes(x.toLowerCase())||/[. ]$/.test(x)||/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(x)))throw Error('项目路径无效：'+value);
 return p;
}
export function checkPaths(paths){
 const seen=new Set();
 for(const raw of paths){
  const p=safePath(raw),key=p.toLowerCase();
  if(seen.has(key))throw Error('项目路径重复：'+p);
  for(const other of seen)if(key.startsWith(other+'/')||other.startsWith(key+'/'))throw Error('文件与目录路径冲突：'+p);
  seen.add(key);
 }
}
export function checkSizes(entries,max=MAX_MAIN+MAX_EXTRAS){
 if(entries.length>MAX_FILES+1||entries.reduce((n,x)=>n+x[1].byteLength,0)>max)throw Error('项目超过文件数量或大小限制。');
 checkPaths(entries.map(x=>x[0]));
}
export function pack(entries){
 checkSizes(entries);const object=Object.create(null);
 for(const [name,bytes] of entries){if(!(bytes instanceof Uint8Array))throw Error('文件内容无效');object[safePath(name)]=bytes}
 return zipSync(object,{level:0});
}
export function unpack(bytes){
 if(!(bytes instanceof Uint8Array)||bytes.byteLength>MAX_ARCHIVE)throw Error('ZIP 超过 22 MiB。');
 let total=0;const names=[],sizes=new Map(),directories=new Set();
 const data=unzipSync(bytes,{filter(info){
  const raw=info.name,dir=raw.endsWith('/'),name=safePath(dir?raw.slice(0,-1):raw);
  if(dir){const k=name.toLowerCase();if(directories.has(k)||info.originalSize!==0)throw Error('无效或重复目录：'+name);directories.add(k);if(directories.size>512)throw Error('ZIP 目录数量过多');return false}
  if(!Number.isSafeInteger(info.originalSize)||info.originalSize<0||!Number.isSafeInteger(info.size)||info.size<0)throw Error('无效的 ZIP 长度');
  total+=info.originalSize;names.push(name);
  if(total>MAX_MAIN+MAX_EXTRAS||names.length>MAX_FILES+1)throw Error('ZIP 解压大小或文件数量超限。');
  checkPaths(names);sizes.set(raw,info.originalSize);return true;
 }});
 const entries=Object.entries(data).map(([raw,v])=>{if(!sizes.has(raw)||v.byteLength!==sizes.get(raw))throw Error('ZIP 文件长度不一致：'+raw);return [safePath(raw),v]});
 if(entries.length!==names.length||!entries.length)throw Error('ZIP 文件目录不完整或为空。');
 checkSizes(entries);
 for(const [p] of entries)if(directories.has(p.toLowerCase()))throw Error('文件与目录重名：'+p);
 return entries;
}
export function rootProject(entries){
 // Strip exactly one shared wrapper directory (common for downloaded projects).
 const first=entries[0]?.[0].split('/')[0];
 if(first&&entries.every(([name])=>name.startsWith(first+'/')))return entries.map(([name,bytes])=>[name.slice(first.length+1),bytes]);
 return entries;
}
export function diagnostics(log,paths,main){
 const known=new Map(paths.map(p=>[p,p])),out=[],seen=new Set();
 function add(path,line,message){
  if(!known.has(path)||!Number.isSafeInteger(line)||line<1||line>1000000||out.length>=30)return;
  const m=String(message).trim().slice(0,260),key=path+':'+line+':'+m;
  if(!m||seen.has(key))return;seen.add(key);out.push({path,line,message:m});
 }
 let last='';
 for(const row of String(log).slice(-200000).split(/\r?\n/)){
  const m=row.match(/^\s*(?:\.\/)?(.+?\.(?:tex|sty|cls|bib|bst|ltx|tikz)):(\d+):\s*(.+)$/i);
  if(m){add(m[1],Number(m[2]),m[3]);last='';continue}
  if(row.startsWith('!'))last=row.slice(1);
  // Unqualified TeX l.N output may come from a child file: do not guess for multi-file projects.
  const n=row.match(/^l\.(\d+)\s*(.*)$/);
  if(n&&paths.length===1){add(main,Number(n[1]),last||n[2]);last=''}
 }
 return out;
}
export function lineRange(source,line){
 if(!Number.isSafeInteger(line)||line<1)return null;
 let start=0;for(let n=1;n<line;n++){const i=source.indexOf('\n',start);if(i<0)return null;start=i+1}
 const end=source.indexOf('\n',start);return [start,end<0?source.length:end];
}
