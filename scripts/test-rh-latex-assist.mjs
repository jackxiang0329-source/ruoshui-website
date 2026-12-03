import assert from 'node:assert/strict';
import {suggestions,closeEnvironment,lintTex,projectKeyContext,projectKeySuggestions,projectResourceContext,projectResourceSuggestions} from '../cloudflare-rh/src/latex-assist.js';
const f=suggestions('\\fr',3).find(x=>x.label==='\\frac');
assert.equal(f.insert,'frac{}{}');assert.equal(f.from,1);assert.equal(f.caret,5);
assert.equal(suggestions('\\fr{x}',3)[0].insert,'frac');
assert.deepEqual(suggestions('% \\fr',5),[]);
assert.deepEqual(suggestions('\\\\fr',4),[]);
assert.ok(suggestions('\\begin{ali',10).some(x=>x.label==='align'&&x.insert==='align}'));
assert.equal(closeEnvironment('\\begin{proof}',13).insert,'\n  \n\\end{proof}');
assert.equal(closeEnvironment('% \\begin{proof}',15),null);
assert.equal(closeEnvironment('\\begin{proof}\\end{proof}',13),null);
assert.deepEqual(lintTex('\\begin{document}\n\\frac{a}{b}\n% }\n\\verb|{| \\{ \n\\begin{verbatim}\n{{\\end{foo}\n\\end{verbatim}\n\\end{document}'),[]);
assert.equal(lintTex('a\n{x')[0].line,2);
assert.ok(lintTex('\\begin{proof}\\end{lemma}').length>=1);
assert.equal(lintTex('x}')[0].line,1);
assert.equal(lintTex('\\begin{equation}')[0].line,1);
console.log('Local LaTeX completion, environment insertion and conservative lint checks passed.');

const apply=(source,item)=>source.slice(0,item.from)+item.insert+source.slice(item.to);
const mid='\\frac{x}{y}';
assert.equal(apply(mid,suggestions(mid,3).find(x=>x.label==='\\frac')),mid);
const optional='\\includegraphics[width=2cm]{a}';
assert.equal(apply(optional,suggestions(optional,4).find(x=>x.label==='\\includegraphics')),optional);
const env='\\begin{align*}';
assert.equal(apply(env,suggestions(env,10).find(x=>x.label==='align*')),env);
const plain='\\begin{verbatim}\n\\fr';
assert.deepEqual(suggestions(plain,plain.length),[]);
const opaque='\\begin{minted}{tex}\n\\end{minted} in an example\n\\fr';
assert.deepEqual(suggestions(opaque,opaque.length),[]);
const literal='\\begin{Verbatim}\n\\fr\n\\end{Verbatim}\n\\fr';
assert.ok(suggestions(literal,literal.length).some(x=>x.label==='\\frac'));
const verb='\\verb|\\fr| and \\fr';
assert.deepEqual(suggestions(verb,9),[]);
assert.ok(suggestions(verb,verb.length).some(x=>x.label==='\\frac'));
const percent='\\verb|%| \\fr';
assert.ok(suggestions(percent,percent.length).some(x=>x.label==='\\frac'));
const esc='\\% \\fr';
assert.ok(suggestions(esc,esc.length).some(x=>x.label==='\\frac'));
assert.equal(closeEnvironment('\\begin{proof}\ntext\n\\end{proof}',13),null);
assert.equal(closeEnvironment('\\begin{proof} text',13),null);
const verbBegin='\\verb|\\begin{proof}';
assert.equal(closeEnvironment(verbBegin,verbBegin.length),null);
const codeBegin='\\begin{verbatim}\n\\begin{proof}';
assert.equal(closeEnvironment(codeBegin,codeBegin.length),null);
assert.ok(closeEnvironment('\\begin{proof}\n% \\end{proof}',13));
const nested='\\begin{proof}\n\\begin{lemma}\n\\end{lemma}\n\\end{proof}';
assert.equal(closeEnvironment(nested,13),null);
console.log('Full-token completion and literal-context environment regression passed.');

const keyRows=[
 {kind:'label',key:'thm:main',path:'chapters/a.tex',line:3},
 {kind:'label',key:'thm:main',path:'chapters/b.tex',line:7},
 {kind:'label',key:'thm:next',path:'main.tex',line:9},
 {kind:'bib',key:'thm:main',path:'refs.bib',line:1},
 {kind:'bib',key:'knuth1984',path:'refs.bib',line:5},
 {kind:'reference',key:'thm:missing',path:'main.tex',line:10}
];
const incomplete='\\eqref{thm:';
assert.deepEqual(projectKeySuggestions(incomplete,incomplete.length,keyRows).map(x=>x.label),['thm:main','thm:next']);
const middle='\\ref{thm:old} after';
assert.equal(apply(middle,projectKeySuggestions(middle,9,keyRows)[0]),'\\ref{thm:main} after');
const citeSlot='\\cite[see][p. 1]{knuth1984, thm:}';
const citeChoices=projectKeySuggestions(citeSlot,citeSlot.length-1,keyRows);
assert.equal(citeChoices.length,1);
assert.equal(apply(citeSlot,citeChoices[0]),'\\cite[see][p. 1]{knuth1984, thm:main}');
const crefSlot='\\cref{thm:main, thm:';
assert.deepEqual(projectKeySuggestions(crefSlot,crefSlot.length,keyRows).map(x=>x.label),['thm:next']);
const cites='\\cite{knuth1984, ';
assert.deepEqual(projectKeySuggestions(cites,cites.length,keyRows).map(x=>x.label),['thm:main']);
for(const s of ['% \\ref{thm:','\\\\ref{thm:','\\verb|\\ref{thm:','\\begin{minted}{tex}\n\\ref{thm:','\\label{thm:','\\ref{a,b','\\ref{a b','\\ref{'+ 'a'.repeat(241)]){
 assert.equal(projectKeyContext(s,s.length),null);
}
const cr='% old comment\r\\ref{thm:';
assert.equal(projectKeyContext(cr,cr.length).kind,'label');
assert.equal(projectKeyContext(incomplete,-1),null);
assert.equal(projectKeyContext(incomplete,incomplete.length+1),null);
assert.equal(projectKeySuggestions('\\ref{',5,Array.from({length:100},(_,i)=>({kind:'label',key:'k'+i,path:'a.tex',line:1}))).length,30);
assert.deepEqual(projectKeySuggestions('\\cite{',6,[{kind:'bib',key:'x%y'}]),[]);
console.log('Project reference and citation key completion regression passed.');

const resourcePaths=['chapters/第一章.tex','chapters/second.tex','local/amsmath.sty','local/elegantbook.cls','figures/plot.pdf','figures/plot.png','refs/main.bib','styles/math.bst','../outside.tex','bad name.tex','/root.tex','figure.svg'];
const resourceCatalog=[{name:'amsmath',category:'Package'},{name:'ctex',category:'Package'},{name:'collection-mathscience',category:'Collection'},{name:'../bad',category:'Package'}];
const resourceChoices=(s,at=s.length)=>projectResourceSuggestions(s,at,resourcePaths,resourceCatalog);
assert.deepEqual(resourceChoices('\\input{chapters/').map(x=>x.label),['chapters/second.tex','chapters/第一章.tex']);
assert.equal(resourceChoices('\\include{chapters/第')[0].insert,'chapters/第一章');
assert.deepEqual(resourceChoices('\\usepackage{').map(x=>x.label),['local/amsmath','amsmath','ctex']);
assert.ok(resourceChoices('\\usepackage{ams')[0].description.includes('不保证'));
assert.deepEqual(resourceChoices('\\usepackage[foo]{amsmath, ct').map(x=>x.label),['ctex']);
assert.equal(resourceChoices('\\documentclass{local/')[0].insert,'local/elegantbook');
assert.equal(resourceChoices('\\documentclass{ctexb')[0].insert,'ctexbook');
assert.equal(resourceChoices('\\bibliography{refs/')[0].insert,'refs/main');
assert.equal(resourceChoices('\\addbibresource{refs/')[0].insert,'refs/main.bib');
assert.equal(resourceChoices('\\bibliographystyle{styles/')[0].insert,'styles/math');
assert.deepEqual(resourceChoices('\\includegraphics[width=2cm]{figures/').map(x=>x.insert),['figures/plot.pdf','figures/plot.png']);
const resMid='\\input{chapters/old.tex} tail';
assert.equal(apply(resMid,resourceChoices(resMid,16)[0]),'\\input{chapters/second.tex} tail');
for(const s of ['% \\input{chapters/','\\\\input{chapters/','\\verb|\\input{chapters/','\\begin{minted}{tex}\n\\input{chapters/','\\input{../','\\input{/','\\include{a,b','\\input{bad name','\\input{'+ 'a'.repeat(241)])assert.equal(projectResourceContext(s,s.length),null);
assert.equal(projectResourceSuggestions('\\usepackage{',12,[],Array.from({length:100},(_,i)=>({category:'Package',name:'pkg'+i}))).length,30);
assert.equal(projectResourceSuggestions('\\input{',7,['../bad.tex','/bad.tex','a//b.tex','a/../b.tex','bad name.tex']).length,0);
console.log('Project resource completion, catalog hints and path safety regression passed.');

const installedFiles=[
 {name:'amsmath.sty',package:'amsmath',revision:2,present:true},
 {name:'ctexbook.cls',package:'ctex',revision:3,present:true},
 {name:'missing.sty',package:'missing',revision:1,present:false},
 {name:'ambiguous.sty',package:'one',revision:1,present:true},
 {name:'ambiguous.sty',package:'two',revision:1,present:false},
 {name:'plain.bst',package:'bibtex',revision:4,present:true}
];
const fileHint=(s,paths=[])=>projectResourceSuggestions(s,s.length,paths,resourceCatalog,installedFiles);
assert.deepEqual(fileHint('\\usepackage{').map(x=>x.label),['amsmath']);
assert.ok(fileHint('\\usepackage{ams')[0].description.includes('离线报告'));
assert.equal(fileHint('\\usepackage{ams',['amsmath.sty'])[0].description,'工程文件 · amsmath.sty');
assert.deepEqual(fileHint('\\usepackage{missing'),[]);
assert.deepEqual(fileHint('\\usepackage{amb'),[]);
assert.deepEqual(fileHint('\\documentclass{').map(x=>x.label),['ctexbook']);
assert.deepEqual(fileHint('\\bibliographystyle{').map(x=>x.label),['plain']);
assert.deepEqual(projectResourceSuggestions('\\usepackage{',12,[],resourceCatalog,[]),[]);


// A fake inline closing marker does not terminate opaque content.
const hidden='\\begin{comment}\r\\end{comment} example\r\\fr';
assert.deepEqual(suggestions(hidden,hidden.length),[]);
assert.equal(closeEnvironment('\\begin{comment}\n\\begin{proof}',29),null);
const afterOpaque='\\begin{comment}\r\\end{comment}\r\\fr';
assert.ok(suggestions(afterOpaque,afterOpaque.length).some(x=>x.label==='\\frac'));
assert.deepEqual(lintTex('\\begin{verbatim}\r\\end{verbatim} example { }\r}\r\\end{verbatim}'),[]);
assert.equal(lintTex('甲\r乙\r\n}')[0].line,3);
const hiddenKey='\\begin{comment}\n\\ref{thm:';
assert.equal(projectKeyContext(hiddenKey,hiddenKey.length),null);
