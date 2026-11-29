// Original portable Chinese book starter. Not an Elegant class or a substitute for it.
export function chineseBook(){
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
