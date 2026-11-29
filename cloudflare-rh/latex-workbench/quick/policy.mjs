import {compilePathPlan} from './compile-root.mjs';
export const LIMIT=64*1024*1024;
export function pathOf(raw){const p=String(raw).normalize("NFC");if(p.length>240||p.startsWith("/")||p.includes("\\")||/[\x00-\x1f\x7f:]/.test(p)||p.split("/").some(x=>!x||x==="."||x===".."||/[. ]$/.test(x)||["__proto__","prototype","constructor"].includes(x.toLowerCase())||/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(x)))throw Error("不安全的工程路径");return p}
export function validate(files,main){if(!Array.isArray(files)||files.length<1||files.length>512)throw Error("工程文件数须为1至512");let bytes=0;const seen=new Set();for(const f of files){const p=pathOf(f.path);if(p!==f.path||seen.has(p.toLowerCase())||!(f.content instanceof Uint8Array))throw Error("重复路径或无效文件");const key=p.toLowerCase();for(const other of seen)if(key.startsWith(other+"/")||other.startsWith(key+"/"))throw Error("文件与目录路径冲突");seen.add(key);bytes+=f.content.byteLength;if(bytes>LIMIT)throw Error("工程超过64 MiB")}if(!/\.tex$/i.test(main)||!files.some(x=>x.path===main))throw Error("请选择主 .tex 文件");return bytes}
export function pdfOK(r){return r?.success===true&&r.exitCode===0&&r.pdf instanceof Uint8Array&&r.pdf.length>1000&&String.fromCharCode(...r.pdf.subarray(0,5))==="%PDF-"&&String.fromCharCode(...r.pdf.subarray(-2048)).trimEnd().endsWith("%%EOF")}

// 只提取已导入的工程文件，绝不把日志中的外部路径当作可打开文件。
export function diagnostics(log,paths){
  const known=new Map(paths.map(p=>[p.normalize("NFC"),p])),out=[],seen=new Set();
  for(const row of String(log).slice(-150000).split(/\r?\n/)){
    const m=row.match(/^\s*(.+?\.(?:tex|sty|cls|bib|bst|ltx)):(\d+):\s*(.+)$/i);
    if(!m)continue;
    const name=m[1].replace(/^\.\//,"").normalize("NFC"),path=known.get(name),line=Number(m[2]);
    if(!path||!Number.isSafeInteger(line)||line<1||line>1000000)continue;
    const message=m[3].trim().slice(0,300),key=path+":"+line+":"+message;
    if(!message||seen.has(key))continue;
    seen.add(key);out.push({path,line,message});if(out.length>=50)break;
  }
  return out;
}
export function lineRange(source,line){
  const s=String(source);if(!Number.isSafeInteger(line)||line<1)return null;
  let start=0;for(let n=1;n<line;n++){const i=s.indexOf("\n",start);if(i<0)return null;start=i+1;}
  const end=s.indexOf("\n",start);return [start,end<0?s.length:end];
}

// 文件名必须是规范化相对路径；拒绝大小写碰撞和文件/目录前缀冲突。
export function checkNewPath(raw,paths){
  const path=pathOf(raw),key=path.toLowerCase();
  if(!/\.(tex|bib|cls|sty|bst|txt|tikz|csv|md|ltx)$/i.test(path))throw Error("新建文件须为支持的文本类型");
  for(const existing of paths){
    const other=pathOf(existing).toLowerCase();
    if(key===other||key.startsWith(other+"/")||other.startsWith(key+"/"))throw Error("文件路径与现有工程冲突");
  }
  return path;
}
export function editChanged(baseline,current){return baseline!==current;}

export function chooseMain(rows){
 const candidates=rows.filter(x=>/\.tex$/i.test(x.path));
 if(!candidates.length)throw Error("工程没有 .tex 文件");
 const decoder=new TextDecoder("utf-8",{fatal:true});
 const ranked=candidates.map(row=>{
  let text="";try{text=decoder.decode(row.content)}catch{return {path:row.path,score:-100}}
  const source=text.replace(/(^|[^\\])(?:\\\\)*%.*/gm,"$1");
  const full=/\\documentclass\s*(?:\[[^\]]*\]\s*)?\{[^{}]+\}/.test(source)&&/\\begin\s*\{document\}/.test(source);
  const score=(full?100:0)+(/^main\.tex$/i.test(row.path)?30:0)+(row.path.includes("/")?0:10);
  return {path:row.path,score};
 }).sort((a,b)=>b.score-a.score||a.path.localeCompare(b.path));
 if(ranked[0].score<0)throw Error("没有可解码的 UTF-8 主文件");
 return ranked[0].path;
}
// Main-file magic comments only. A child file's editor hint cannot override its parent.
function engineHint(source){
 for(const row of String(source).replace(/^\uFEFF/,'').split(/\r?\n/).slice(0,40)){
  if(row.trim()&&!row.trimStart().startsWith('%'))break;
  const m=row.match(/^\s*%\s*!\s*TeX\s+program\s*=\s*(pdf|xe|lua)latex\b/i);
  if(m)return m[1].toLowerCase();
 }
 return null;
}
function visibleSource(source){
 let blocked='',out=[];
 for(const row of String(source).split(/\r?\n/)){
  if(blocked){if(row.trim()==='\\end{'+blocked+'}')blocked='';continue}
  let line='';
  for(let i=0;i<row.length;i++){
   if(row[i]==='%')break;
   if(row[i]==='\\'){
    const v=row.slice(i).match(/^\\verb\*?([^A-Za-z\s])/);
    if(v){const end=row.indexOf(v[1],i+v[0].length);if(end<0)break;i=end;line+=' ';continue}
    line+=row[i];if(i+1<row.length)line+=row[++i];continue
   }
   line+=row[i];
  }
  line=line.replace(/\\\\/g,'  ');
  const v=line.match(/\\begin\s*\{(verbatim\*?|Verbatim|lstlisting|minted)\}/);
  if(v){out.push(line.slice(0,v.index));if(!line.includes('\\end{'+v[1]+'}'))blocked=v[1];continue}
  out.push(line);
 }
 return out.join('\n');
}
function sourceNeeds(source){
 const s=visibleSource(source);
 const cls=s.match(/\\documentclass\s*(?:\[([^\]]*)\]\s*)?\{(elegantbook|elegantnote|elegantpaper)\}/i);
 const elegant=cls?.[2]?.toLowerCase()||null;
 const unicode=!!elegant||/\\documentclass\s*(?:\[[^\]]*\]\s*)?\{ctex(?:art|book|rep)\}|\\(?:usepackage|RequirePackage)\s*(?:\[[^\]]*\]\s*)?\{[^{}]*\b(?:fontspec|xeCJK|ctex)\b[^{}]*\}|\\(?:setmainfont|setCJKmainfont)\b/.test(s);
 const lua=/\\(?:directlua|luadirect)\b|\\(?:usepackage|RequirePackage)\s*(?:\[[^\]]*\]\s*)?\{[^{}]*\bluatexja\b[^{}]*\}/.test(s);
 const cjk=/\\(?:usepackage|RequirePackage)\s*(?:\[[^\]]*\]\s*)?\{[^{}]*\bCJKutf8\b[^{}]*\}|\\begin\s*\{CJK\*?\}/.test(s);
 const han=/\p{Script=Han}/u.test(s);
 const hasBiblatex=!!elegant||/\\(?:addbibresource|printbibliography)\b|\\(?:usepackage|RequirePackage)\s*(?:\[[^\]]*\]\s*)?\{[^{}]*\bbiblatex\b[^{}]*\}/.test(s);
 const backends=[];
 const options=value=>{for(const x of value.split(',')){const m=x.trim().match(/^backend\s*=\s*(.+)$/);if(m)backends.push(m[1].trim())}};
 for(const m of s.matchAll(/\\(?:usepackage|RequirePackage)\s*(?:\[([^\]]*)\]\s*)?\{([^{}]+)\}/g))if(m[2].split(',').some(x=>x.trim()==='biblatex'))options(m[1]||'');
 for(const m of s.matchAll(/\\PassOptionsToPackage\s*\{([^{}]+)\}\s*\{biblatex\}/g))options(m[1]);
 if(elegant){const m=(cls[1]||'').split(',').map(x=>x.trim()).filter(x=>/^(?:biber|bibtex|bibend\s*=)/.test(x)).at(-1);if(m)backends.push(m.replace(/^bibend\s*=\s*/,'').trim())}
 return {elegant,unicode,lua,cjk,han,hasBiblatex,backends,legacyBib:/\\bibliography\s*\{/.test(s),index:/\\(?:makeindex|printindex)\b/.test(s),extra:!!elegant||unicode||lua||hasBiblatex||/\\(?:usepackage|RequirePackage)\s*(?:\[[^\]]*\]\s*)?\{[^{}]*\b(?:tikz|pgfplots)\b[^{}]*\}/.test(s)};
}
export function suggestProfile(source){return suggestProjectProfile(source)}
// Static guidance only; callers must confirm settings before running the compiler.
export function suggestProjectProfile(main,children=[]){
 const all=[main,...children].map(sourceNeeds),some=key=>all.some(p=>p[key]);
 const engine=engineHint(main)||(some('lua')?'lua':some('unicode')?'xe':some('cjk')?'pdf':some('han')?'xe':'pdf');
 const backends=new Set(all.flatMap(p=>p.backends)),hasBiblatex=some('hasBiblatex'),legacy=some('legacyBib');
 const conflict=backends.size>1||[...backends].some(x=>!['biber','bibtex'].includes(x))||(hasBiblatex&&legacy&&!backends.has('bibtex'));
 const bibtex=!conflict&&(backends.has('bibtex')||(legacy&&!hasBiblatex)),biber=!conflict&&hasBiblatex&&!bibtex;
 return {engine,collection:some('extra')?'extra':'recommended',index:some('index'),biber,bibtex,conflict,elegant:all[0].elegant};
}
// Replacing an entire project must not inherit compiler flags from the previous project.
// A restored validated profile remains authoritative; otherwise tools stay disabled until confirmed.
export function importedSettings(source,profile=null){
 const suggestion=suggestProfile(source),advanced=profile?.advanced;
 return {scope:advanced?.scope??'project',engine:profile?.engine==='pdflatex'?'pdf':profile?.engine==='xelatex'?'xe':profile?.engine==='lualatex'?'lua':suggestion.engine,collection:advanced?.collection??'recommended',biber:advanced?.biber??false,bibtex:advanced?.bibtex??false,index:advanced?.index??false};
}
// Conservative, explicit main-file \include-only trial; no rewriting \input or dynamic macros.
export function chapterCandidates(source,plan){
 const raw=String(source),visible=visibleSource(raw);
 if(/\\includeonly\b/.test(visible))return [];
 const begin=/^[ \t]*\\begin\{document\}[ \t]*$/gm;
 const active=[...visible.matchAll(begin)],original=[...raw.matchAll(/^[ \t]*\\begin\{document\}[ \t]*(?:%[^\r\n]*)?\r?$/gm)];
 if(active.length!==1||original.length!==1)return [];
 const candidates=new Set(),paths=new Set(plan.enginePaths);
 for(const m of visible.slice(active[0].index+active[0][0].length).matchAll(/^[ \t]*\\include\{([A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*)\}[ \t]*$/gm)){
  const name=m[1];
  if(paths.has(name+'.tex')&&name+'.tex'!==plan.engineMain)candidates.add(name);
 }
 return [...candidates];
}
export function chapterTrial(source,plan,chapter){
 if(chapter===undefined||chapter==='')return String(source);
 if(typeof chapter!=='string'||!chapterCandidates(source,plan).includes(chapter))throw Error('所选章节不可试编：请重新识别主文件中的独立 \\include{路径}，或切回全文编译。');
 // Insert on the existing begin-document line so source line numbers are unchanged.
 return String(source).replace(/^([ \t]*)(\\begin\{document\}[ \t]*(?:%[^\r\n]*)?\r?)$/m,(_line,indent,rest)=>indent+'\\includeonly{'+chapter+'}'+rest);
}
// Only literal classic BibTeX in the main file; no biblatex/Biber or inferred backend.
export function classicBibSnapshot(source,children=[]){
 const main=visibleSource(source),all=[main,...children.map(visibleSource)].join('\n');
 if(/\\(?:addbibresource|printbibliography|refsection)\b|\bbiblatex\b/i.test(all))return false;
 const bib=[...main.matchAll(/\\bibliography\s*\{([A-Za-z0-9_./,-]+)\}/g)];
 const style=[...main.matchAll(/\\bibliographystyle\s*\{([A-Za-z0-9_-]+)\}/g)];
 return bib.length===1&&style.length===1;
}
// Conservative support for one explicit biblatex/Biber bibliography and one standard index.
export function biberSnapshot(source,children=[]){
 const main=visibleSource(source),all=[main,...children.map(visibleSource)].join('\n');
 if(/\\(?:refsection|refsegment|refcontext|newrefcontext|bibliography|bibliographystyle)\b|\\begin\s*\{(?:refsection|refsegment|refcontext)\}|\b(?:defernumbers|refsection|refsegment)\s*=|\\PassOptionsToPackage\s*\{[^}]*\}\s*\{biblatex\}/i.test(all))return false;
 const packages=[...main.matchAll(/\\(?:usepackage|RequirePackage)\s*\[([^\]]*)\]\s*\{biblatex\}/g)];
 const backends=[...all.matchAll(/\bbackend\s*=\s*([A-Za-z0-9_-]+)/g)].map(x=>x[1]);
 return packages.length===1&&backends.length===1&&backends[0]==='biber'&&
  [...main.matchAll(/\\addbibresource\s*\{[A-Za-z0-9_/-]+\.bib\}/g)].length===1&&
  [...all.matchAll(/\\addbibresource\b/g)].length===1&&
  [...main.matchAll(/\\printbibliography\b(?!\s*\[)/g)].length===1&&
  [...all.matchAll(/\\printbibliography\b/g)].length===1;
}
export function indexSnapshot(source,children=[]){
 const main=visibleSource(source),all=[main,...children.map(visibleSource)].join('\n');
 if(/\b(?:imakeidx|splitidx|multind|xindy)\b/i.test(all))return false;
 return /\\(?:usepackage|RequirePackage)\s*(?:\[[^\]]*\]\s*)?\{(?:[^{}]*,)?\s*makeidx\s*(?:,[^{}]*)?\}/.test(main)&&
  [...all.matchAll(/\\makeindex\b/g)].length===1&&/\\makeindex\b(?!\s*\[)/.test(main)&&
  [...all.matchAll(/\\printindex\b/g)].length===1&&/\\printindex\b(?!\s*\[)/.test(main);
}
export function hasLiteralToc(source){return /\\tableofcontents\b/.test(visibleSource(source))}
// Copy bytes before handing them to a worker: a transferred buffer must never detach the
// in-memory project or a queued persistence snapshot. Capture settings at the same instant.
export function compileSnapshot(files,main,settings,generation){
 const rows=[...files].map(([path,content])=>({path,content}));validate(rows,main);
 if(!['xe','pdf','lua'].includes(settings.engine)||!['basic','recommended','extra'].includes(settings.collection)||['biber','bibtex','index'].some(k=>typeof settings[k]!=='boolean')||(settings.biber&&settings.bibtex)||(settings.remotePackages!==undefined&&typeof settings.remotePackages!=='boolean'))throw Error('编译配置无效或文献后端冲突');
 const source=new TextDecoder('utf-8',{fatal:true}).decode(files.get(main));
 const plan=compilePathPlan(rows.map(x=>x.path),main,settings.scope??'project');
 const input=chapterTrial(source,plan,settings.chapter);
 return {main,input,source,settings:{...settings},generation,plan,additionalFiles:plan.pairs.filter(([,path])=>path!==main).map(([path,original])=>({path,content:files.get(original).slice()})),paths:rows.map(x=>x.path)};
}
export function currentCompile(job,active,generation){return job===active&&!job.cancelled&&job.snapshot.generation===generation}
