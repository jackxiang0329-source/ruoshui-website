import assert from "node:assert/strict";import {pathOf,validate,pdfOK,diagnostics,lineRange,checkNewPath,editChanged,chooseMain,suggestProfile,suggestProjectProfile,scanProjectProfile,importedSettings,compileSnapshot,currentCompile,chapterCandidates,chapterTrial,completionIndex,latexCompletion,MATH_SNIPPETS,environmentHints,environmentCloseEdit} from "./policy.mjs";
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

const ci=completionIndex([{path:'main.tex',text:'\\label{old}'},{path:'chapters/proof.tex',text:'\\label{thm:proof}\n% \\label{ignored}\n\\begin{verbatim}\n\\label{fake}\n\\end{verbatim}\n\\newcommand{\\vect}{v}\n\\newtheorem{claim}{Claim}'},{path:'refs.bib',text:'@book{knuth84,\ntitle={TeX}}\n@comment{ignored, x}\n@article{other2020, title={X}}'},{path:'figures/图.png'},{path:'custom.sty',text:'\\newcommand{\\custom}{x}'}],'main.tex','\\label{eq:new}');
const hints=(x,i=x.length)=>latexCompletion(x,i,ci);
const namesOf=x=>x?.options.map(y=>y.label)||[];
assert.deepEqual(ci.labels,['eq:new','thm:proof']);
assert.deepEqual(ci.cites,['knuth84','other2020']);
assert.ok(namesOf(hints('\\fr')).includes('\\frac'));
assert.ok(namesOf(hints('\\ve')).includes('\\vect'));
assert.ok(namesOf(hints('\\begin{al')).includes('align'));
assert.ok(namesOf(hints('\\begin{cl')).includes('claim'));
assert.deepEqual(namesOf(hints('\\eqref{eq:')),['eq:new']);
assert.deepEqual(namesOf(hints('\\cite[page 2]{other2020, kn')),['knuth84']);
assert.deepEqual(namesOf(hints('\\include{chap')),['chapters/proof']);
assert.deepEqual(namesOf(hints('\\input{chap')),['chapters/proof.tex']);
assert.deepEqual(namesOf(hints('\\includegraphics[width=3cm]{fig')),['figures/图.png']);
assert.deepEqual(namesOf(hints('\\addbibresource{re')),['refs.bib']);
assert.deepEqual(namesOf(hints('\\bibliography{re')),['refs']);
assert.deepEqual(namesOf(hints('\\usepackage{amsmath, cus')),['custom']);
assert.ok(namesOf(hints('\\documentclass{ctex')).includes('ctexbook'));
assert.equal(hints('% \\fr'),null);
assert.equal(hints('\\begin{verbatim}\n\\fr'),null);
assert.equal(hints('\\verb|\\fr'),null);
assert.equal(hints('\\label{eq:'),null);
assert.equal(hints('ordinary text'),null);
const mid='\\eqref{eq:old}';const h=latexCompletion(mid,mid.indexOf('old'),ci);
assert.equal(h.from,7);assert.equal(h.to,mid.indexOf('}'));assert.deepEqual(namesOf(h),['eq:new']);
assert.equal(hints('x'.repeat(1024*1024+1)),null);
assert.equal(completionIndex([{path:'../escape.tex',text:''}],'main.tex','').paths.includes('../escape.tex'),false);
console.log('Bounded project completion index, unsaved text, citations, paths, math and suppression passed.');

assert.equal(MATH_SNIPPETS.length,12);
assert.equal(new Set(MATH_SNIPPETS.map(x=>x.id)).size,12);
assert.ok(MATH_SNIPPETS.every(x=>x.template.includes('$'+'{')));
const goodEnv="\\begin{document}\n\\begin{align}\na&=b\n\\end{align}\n\\end{document}";
assert.deepEqual(environmentHints(goodEnv),[]);
const missingEnv="\\begin{document}\n  \\begin{align}\n\\end{document}";
const posEnv=missingEnv.indexOf('\n\\end');
const envFix=environmentCloseEdit(missingEnv,posEnv);
assert.ok(envFix);assert.equal(envFix.insert,"\n    \n  \\end{align}");assert.equal(envFix.cursor,posEnv+5);
assert.deepEqual(environmentHints(missingEnv.slice(0,posEnv)+envFix.insert+missingEnv.slice(posEnv)),[]);
assert.equal(environmentCloseEdit(goodEnv,goodEnv.indexOf('\na&')),null);
for(const [a,b] of [["\\begin{align}","\nbody"],["\\begin{verbatim}",""],["\\begin{tabular}",""],["% \\begin{align}",""],["\\begin{proof}","\n\\end{proof}"]])assert.equal(environmentCloseEdit(a+b,a.length),null);
assert.deepEqual(environmentHints("% \\begin{align}\n\\verb|\\end{align}|\n\\begin{verbatim}\n\\begin{align}\n\\end{verbatim}"),[]);
assert.deepEqual(environmentHints("\\begin{align}% comment\n\\end{align}"),[]);
assert.deepEqual(environmentHints("\\begin{align} a=b\n\\end{align}"),[]);
assert.equal(environmentHints("\\end{proof}")[0].kind,'unexpected-end');
assert.equal(environmentHints(missingEnv)[0].from,missingEnv.indexOf('\\begin{align}'));
assert.equal(environmentHints(missingEnv)[0].to,posEnv);
assert.deepEqual(environmentHints("\\catcode123=12\n\\end{align}"),[]);
assert.deepEqual(environmentHints('x'.repeat(256*1024+1)),[]);
assert.ok(environmentCloseEdit("\\begin{proof}","\\begin{proof}".length));
console.log('Explicit math snippets, offset-preserving environment hints and conservative closure passed.');

// 大型书稿：首个错误不能因日志很长而被遗漏；只定位实际工程路径。
const bigLog="main.tex:8: first failure\n"+"x".repeat(5*1024*1024)+"\n./sections/proof.tex:99: final failure";
assert.deepEqual(diagnostics(bigLog,["main.tex","sections/proof.tex"]).map(x=>[x.path,x.line]),[["main.tex",8],["sections/proof.tex",99]]);
assert.deepEqual(diagnostics('"章节/证明.tex":12: Undefined control sequence\r./local.cfg:5: bad setting\r\n/etc/main.tex:6: external\n../main.tex:1: external\nimage.png:1: resource',["章节/证明.tex","local.cfg","main.tex","image.png"]).map(x=>[x.path,x.line]),[["章节/证明.tex",12],["local.cfg",5]]);
const passDiagnostics=diagnostics("main.tex:3: final message\nmain.tex:4: failure",["main.tex"],[
 {exit_code:0,log:"main.tex:2: early warning"},
 {exit_code:1,log:"main.tex:4: failure"},
 {exit_code:0,log:"main.tex:3: final message"}
]);
assert.deepEqual(passDiagnostics.map(x=>[x.line,x.pass??null]),[[4,2],[3,null],[2,1]]);
assert.equal(diagnostics(Array.from({length:80},(_,i)=>"main.tex:"+(i+1)+": warning").join("\n"),["main.tex"]).length,50);
assert.deepEqual(lineRange("a\r\n中文\rb\n",2),[3,5]);
assert.deepEqual(lineRange("a\r\n中文\rb\n",3),[6,7]);
assert.deepEqual(lineRange("a\r\n中文\rb\n",4),[8,8]);
assert.equal(lineRange("a\r\n中文\rb\n",5),null);
assert.equal(checkNewPath("latex/local.cfg",["main.tex"]),"latex/local.cfg");

const profileBytes=s=>new TextEncoder().encode(s);
const dependencyProject=new Map([
 ["book/main.tex",profileBytes("\\documentclass{localbook}\n\\input{preamble}\n\\begin{document}\n\\include{chapters/proof}\n\\end{document}")],
 ["book/localbook.cls",profileBytes("\\LoadClass{book}\n\\RequirePackage{fontspec}")],
 ["book/preamble.tex",profileBytes("\\usepackage[backend=biber]{biblatex}\n\\input{shared}\n\\addbibresource{refs.bib}")],
 ["book/shared.tex",profileBytes("\\input{preamble}\n\\makeindex")],
 ["book/chapters/proof.tex",profileBytes("中文证明")],
 ["book/unrelated.tex",profileBytes("\\directlua{print(1)}")],
 ["outside.tex",profileBytes("\\directlua{print(2)}")]
]);
const scanned=scanProjectProfile(dependencyProject,"book/main.tex","main");
assert.equal(scanned.scanned,5);assert.equal(scanned.skipped,0);assert.equal(scanned.excluded,1);
assert.equal(scanned.suggestion.engine,"xe");assert.equal(scanned.suggestion.collection,"extra");
assert.equal(scanned.suggestion.biber,true);assert.equal(scanned.suggestion.index,true);
const restoredSettings=importedSettings("",null,scanned.suggestion);
assert.equal(restoredSettings.engine,"xe");assert.equal(restoredSettings.collection,"extra");
assert.equal(restoredSettings.biber,false);assert.equal(restoredSettings.index,false);
assert.equal(importedSettings("",{engine:"pdflatex",advanced:{collection:"basic"}},scanned.suggestion).engine,"pdf");
assert.equal(importedSettings("",{engine:"pdflatex",advanced:{collection:"basic"}},scanned.suggestion).collection,"basic");
assert.equal(scanProjectProfile(new Map([["main.tex",profileBytes("\\input{absent}")]]),"main.tex").dynamic,true);
assert.equal(scanProjectProfile(new Map([["main.tex",profileBytes("\\input{bad}")],["bad.tex",Uint8Array.of(255)]]),"main.tex").skipped,1);
assert.equal(scanProjectProfile(new Map([["main.tex",profileBytes("% \\input{bad}\n\\begin{verbatim}\n\\input{bad}\n\\end{verbatim}")],["bad.tex",profileBytes("\\directlua{print(1)}")]]),"main.tex").scanned,1);
assert.equal(scanProjectProfile(new Map([["main.tex",profileBytes("\\input{huge}")],["huge.tex",new Uint8Array(2*1024*1024+1)]]),"main.tex").skipped,1);

// Shared diagnostics: normalize only for lookup, keep actual paths and fail closed on ambiguity.
assert.equal(diagnostics('章节/é.tex:3: error',['章节/e\u0301.tex'])[0].path,'章节/e\u0301.tex');
assert.equal(diagnostics('章节/é.tex:3: error',['章节/e\u0301.tex','章节/é.tex']).length,0);
assert.equal(diagnostics('"字体/中文.fd":2: error',['字体/中文.fd'])[0].line,2);
assert.equal(diagnostics('x'.repeat(4*1024*1024+1)+'main.tex:4: fake',['main.tex']).length,0);

// Shared lexer: legacy newlines, root-relative input, package and class inheritance.
assert.equal(suggestProfile('% first\r% !TeX program = lualatex\r\\documentclass{article}').engine,'lua');
assert.equal(suggestProfile('\\RequirePackageWithOptions{fontspec}').engine,'xe');
assert.equal(suggestProfile('\\RequirePackageWithOptions{luatexja}').engine,'lua');
const legacySource=new Map([
 ['main.tex',profileBytes('\\documentclass{localbook}\r% \\input{unused}\r\\input 章节/证明\r\\begin{document}\r正文\r\\end{document}')],
 ['localbook.cls',profileBytes('\\LoadClassWithOptions{basebook}\\RequirePackageWithOptions{localfont}')],
 ['basebook.cls',profileBytes('\\LoadClass{book}')],
 ['localfont.sty',profileBytes('\\RequirePackageWithOptions{fontspec}')],
 ['localfont',profileBytes('\\directlua{not selected}')],
 ['章节/证明.tex',profileBytes('中文证明')],
 ['unused.tex',profileBytes('\\directlua{not selected}')]
]);
const legacyProfile=scanProjectProfile(legacySource,'main.tex');
assert.equal(legacyProfile.scanned,5);
assert.equal(legacyProfile.dynamic,false);
assert.equal(legacyProfile.suggestion.engine,'xe');
for(const input of ['\\input \\macro','\\input{../outside}','\\input "quoted"','\\input{missing}'])assert.equal(scanProjectProfile(new Map([['main.tex',profileBytes(input)]]),'main.tex').dynamic,true);
assert.equal(suggestProfile('\\\\begin{verbatim}\r\\directlua{print(1)}').engine,'lua');
assert.equal(scanProjectProfile(new Map([['main.tex',profileBytes('\\input{章节/e\u0301}')],['章节/é.tex',profileBytes('中文')]]),'main.tex').scanned,2);


const hiddenStructure='\\begin{comment} example \\end{comment}\n\\begin{align}\n\\end{comment}\n\\begin{proof}';
assert.deepEqual(environmentHints(hiddenStructure).map(x=>x.name),['proof']);
const hiddenCompletion='\\begin{comment}\n\\fr';
assert.equal(latexCompletion(hiddenCompletion,hiddenCompletion.length,{labels:[],cites:[],commands:[],envs:[],paths:[]}),null);

// A current PDF with a hard diagnostic may be inspected, but cannot displace
// the previous quality-qualified full PDF or its URL ownership.
import {lastFullPdf as qualifiedFullPdfHistory,auxResultOK as qualifiedAuxResultOK} from './compile-session.mjs';
import {reusableResult as qualifiedReusableResult} from './busytex-contract.mjs';
const releasedFullUrls=[],fullHistory=qualifiedFullPdfHistory(url=>releasedFullUrls.push(url));
const healthyFull={success:true,exitCode:0,log:'Output written on main.pdf',logs:[{cmd:'xelatex main.tex',exit_code:0,log:'Output written on main.pdf'}]};
const unqualifiedFull={...healthyFull,logs:[{...healthyFull.logs[0],stderr:'internal error; cannot read font names'}]};
assert.equal(qualifiedReusableResult(healthyFull),true);
assert.equal(qualifiedReusableResult(unqualifiedFull),false);
assert.equal(qualifiedAuxResultOK(unqualifiedFull),false);
assert.equal(rememberResult({...unqualifiedFull,pdf:bytes.slice()},9,()=>true),null);
assert.equal(fullHistory.remember('blob:good','good.pdf','',qualifiedReusableResult(healthyFull)),true);
assert.equal(fullHistory.remember('blob:bad','bad.pdf','',qualifiedReusableResult(unqualifiedFull)),false);
assert.equal(fullHistory.remember('blob:part','part.pdf','chapter1',true),false);
assert.deepEqual(fullHistory.previous(),{url:'blob:good',name:'good.pdf'});
assert.deepEqual(releasedFullUrls,[]);
assert.equal(fullHistory.remember('blob:next','next.pdf','',true),true);
assert.deepEqual(releasedFullUrls,['blob:good']);
fullHistory.clear();fullHistory.clear();assert.deepEqual(releasedFullUrls,['blob:good','blob:next']);
assert.equal(fullHistory.previous(),null);
console.log('Qualified full PDF history, AUX and cache isolation passed.');
