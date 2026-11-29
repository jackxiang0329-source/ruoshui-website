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
export function suggestProfile(source){
 const raw=String(source),s=raw.replace(/(^|[^\\])(?:\\\\)*%.*/gm,"$1"),hint=raw.match(/^%\s*!\s*TeX\s+program\s*=\s*(pdf|xe|lua)latex\b/im)?.[1]?.toLowerCase();
 const elegant=s.match(/\\documentclass\s*(?:\[[^\]]*\]\s*)?\{(elegantbook|elegantnote|elegantpaper)\}/i)?.[1]?.toLowerCase()||null;
 const unicode=!!elegant||/\\documentclass\s*(?:\[[^\]]*\]\s*)?\{ctex(?:art|book|rep)\}|\\(?:usepackage|RequirePackage)\s*(?:\[[^\]]*\]\s*)?\{[^{}]*(?:fontspec|xeCJK|ctex)[^{}]*\}|\\setmainfont\b/.test(s);
 const hasBiblatex=/\\(?:addbibresource|printbibliography)\b|\\usepackage\s*(?:\[[^\]]*\]\s*)?\{[^{}]*\bbiblatex\b/.test(s);
 const backend=s.match(/\bbackend\s*=\s*(biber|bibtex)\b/i)?.[1]?.toLowerCase();
 const legacyBib=/\\bibliography\s*\{/.test(s);
 return {engine:hint||(unicode?"xe":"pdf"),collection:elegant||unicode||hasBiblatex||/\\usepackage\s*(?:\[[^\]]*\]\s*)?\{[^{}]*(?:tikz|pgfplots)[^{}]*\}/.test(s)?"extra":"recommended",biber:hasBiblatex&&backend!=="bibtex",bibtex:(hasBiblatex&&backend==="bibtex")||(!hasBiblatex&&legacyBib),index:/\\(?:makeindex|printindex)\b/.test(s),elegant};
}

// Profile suggestions inspect the whole imported project; the main file remains authoritative
// for an explicit engine directive. Child comments/macros may still cause heuristic false positives.
export function suggestProjectProfile(main,children=[]){
 const primary=suggestProfile(main);
 const profiles=children.map(s=>suggestProfile(s));
 const directive=String(main).match(/^%\s*!\s*TeX\s+program\s*=\s*(pdf|xe|lua)latex\b/im);
 const engine=directive?primary.engine:primary.engine==="pdf"&&profiles.some(p=>p.engine==="xe")?"xe":primary.engine;
 const biber=primary.biber||profiles.some(p=>p.biber),bibtex=primary.bibtex||profiles.some(p=>p.bibtex);
 return {...primary,engine,collection:primary.collection==="extra"||profiles.some(p=>p.collection==="extra")?"extra":primary.collection,index:primary.index||profiles.some(p=>p.index),biber,bibtex,conflict:biber&&bibtex};
}

// Copy bytes before handing them to a worker: a transferred buffer must never detach the
// in-memory project or a queued persistence snapshot. Capture settings at the same instant.
export function compileSnapshot(files,main,settings,generation){
 const rows=[...files].map(([path,content])=>({path,content}));validate(rows,main);
 if(!['xe','pdf','lua'].includes(settings.engine)||!['basic','recommended','extra'].includes(settings.collection)||['biber','bibtex','index'].some(k=>typeof settings[k]!=='boolean')||(settings.biber&&settings.bibtex))throw Error('编译配置无效或文献后端冲突');
 const input=new TextDecoder('utf-8',{fatal:true}).decode(files.get(main));
 const plan=compilePathPlan(rows.map(x=>x.path),main,settings.scope??'project');
 return {main,input,settings:{...settings},generation,plan,additionalFiles:plan.pairs.filter(([,path])=>path!==main).map(([path,original])=>({path,content:files.get(original).slice()})),paths:rows.map(x=>x.path)};
}
export function currentCompile(job,active,generation){return job===active&&!job.cancelled&&job.snapshot.generation===generation}
