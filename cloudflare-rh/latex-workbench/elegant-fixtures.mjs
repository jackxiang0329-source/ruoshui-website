// Original RHMath acceptance document; the class itself is never substituted or edited.
export function elegantFixture(name){
 if(!['elegantbook','elegantnote','elegantpaper'].includes(name))throw Error('未知 Elegant 类');
 const chapter=name==='elegantbook'?'\\tableofcontents\n\\chapter{数学预备知识}\n':'';
 return '\\documentclass[lang=cn,math=cm,chinesefont=ctexfont,bibend=biber]{'+name+'}\n'+
 '\\title{数学编译验收}\n\\author{RHMath}\n\\addbibresource{references.bib}\n\\begin{document}\n\\maketitle\n'+chapter+
 '\\section{不等式与证明}\n中文数学验收 RHMathElegantAcceptance。\n\\input{sections/proof}\n'+
 '由式~\\eqref{eq:basic}可知，参见\\cite{knuth1984}。\n\\printbibliography\n\\end{document}\n';
}
export const proof='\\begin{equation}\\label{eq:basic}\na^2+b^2\\geq 2ab.\n\\end{equation}\nProofMarker: $(a-b)^2\\geq0$.\n';
export const references='@book{knuth1984,\n  author={Donald E. Knuth},\n  title={The TeXbook},\n  year={1984},\n  publisher={Addison-Wesley}\n}\n';
