import assert from "node:assert/strict";import {pathOf,validate,pdfOK,diagnostics,lineRange,checkNewPath,editChanged,chooseMain,suggestProfile,suggestProjectProfile,importedSettings,compileSnapshot,currentCompile,chapterCandidates,chapterTrial} from "./policy.mjs";
const bytes=new Uint8Array([1,2,3]);assert.equal(pathOf("章节/证明.tex"),"章节/证明.tex");for(const p of ["../a","a/../b","/a","C:a","a\\b"])assert.throws(()=>pathOf(p));assert.equal(validate([{path:"main.tex",content:bytes}],"main.tex"),3);assert.throws(()=>validate([{path:"main.tex",content:bytes},{path:"MAIN.tex",content:bytes}],"main.tex"));assert.throws(()=>validate([{path:"main.tex",content:bytes}],"missing.tex"));
const pdf=new TextEncoder().encode("%PDF-1.7\n"+" ".repeat(1100)+"\n%%EOF\n");
assert.equal(pdfOK({success:true,exitCode:0,pdf}),true);assert.equal(pdfOK({success:false,exitCode:1,pdf}),false);
assert.equal(pdfOK({success:true,exitCode:0,pdf:pdf.subarray(0,-7)}),false);assert.equal(pdfOK({success:true,exitCode:0,pdf:pdf.subarray(0,10)}),false);
const d=diagnostics("./sections/proof.tex:3: Undefined control sequence.\n/etc/secret.tex:2: no\n../main.tex:2: no\nmain.tex:0: no\n./sections/proof.tex:3: Undefined control sequence.\nmain.tex:5: test",["main.tex","sections/proof.tex"]);
assert.deepEqual(d,[{path:"sections/proof.tex",line:3,message:"Undefined control sequence."},{path:"main.tex",line:5,message:"test"}]);
assert.deepEqual(lineRange("a\n中文\nc",2),[2,4]);assert.equal(lineRange("a",2),null);
console.log("Project, PDF and diagnostic boundary tests passed");

assert.equal(checkNewPath("sections/新章.tex",["main.tex"]),"sections/新章.tex");
for(const name of ["../bad.tex","MAIN.TEX","main.tex/child.tex","sections.tex","bad.png",""])assert.throws(()=>checkNewPath(name,["main.tex","sections.tex/proof.tex"]));
assert.equal(editChanged("a\nb","a\nb"),false);
assert.equal(editChanged("a\nb","a\nc"),true);
console.log("Project file creation and untouched-source checks passed");

for(const p of ["__proto__","constructor/a.tex","CON.tex","a."])assert.throws(()=>pathOf(p));
assert.throws(()=>validate([{path:"main.tex",content:bytes},{path:"main.tex/child.tex",content:bytes}],"main.tex"));
assert.throws(()=>validate([{path:"main.tex",content:bytes},{path:"e\u0301.tex",content:bytes}],"main.tex"));

const encode=s=>new TextEncoder().encode(s);
assert.equal(chooseMain([{path:"main.tex",content:encode("chapter only")},{path:"book.tex",content:encode("\\documentclass{book}\\begin{document}")}]),"book.tex");
assert.equal(chooseMain([{path:"chapters/a.tex",content:encode("chapter")},{path:"main.tex",content:encode("\\documentclass{article}\\begin{document}")}]),"main.tex");
assert.throws(()=>chooseMain([{path:"a.bib",content:bytes}]));
for(const cls of ["elegantbook","elegantnote","elegantpaper"]){const p=suggestProfile("\\documentclass{"+cls+"}\\addbibresource{refs.bib}");assert.equal(p.engine,"xe");assert.equal(p.collection,"extra");assert.equal(p.elegant,cls);assert.equal(p.biber,true)}
assert.equal(suggestProfile("% !TeX program = lualatex\n\\documentclass{ctexbook}").engine,"lua");
assert.equal(suggestProfile("\\usepackage[backend=bibtex]{biblatex}\\printbibliography").bibtex,true);
assert.equal(suggestProfile("\\makeindex").index,true);
assert.equal(suggestProfile("% \\makeindex").index,false);

assert.equal(suggestProjectProfile("\\documentclass{article}",["\\makeindex"]).index,true);
assert.equal(suggestProjectProfile("\\documentclass{article}",["\\usepackage{fontspec}"]).engine,"xe");
assert.equal(suggestProjectProfile("% !TeX program = pdflatex\n\\documentclass{article}",["\\usepackage{fontspec}"]).engine,"pdf");
assert.equal(suggestProjectProfile("\\addbibresource{refs.bib}",["\\bibliography{old}"]).conflict,true);
assert.equal(suggestProjectProfile("\\documentclass{article}",["\\usepackage{tikz}"]).collection,"extra");


// Worker inputs must not share mutable byte buffers with the local project.
const live=new Map([['main.tex',encode('\\documentclass{article}')],['sections/proof.tex',encode('proof')]]),settings={engine:'xe',collection:'extra',biber:true,bibtex:false,index:false};
const snapshot=compileSnapshot(live,'main.tex',settings,7);
const original=live.get('sections/proof.tex')[0];snapshot.additionalFiles[0].content[0]=0;
assert.equal(live.get('sections/proof.tex')[0],original);
live.set('main.tex',encode('changed'));settings.engine='lua';
assert.equal(snapshot.input,'\\documentclass{article}');
assert.equal(snapshot.settings.engine,'xe');
const running={snapshot,cancelled:false};
assert.ok(currentCompile(running,running,7));
assert.ok(!currentCompile(running,running,8));
assert.ok(!currentCompile(running,{},7));
running.cancelled=true;assert.ok(!currentCompile(running,running,7));
assert.throws(()=>compileSnapshot(live,'main.tex',{...settings,bibtex:true},8));
assert.throws(()=>compileSnapshot(new Map([['main.tex',Uint8Array.of(255)]]),'main.tex',settings,8));
console.log('Compile snapshot, byte isolation, configuration and stale result checks passed.');

import {rememberResult,cachedResult,idleScheduler,needsFollowup,MAX_RESULT} from './compile-session.mjs';
const result={success:true,exitCode:0,pdf:bytes.slice(),synctex:new Uint8Array([9]),log:'test'};
const remembered=rememberResult(result,9,()=>true);result.pdf[0]=88;assert.equal(remembered.pdf[0],bytes[0]);
const reused=cachedResult(remembered,9);reused.pdf[0]=99;assert.equal(remembered.pdf[0],bytes[0]);
assert.equal(cachedResult(remembered,10),null);assert.equal(rememberResult(result,9,()=>false),null);
assert.equal(rememberResult({...result,pdf:new Uint8Array(MAX_RESULT+1)},9,()=>true),null);
let seq=0,g=1,allowed=true,runs=0,callbacks=new Map();
const scheduler=idleScheduler({eligible:()=>allowed,generation:()=>g,run:()=>runs++,setTimer:cb=>{callbacks.set(++seq,cb);return seq},clearTimer:id=>callbacks.delete(id)});
scheduler.schedule();const oldCallback=callbacks.get(seq);scheduler.schedule();oldCallback();assert.equal(runs,0);
callbacks.get(seq)();assert.equal(runs,1);
scheduler.schedule();g++;callbacks.get(seq)();assert.equal(runs,1);
scheduler.schedule();allowed=false;callbacks.get(seq)();assert.equal(runs,1);
assert.equal(scheduler.schedule(),false);
assert.equal(needsFollowup({snapshot:{generation:1},cancelled:false},2,true),true);
assert.equal(needsFollowup({snapshot:{generation:1},cancelled:true},2,true),false);
assert.equal(needsFollowup({snapshot:{generation:1},cancelled:false},1,true),false);
console.log('Session PDF cache, stale generation and idle compile scheduling passed.');

assert.equal(suggestProfile('\\directlua{tex.print("x")}').engine,'lua');
assert.equal(suggestProjectProfile('\\documentclass{article}',['\\usepackage{luatexja}']).engine,'lua');
assert.equal(suggestProjectProfile('\\documentclass{ctexbook}',['\\directlua{print(1)}']).engine,'lua');
assert.equal(suggestProjectProfile('% !TeX program = xelatex\n\\documentclass{article}',['\\directlua{print(1)}']).engine,'xe');
assert.equal(suggestProjectProfile('\\documentclass{article}',['% !TeX program = lualatex']).engine,'pdf');
assert.equal(suggestProfile('\\documentclass{article}\n% !TeX program = lualatex').engine,'pdf');
assert.equal(suggestProfile('\\verb|\\directlua{print(1)}|').engine,'pdf');
assert.equal(suggestProfile('\\begin{verbatim}\n\\directlua{print(1)}\n\\end{verbatim}').engine,'pdf');
assert.equal(suggestProfile('\\usepackage{CJKutf8}中文').engine,'pdf');
assert.equal(suggestProjectProfile('\\documentclass{article}',['中文证明']).engine,'xe');
const bib=suggestProjectProfile('\\usepackage[backend=bibtex]{biblatex}',['\\printbibliography']);
assert.equal(bib.bibtex,true);assert.equal(bib.biber,false);assert.equal(bib.conflict,false);
const elegant=suggestProfile('\\documentclass[bibend=bibtex]{elegantbook}\\printbibliography');
assert.equal(elegant.bibtex,true);assert.equal(elegant.biber,false);
assert.equal(suggestProfile('\\documentclass{elegantbook}').biber,true);
assert.equal(suggestProjectProfile('\\PassOptionsToPackage{backend=bibtex}{biblatex}',['\\RequirePackage{biblatex}']).bibtex,true);
assert.equal(suggestProjectProfile('\\usepackage[backend=bibtex]{biblatex}',['\\RequirePackage[backend=biber]{biblatex}']).conflict,true);
assert.deepEqual(importedSettings('\\documentclass{article}'),{scope:'project',engine:'pdf',collection:'recommended',biber:false,bibtex:false,index:false});
assert.deepEqual(importedSettings('\\documentclass{ctexbook}',{engine:'lualatex',advanced:{scope:'main',collection:'extra',biber:true,bibtex:false,index:true}}),{scope:'main',engine:'lua',collection:'extra',biber:true,bibtex:false,index:true});
assert.equal(importedSettings('\\documentclass{elegantbook}').biber,false);
assert.equal(importedSettings('\\documentclass{article}',{engine:'auto'}).engine,'pdf');
console.log('Lua engine guidance, cross-file bibliography and replacement defaults passed.');

const chapterSource="\\documentclass{book}\n\\begin{document}\n\\include{chapters/first}\n\\include{chapters/second}\n\\end{document}\n";
const chapterFiles=new Map([['main.tex',encode(chapterSource)],['chapters/first.tex',encode('first')],['chapters/second.tex',encode('second')]]);
const full=compileSnapshot(chapterFiles,'main.tex',settings,10);
assert.deepEqual(chapterCandidates(chapterSource,full.plan),['chapters/first','chapters/second']);
const trial=compileSnapshot(chapterFiles,'main.tex',{...settings,chapter:'chapters/second'},10);
assert.equal(trial.input,chapterSource.replace('\\begin{document}','\\includeonly{chapters/second}\\begin{document}'));
assert.equal(trial.input.split('\n').length,chapterSource.split('\n').length);
assert.equal(full.input,chapterSource);
assert.equal(new TextDecoder().decode(chapterFiles.get('main.tex')),chapterSource);
assert.equal(trial.additionalFiles.length,2);
assert.throws(()=>chapterTrial(chapterSource,full.plan,'../second'));
assert.throws(()=>chapterTrial(chapterSource,full.plan,'chapters/second}'));
assert.deepEqual(chapterCandidates(chapterSource.replace('\\include{chapters/second}','\\input{chapters/second}'),full.plan),['chapters/first']);
assert.deepEqual(chapterCandidates(chapterSource.replace('\\begin{document}','\\includeonly{chapters/first}\n\\begin{document}'),full.plan),[]);
assert.deepEqual(chapterCandidates(chapterSource.replace('\\include{chapters/second}','% \\include{chapters/second}'),full.plan),['chapters/first']);
assert.deepEqual(chapterCandidates(chapterSource.replace('\\include{chapters/second}','\\begin{verbatim}\n\\include{chapters/second}\n\\end{verbatim}'),full.plan),['chapters/first']);
assert.deepEqual(chapterCandidates(chapterSource.replace('\\begin{document}','\\begin{document}正文'),full.plan),[]);
assert.deepEqual(chapterCandidates(chapterSource,{...full.plan,enginePaths:['main.tex']}),[]);
assert.deepEqual(chapterCandidates(chapterSource.replaceAll('\n','\r\n'),full.plan),['chapters/first','chapters/second']);
assert.equal(chapterTrial(chapterSource,full.plan,''),chapterSource);
console.log('Explicit chapter trial, source preservation, line counts, literal references and rejection cases passed.');
