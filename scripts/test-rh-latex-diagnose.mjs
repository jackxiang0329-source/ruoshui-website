import assert from 'node:assert/strict';
import {compileAdvice,needsArphic,validPage} from '../cloudflare-rh/src/latex-diagnose.js';
assert.equal(compileAdvice("","").length,0);
assert.equal(compileAdvice("","! LaTeX Error: File 'elegantbook.cls' not found.")[0].code,"missing");
assert.ok(compileAdvice("","! Undefined control sequence.").some(x=>x.code==="undefined"));
assert.ok(compileAdvice("","Missing $ inserted.").some(x=>x.code==="math"));
assert.ok(compileAdvice("","Please (re)run Biber").some(x=>x.code==="bib"));
assert.ok(compileAdvice("Failed to fetch","").some(x=>x.code==="resource"));
assert.ok(compileAdvice("","TeX capacity exceeded").some(x=>x.code==="capacity"));
assert.ok(needsArphic(["\\documentclass{article}","\\begin {CJK*} {UTF8} {gbsn}"]));
assert.equal(needsArphic(["\\begin{document}"]),false);
for(const [v,expected] of [["1",1],["12",12],["0",null],["13",null],["1.2",null],["1e1",null],["",null]])assert.equal(validPage(v,12),expected);
console.log("Compile advice, CJK dependency and PDF page validation passed.");

assert.ok(compileAdvice('', '(fontspec) The font "texgyretermes-regular" cannot be found;').some(x=>x.code==='elegant-font'));
assert.ok(compileAdvice('', '(fontspec) The font "TeXGyreTermesX-Regular" cannot be found;').some(x=>x.code==='elegant-font'));
assert.ok(compileAdvice('', '(fontspec) The font "texgyreheros-bolditalic" cannot be found;').some(x=>x.code==='elegant-font'));
assert.ok(!compileAdvice('', 'Font FandolSong-Regular cannot be found').some(x=>x.code==='elegant-font'));

assert.ok(compileAdvice('This document requires Biber, which is not bundled.','').some(x=>x.code==='biber'));
assert.ok(compileAdvice('BibTeX failed: check the bibliography file','').some(x=>x.code==='bib'));

assert.equal(needsArphic(['% \\begin{CJK*}{UTF8}{gbsn}']),false);
assert.equal(needsArphic(['\\begin{verbatim}\n\\begin{CJK*}{UTF8}{gbsn}\n\\end{verbatim}']),false);
assert.equal(needsArphic(['\\\\begin{CJK*}{UTF8}{gbsn}']),false);

assert.ok(compileAdvice('', 'Undefined control sequence\n'+'x\n'.repeat(250000)).some(x=>x.code==='undefined'));

const multiMissing=compileAdvice('',"I couldn't open database file refs.bib\nI can't find file \x60chapters/a.tex'.\nFile \x60image.png' not found.");
assert.ok(multiMissing[0].text.includes('refs.bib'));
assert.ok(multiMissing[0].text.includes('chapters/a.tex'));
assert.ok(multiMissing[0].text.includes('image.png'));
assert.ok(compileAdvice('','The font "TeXGyreTermesX-Regular"\n(fontspec) cannot be found.').some(x=>x.code==='missing-font'&&x.text.includes('TeXGyreTermesX-Regular')));
assert.ok(compileAdvice('','The font "TeXGyreTermesX-Regular"\n(fontspec) cannot be found.').some(x=>x.code==='elegant-font'));
assert.ok(!compileAdvice('','No file main.aux.\nNo file main.toc.').some(x=>x.code==='missing'));
