import assert from 'node:assert/strict';
import {documentInfo,planTeX,declaredEngine,visibleTex,linkedEngineInfo,literalReferences,activeTex} from '../cloudflare-rh/src/latex-source-plan.js';
const full='  \\documentclass{article}\n\\begin{document}中文\\end{document}\n';
let wraps=0,converts=0;
const wrap=s=>{wraps++;return '\\documentclass{article}\\begin{document}'+s+'\\end{document}'},convert=s=>{converts++;return wrap(s)},fallback=()=> 'xelatex';
const plan=(source,engine='auto',mode='tex',allowLua=false)=>planTeX({source,mode,engine,template:'paper'},convert,wrap,fallback,{allowLua});
assert.equal(plan(full).doc,full);assert.equal(wraps,0);assert.equal(plan(full).exact,true);assert.ok(plan(full).warnings.length);
assert.equal(plan('\\documentclass{elegantbook}\\begin{document}English\\end{document}').engine,'xelatex');
assert.equal(plan('\\documentclass{ctexart}\\begin{document}Hello\\end{document}').engine,'xelatex');
assert.equal(plan('\\documentclass{article}\\usepackage{CJKutf8}\\begin{document}中文\\end{document}').engine,'pdflatex');
assert.equal(plan('\\documentclass{article}\\usepackage{fontspec}\\begin{document}English\\end{document}').engine,'xelatex');
assert.equal(plan('% !TeX program = pdflatex\n'+full).engine,'pdflatex');
assert.ok(plan('% !TeX program = pdflatex\n'+full,'xelatex').warnings.some(x=>x.includes('不一致')));
const lua='% !TeX program = lualatex\n'+full;
assert.throws(()=>plan(full,'lualatex'),/LuaLaTeX/);
assert.equal(plan(full,'lualatex','tex',true).engine,'lualatex');
assert.throws(()=>plan(lua),/LuaLaTeX/);assert.equal(plan(lua,'auto','tex',true).doc,lua);assert.equal(plan(lua,'auto','tex',true).engine,'lualatex');
assert.throws(()=>plan('\\documentclass{article}\\usepackage{luatexja}\\begin{document}x\\end{document}'),/LuaLaTeX/);
assert.equal(documentInfo('% \\documentclass{book}\n x').full,false);
assert.equal(documentInfo('\\verb|\\documentclass{book}|').full,false);
assert.equal(declaredEngine('\\documentclass{article}\n% !TeX program = lualatex'),null);
assert.equal(plan('x^2').exact,false);assert.equal(wraps,1);assert.equal(plan('# title','auto','markdown').exact,false);assert.equal(converts,1);
assert.equal(visibleTex('\\% text % comment'),'\\% text ');
console.log('Original full TeX preservation, engine selection, Lua export and fragment conversion passed.');

const main='\\documentclass{article}\n\\input{preamble/setup}\n\\begin{document}\\input{chapters/a}\\end{document}';
const files=new Map([
 ['preamble/setup.tex',new Blob(['\\usepackage{local,amsmath}'])],
 ['local.sty',new Blob(['\\RequirePackage{fontspec}\\input{preamble/setup}'])],
 ['chapters/a.tex',new Blob(['中文正文'])],
 ['unused.tex',new Blob(['\\directlua{print(1)}'])]
]);
const found=await linkedEngineInfo('main.tex',main,files);
assert.deepEqual(found.linked.map(x=>x.path),['preamble/setup.tex','chapters/a.tex','local.sty']);
assert.equal(found.linked.some(x=>x.info.lua),false);
assert.equal(found.linked.some(x=>x.info.han),true);
const options={source:main,mode:'tex',engine:'auto',template:'paper'};
const planned=planTeX(options,convert,wrap,()=> 'pdflatex',{linked:found.linked});
assert.equal(planned.engine,'xelatex');assert.equal(planned.doc,main);
assert.equal(planTeX({...options,engine:'pdflatex'},convert,wrap,fallback,{linked:found.linked}).engine,'pdflatex');
assert.equal(planTeX({...options,source:'% !TeX program = pdflatex\n'+main},convert,wrap,fallback,{linked:found.linked}).engine,'pdflatex');
const luaLinked=[{path:'local.sty',info:documentInfo('\\directlua{print(1)}')}];
assert.throws(()=>planTeX(options,convert,wrap,fallback,{linked:luaLinked}),/LuaLaTeX/);
assert.equal(planTeX(options,convert,wrap,fallback,{linked:luaLinked,allowLua:true}).engine,'lualatex');
assert.equal((await linkedEngineInfo('main.tex','% \\input{unused}\n\\\\input{unused}',files)).linked.length,0);
assert.equal((await linkedEngineInfo('main.tex','\\input{../unused}',files)).linked.length,0);
assert.equal((await linkedEngineInfo('main.tex','\\input{preamble/setup}',files,{maxBytes:1})).skipped[0],'preamble/setup.tex');
assert.equal(documentInfo('\\\\documentclass{book}').full,false);
console.log('Reachable project engine hints, cycle protection and explicit engine priority passed.');


const childOnly='\\documentclass{article}\n\\begin{document}\n\\input chapters/a\n\\end{document}';
const childFiles=new Map([['chapters/a.tex',new Blob(['中文正文'])],['unused.tex',new Blob(['\\directlua{print(1)}'])]]);
const childFound=await linkedEngineInfo('main.tex',childOnly,childFiles);
assert.deepEqual(childFound.linked.map(x=>x.path),['chapters/a.tex']);
const childPlan=planTeX({...options,source:childOnly},convert,wrap,()=> 'pdflatex',{linked:childFound.linked});
assert.equal(childPlan.engine,'xelatex');
assert.equal(childPlan.doc,childOnly);
assert.ok(childPlan.warnings.some(x=>x.includes('chapters/a.tex')));
assert.ok(childPlan.warnings.some(x=>x.includes('未自动注入')));
assert.equal(planTeX({...options,source:childOnly,engine:'pdflatex'},convert,wrap,fallback,{linked:childFound.linked}).engine,'pdflatex');
assert.equal(planTeX({...options,source:'% !TeX program = pdflatex\n'+childOnly},convert,wrap,fallback,{linked:childFound.linked}).engine,'pdflatex');
assert.equal(planTeX({...options,source:childOnly.replace('\\begin{document}','\\usepackage{CJKutf8}\n\\begin{document}')},convert,wrap,fallback,{linked:childFound.linked}).engine,'pdflatex');
const noFalse='\\documentclass{article}\n% 中文 fontspec\n\\begin{document}English\\end{document}';
assert.equal(planTeX({...options,source:noFalse},convert,wrap,s=>/中文|fontspec/.test(s)?'xelatex':'pdflatex').engine,'pdflatex');
for(const s of ['% \\input unused','\\\\input unused','\\input \\macro','\\input ../unused','\\input "unused"'])assert.equal((await linkedEngineInfo('main.tex',s,childFiles)).linked.length,0);
assert.deepEqual((await linkedEngineInfo('main.tex','\\input chapters/a.tex\n\\input{chapters/a}',childFiles)).linked.map(x=>x.path),['chapters/a.tex']);
console.log('Unbraced input, linked Chinese hints, explicit engine priority and comment-safe fallback passed.');

const inherited=new Map([
 ['localbook.cls',new Blob(['\\LoadClassWithOptions{basebook}\\RequirePackageWithOptions{localfont}'])],
 ['basebook.cls',new Blob(['\\LoadClass{book}'])],
 ['localfont.sty',new Blob(['\\RequirePackageWithOptions{fontspec}'])],
 ['localfont',new Blob(['\\directlua{not selected}'])],
 ['chapters/one.tex',new Blob(['中文正文'])],
 ['unused.tex',new Blob(['\\directlua{not selected}'])]
]);
const inheritedMain='\\documentclass{localbook}\r% \\input{unused}\r\\begin{document}\r\\subfile{chapters/one}\r\\end{document}';
const inheritedResult=await linkedEngineInfo('main.tex',inheritedMain,inherited);
assert.deepEqual(inheritedResult.linked.map(x=>x.path),['localbook.cls','chapters/one.tex','basebook.cls','localfont.sty']);
assert.equal(inheritedResult.linked.some(x=>x.info.lua),false);
assert.equal(planTeX({...options,source:inheritedMain},convert,wrap,()=> 'pdflatex',{linked:inheritedResult.linked}).engine,'xelatex');
assert.equal(declaredEngine('% first\r% !TeX program = xelatex\r\\documentclass{article}'),'xelatex');
assert.equal(documentInfo('\\RequirePackageWithOptions{fontspec}').unicode,true);
assert.deepEqual([...literalReferences(activeTex('\\includegraphics*[width=2cm]{img/a.png}\\bibliography{refs/a,refs/b}\\subfile{./parts/a}'))],[{command:'includegraphics',name:'img/a.png'},{command:'bibliography',name:'refs/a'},{command:'bibliography',name:'refs/b'},{command:'subfile',name:'parts/a'}]);
const capped=await linkedEngineInfo('main.tex','\\input{a}\\input{b}',new Map([['a.tex',new Blob(['1234'])],['b.tex',new Blob(['1234'])]]),{maxTotalBytes:5});
assert.deepEqual(capped.linked.map(x=>x.path),['a.tex']);assert.deepEqual(capped.skipped,['b.tex']);
assert.equal((await linkedEngineInfo('main.tex','\\input{bad}',new Map([['bad.tex',new Blob([Uint8Array.of(255)])]]))).skipped[0],'bad.tex');
assert.equal((await linkedEngineInfo('main.tex','\\input{bad}',new Map([['bad.tex',{size:1,arrayBuffer:async()=>new Uint8Array(2).buffer}]]))).skipped[0],'bad.tex');

assert.equal(documentInfo('\\\\begin{verbatim}\r\\directlua{print(1)}').lua,true);
assert.equal(documentInfo('\\begin{verbatim}\r\\directlua{print(1)}\r\\end{verbatim}').lua,false);
assert.equal(documentInfo('\\verb|\\directlua{print(1)}|').lua,false);
assert.deepEqual((await linkedEngineInfo('main.tex','\\input{章节/e\u0301}',new Map([['章节/é.tex',new Blob(['中文'])]]))).linked.map(x=>x.path),['章节/é.tex']);
assert.deepEqual((await linkedEngineInfo('main.tex','\\RequirePackage{local.sty}',new Map([['local.sty.sty',new Blob(['\\directlua{wrong}'])]]))).linked,[]);


const opaqueSample='\\begin{verbatim} example \\end{verbatim}\r\\directlua{print(1)}\r\n\\end{verbatim}\n\\input{章节/证明}';
assert.equal(documentInfo(opaqueSample).lua,false);
assert.deepEqual([...literalReferences(activeTex(opaqueSample))],[{command:'input',name:'章节/证明'}]);
assert.equal(documentInfo('\\begin{comment}\n\\directlua{print(1)}\n\\end{comment}').lua,false);
assert.equal(documentInfo('\\begin{verbatim}\nexample \\end{verbatim}\n\\directlua{print(1)}').lua,false);
