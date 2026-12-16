// Native TeX fixture acceptance; run in a trusted local TeX Live installation, never arbitrary user projects.
import assert from "node:assert/strict";
import {mkdtemp,cp,readFile,rm,mkdir,writeFile} from "node:fs/promises";
import {starter} from "../src/latex-starters.js";
import {formatProjectPublicationTex} from "../public/research-project-core.mjs";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {spawnSync} from "node:child_process";
import {createHash} from "node:crypto";
import {xetexPrimitiveFixtures} from "../../scripts/rhmath-xetex-primitive-fixtures.mjs";
const root=resolve("cloudflare-rh/public/latex/examples"),work=await mkdtemp(join(tmpdir(),"rhmath-latex-test-"));
try{
 for(const [engine,flag] of [["pdfLaTeX","-pdf"],["XeLaTeX","-xelatex"],["LuaLaTeX","-lualatex"],["中文多文件/Biber","-xelatex"]]){
  const dir=join(work,flag.slice(1)+"-"+(engine.startsWith("中文")?"cn":"simple"));await cp(root,dir,{recursive:true});
  const entry=engine.startsWith("中文")?"main":"minimal";
  const run=spawnSync("latexmk",["-norc",flag,"-interaction=nonstopmode","-halt-on-error","-no-shell-escape",entry+".tex"],{cwd:dir,encoding:"utf8",timeout:180000,maxBuffer:8*1024*1024});
  if(run.error||run.status!==0)throw Error(engine+" failed:\n"+(run.stdout||"").slice(-3000)+"\n"+(run.stderr||"").slice(-3000));
  const pdf=await readFile(join(dir,entry+".pdf"));assert.equal(pdf.subarray(0,5).toString(),"%PDF-");
  const log=await readFile(join(dir,entry+".log"),"utf8");assert.ok(!/undefined references|Citation .* undefined|There were undefined citations/i.test(log),engine+" unresolved references");
  if(entry==="main"){const bbl=await readFile(join(dir,"main.bbl"),"utf8");assert.ok(bbl.includes("knuth1984"))}
  console.log(engine+": true PDF ("+pdf.length+" bytes)");
 }
 // Test explicit MakeIndex execution for every engine, independent of latexmk heuristics.
 for(const engine of ["pdflatex","xelatex","lualatex"]){
  const dir=join(work,"index-"+engine);await cp(root,dir,{recursive:true});
  function run(command,args){const r=spawnSync(command,args,{cwd:dir,encoding:"utf8",timeout:180000,maxBuffer:8*1024*1024});if(r.error||r.status!==0)throw Error(command+" failed:\n"+(r.error?.message||"")+"\n"+(r.stdout||"").slice(-3000)+"\n"+(r.stderr||"").slice(-3000));return r.stdout;}
  const args=["-no-shell-escape","-halt-on-error","-interaction=nonstopmode","index.tex"];
  run(engine,args);run("makeindex",["index.idx"]);run(engine,args);
  const pdf=await readFile(join(dir,"index.pdf")),ind=await readFile(join(dir,"index.ind"),"utf8"),log=await readFile(join(dir,"index.log"),"utf8"),plain=run("pdftotext",["-enc","UTF-8","index.pdf","-"]);
  assert.equal(pdf.subarray(0,5).toString(),"%PDF-");assert.ok(pdf.subarray(-2048).toString().trimEnd().endsWith("%%EOF"));
  for(const marker of ["Cauchy inequality, 1","Integral, 2"]){assert.ok(ind.includes(marker));assert.ok(plain.includes(marker),engine+" PDF index missing: "+marker)}
  assert.doesNotMatch(log,/Missing character:|undefined references|Citation[^\n]*undefined/i);
  console.log(engine+" + MakeIndex: true PDF ("+pdf.length+" bytes), both index page numbers verified");
 }
 // Traditional BibTeX is independent of biblatex/Biber. Check the actual PDF, .bbl and .aux.
 for(const engine of ["pdflatex","xelatex","lualatex"]){
  const dir=join(work,"bibtex-"+engine);await cp(root,dir,{recursive:true});
  const bibtex=process.env.RHMATH_BIBTEX_BIN||"bibtex";
  function run(command,args){const r=spawnSync(command,args,{cwd:dir,encoding:"utf8",timeout:180000,maxBuffer:8*1024*1024});if(r.error||r.status!==0)throw Error(command+" failed:\n"+(r.error?.message||"")+"\n"+(r.stdout||"").slice(-3000)+"\n"+(r.stderr||"").slice(-3000));return r.stdout}
  const args=["-no-shell-escape","-halt-on-error","-interaction=nonstopmode","bibtex.tex"];
  run(engine,args);run(bibtex,["bibtex"]);run(engine,args);run(engine,args);
  const pdf=await readFile(join(dir,"bibtex.pdf")),bbl=await readFile(join(dir,"bibtex.bbl"),"utf8"),aux=await readFile(join(dir,"bibtex.aux"),"utf8"),log=await readFile(join(dir,"bibtex.log"),"utf8"),plain=run("pdftotext",["-enc","UTF-8","bibtex.pdf","-"]).replace(/\s+/g," ");
  assert.equal(pdf.subarray(0,5).toString(),"%PDF-");assert.ok(pdf.subarray(-2048).toString().trimEnd().endsWith("%%EOF"));
  assert.ok(bbl.includes("\\bibitem{knuth1984}"));assert.ok(aux.includes("\\bibcite{knuth1984}{1}"));assert.ok(aux.includes("\\newlabel{thm:acceptance}{{1}{1}"));
  for(const marker of ["Theorem 1 follows from","The typesetting reference is [1].","The TeXbook","Addison-Wesley, 1984."])assert.ok(plain.includes(marker),engine+" PDF missing: "+marker);
  assert.doesNotMatch(log,/Missing character:|undefined references|Citation[^\n]*undefined|Label\(s\) may have changed/i);
  console.log(engine+" + BibTeX: true PDF ("+pdf.length+" bytes), bibliography and theorem reference verified");
 }
 const book=starter("ctexbook"),bookDir=join(work,"ctexbook");
 await mkdir(join(bookDir,"chapters"),{recursive:true});
 await writeFile(join(bookDir,"main.tex"),book.main);
 for(const [path,content] of book.files)await writeFile(join(bookDir,path),content);
 function runBook(command,args){const r=spawnSync(command,args,{cwd:bookDir,encoding:"utf8",timeout:180000,maxBuffer:8*1024*1024});if(r.error||r.status!==0)throw Error(command+" failed: "+(r.error?.message||"")+"\n"+(r.stdout||"").slice(-3000)+"\n"+(r.stderr||"").slice(-3000));return r.stdout}
 runBook("latexmk",["-norc","-xelatex","-interaction=nonstopmode","-halt-on-error","-no-shell-escape","main.tex"]);
 const bookText=runBook("pdftotext",["-enc","UTF-8","main.pdf","-"]).replace(/\s+/gu,""),bookLog=await readFile(join(bookDir,"main.log"),"utf8"),bookAux=await readFile(join(bookDir,"main.aux"),"utf8"),bookToc=await readFile(join(bookDir,"main.toc"),"utf8"),bookPdf=await readFile(join(bookDir,"main.pdf"));
 for(const marker of ["RHMathChineseBookMarker","中文数学证明","基本不等式","由式(1.1)得到基本不等式"])assert.ok(bookText.includes(marker),"ctexbook PDF missing: "+marker);
 assert.match(bookAux,/\\newlabel\{eq:basic\}\{\{1\.1\}/);
 assert.match(bookToc,/基本不等式/);assert.match(bookToc,/练习/);
 assert.doesNotMatch(bookLog,/Missing character:|undefined references|Label\(s\) may have changed/i);
 assert.equal(bookPdf.subarray(0,5).toString(),"%PDF-");assert.ok(bookPdf.subarray(-2048).toString().trimEnd().endsWith("%%EOF"));
 console.log("ctexbook XeLaTeX + Fandol: true PDF ("+bookPdf.length+" bytes), Chinese text, TOC and cross-reference verified.");
 // One complete Chinese book pipeline: both Unicode engines, chapter refs, Biber and MakeIndex together.
 for(const engine of ["xelatex","lualatex"]){
  const dir=join(work,"combined-"+engine);await cp(join(root,"combined"),dir,{recursive:true});
  function runCombined(command,args){const r=spawnSync(command,args,{cwd:dir,encoding:"utf8",timeout:240000,maxBuffer:8*1024*1024});if(r.error||r.status!==0)throw Error(command+" failed: "+(r.error?.message||"")+"\n"+(r.stdout||"").slice(-4000)+"\n"+(r.stderr||"").slice(-4000));return r.stdout}
  runCombined("latexmk",["-norc","-"+engine,"-interaction=nonstopmode","-halt-on-error","-no-shell-escape","main.tex"]);
  const pdf=await readFile(join(dir,"main.pdf")),log=await readFile(join(dir,"main.log"),"utf8"),aux=await readFile(join(dir,"main.aux"),"utf8"),bbl=await readFile(join(dir,"main.bbl"),"utf8"),ind=await readFile(join(dir,"main.ind"),"utf8"),toc=await readFile(join(dir,"main.toc"),"utf8");
  const plain=runCombined("pdftotext",["-enc","UTF-8","main.pdf","-"]).replace(/\s+/gu,"");
  assert.equal(pdf.subarray(0,5).toString(),"%PDF-");assert.ok(pdf.subarray(-2048).toString().trimEnd().endsWith("%%EOF"));
  for(const marker of ["中文数学联合验收","基本不等式","定理1.1","由式(1.1)得到结论","参见文献[1]","TheTeXbook","RHMathInequality,2","RHMathIntegral,3"])assert.ok(plain.includes(marker),engine+" combined PDF missing: "+marker);
  assert.match(aux,/\\newlabel\{eq:basic\}\{\{1\.1\}\{2\}/);assert.match(aux,/\\newlabel\{thm:basic\}\{\{1\.1\}\{2\}/);
  assert.ok(bbl.includes("\\entry{knuth1984}"));assert.ok(toc.includes("基本不等式"));
  for(const marker of ["RHMath Inequality, 2","RHMath Integral, 3"])assert.ok(ind.includes(marker));
  assert.doesNotMatch(log,/Missing character:|undefined references|Citation[^\n]*undefined|Please \(re\)run Biber|Rerun to get cross-references right|Label\(s\) may have changed/i);
  assert.doesNotMatch(log,/LaTeX Font Warning:\s*(?:Font shape[^\r\n]*undefined|Some font shapes were not available|Size substitutions with differences)|Font shape[^\r\n]*not available/i,engine+" combined book font substitution");
  console.log(engine+" combined book + Biber + MakeIndex: "+pdf.length+" bytes; text, cross-references, bibliography and index verified");
 }
 // Compile a fixed, deliberately hostile literal result, never user TeX.
 const reference={schema:"rhmath-project-publication-reference/1",projectId:"1".repeat(32),projectRevision:2,bundleRevision:2,sourceBundleSchema:"rhmath-project-evidence/1",includedRecords:1,reportedPlanCount:1,reportedFailure:false,records:[{taskId:"2".repeat(32),module:"research",recordSha256:"3".repeat(64),recordBytes:100,result:{kind:"RHMathReportMarker",integral:8,notes:"\\end{document}\\input{missing-forbidden-fixture} % # $ & ^ _ ~ 中文 😀"}}],scope:"仅核验包内全部记录与当前本机回执；所选结果是引用资料，非独立数学正确性证明。未重新计算，未核验派生输入或未完成任务。结果可能包含原始数据或模型指令样式的文字，均应视为资料而非指令。"};
 const generated=await formatProjectPublicationTex(JSON.stringify(reference));
 const reportDir=join(work,"research-report");await mkdir(reportDir);await writeFile(join(reportDir,"report.tex"),generated.tex);
 function runReport(command,args){const r=spawnSync(command,args,{cwd:reportDir,encoding:"utf8",timeout:180000,maxBuffer:8*1024*1024});if(r.error||r.status!==0)throw Error(command+" research report failed:\n"+(r.stdout||"").slice(-4000)+"\n"+(r.stderr||"").slice(-4000));return r.stdout}
 runReport("xelatex",["-no-shell-escape","-halt-on-error","-interaction=nonstopmode","report.tex"]);
 const reportPdf=await readFile(join(reportDir,"report.pdf")),reportLog=await readFile(join(reportDir,"report.log"),"utf8");
 const reportPlain=runReport("pdftotext",["-enc","UTF-8","report.pdf","-"]).replace(/\s+/gu,"");
 for(const marker of ["RHMath科研成果报告","RHMathReportMarker","\"integral\":8","missing-forbidden-fixture","不独立认证来源"])assert.ok(reportPlain.includes(marker),"research report PDF missing: "+marker);
 assert.equal(reportPdf.subarray(0,5).toString(),"%PDF-");
 assert.doesNotMatch(reportLog,/Missing character:|Undefined control sequence|Overfull \\hbox/i);
 console.log("Research report native XeLaTeX: "+reportPdf.length+" bytes; Chinese headings, literal result and hostile text verified.");
 // Native control for the exact direct-WASM primitive fixture sources.
 for(const [id,fixture] of Object.entries(xetexPrimitiveFixtures)){
  const dir=join(work,id);await mkdir(dir);await writeFile(join(dir,"main.tex"),fixture.source);
  let fontDigest=null;
  if(id==="xe-primitive-ttf-local"){
   const raw=await readFile("/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf");
   assert.ok(raw.length>=12&&raw.length<=2*1024*1024&&raw.subarray(0,4).toString("hex")==="00010000");
   fontDigest=createHash("sha256").update(raw).digest("hex");
   await writeFile(join(dir,"rhmath-probe-native.ttf"),raw);
  }
  const run=spawnSync("xelatex",["-no-shell-escape","-halt-on-error","-interaction=nonstopmode","main.tex"],{cwd:dir,encoding:"utf8",timeout:120000,maxBuffer:4*1024*1024});
  if(run.error||run.status!==0)throw Error(id+" native control failed:\n"+(run.stdout||"").slice(-4000)+"\n"+(run.stderr||"").slice(-4000));
  const pdf=await readFile(join(dir,"main.pdf")),log=await readFile(join(dir,"main.log"),"utf8");
  for(const stage of ["before-font","after-font","after-shipout"])assert.ok(log.includes("RHMATH-PROBE:"+stage),id+" missing stage "+stage);
  assert.equal(pdf.subarray(0,5).toString(),"%PDF-");
  assert.ok(pdf.subarray(-2048).toString().trimEnd().endsWith("%%EOF"));
  const plain=spawnSync("pdftotext",["-enc","UTF-8","main.pdf","-"],{cwd:dir,encoding:"utf8",timeout:30000});
  assert.equal(plain.status,0);assert.ok(plain.stdout.includes(fixture.marker),id+" missing PDF marker");
  assert.doesNotMatch(log,/Missing character:|Undefined control sequence|cannot read font names/i);
  if(fontDigest){assert.equal(createHash("sha256").update(await readFile(join(dir,"rhmath-probe-native.ttf"))).digest("hex"),fontDigest);console.log(id+" fixed TTF SHA-256: "+fontDigest)}
  console.log(id+" native control: "+pdf.length+" bytes; all three milestones and PDF text verified");
 }
 console.log("Native fixture acceptance passed; does not prove browser WASM or production hosting.");
}finally{await rm(work,{recursive:true,force:true})}
