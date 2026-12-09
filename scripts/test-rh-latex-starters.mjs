import assert from 'node:assert/strict';
import {starter,inspectProject,logWarnings,pdfValid,assessCompileLog} from '../cloudflare-rh/src/latex-starters.js';
for(const key of ['paper','book','ctexbook','notes','tikz','custom','elegantnote','elegantpaper']){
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

for(const key of ['custom','elegantnote','elegantpaper']){
 const p=starter(key);assert.match(p.main,/bibend=bibtex/);assert.match(p.main,/\\PassOptionsToPackage\{fontset=fandol\}\{ctex\}/);
 assert.ok(inspectProject([['main.tex',p.main]],['main.tex']).some(x=>x.text.includes('显式选择 BibTeX')));
}
assert.ok(inspectProject([['main.tex','\\documentclass{elegantbook}']],['main.tex']).some(x=>x.text.includes('默认使用 Biber')));
assert.ok(inspectProject([['main.tex','\\documentclass[bibend=bibtex,biber]{elegantpaper}']],['main.tex']).some(x=>x.text.includes('默认使用 Biber')));
assert.ok(inspectProject([['main.tex','\\documentclass{elegantbook}']],['main.tex']).some(x=>x.text.includes('TeXGyreTermesX')));
assert.ok(inspectProject([['main.tex','\\documentclass{elegantnote}']],['main.tex']).some(x=>x.text.includes('TeX Gyre Termes')));
const chinese=starter('ctexbook');assert.equal(chinese.engine,'xelatex');assert.match(chinese.main,/fontset=fandol/);assert.equal(chinese.files[0][0],'chapters/chapter01.tex');

// Treat the entire returned log conservatively: an early pass can warn even if a later pass is clean.
const clean='This is XeTeX\nOutput written on main.pdf (1 page).';
assert.equal(assessCompileLog(clean).reusable,true);
assert.deepEqual(assessCompileLog(clean+'\nOverfull \\hbox').warnings,['版面溢出']);
assert.equal(assessCompileLog(clean+'\nOverfull \\hbox').reusable,true);
for(const msg of ['Missing character: 中文','! Undefined control sequence.','./chapters/a.tex:4: LaTeX Error: test','"章节/a.tex":7: Package fontspec Error: test','Font shape T1/test/m/n undefined','Font FandolSong cannot be found','There were undefined references.','Please run Biber','No file main.ind.','BibTeX failed','Label(s) may have changed']){
 assert.equal(assessCompileLog(clean+'\n'+msg).reusable,false,msg);
}
assert.equal(assessCompileLog('').reusable,false);
assert.equal(assessCompileLog(clean,'engine returned error').reusable,false);
assert.equal(assessCompileLog(clean+'\n[RHMath：中间日志已省略]\n'+clean).reusable,false);
assert.equal(assessCompileLog(clean+'\n'+'x\n'.repeat(2200000)).reusable,false);
assert.equal(assessCompileLog(clean+'\nLaTeX Warning: Font information').reusable,true);
console.log('Conservative PDF log quality and cache eligibility checks passed.');

const crossSources=[['main.tex','\\documentclass{article}\\input{setup}\\begin{document}\\input parts/body\n\\end{document}'],['setup.tex','\\usepackage[backend=bibtex]{biblatex}\\addbibresource{refs.bib}'],['parts/body.tex','\\printbibliography']];
const crossNotes=inspectProject(crossSources,['main.tex','setup.tex','parts/body.tex','refs.bib']);
assert.ok(crossNotes.some(x=>x.file==='parts/body.tex'&&x.text.includes('BibTeX 后端')));
assert.ok(!crossNotes.some(x=>x.text.includes('默认 Biber')));
assert.ok(!crossNotes.some(x=>x.kind==='dependency'));
const pass=inspectProject([['main.tex','\\PassOptionsToPackage{backend=bibtex}{biblatex}\\RequirePackage{biblatex}\\printbibliography']],['main.tex']);
assert.ok(pass.some(x=>x.text.includes('BibTeX 后端')));
const conflict=inspectProject([...crossSources,['other.sty','\\RequirePackage[backend=biber]{biblatex}']],['main.tex','setup.tex','parts/body.tex','refs.bib','other.sty']);
assert.ok(conflict.some(x=>x.text.includes('冲突')));
assert.ok(!conflict.some(x=>x.text.includes('BibTeX 后端')));
assert.ok(inspectProject([['main.tex','\\documentclass[bibend=bibtex]{elegantbook}\\printbibliography']],['main.tex','elegantbook.cls']).some(x=>x.text.includes('BibTeX 后端')));
assert.equal(inspectProject([['main.tex','\\verb|\\input{missing}| % \\input{missing}\n\\\\input{missing}\n\\begin{Verbatim}\n\\input{missing}\n\\end{Verbatim}']],['main.tex']).length,0);
assert.ok(inspectProject([['main.tex','\\input parts/missing']],['main.tex']).some(x=>x.kind==='dependency'&&x.text.includes('parts/missing')));
assert.equal(inspectProject([['main.tex','\\input ../outside\n\\input \\macro']],['main.tex']).length,0);
console.log('Reachable project bibliography backend and literal dependency guidance passed.');

for(const line of ["I couldn't open database file refs.bib","I can't find file \x60chapters/a.tex'.",'The font "FandolSong-Regular"\n(fontspec) cannot be found.'])assert.equal(assessCompileLog(clean+'\n'+line).reusable,false);
assert.equal(assessCompileLog(clean+'\nNo file main.aux.\nNo file main.toc.').reusable,true);

assert.ok(inspectProject([['main.tex','\\subfile{chapters/missing}']],['main.tex']).some(x=>x.kind==='dependency'&&x.text.includes('chapters/missing')));
assert.equal(inspectProject([['main.tex','\\subfile{chapters/a}\\includegraphics*[width=2cm]{img/a.png}']],['main.tex','chapters/a.tex','img/a.png']).filter(x=>x.kind==='dependency').length,0);
assert.ok(inspectProject([['main.tex','\\RequirePackageWithOptions{biblatex}\\PassOptionsToPackage{backend=bibtex}{biblatex}\\printbibliography']],['main.tex']).some(x=>x.text.includes('BibTeX 后端')));
assert.ok(inspectProject([['main.tex','% ignored\r\\subfile{missing}']],['main.tex']).some(x=>x.kind==='dependency'));
assert.equal(assessCompileLog(clean+'\r[RHMath：中间日志已省略]\r'+clean).reusable,false);

// The original CTeX starter is now maintained in the common template module.
assert.match(chinese.main,/\\tableofcontents/);
assert.match(chinese.main,/\\input\{chapters\/chapter01\}/);
assert.match(chinese.files[0][1],/RHMathChineseBookMarker/);
assert.match(chinese.files[0][1],/\\label\{eq:basic\}/);
assert.match(chinese.main,/\\eqref\{eq:basic\}/);
assert.notEqual(starter('ctexbook').files,chinese.files);

// Same shared hard-fault contract for successful-looking main-site and native results.
for(const fault of ['not enough memo\nry for buffer allocation','cannot allocate memory','allocation failed','TeX capacity exceeded']){
 for(const args of [[clean+'\n'+fault],[clean,fault],[clean,'',fault]]){
  const quality=assessCompileLog(...args);
  assert.equal(quality.reusable,false);assert.ok(quality.warnings.includes('底层内存或容量故障'));
 }
}

{
 const info="Package biblatex Info: ... file 'numeric.dbx' not found.\nPackage biblatex Info: ... file 'biblatex-dm.cfg' not found.";
 assert.equal(assessCompileLog(clean+'\n'+info).reusable,true);
 assert.equal(assessCompileLog(clean+'\n'+info+"\n! LaTeX Error: File 'numeric.dbx' not found.").reusable,false);
 assert.equal(assessCompileLog(clean+'\n'+info+"\nPackage biblatex Warning: File 'biblatex-dm.cfg' not found.").reusable,false);
}
