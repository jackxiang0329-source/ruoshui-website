import {activeTex} from './project-search.mjs';
// Import decisions are separate from the archive reader and never rewrite TeX source.
// Reject duplicate names and file/directory collisions before any project is changed.
export function reservePath(seen,path,{duplicate='本次导入包含重复路径：',collision='文件与目录路径冲突：'}={}){
 const key=path.toLowerCase();
 if(seen.has(key))throw Error(duplicate+path);
 for(const other of seen)if(key.startsWith(other+'/')||other.startsWith(key+'/'))throw Error(collision+path);
 seen.add(key);
}
export function folderPaths(list,pathOf,{keepRoot=false,prefix=''}={}){
 let root=null;const seen=new Set(),base=prefix?pathOf(prefix)+'/':'';
 return Array.from(list,file=>{
  const relative=pathOf(file.webkitRelativePath||''),parts=relative.split('/');
  if(parts.length<2||parts.at(-1)!==String(file.name).normalize('NFC'))throw Error('浏览器未提供完整目录路径');
  if(root===null)root=parts[0];else if(root!==parts[0])throw Error('请选择单一工程根目录');
  const path=pathOf(base+(keepRoot?relative:parts.slice(1).join('/')));
  reservePath(seen,path);
  return {file,path};
 });
}
export function wrapperRoot(rows){
 if(!rows.length)return null;
 const first=rows[0].path.split('/')[0];
 return first&&rows.every(row=>row.path.startsWith(first+'/'))?first:null;
}
export function unwrapRows(rows,root,pathOf){
 if(!root||wrapperRoot(rows)!==root)throw Error('ZIP 没有唯一外层目录');
 return rows.map(row=>({...row,path:pathOf(row.path.slice(root.length+1))}));
}
export function chooseImportedMain(rows,previous,replace,chooseMain){
 if(!replace&&previous&&rows.some(row=>row.path===previous))return previous;
 return chooseMain(rows);
}
export function incomingPaths(list,folder,pathOf){
 if(folder)return folderPaths(list,pathOf);
 const seen=new Set();
 return Array.from(list,file=>{const path=pathOf(file.name);reservePath(seen,path);return {file,path}});
}

// Shared NFC relative-path policy for both workbenches, independent of project size limits.
export function portableProjectPath(raw){const p=String(raw).normalize("NFC");if(p.length>240||p.startsWith("/")||p.includes("\\")||/[\x00-\x1f\x7f:]/.test(p)||p.split("/").some(x=>!x||x==="."||x===".."||/[. ]$/.test(x)||["__proto__","prototype","constructor"].includes(x.toLowerCase())||/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(x)))throw Error("不安全的工程路径");return p}

// Validate the selected entry before replacing the open project.
// Profiles are authoritative only for the exact main file they name.
export function importCandidates(entries,profile,maxMain,decode){
 const candidates=[];
 for(const [path,bytes] of entries){
  if(path.includes('/')||!(/\.(?:tex|md|ltx)$/i.test(path)||(profile?.mode==='markdown'&&path===profile.main&&/\.txt$/i.test(path))))continue;
  if(bytes.byteLength>maxMain)continue;
  try{const text=decode(bytes);if(text.trim())candidates.push([path,bytes])}catch{}
 }
 if(profile&&!candidates.some(([path])=>path===profile.main))throw Error('配置指定的主文件 '+profile.main+' 为空、超过大小限制或不是有效 UTF-8；不会自动改选其他文件。');
 if(!candidates.length)throw Error('没有可读取的非空根目录 UTF-8 主文件；嵌套主文件请使用高级编译器。');
 return candidates;
}
export function importSelection(entries,profile,path,restore,maxMain,decode){
 const entry=importCandidates(entries,profile,maxMain,decode).find(([p])=>p===path);
 if(!entry)throw Error('请选择有效主文件');
 if(restore&&profile?.main!==path)throw Error('编译配置不属于当前选中的主文件，请取消恢复配置。');
 const mode=/\.(?:md|txt)$/i.test(path)?'markdown':'tex';
 return {source:decode(entry[1]),mode,restore:!!restore&&profile?.main===path};
}

// Rank readable, non-empty sources; a literal document beats a chapter or sample.
// The two front ends retain their historical filename and root preferences.
export function rankProjectMain(rows,bonus){
 const decoder=new TextDecoder('utf-8',{fatal:true});
 const ranked=[];
 for(const {path,content} of rows){
  try{
   const text=decoder.decode(content);
   if(!text.trim())continue;
   const visible=activeTex(text);
   const full=/\\documentclass\s*(?:\[[^\]]*\]\s*)?\{[^{}]+\}/.test(visible)&&/\\begin\s*\{document\}/.test(visible);
   ranked.push({path,score:(full?100:0)+bonus(path)});
  }catch{}
 }
 ranked.sort((a,b)=>b.score-a.score||a.path.localeCompare(b.path));
 if(!ranked.length)throw Error('没有可读取的非空 UTF-8 主文件。');
 return ranked[0].path;
}

// A compile-only virtual root. Never move files or rewrite TeX references.
export function compilePathPlan(paths,main,scope='project'){
 if(!Array.isArray(paths)||!['project','main'].includes(scope)||!paths.includes(main))throw Error('无效编译根目录或主文件');
 const seen=new Set();
 for(const path of paths){
  if(typeof path!=='string'||portableProjectPath(path)!==path)throw Error('编译路径未规范化');
  reservePath(seen,path);
 }
 const prefix=scope==='main'&&main.includes('/')?main.slice(0,main.lastIndexOf('/')+1):'';
 const pairs=paths.filter(p=>p.startsWith(prefix)).map(p=>[p.slice(prefix.length),p]);
 const excluded=paths.filter(p=>!p.startsWith(prefix));
 return {prefix,engineMain:main.slice(prefix.length),enginePaths:pairs.map(([p])=>p),pairs,excluded};
}
export function restoreCompilePaths(records,plan){
 const lookup=new Map(plan.pairs);
 return records.flatMap(r=>lookup.has(r.path)?[{...r,path:lookup.get(r.path)}]:[]);
}
