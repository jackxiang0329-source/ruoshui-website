// Native TeX fixture acceptance; run in a trusted local TeX Live installation, never arbitrary user projects.
import assert from "node:assert/strict";
import {mkdtemp,cp,readFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {spawnSync} from "node:child_process";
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
 console.log("Native fixture acceptance passed; does not prove browser WASM or production hosting.");
}finally{await rm(work,{recursive:true,force:true})}
