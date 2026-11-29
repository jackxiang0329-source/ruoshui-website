import assert from 'node:assert/strict';
import {starter,inspectProject,logWarnings,pdfValid} from '../cloudflare-rh/src/latex-starters.js';
for(const key of ['paper','book','notes','tikz','custom','elegantnote','elegantpaper']){
 const p=starter(key);assert.match(p.main,/\\documentclass/);assert.match(p.main,/\\end\{document\}/);
 assert.ok(['pdflatex','xelatex'].includes(p.engine));
 const paths=['main.tex',...p.files.map(x=>x[0])];
 const notes=inspectProject([['main.tex',p.main],...p.files],paths);
 if(['custom','elegantnote','elegantpaper'].includes(key))assert.ok(notes.some(x=>x.text.includes((key==='custom'?'elegantbook':key)+'.cls')));
 else assert.ok(!notes.some(x=>x.kind==='dependency'),JSON.stringify(notes));
}
assert.throws(()=>starter('constructor'));
assert.equal(inspectProject([['main.tex','% \\input{ignored}\n\\begin{verbatim}\n\\input{ignored}\n\\end{verbatim}\n\\input{parts/a}']],['main.tex','parts/a.tex']).length,0);
assert.equal(inspectProject([['main.tex','\\input{missing}']],['main.tex'])[0].kind,'dependency');
assert.equal(inspectProject([['main.tex','\\addbibresource{refs.bib}']],['main.tex','refs.bib'])[0].kind,'tool');
assert.equal(logWarnings('Missing character: x\nThere were undefined references.\nOverfull \\hbox').length,3);
const e=new TextEncoder();assert.equal(pdfValid(e.encode('%PDF-1.7\n'+'x'.repeat(200)+'\n%%EOF\n')),true);
assert.equal(pdfValid(e.encode('%PDF-1.7\n'+'x'.repeat(200))),false);
assert.equal(pdfValid(e.encode('<html>not pdf</html>')),false);
console.log('RHMath starter projects, advisory checks and PDF completeness validation passed.');

assert.ok(inspectProject([['main.tex','\\bibliography{refs}']],['main.tex','refs.bib']).some(x=>x.text.includes('传统 BibTeX')));
assert.ok(inspectProject([['main.tex','\\usepackage[backend=bibtex]{biblatex}']],['main.tex']).some(x=>x.text.includes('BibTeX 后端')));
assert.ok(inspectProject([['main.tex','\\usepackage{biblatex}']],['main.tex']).some(x=>x.text.includes('默认 Biber')));
assert.equal(inspectProject([['main.tex','% \\bibliography{refs}']],['main.tex']).length,0);
