// Run from a trusted environment with Git, XeLaTeX, latexmk, Biber and pdftotext.
// Only pinned upstream sources and original RHMath fixtures are compiled, never arbitrary user uploads.
import {readFile,mkdtemp,mkdir,writeFile,cp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve,basename} from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {elegantFixture,proof,references} from './elegant-fixtures.mjs';
const manifest=JSON.parse(await readFile(new URL('./elegant-versions.json',import.meta.url),'utf8'));
const work=await mkdtemp(join(tmpdir(),'rhmath-elegant-'));
function run(cmd,args,cwd,timeout=180000){
 const r=spawnSync(cmd,args,{cwd,encoding:'utf8',timeout,maxBuffer:8*1024*1024});
 if(r.error||r.status!==0)throw Error(cmd+' failed: '+(r.error?.message||'')+'\n'+(r.stdout||'').slice(-4000)+'\n'+(r.stderr||'').slice(-4000));
 return r.stdout.trim();
}
const hash=(bytes)=>createHash('sha256').update(bytes).digest('hex');
const gitBlob=bytes=>createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
const results=[];
// Fontconfig may find system-installed OTF files that kpsewhich does not list.
const fc=spawnSync('fc-list',['--format=%{file}\\n'],{encoding:'utf8',timeout:10000,maxBuffer:8*1024*1024});
const systemFonts=new Set((fc.stdout||'').split(/\r?\n/).filter(Boolean).map(x=>basename(x)));
function fontPresent(name,cwd){const found=spawnSync('kpsewhich',[name],{cwd,encoding:'utf8',timeout:10000});return (found.status===0&&!!found.stdout.trim())||systemFonts.has(name)}
const sourceRoot=process.env.RHMATH_ELEGANT_SOURCE_DIR?resolve(process.env.RHMATH_ELEGANT_SOURCE_DIR):null;
try{
 for(const tool of ['git','latexmk','xelatex','biber','pdftotext'])run(tool,[tool==='pdftotext'?'-v':'--version'],work,10000);
 for(const entry of manifest.templates){
  const upstream=sourceRoot?join(sourceRoot,entry.name):join(work,entry.name+'-upstream'),project=join(work,entry.name+'-test');
  if(!sourceRoot)await mkdir(upstream);await mkdir(join(project,'sections'),{recursive:true});
  try{
   if(!sourceRoot){run('git',['init','--quiet'],upstream);
   run('git',['remote','add','origin',entry.repository+'.git'],upstream);
   run('git',['fetch','--depth=1','origin',entry.commit],upstream);
   run('git',['checkout','--detach','FETCH_HEAD'],upstream);}
   assert.equal(run('git',['rev-parse','HEAD'],upstream),entry.commit);
   const cls=await readFile(join(upstream,entry.classFile));assert.equal(gitBlob(cls),entry.classBlob);
   const license=await readFile(join(upstream,'License'),'utf8');assert.match(license,/LPPL Version 1\.3c/);
   const missingFonts=entry.requiredXeFonts.filter(name=>!fontPresent(name,project));
   if(missingFonts.length){results.push({name:entry.name,tag:entry.tag,commit:entry.commit,classBlob:gitBlob(cls),pass:false,stage:'font-preflight',missingFonts});continue}
   await writeFile(join(project,entry.classFile),cls);await writeFile(join(project,'License'),license);
   const name=entry.classFile.replace(/\.cls$/,'');
   await writeFile(join(project,'main.tex'),elegantFixture(name));
   await writeFile(join(project,'sections/proof.tex'),proof);
   await writeFile(join(project,'references.bib'),references);
   run('latexmk',['-norc','-xelatex','-halt-on-error','-interaction=nonstopmode','-no-shell-escape','main.tex'],project,240000);
   const pdf=await readFile(join(project,'main.pdf')),log=await readFile(join(project,'main.log'),'utf8'),bbl=await readFile(join(project,'main.bbl'),'utf8'),aux=await readFile(join(project,'main.aux'),'utf8');
   assert.equal(pdf.subarray(0,5).toString(),'%PDF-');assert.ok(pdf.subarray(-2048).toString().trimEnd().endsWith('%%EOF'));
   assert.ok(bbl.includes('knuth1984'));assert.ok(aux.includes('eq:basic'));
   assert.doesNotMatch(log,/Missing character:|undefined references|Citation[^\n]*undefined|Please \(re\)run Biber|Rerun to get cross-references right/i);
   const text=run('pdftotext',['-enc','UTF-8','main.pdf','-'],project).replace(/\s+/g,'');
   for(const marker of ['中文数学验收','RHMathElegantAcceptance','ProofMarker','TheTeXbook'])assert.ok(text.includes(marker),entry.name+' missing '+marker);
   results.push({name:entry.name,tag:entry.tag,commit:entry.commit,classBlob:gitBlob(cls),pdfBytes:pdf.length,pdfSha256:hash(pdf),pass:true});
  }catch(e){results.push({name:entry.name,tag:entry.tag,commit:entry.commit,pass:false,error:String(e.message).slice(-5000)})}
 }
 const report={schema:1,scope:'真实原生 XeLaTeX/Biber；非 WASM 或生产部署',results};
 const output=process.argv[2];if(output)await writeFile(resolve(output),JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify(report,null,2));
 if(results.some(x=>!x.pass)||results.length!==3)process.exitCode=1;
}finally{await rm(work,{recursive:true,force:true})}
