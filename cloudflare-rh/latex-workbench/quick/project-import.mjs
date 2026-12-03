// Import decisions are separate from the archive reader and never rewrite TeX source.
export function folderPaths(list,pathOf){
 let root=null;const seen=new Set();
 return Array.from(list,file=>{
  const parts=pathOf(file.webkitRelativePath||'').split('/');
  if(parts.length<2||parts.at(-1)!==String(file.name).normalize('NFC'))throw Error('浏览器未提供完整目录路径');
  if(root===null)root=parts[0];else if(root!==parts[0])throw Error('请选择单一工程根目录');
  const path=pathOf(parts.slice(1).join('/')),key=path.toLowerCase();
  if(seen.has(key))throw Error('目录包含重复路径：'+path);seen.add(key);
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
 return Array.from(list,file=>{const path=pathOf(file.name),key=path.toLowerCase();if(seen.has(key))throw Error('本次添加包含重复文件：'+path);seen.add(key);return {file,path}});
}

// Shared NFC relative-path policy for both workbenches, independent of project size limits.
export function portableProjectPath(raw){const p=String(raw).normalize("NFC");if(p.length>240||p.startsWith("/")||p.includes("\\")||/[\x00-\x1f\x7f:]/.test(p)||p.split("/").some(x=>!x||x==="."||x===".."||/[. ]$/.test(x)||["__proto__","prototype","constructor"].includes(x.toLowerCase())||/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(x)))throw Error("不安全的工程路径");return p}
