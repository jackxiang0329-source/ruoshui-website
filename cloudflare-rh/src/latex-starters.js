import {logExcerpt,LOG_LIMIT} from './latex-log.js';
import {bibliographyLogReport,verifiedPassEvidence,resultQualityWarnings} from '../latex-workbench/quick/busytex-contract.mjs';
import {activeTex,literalReferences} from './latex-source-plan.js';
import {missingResources,missingFonts,nativeFontRuntimeFailure,runtimeCapacityFailure} from '../latex-workbench/quick/busytex-contract.mjs';
// Original starter projects, not distributions of third-party Elegant classes.
const cjk=String.raw`\usepackage{CJKutf8}
\usepackage{amsmath,amssymb,amsthm,mathtools}
\usepackage[a4paper,margin=25mm]{geometry}
\usepackage{graphicx,xcolor}
\newtheorem{theorem}{Theorem}
\newtheorem{lemma}[theorem]{Lemma}
\newtheorem{definition}[theorem]{Definition}
`;
const proof=String.raw`\section{基本不等式}
\begin{theorem}
任意实数 $a,b$ 满足
\begin{equation}\label{eq:basic}
2ab\le a^2+b^2.
\end{equation}
\end{theorem}
\begin{proof}
由 $(a-b)^2\ge 0$ 展开可得。
\end{proof}
`;
const wrap=(kind,body)=>'\\documentclass[11pt,a4paper]{'+kind+'}\n'+cjk+'\\begin{document}\n\\begin{CJK*}{UTF8}{gbsn}\n'+body+'\n\\end{CJK*}\n\\end{document}\n';
// Original portable Chinese book starter. Not an Elegant class or a substitute for it.
function chineseBook(){
 return {engine:'xelatex',main:String.raw`% !TeX program = xelatex
\documentclass[UTF8,fontset=fandol,openany]{ctexbook}
\usepackage{amsmath,amssymb,amsthm}
\usepackage[a4paper,margin=25mm]{geometry}
\newtheorem{theorem}{定理}[chapter]
\renewcommand{\proofname}{证明}
\title{中文数学书稿}
\author{作者}
\date{}
\begin{document}
\maketitle
\tableofcontents
\chapter{基本不等式}
\input{chapters/chapter01}
\chapter{练习}
由式~\eqref{eq:basic} 得到基本不等式。
\end{document}
`,files:[['chapters/chapter01.tex',String.raw`\section{平方与证明}
RHMathChineseBookMarker 中文数学证明。
\begin{theorem}
对任意实数 $a,b$，有
\begin{equation}\label{eq:basic}
a^2+b^2\geq 2ab.
\end{equation}
\end{theorem}
\begin{proof}
由 $(a-b)^2\geq 0$ 展开即得。
\end{proof}
`]]};
}

const sources={
 ctexbook:chineseBook,
 paper:()=>({engine:'pdflatex',main:wrap('article',String.raw`\title{数学研究论文}
\author{作者}
\date{}
\maketitle
\begin{abstract}
本文说明一项基础数学结论及其证明。
\end{abstract}
\input{sections/proof}
\section{参考文献}
\begin{thebibliography}{9}
\bibitem{example} 示例文献，请替换为实际来源。
\end{thebibliography}`),files:[['sections/proof.tex',proof]]}),
 book:()=>({engine:'pdflatex',main:wrap('book',String.raw`\title{数学讲义}
\author{作者}
\date{}
\maketitle
\tableofcontents
\chapter{预备知识}
\input{chapters/chapter01}
\chapter{习题}
请证明式~\eqref{eq:basic}。`),files:[['chapters/chapter01.tex',proof]]}),
 notes:()=>({engine:'pdflatex',main:wrap('article',String.raw`\section*{数学竞赛讲义}
\input{sections/proof}
\section{练习}
\begin{enumerate}
\item 证明 $x^2+1\ge 2x$。
\item 讨论取等条件。
\end{enumerate}`),files:[['sections/proof.tex',proof]]}),
 tikz:()=>({engine:'pdflatex',main:String.raw`\documentclass[11pt,a4paper]{article}
\usepackage{amsmath,tikz}
\begin{document}
\section*{A mathematical diagram}
\begin{tikzpicture}[scale=1.2]
\draw[->] (-2,0)--(2,0) node[right]{$x$};
\draw[->] (0,-1)--(0,3) node[above]{$y$};
\draw[domain=-1.5:1.5,smooth,blue] plot (\x,{\x*\x});
\node at (1.4,2.7){$y=x^2$};
\end{tikzpicture}
\end{document}
`,files:[]}),
 custom:()=>({engine:'xelatex',main:String.raw`% !TeX program = xelatex
% 用户须自行提供合法取得的 ElegantBook 类、字体和依赖；此处仅为入口示例。
% 主站不内置 Biber；此新模板选择 BibTeX，并明确使用 Fandol 中文字体。
\PassOptionsToPackage{fontset=fandol}{ctex}
\documentclass[lang=cn,math=cm,chinesefont=ctexfont,bibend=bibtex]{elegantbook}
\title{数学研究书稿}
\author{作者}
\begin{document}
\maketitle
\tableofcontents
\chapter{预备知识}
\section{基本不等式}
\[
2ab\le a^2+b^2.
\]
\end{document}
`,files:[]})
};
for(const [key,title] of [['elegantnote','数学讲义'],['elegantpaper','数学研究论文']])sources[key]=()=>{const p=sources.custom();return {...p,main:p.main.replaceAll('ElegantBook',key==='elegantnote'?'ElegantNote':'ElegantPaper').replace('{elegantbook}','{'+key+'}').replace('数学研究书稿',title).replace('\\chapter{预备知识}\n','')}};
export function starter(key){
 if(!Object.hasOwn(sources,key))throw Error('未知工程模板');
 return sources[key]();
}
// Advisory only: TeX macros, graphicspath and package-provided files are not statically resolvable.
// Collect only literal backend declarations, across the supplied reachable sources.
// Conditional branches and macro-built options cannot be resolved statically.
function backendOptions(options){
 return options.split(',').map(x=>x.trim()).filter(x=>/^backend\s*=/.test(x)).map(x=>x.replace(/^backend\s*=\s*/,'').trim());
}
function bibliographyBackend(sources){
 const values=new Set();
 for(const [,src] of sources){
  for(const m of src.matchAll(/\\(?:usepackage|RequirePackage|RequirePackageWithOptions)\s*(?:\[([^\]]*)\]\s*)?\{([^{}]+)\}/g)){
   if(m[2].split(',').some(x=>x.trim()==='biblatex'))for(const v of backendOptions(m[1]||''))values.add(v);
  }
  for(const m of src.matchAll(/\\PassOptionsToPackage\s*\{([^{}]+)\}\s*\{biblatex\}/g))for(const v of backendOptions(m[1]))values.add(v);
  const cls=src.match(/\\documentclass\s*(?:\[([^\]]*)\]\s*)?\{elegant(?:book|note|paper)\}/i);
  if(cls){
   const selected=(cls[1]||'').split(',').map(x=>x.trim()).filter(x=>/^(?:biber|bibtex|bibend\s*=)/.test(x)).at(-1)||'biber';
   values.add(selected.replace(/^bibend\s*=\s*/,'').trim());
  }
 }
 return values.size===0?'biber':values.size===1&&['bibtex','biber'].includes([...values][0])?[...values][0]:'unknown';
}
export function inspectProject(sources,paths){
 const known=new Set(paths),notes=[],seen=new Set();
 const push=(kind,file,text)=>{const id=kind+file+text;if(!seen.has(id)&&notes.length<40){seen.add(id);notes.push({kind,file,text})}};
 const activeSources=sources.map(([file,raw])=>[file,activeTex(raw)]),backend=bibliographyBackend(activeSources);
 for(const [file,src] of activeSources){
  const doc=src.match(/\\documentclass\s*(?:\[[^\]]*\]\s*)?\{([^{}]+)\}/);
  if(doc&&/^elegant(?:book|note|paper)$/i.test(doc[1])){
   if(!known.has(doc[1]+'.cls'))push('dependency',file,'未随工程提供 '+doc[1]+'.cls；需要实际引擎宏包或自行添加合法模板依赖。');
   const options=doc[0].match(/\[([^\]]*)\]/)?.[1]||'';
   const selected=options.split(',').map(x=>x.trim()).filter(x=>/^(?:biber|bibtex|bibend\s*=)/.test(x)).at(-1)||'biber';
   if(/^(?:bibtex|bibend\s*=\s*bibtex)$/.test(selected))push('tool',file,'Elegant 显式选择 BibTeX；上游可尝试执行，biblatex 组合和原版字体仍需实编验收。');
   else push('tool',file,'Elegant 默认使用 Biber，或文献后端未明确识别；主站不内置 Biber，请使用高级编译器。已有原稿不会自动更改后端。');
   push('font',file,'原版 Elegant 需要 '+(/^elegantbook$/i.test(doc[1])?'TeXGyreTermesX':'TeX Gyre Termes')+' 与 TeX Gyre Heros 的完整字体族；中文 Fandol 不能代替这些字体。');
  }
  for(const {command,name} of literalReferences(src)){
   const ext=['input','include','subfile'].includes(command)?['','.tex']:command==='includegraphics'?['','.pdf','.png','.jpg','.jpeg','.eps']:['bibliography','addbibresource'].includes(command)?['','.bib']:null;
   // External classes, packages and bibliography styles may be supplied by TeX Live.
   if(ext&&!ext.some(x=>known.has(name+x)))push('dependency',file,'未找到明确匹配的 '+command+' 资源：'+name+'（可能由搜索路径或宏包提供）。');
  }
  if(/\\(?:printbibliography|addbibresource)\b|\\(?:usepackage|RequirePackage|RequirePackageWithOptions)\s*(?:\[[^\]]*\]\s*)?\{[^{}]*\bbiblatex\b/.test(src)){
   push('tool',file,backend==='bibtex'?'检测到 biblatex 的 BibTeX 后端；主站上游支持自动 BibTeX，但该组合仍需实编核对。':backend==='unknown'?'biblatex 后端声明存在冲突或无法静态识别，请核对宏包选项与条件分支。主站不内置 Biber。':'检测到 biblatex；默认 Biber 或显式 Biber 不随主站引擎提供。请使用高级编译器或提供兼容的预生成 .bbl；不要自动改写后端。');
  }
  if(/\\(?:bibliography|bibliographystyle)\s*\{/.test(src))push('tool',file,'检测到传统 BibTeX；上游可自动执行并多轮编译，实际文献与引用仍需核对 PDF 和日志。');
  if(/\\(?:makeindex|printindex)\b/.test(src))push('tool',file,'检测到索引；MakeIndex 实际执行尚未验收。');
  if(/\\(?:tableofcontents|listoffigures|listoftables|eqref|ref|cite)\b/.test(src))push('rerun',file,'目录、交叉引用或引用可能需要多轮编译；以最终日志为准。');
 }
 return notes;
}
// A valid PDF is not evidence that every TeX pass was clean. Logs can include
// earlier passes; report observed problems without guessing which pass is final.
export function assessCompileLog(log,error='',engineTrace=''){
 const excerpt=logExcerpt(log,LOG_LIMIT),s=excerpt.text,out=[];
 if(!s.trim())out.push('引擎未返回日志，无法核验');
 if(excerpt.truncated||s.split(/\r\n|\r|\n/).includes('[RHMath：中间日志已省略]'))out.push('日志截断，无法完整核验');
 if(String(error||'').trim())out.push('引擎同时返回错误信息');
 const evidence=[s,logExcerpt(error,12000).text,logExcerpt(engineTrace,56000).text];
 if(evidence.some(nativeFontRuntimeFailure))out.push('底层字体初始化失败');
 if(evidence.some(runtimeCapacityFailure))out.push('底层内存或容量故障');
 if(/^\s*!\s*\S|^\s*(?:"[^"\r\n]+"|[^:\r\n]+):\d+:\s*(?:LaTeX Error:|(?:Package|Class) [^\r\n]+ Error:|Undefined control sequence|Emergency stop|Fatal error|Missing [^\r\n]+ inserted)/im.test(s))out.push('日志记录 TeX 错误');
 if(/Missing character:/i.test(s))out.push('字体缺字');
 if(/fontspec(?:\s+Error|[^\r\n]{0,80}error:)|font[^\r\n]{0,180}(?:cannot be found|not found|not loadable)|Font shape[^\r\n]*undefined/i.test(s))out.push('字体加载或替换问题');
 if(/(?:undefined (?:references|citations)|(?:reference|citation)[^\n]*undefined|There were undefined)/i.test(s))out.push('未解析的引用或文献');
 if(/Rerun to get cross-references right|Label\(s\) may have changed|Please \(re\)run|Please rerun|Rerun LaTeX|Please run (?:Biber|BibTeX|MakeIndex)|(?:BibTeX|Biber|MakeIndex) (?:failed|did not produce)|No file [^\r\n]+\.(?:bbl|ind)\./i.test(s))out.push('建议再次编译或运行文献工具');
 if(missingResources(s).length)out.push('存在缺失文件或文献资源');
 if(missingFonts(s).length&&!out.includes('字体加载或替换问题'))out.push('字体加载或替换问题');
 const bibliography=bibliographyLogReport(s);
 if(bibliography.counts.missing&&!out.includes('未解析的引用或文献'))out.push('未解析的引用或文献');
 if(bibliography.counts.duplicate)out.push('文献键重复');
 if(bibliography.counts.backendError)out.push('文献后端错误');
 if(bibliography.counts.backendWarning)out.push('文献后端警告');
 if(bibliography.counts.rerun&&!out.includes('建议再次编译或运行文献工具'))out.push('建议再次编译或运行文献工具');
 if(bibliography.requiresReview&&bibliography.evidenceLimited&&!out.includes('日志截断，无法完整核验'))out.push('文献日志证据不完整，需人工核验');
 const blocking=out.length>0||bibliography.requiresReview;
 if(/Overfull \\[hv]box/i.test(s))out.push('版面溢出');
 return {warnings:out,reusable:!blocking};
}
// Only a verified same-runtime pass transcript can settle aggregate early
// reference/rerun notices. Never relax the legacy or native log contract.
export function assessCompileResult(result,{unified=false}={}){
 const baseline=assessCompileLog(result?.log,result?.error,result?.engineTrace);
 if(!unified||result?.success!==true)return baseline;
 const evidence={success:true,log:result.log,error:result.error,engineTrace:result.engineTrace,logs:result.qualityPasses};
 if(!verifiedPassEvidence(evidence))return baseline;
 const shared=resultQualityWarnings(evidence);
 const settled=new Set(['未解析的引用或文献','建议再次编译或运行文献工具']);
 const transient=new Set(['references','citations','rerun']);
 const hasTransient=shared.some(w=>transient.has(w.code));
 const retained=baseline.warnings.filter(w=>hasTransient||!settled.has(w));
 // Require both contracts. Shared hard faults never disappear even if the
 // legacy summary would not recognize their source channel.
 const warnings=[...new Set([...retained,...shared.filter(w=>w.code!=='layout').map(w=>w.message)])];
 if(shared.some(w=>w.code==='layout')&&!warnings.includes('版面溢出'))warnings.push('版面溢出');
 return {warnings,reusable:!warnings.some(w=>w!=='版面溢出')&&!shared.some(w=>w.code!=='layout')};
}
export function logWarnings(log){return assessCompileLog(log).warnings}
export function pdfValid(value){
 const data=value instanceof ArrayBuffer?new Uint8Array(value):value;
 if(!(data instanceof Uint8Array)||data.length<100)return false;
 if(String.fromCharCode(...data.subarray(0,5))!=='%PDF-')return false;
 return /%%EOF\s*$/.test(String.fromCharCode(...data.subarray(-2048)));
}
