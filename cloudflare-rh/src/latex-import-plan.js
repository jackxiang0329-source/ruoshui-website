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
