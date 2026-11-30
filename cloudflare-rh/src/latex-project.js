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
export {parseDiagnostics as diagnostics} from './latex-log.js';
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

// 保存编辑缓冲时先验证完整工程；未改动的附件保留原字节和对象身份。
export async function stageDependencyEdit(files,path,value,validateProject,makeFile=(text,name)=>new File([text],name,{type:'text/plain'})){
 if(!path||!files.has(path))throw Error('未选择子文件');
 const size=new TextEncoder().encode(value).length;
 if(size>MAX_MAIN)throw Error('子文件超过 1 MiB');
 const original=files.get(path);
 if(unchangedText(new TextDecoder('utf-8',{fatal:true}).decode(await original.arrayBuffer()),value))return {files,changed:false};
 const next=new Map(files);
 next.set(path,makeFile(value,path.split('/').at(-1)));
 validateProject(next);
 return {files:next,changed:true};
}


// Switching is atomic: decode the destination first, then stage the current draft.
// A corrupt target or invalid draft never replaces the active editor or attachment map.
export async function stageDependencySwitch(files,current,value,target,validateProject,makeFile){
 const file=files.get(target);
 if(!file||file.size>MAX_MAIN)throw Error('目标子文件不存在或超过 1 MiB');
 const text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
 const staged=current?await stageDependencyEdit(files,current,value,validateProject,makeFile):{files,changed:false};
 return {...staged,text};
}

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
