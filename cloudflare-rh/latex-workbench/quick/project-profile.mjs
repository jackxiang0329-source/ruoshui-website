// Original RHMath interchange format; only inert, explicitly allowlisted settings.
// No secrets, URLs, executable commands, shell escape or automatic compilation.
export const PROFILE_PATH='rhmath-project.json',PROFILE_LIMIT=8192;
const engines=['auto','pdflatex','xelatex','lualatex'],templates=['paper','book','notes','exercises','minimal'];
const own=(obj,key)=>Object.hasOwn(obj,key);
// Inert publication metadata; legacy independent snapshots omitted it.
export function publicationTemplate(value='paper'){
 if(!templates.includes(value))throw Error('出版模板标记无效');
 return value;
}
export function validateProfile(value,paths){
 const x=value;
 if(!x||typeof x!=='object'||Array.isArray(x)||x.format!=='rhmath-latex-project'||x.version!==1)throw Error('RHMath 工程配置版本不受支持');
 const keys=['format','version','main','mode','engine','template','advanced'];
 if(Object.keys(x).some(key=>!keys.includes(key)))throw Error('工程配置包含不支持的字段');
 if(typeof x.main!=='string'||x.main===PROFILE_PATH||!paths.includes(x.main)||!['tex','markdown'].includes(x.mode)||!engines.includes(x.engine)||!templates.includes(x.template))throw Error('工程配置的主文件或编译设置无效');
 if(x.mode==='tex'?!/\.(?:tex|ltx)$/i.test(x.main):!/\.(?:md|txt)$/i.test(x.main))throw Error('工程配置的主文件扩展名与模式不一致');
 const result={format:x.format,version:1,main:x.main,mode:x.mode,engine:x.engine,template:x.template};
 if(own(x,'advanced')){
  const a=x.advanced,allowed=['collection','biber','bibtex','index','scope'];
  if(!a||typeof a!=='object'||Array.isArray(a)||Object.keys(a).some(key=>!allowed.includes(key))||!['basic','recommended','extra'].includes(a.collection)||['biber','bibtex','index'].some(key=>typeof a[key]!=='boolean')||a.biber&&a.bibtex||(own(a,'scope')&&!['project','main'].includes(a.scope)))throw Error('高级编译配置无效或文献后端冲突');
  result.advanced={collection:a.collection,biber:a.biber,bibtex:a.bibtex,index:a.index,...(own(a,'scope')?{scope:a.scope}:{})};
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
export function mainProfile(profile,selected,{allowLua=false}={}){
 if(!profile||profile.main!==selected)return null;
 if(profile.engine==='lualatex'&&!allowLua)return {engine:'auto',template:profile.template,warning:'原工程使用 LuaLaTeX，主站不支持；请转入高级编译器。'};
 return {engine:profile.engine,template:profile.template,warning:profile.advanced&&(profile.advanced.biber||profile.advanced.index)?'Biber 或 MakeIndex 设置需要高级编译器。':profile.advanced?.bibtex?'传统 BibTeX 由主站引擎按源码自动检测执行；仍需核对实际文献输出。':''};
}
export function profileScope(profile){return profile?.advanced?.scope??'project'}
// Main workbench only supports a root-level entry. Refuse configured nested entries instead of silently choosing another document.
export function requireRootProfile(profile){if(profile?.main.includes('/'))throw Error('此 ZIP 指定嵌套主文件 '+profile.main+'，主站不能无损恢复；请使用高级编译器。')}
export function quickEngine(engine){return engine==='pdflatex'?'pdf':engine==='xelatex'?'xe':engine==='lualatex'?'lua':null}
// Only retain advanced settings that cannot be represented by the main-site UI.
export function handoffFromProfile(profile){
 if(!profile||(!profile.advanced&&profile.engine!=='lualatex'))return null;
 return validateHandoff({lua:profile.engine==='lualatex',...(profile.advanced?{advanced:profile.advanced}:{})});
}
export function validateHandoff(value){
 if(value==null)return null;
 if(typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(k=>!['lua','advanced'].includes(k))||typeof value.lua!=='boolean')throw Error('高级迁移配置无效');
 const profile=validateProfile({format:'rhmath-latex-project',version:1,main:'main.tex',mode:'tex',engine:value.lua?'lualatex':'auto',template:'paper',...(own(value,'advanced')?{advanced:value.advanced}:{})},['main.tex']);
 return {lua:value.lua,...(profile.advanced?{advanced:profile.advanced}:{})};
}
export function portableSettings(settings,handoff){
 const extra=validateHandoff(handoff);
 return {...settings,engine:extra?.lua?'lualatex':settings.engine,...(extra?.advanced?{advanced:extra.advanced}:{})};
}
export function handoffBlock(handoff,{allowLua=false}={}){
 if(handoff?.lua&&!allowLua)return '该工程保留 LuaLaTeX 配置，主站不能编译。请导出可编译 TeX ZIP 至高级编译器，或明确清除迁移配置。';
 if(handoff?.advanced&&(handoff.advanced.biber||handoff.advanced.index))return '该工程保留 Biber 文献或索引流程，主站不能保证执行。请使用高级编译器，或明确清除迁移配置。';
 return '';
}


// Explicit advanced-export flow: never replace a previously confirmed advanced profile
// with heuristic suggestions. The caller must show these settings and request confirmation.
export function advancedExportSettings(settings,handoff,suggestion){
 const preserved=portableSettings(settings,handoff);
 const existing=!!preserved.advanced;
 const inferred={collection:suggestion.collection,biber:!suggestion.conflict&&suggestion.biber,bibtex:!suggestion.conflict&&suggestion.bibtex,index:suggestion.index};
 const profile=validateProfile({format:'rhmath-latex-project',version:1,...preserved,advanced:existing?preserved.advanced:inferred},[settings.main]);
 const {format,version,...result}=profile;
 return {settings:result,preserved:existing,conflict:!!suggestion.conflict};
}
