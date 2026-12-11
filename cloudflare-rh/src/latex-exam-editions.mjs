import {logExcerpt} from './latex-log.js';
// Explicit, local-only exam publishing inputs. No extraction from an existing
// project and no attempt to redact arbitrary TeX, PDF metadata or attachments.
const MAX_FRAGMENT=512*1024;
const encoder=new TextEncoder();
export function examEditionEntries({title,questions,solutions},edition){
 if(edition!=='questions'&&edition!=='solutions')throw Error('无效的出版版本。');
 if(typeof title!=='string'||!title.trim()||title.length>80||/[\\{}%$&#_^~\x00-\x1f\x7f]/.test(title))throw Error('标题须为 1—80 个普通文字，不含 TeX 特殊字符。');
 function fragment(value,label){
  if(typeof value!=='string'||!value.trim())throw Error(label+'不能为空。');
  const bytes=encoder.encode(value);
  if(bytes.length>MAX_FRAGMENT)throw Error(label+'超过 512 KiB。');
  return bytes;
 }
 const questionBytes=fragment(questions,'试题正文');
 const answerBytes=edition==='solutions'?fragment(solutions,'解析正文'):null;
 const label=edition==='questions'?'试题版':'解析版';
 const main=String.raw`\documentclass[UTF8,fontset=fandol,a4paper,12pt]{ctexart}
\usepackage{amsmath,amssymb,amsthm,geometry,fancyhdr,tikz}
\geometry{margin=25mm,headheight=16pt}
\pagestyle{fancy}\fancyhf{}
\fancyhead[L]{${title.trim()}}\fancyhead[R]{${label}}
\fancyfoot[C]{\thepage}
\setlength{\parindent}{0pt}
\begin{document}
\begin{center}
{\LARGE\bfseries ${title.trim()}}\par\medskip
{\large ${label}}\par
\rule{0.85\linewidth}{0.6pt}
\end{center}
\input{sections/questions.tex}
`+(answerBytes?String.raw`\clearpage
\section*{参考解析}
\input{sections/solutions.tex}
`:'')+String.raw`\end{document}
`;
 const entries=[['main.tex',encoder.encode(main)],['sections/questions.tex',questionBytes]];
 if(answerBytes)entries.push(['sections/solutions.tex',answerBytes]);
 return entries;
}

// The caller supplies a fresh compile session; never use the current project's
// files, output cache, or SyncTeX state. A late result cannot be published.
export async function compileExamEdition(input,edition,{run,signal,isCurrent,validPdf,assessLog}){
 const current=()=>{signal.throwIfAborted();if(!isCurrent())throw Error('试卷快照已失效。')};
 current();
 const entries=examEditionEntries(input,edition);
 const source=new TextDecoder('utf-8',{fatal:true}).decode(entries[0][1]);
 const additionalFiles=Object.fromEntries(entries.slice(1));
 const result=await run({source,engine:'xelatex',mainFile:'main.tex',additionalFiles,arphic:false});
 current();
 const log=String(result?.log||'');
 const trace=String(result?.engineTrace||'');
 const quality=assessLog(log,result?.error,trace);
 // Keep the real engine callback distinct from the TeX log; bound display independently.
 const evidence=log.slice(-16000)+(trace?'\n\n[引擎回调（独立节选）]\n'+logExcerpt(trace,56000).text:'');
 if(!result?.success||!(result.pdf instanceof Uint8Array)||!validPdf(result.pdf)){
  return {edition,outcome:'failed',error:String(result?.error||'引擎未返回有效 PDF').slice(0,2000),log:evidence,warnings:quality.warnings};
 }
 if(result.pdf.byteLength>30*1024*1024)throw Error('试卷 PDF 超过 30 MiB 下载上限。');
 return {edition,outcome:quality.warnings.length?'review':'compiled',pdf:new Uint8Array(result.pdf),log:evidence,warnings:quality.warnings};
}

// Two independent, page-local result slots. Title/questions changes invalidate
// both; an answer-only edit invalidates only the solutions edition.
export function createExamResultStore(){
 const editions=['questions','solutions'];
 const slots=new Map(editions.map(edition=>[edition,{token:null,result:null}]));
 function slot(edition){if(!slots.has(edition))throw Error('无效的出版版本。');return slots.get(edition)}
 function clear(edition){const s=slot(edition);s.token=null;s.result=null}
 function begin(edition){const s=slot(edition);const token=Object.freeze({edition});s.token=token;s.result=null;return token}
 function current(token){return !!token&&slots.has(token.edition)&&slot(token.edition).token===token}
 function publish(token,result){
  if(!current(token))return false;
  if(!result||result.edition!==token.edition||!['compiled','review'].includes(result.outcome)||!(result.pdf instanceof Uint8Array)||!result.pdf.length||result.pdf.byteLength>30*1024*1024)throw Error('无效的试卷结果。');
  const s=slot(token.edition);
  s.result={edition:result.edition,outcome:result.outcome,bytes:result.pdf,warnings:[...result.warnings]};
  // A completed token is single-use, even if a result is delivered twice.
  s.token=null;
  return true;
 }
 return {begin,current,publish,get:edition=>slot(edition).result,clear,
  invalidate(field){if(field==='solutions')clear('solutions');else if(field==='title'||field==='questions')for(const edition of editions)clear(edition);else throw Error('未知试卷输入。')},
  clearAll(){for(const edition of editions)clear(edition)}};
}
