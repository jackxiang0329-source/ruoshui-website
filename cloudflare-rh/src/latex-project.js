import {zipSync} from 'fflate';
import {inspectArchive,extractArchive} from './latex-zip-safe.js';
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
export async function unpack(bytes){
 const files=inspectArchive(bytes,{maxArchive:MAX_ARCHIVE,maxBytes:MAX_MAIN+MAX_EXTRAS,maxFiles:MAX_FILES+1,pathOf:safePath});
 const entries=await extractArchive(files);checkSizes(entries);return entries;
}
export function preferredMain(candidates){
 const dec=new TextDecoder('utf-8',{fatal:true});
 const ranked=candidates.map(([path,bytes])=>{
  try{const text=dec.decode(bytes).replace(/(^|[^\\])(?:\\\\)*%.*/gm,'$1');const full=/\\documentclass\s*(?:\[[^\]]*\]\s*)?\{[^{}]+\}/.test(text)&&/\\begin\s*\{document\}/.test(text);return {path,score:(full?100:0)+(/^main\.tex$/i.test(path)?20:0)+(/\.tex$/i.test(path)?5:0)}}catch{return {path,score:-1}}
 }).filter(x=>x.score>=0).sort((a,b)=>b.score-a.score||a.path.localeCompare(b.path));
 if(!ranked.length)throw Error('没有可读取的 UTF-8 主文件。');
 return ranked[0].path;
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

// Browser directory selection contains the top-level directory name. Keep or drop it explicitly.
export function directoryEntries(list,{keepRoot=false,prefix=''}={}){
 const files=Array.from(list),base=prefix?safePath(prefix)+'/':'';
 let root=null;
 const entries=files.map(file=>{
  const relative=safePath(file.webkitRelativePath||'');
  const parts=relative.split('/');
  if(parts.length<2||parts.at(-1)!==String(file.name).normalize('NFC'))throw Error('浏览器未提供完整目录相对路径。');
  if(root===null)root=parts[0];else if(root!==parts[0])throw Error('请选择单一根目录。');
  return [safePath(base+(keepRoot?relative:parts.slice(1).join('/'))),file];
 });
 checkPaths(entries.map(([path])=>path));return entries;
}
export function normalizedEditorText(text){return String(text).replace(/\r\n?/g,'\n')}
export function unchangedText(original,edited){return normalizedEditorText(original)===normalizedEditorText(edited)}
export function mainFromPath(path){
 const name=safePath(path);
 if(name.includes('/')||!/\.(?:tex|ltx|md|txt)$/i.test(name))throw Error('请选择根目录 .tex / .ltx / .md / .txt 主文件。');
 return safePath(name.replace(/\.[^.]+$/,'.tex'));
}

// Keep original immutable file objects when moving or copying project resources.
export function changeDependency(files,main,from,to,copy=false){
 if(!files.has(from))throw Error('请选择存在的依赖文件。');
 to=safePath(to);
 if(from===to)throw Error('新路径与原路径相同。');
 const next=new Map(files);
 if(!copy)next.delete(from);
 if(next.has(to))throw Error('目标路径已存在。');
 next.set(to,files.get(from));checkPaths([main,...next.keys()]);
 if(next.size>MAX_FILES||[...next.values()].reduce((n,f)=>n+f.size,0)>MAX_EXTRAS)throw Error('依赖超过文件数量或大小上限。');
 return next;
}
export function dependencyTree(paths){
 checkPaths(paths);
 const root={dirs:new Map(),files:[]};
 for(const path of paths){
  let node=root;const parts=path.split('/');
  for(const part of parts.slice(0,-1)){if(!node.dirs.has(part))node.dirs.set(part,{dirs:new Map(),files:[]});node=node.dirs.get(part)}
  node.files.push(path);
 }
 const sorted=node=>({dirs:[...node.dirs].sort(([a],[b])=>a.localeCompare(b,'zh-CN')).map(([name,child])=>({name,...sorted(child)})),files:node.files.sort((a,b)=>a.localeCompare(b,'zh-CN'))});
 return sorted(root);
}
// Only a literal search hint; TeX macro-built and graphics search paths cannot be resolved here.
export function pathMentions(sources,path){
 const stem=path.replace(/\.(?:tex|ltx|bib|bst|sty|cls|pdf|png|jpe?g|eps)$/i,'');
 const variants=[path,...(stem===path?[]:[stem])],hits=[];
 outer:for(const [name,text] of sources){
  const rows=String(text).split(/\r?\n/);
  for(let i=0;i<rows.length;i++){
   if(variants.some(v=>rows[i].includes(v))){hits.push({path:name,line:i+1});if(hits.length>=20)break outer}
  }
 }
 return hits;
}
