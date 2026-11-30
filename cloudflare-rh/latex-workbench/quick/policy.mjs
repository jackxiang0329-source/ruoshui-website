import {isProjectTextPath} from "./project-search.mjs";
import {compilePathPlan} from './compile-root.mjs';
export const LIMIT=64*1024*1024;
export function pathOf(raw){const p=String(raw).normalize("NFC");if(p.length>240||p.startsWith("/")||p.includes("\\")||/[\x00-\x1f\x7f:]/.test(p)||p.split("/").some(x=>!x||x==="."||x===".."||/[. ]$/.test(x)||["__proto__","prototype","constructor"].includes(x.toLowerCase())||/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(x)))throw Error("不安全的工程路径");return p}
export function validate(files,main){if(!Array.isArray(files)||files.length<1||files.length>512)throw Error("工程文件数须为1至512");let bytes=0;const seen=new Set();for(const f of files){const p=pathOf(f.path);if(p!==f.path||seen.has(p.toLowerCase())||!(f.content instanceof Uint8Array))throw Error("重复路径或无效文件");const key=p.toLowerCase();for(const other of seen)if(key.startsWith(other+"/")||other.startsWith(key+"/"))throw Error("文件与目录路径冲突");seen.add(key);bytes+=f.content.byteLength;if(bytes>LIMIT)throw Error("工程超过64 MiB")}if(!/\.tex$/i.test(main)||!files.some(x=>x.path===main))throw Error("请选择主 .tex 文件");return bytes}
export function pdfOK(r){return r?.success===true&&r.exitCode===0&&r.pdf instanceof Uint8Array&&r.pdf.length>1000&&String.fromCharCode(...r.pdf.subarray(0,5))==="%PDF-"&&String.fromCharCode(...r.pdf.subarray(-2048)).trimEnd().endsWith("%%EOF")}

// 仅定位实际工程文件；保留首尾完整日志行，不从截断残片猜测路径。
const DIAGNOSTIC_LIMIT=4*1024*1024,DIAGNOSTIC_PASS_LIMIT=256*1024;
function diagnosticRows(log,limit){
 const raw=String(log??"");
 if(raw.length<=limit)return raw.split(/\r\n|\r|\n/);
 const half=Math.floor(limit/2),head=raw.slice(0,half),tail=raw.slice(-half);
 const a=Math.max(head.lastIndexOf("\n"),head.lastIndexOf("\r")),b=tail.search(/[\r\n]/);
 return [...(a<0?[]:head.slice(0,a).split(/\r\n|\r|\n/)),...(b<0?[]:tail.slice(b+1).split(/\r\n|\r|\n/))];
}
export function diagnostics(log,paths,passes=[]){
 const known=new Map(paths.filter(isProjectTextPath).map(p=>[p.normalize("NFC"),p])),out=[],seen=new Set();
 function scan(raw,limit,pass=null){
  for(const row of diagnosticRows(raw,limit)){
   const m=row.match(/^\s*(?:"([^"\r\n]+)"|([^:\r\n]+)):(\d+):\s*(.+)$/);
   if(!m)continue;
   const name=(m[1]??m[2]).replace(/^\.\//,"").normalize("NFC"),path=known.get(name),line=Number(m[3]);
   if(!path||!Number.isSafeInteger(line)||line<1||line>1000000)continue;
   const message=m[4].trim().slice(0,300),key=path+":"+line+":"+message;
   if(!message||seen.has(key))continue;
   seen.add(key);out.push({path,line,message,...(pass===null?{}:{pass})});
   if(out.length>=50)return;
  }
 }
 // 首先找失败轮次的真实错误，随后扫描汇总日志，再补充成功轮次；严格限制总扫描量。
 const entries=Array.isArray(passes)?passes.slice(0,64):[];
 for(let i=0;i<entries.length&&out.length<50;i++){
  const entry=entries[i];
  if(entry&&Number.isSafeInteger(entry.exit_code)&&entry.exit_code!==0&&typeof entry.log==="string")scan(entry.log,DIAGNOSTIC_PASS_LIMIT,i+1);
 }
 if(out.length<50)scan(log,DIAGNOSTIC_LIMIT);
 for(let i=0;i<entries.length&&out.length<50;i++){
  const entry=entries[i];
  if(entry&&entry.exit_code===0&&typeof entry.log==="string")scan(entry.log,DIAGNOSTIC_PASS_LIMIT,i+1);
 }
 return out;
}
export function lineRange(source,line){
 const s=String(source);if(!Number.isSafeInteger(line)||line<1)return null;
 const breaks=/\r\n|\r|\n/g;let start=0;
 for(let n=1;n<line;n++){if(!breaks.exec(s))return null;start=breaks.lastIndex;}
 const next=breaks.exec(s);return [start,next?next.index:s.length];
}

// 文件名必须是规范化相对路径；拒绝大小写碰撞和文件/目录前缀冲突。
export function checkNewPath(raw,paths){
  const path=pathOf(raw),key=path.toLowerCase();
  if(!isProjectTextPath(path))throw Error("新建文件须为支持的文本类型");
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
// 有限静态依赖扫描：仅跟随编译根内可识别的字面引用，不执行 TeX，不推断动态宏。
// 对未能扫描的源文件明确计数；未随工程提供的标准宏包不视为缺失。
export function scanProjectProfile(files,main,scope='project'){
 if(!(files instanceof Map))throw Error('工程数据无效');
 const plan=compilePathPlan([...files.keys()],main,scope),lookup=new Map(plan.pairs),pending=[plan.engineMain],queued=new Set(pending),children=[],decoder=new TextDecoder('utf-8',{fatal:true});
 let source='',scanned=0,skipped=0,dynamic=false,remaining=8*1024*1024;
 function enqueue(raw,suffix){
  const name=raw.trim().replace(/^(?:\.\/)+/,'').normalize('NFC');
  if(!name||/[\\#{}%]/.test(name)||name.split('/').some(p=>!p||p==='.'||p==='..')){dynamic=true;return}
  const path=lookup.has(name)?name:lookup.has(name+suffix)?name+suffix:null;
  if(path&&!queued.has(path)){queued.add(path);pending.push(path)}
  else if(!path&&suffix==='.tex')dynamic=true;
 }
 for(let i=0;i<pending.length;i++){
  const path=pending[i],bytes=files.get(lookup.get(path));
  if(!(bytes instanceof Uint8Array)||bytes.byteLength>remaining||bytes.byteLength>2*1024*1024){skipped++;continue}
  let text;try{text=decoder.decode(bytes)}catch{skipped++;continue}
  remaining-=bytes.byteLength;scanned++;
  if(path===plan.engineMain)source=text;else children.push(text);
  const visible=visibleSource(text);
  for(const match of visible.matchAll(/\\(input|include|subfile|documentclass|LoadClass|LoadClassWithOptions|usepackage|RequirePackage|RequirePackageWithOptions)\s*(?:\[[^\]]*\]\s*)?\{([^{}]+)\}/g)){
   const cmd=match[1],suffix=/^(?:input|include|subfile)$/.test(cmd)?'.tex':/^(?:documentclass|LoadClass)/.test(cmd)?'.cls':'.sty';
   for(const name of suffix==='.sty'?match[2].split(','):[match[2]])enqueue(name,suffix);
  }
  if(/\\(?:import|subimport|inputfrom|includefrom|InputIfFileExists)\b|\\(?:input|include|subfile)\s*(?!\s*\{[^{}]+\})\S/.test(visible))dynamic=true;
 }
 return {suggestion:suggestProjectProfile(source,children),scanned,skipped,dynamic,excluded:plan.excluded.length};
}
// Replacing an entire project must not inherit compiler flags from the previous project.
// A restored validated profile remains authoritative; otherwise tools stay disabled until confirmed.
export function importedSettings(source,profile=null,projectSuggestion=null){
 const suggestion=projectSuggestion??suggestProfile(source),advanced=profile?.advanced;
 return {scope:advanced?.scope??'project',engine:profile?.engine==='pdflatex'?'pdf':profile?.engine==='xelatex'?'xe':profile?.engine==='lualatex'?'lua':suggestion.engine,collection:advanced?.collection??suggestion.collection,biber:advanced?.biber??false,bibtex:advanced?.bibtex??false,index:advanced?.index??false};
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

// Local, bounded completion index. Static hints are not a TeX parser or package availability check.
const completionCommands='frac dfrac tfrac sqrt sum prod int iint iiint oint lim limsup liminf inf sup min max log ln exp sin cos tan cot arcsin arccos arctan alpha beta gamma delta epsilon varepsilon theta vartheta lambda mu nu xi pi rho sigma tau phi varphi chi psi omega Gamma Delta Theta Lambda Xi Pi Sigma Phi Psi Omega infty partial nabla forall exists neg land lor implies iff leq geq neq approx equiv sim simeq subset subseteq supset supseteq in notin cup cap setminus emptyset times cdot pm mp div to mapsto left right bigl bigr Bigl Bigr lVert rVert langle rangle overline underline hat widehat bar vec dot ddot mathbb mathcal mathfrak mathrm mathbf mathit boldsymbol text operatorname cases begin end label ref eqref autoref pageref cref Cref cite parencite textcite citep citet nocite include input includegraphics usepackage RequirePackage documentclass chapter section subsection subsubsection paragraph newcommand renewcommand DeclareMathOperator newtheorem theoremstyle tableofcontents bibliography bibliographystyle addbibresource printbibliography makeindex printindex index caption item footnote hline multicolumn top rule midrule bottomrule newpage clearpage noindent qedhere tag notag nonumber'.replace('top rule','toprule').split(' ');
const completionEnvs='document equation equation* align align* aligned gather gather* gathered multline multline* split cases array matrix pmatrix bmatrix Bmatrix vmatrix Vmatrix smallmatrix theorem lemma proposition corollary definition example remark proof exercise solution itemize enumerate description figure figure* table table* tabular center flushleft flushright minipage abstract tikzpicture'.split(' ');
const completionPackages='amsmath amssymb amsthm mathtools bm graphicx xcolor hyperref cleveref geometry booktabs array longtable tabularx tikz pgfplots ctex fontspec xeCJK biblatex natbib makeidx microtype enumitem listings'.split(' ');
const completionClasses='article report book beamer letter ctexart ctexrep ctexbook elegantbook elegantnote elegantpaper'.split(' ');
const COMPLETION_SCAN=1024*1024,COMPLETION_KEYS=4000;
export function completionIndex(rows,currentPath,currentText){
 const labels=new Set(),cites=new Set(),commands=new Set(),envs=new Set(),paths=new Set();
 let budget=4*COMPLETION_SCAN;
 // Prioritize the unsaved editor buffer; never consult external files.
 const entries=[{path:currentPath,text:currentText},...rows.filter(x=>x.path!==currentPath)];
 for(const row of entries.slice(0,1024)){
  if(typeof row.path!=='string')continue;
  if(/^[\p{L}\p{N}_./ -]+$/u.test(row.path)&&!row.path.split('/').some(x=>x==='..'||x==='')&&row.path.length<=240)paths.add(row.path);
  if(typeof row.text!=='string'||row.text.length>COMPLETION_SCAN||row.text.length>budget)continue;
  budget-=row.text.length;
  const add=(set,key)=>{if(set.size<COMPLETION_KEYS&&key.length<=160)set.add(key)};
  if(/\.bib$/i.test(row.path)){
   // BibTeX entries only, excluding @comment, @string and @preamble.
   for(const m of row.text.matchAll(/^[ \t]*@([A-Za-z]+)\s*[({]\s*([A-Za-z0-9_:.+/-]+)\s*,/gm)){
    if(!['comment','string','preamble'].includes(m[1].toLowerCase()))add(cites,m[2]);
   }
  }else if(/\.(tex|ltx|sty|cls|tikz)$/i.test(row.path)){
   const text=visibleSource(row.text);
   for(const m of text.matchAll(/\\label\s*\{([\p{L}\p{N}_:.+/-]+)\}/gu))add(labels,m[1]);
   for(const m of text.matchAll(/\\(?:newcommand|renewcommand|providecommand|DeclareMathOperator)\*?\s*(?:\{\s*)?\\([A-Za-z]+)\b/g))add(commands,m[1]);
   for(const m of text.matchAll(/\\(?:newenvironment|renewenvironment|newtheorem)\*?\s*\{([A-Za-z][A-Za-z0-9*_-]*)\}/g))add(envs,m[1]);
  }
 }
 return {labels:[...labels],cites:[...cites],commands:[...commands],envs:[...envs],paths:[...paths]};
}
export function latexCompletion(source,pos,index){
 if(typeof source!=='string'||source.length>COMPLETION_SCAN||!Number.isInteger(pos)||pos<0||pos>source.length)return null;
 const prefix=source.slice(0,pos),marker='RHMATHCOMPLETIONCURSOR';
 // A unique non-TeX sentinel lets the existing comment/verbatim filter suppress completion.
 if(!visibleSource(prefix+marker).endsWith(marker))return null;
 const line=prefix.slice(prefix.lastIndexOf('\n')+1);
 if(/\\verb\*?[^A-Za-z\s]/.test(line)&&!visibleSource(line+marker).endsWith(marker))return null;
 let m,values=[],type='text',query='',from=pos,tail=/^/;
 const arg=line.match(/\\(begin|end|label|ref|eqref|pageref|autoref|cref|Cref|cite|citep|citet|parencite|textcite|nocite|input|include|includegraphics|bibliography|addbibresource|usepackage|RequirePackage|documentclass)\*?(?:\s*\[[^\]\r\n]*\]){0,2}\s*\{([^{}\r\n]*)$/);
 if(arg){
  const kind=arg[1],raw=arg[2];
  if(kind==='label')return null;
  const multi=/^(?:cite|citep|citet|parencite|textcite|nocite|cref|Cref|usepackage|RequirePackage|bibliography)$/.test(kind);
  const part=multi?raw.slice(raw.lastIndexOf(',')+1):raw;
  query=part.trimStart();from=pos-query.length;
  if(/^(begin|end)$/.test(kind)){values=[...completionEnvs,...index.envs];type='environment';tail=/^[A-Za-z0-9*_-]*/}
  else if(/^(ref|eqref|pageref|autoref|cref|Cref)$/.test(kind)){values=index.labels;type='label';tail=/^[\p{L}\p{N}_:.+/-]*/u}
  else if(/^(cite|citep|citet|parencite|textcite|nocite)$/.test(kind)){values=index.cites;type='citation';tail=/^[A-Za-z0-9_:.+/-]*/}
  else if(/^(usepackage|RequirePackage)$/.test(kind)){values=[...completionPackages,...index.paths.filter(x=>x.endsWith('.sty')).map(x=>x.slice(0,-4))];type='package';tail=/^[A-Za-z0-9_./-]*/}
  else if(kind==='documentclass'){values=[...completionClasses,...index.paths.filter(x=>x.endsWith('.cls')).map(x=>x.slice(0,-4))];type='class';tail=/^[A-Za-z0-9_./-]*/}
  else {type='file';tail=/^[\p{L}\p{N}_./ -]*/u;
   if(kind==='include')values=index.paths.filter(x=>x.endsWith('.tex')).map(x=>x.slice(0,-4));
   if(kind==='input')values=index.paths.filter(x=>/\.(tex|ltx)$/i.test(x));
   if(kind==='includegraphics')values=index.paths.filter(x=>/\.(pdf|png|jpe?g|eps)$/i.test(x));
   if(kind==='bibliography')values=index.paths.filter(x=>x.endsWith('.bib')).map(x=>x.slice(0,-4));
   if(kind==='addbibresource')values=index.paths.filter(x=>x.endsWith('.bib'));
  }
 }else if((m=line.match(/(?:^|[^\\])\\([A-Za-z]*)$/))){
  query='\\'+m[1];from=pos-query.length;values=[...completionCommands,...index.commands].map(x=>'\\'+x);type='command';tail=/^[A-Za-z]*/;
 }else return null;
 const options=[...new Set(values)].filter(x=>x.startsWith(query)&&x!==query).sort().slice(0,80).map(label=>({label,type}));
 if(!options.length)return null;
 return {from,to:pos+(source.slice(pos).match(tail)?.[0].length||0),options};
}


// Explicit math snippets; no automatic package installation.
export const MATH_SNIPPETS=Object.freeze([{"id":"frac","label":"分式（数学模式）","template":"\\frac{${a}}{${b}}"},{"id":"sqrt","label":"根式（数学模式）","template":"\\sqrt{${x}}"},{"id":"integral","label":"定积分（数学模式）","template":"\\int_{${a}}^{${b}} ${f(x)}\\,d${x}"},{"id":"sum","label":"求和（数学模式）","template":"\\sum_{${k}=1}^{${n}} ${a_k}"},{"id":"limit","label":"极限（数学模式）","template":"\\lim_{${x}\\to ${0}} ${f(x)}"},{"id":"equation","label":"独立公式","template":"\\begin{equation}\n\t${a=b}\n\\end{equation}"},{"id":"align","label":"多行对齐（amsmath）","template":"\\begin{align}\n\t${a} &= ${b} \\\\\n\t${c} &= ${d}\n\\end{align}"},{"id":"matrix","label":"矩阵（数学模式，amsmath）","template":"\\begin{pmatrix}\n\t${a} & ${b} \\\\\n\t${c} & ${d}\n\\end{pmatrix}"},{"id":"cases","label":"分段函数（数学模式，amsmath）","template":"\\begin{cases}\n\t${x}, & x\\ge 0 \\\\\n\t${-x}, & x<0\n\\end{cases}"},{"id":"theorem","label":"定理（须定义 theorem）","template":"\\begin{theorem}\n\t${Statement}\n\\end{theorem}"},{"id":"proof","label":"证明（amsthm）","template":"\\begin{proof}\n\t${Proof.}\n\\end{proof}"},{"id":"itemize","label":"项目列表","template":"\\begin{itemize}\n\t\\item ${Item}\n\\end{itemize}"}].map(Object.freeze));

const STRUCTURAL_LIMIT=256*1024;
const opaqueEnvs=new Set(['verbatim','verbatim*','Verbatim','lstlisting','minted','comment']);
function structuralLine(line){
 let out='';
 for(let i=0;i<line.length;i++){
  const ch=line[i];
  if(ch==='%'){out+=' '.repeat(line.length-i);break}
  if(ch==='\\'){
   const v=line.slice(i).match(/^\\verb\*?([^A-Za-z\s])/);
   if(v){const end=line.indexOf(v[1],i+v[0].length),stop=end<0?line.length:end+1;out+=' '.repeat(stop-i);i=stop-1;continue}
   out+=ch;if(i+1<line.length)out+=line[++i];continue;
  }
  out+=ch;
 }
 return out;
}
// Offset-preserving lexical check; skip uncertain files rather than diagnose macros.
export function environmentHints(source){
 if(typeof source!=='string'||source.length>STRUCTURAL_LIMIT||/\\(?:catcode|DefineVerbatimEnvironment|VerbatimEnvironment)(?![A-Za-z])/.test(source))return [];
 let offset=0,opaque='',stack=[],warnings=[];
 const add=(kind,item,message)=>{if(warnings.length<100)warnings.push({kind,name:item.name,from:item.from,to:item.to,message})};
 for(const raw of source.split('\n')){
  const line=structuralLine(raw);
  if(opaque){if(raw.trim()==='\\end{'+opaque+'}')opaque='';offset+=raw.length+1;continue}
  const opaqueStart=line.match(/\\begin\s*\{(verbatim\*?|Verbatim|lstlisting|minted|comment)\}/);
  if(opaqueStart){if(!line.includes('\\end{'+opaqueStart[1]+'}'))opaque=opaqueStart[1];offset+=raw.length+1;continue}
  const match=line.match(/^([ \t]*)\\(begin|end)\{([A-Za-z][A-Za-z0-9*_-]*)\}[ \t\r]*$/);
  // Inline delimiters may be paired with standalone ones; avoid false positives.
  if(!match&&/\\(?:begin|end)\s*\{/.test(line))return [];
  if(match&&!opaqueEnvs.has(match[3])){
   const item={name:match[3],from:offset+match[1].length,to:offset+line.trimEnd().length};
   if(match[2]==='begin')stack.push(item);
   else{
    let index=stack.length-1;while(index>=0&&stack[index].name!==item.name)index--;
    if(index<0)add('unexpected-end',item,'静态提示：未在当前文件找到对应的 begin；可能跨文件或由宏生成。');
    else{for(const open of stack.splice(index+1))add('missing-end',open,'静态提示：在外层环境结束前未找到 end{'+open.name+'}。');stack.pop()}
   }
  }
  offset+=raw.length+1;
 }
 for(const open of stack)add('missing-end',open,'静态提示：当前文件未找到 end{'+open.name+'}；可能跨文件或由宏生成。');
 return warnings;
}
export function environmentCloseEdit(source,pos){
 if(typeof source!=='string'||source.length>STRUCTURAL_LIMIT||!Number.isInteger(pos)||pos<0||pos>source.length)return null;
 const start=source.lastIndexOf('\n',pos-1)+1,line=source.slice(start,pos),m=line.match(/^([ \t]*)\\begin\{([A-Za-z][A-Za-z0-9*_-]*)\}$/);
 if(!m||opaqueEnvs.has(m[2])||['array','tabular','tabularx','minipage','document','tikzpicture'].includes(m[2]))return null;
 const after=source.slice(pos);
 if(!/^[ \t\r]*(?:\n|$)/.test(after))return null;
 const rest=after.trim();
 if(rest&&!/^\\end\{[A-Za-z][A-Za-z0-9*_-]*\}(?:[ \t]*(?:\r?\n|$))/.test(rest))return null;
 if(!environmentHints(source).some(x=>x.kind==='missing-end'&&x.name===m[2]&&x.from===start+m[1].length))return null;
 const insert='\n'+m[1]+'  '+'\n'+m[1]+'\\end{'+m[2]+'}';
 return {from:pos,to:pos,insert,cursor:pos+1+m[1].length+2};
}
