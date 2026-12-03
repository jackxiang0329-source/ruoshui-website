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
