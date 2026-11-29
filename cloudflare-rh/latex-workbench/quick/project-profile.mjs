// Original RHMath interchange format; only inert, explicitly allowlisted settings.
// No secrets, URLs, executable commands, shell escape or automatic compilation.
export const PROFILE_PATH='rhmath-project.json',PROFILE_LIMIT=8192;
const engines=['auto','pdflatex','xelatex','lualatex'],templates=['paper','book','notes','exercises','minimal'];
const own=(obj,key)=>Object.hasOwn(obj,key);
export function validateProfile(value,paths){
 const x=value;
 if(!x||typeof x!=='object'||Array.isArray(x)||x.format!=='rhmath-latex-project'||x.version!==1)throw Error('RHMath 工程配置版本不受支持');
 const keys=['format','version','main','mode','engine','template','advanced'];
 if(Object.keys(x).some(key=>!keys.includes(key)))throw Error('工程配置包含不支持的字段');
 if(typeof x.main!=='string'||x.main===PROFILE_PATH||!paths.includes(x.main)||!['tex','markdown'].includes(x.mode)||!engines.includes(x.engine)||!templates.includes(x.template))throw Error('工程配置的主文件或编译设置无效');
 if(x.mode==='tex'?!/\.(?:tex|ltx)$/i.test(x.main):!/\.(?:md|txt)$/i.test(x.main))throw Error('工程配置的主文件扩展名与模式不一致');
 const result={format:x.format,version:1,main:x.main,mode:x.mode,engine:x.engine,template:x.template};
 if(own(x,'advanced')){
  const a=x.advanced,allowed=['collection','biber','bibtex','index'];
  if(!a||typeof a!=='object'||Array.isArray(a)||Object.keys(a).some(key=>!allowed.includes(key))||!['basic','recommended','extra'].includes(a.collection)||['biber','bibtex','index'].some(key=>typeof a[key]!=='boolean')||a.biber&&a.bibtex)throw Error('高级编译配置无效或文献后端冲突');
  result.advanced={collection:a.collection,biber:a.biber,bibtex:a.bibtex,index:a.index};
 }
 return result;
}
export function addProfile(entries,settings){
 if(entries.some(([p])=>p.toLowerCase()===PROFILE_PATH||p.toLowerCase().startsWith(PROFILE_PATH+'/')))throw Error('工程存在保留的配置文件路径：'+PROFILE_PATH);
 const profile=validateProfile({format:'rhmath-latex-project',version:1,...settings},entries.map(([p])=>p));
 const bytes=new TextEncoder().encode(JSON.stringify(profile,null,2)+'\n');
 if(bytes.length>PROFILE_LIMIT)throw Error('工程配置文件过大');
 return [...entries,[PROFILE_PATH,bytes]];
}
export function readProfile(entries){
 const row=entries.find(([p])=>p===PROFILE_PATH);
 if(!row)return {entries,profile:null};
 if(row[1].byteLength>PROFILE_LIMIT)throw Error('工程配置文件过大');
 let value;try{value=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(row[1]))}catch{throw Error('RHMath 工程配置不是有效 UTF-8 JSON')}
 const content=entries.filter(([p])=>p!==PROFILE_PATH);
 return {entries:content,profile:validateProfile(value,content.map(([p])=>p))};
}
export function mainProfile(profile,selected){
 if(!profile||profile.main!==selected)return null;
 if(profile.engine==='lualatex')return {engine:'auto',template:profile.template,warning:'原工程使用 LuaLaTeX，主站不支持；请转入高级编译器。'};
 return {engine:profile.engine,template:profile.template,warning:profile.advanced&&(profile.advanced.biber||profile.advanced.bibtex||profile.advanced.index)?'文献与索引设置仅在高级编译器生效。':''};
}
export function quickEngine(engine){return {pdflatex:'pdf',xelatex:'xe',lualatex:'lua'}[engine]||null}
