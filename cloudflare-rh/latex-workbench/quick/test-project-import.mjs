import {readdirSync,readFileSync,existsSync} from 'node:fs';
import assert from 'node:assert/strict';
import {reservePath,folderPaths,wrapperRoot,unwrapRows,chooseImportedMain,incomingPaths,portableProjectPath,importCandidates,importSelection,compilePathPlan,restoreCompilePaths,rankProjectMain} from './project-import.mjs';
import {pathOf,chooseMain,compileSnapshot,diagnostics} from './policy.mjs';
import {compileOptions} from './busytex-contract.mjs';
const file=(name,webkitRelativePath)=>({name,webkitRelativePath});
const a=file('主文件.tex','教材/主文件.tex'),b=file('证明.tex','教材/章节/证明.tex');
assert.deepEqual(folderPaths([a,b],pathOf).map(x=>x.path),['主文件.tex','章节/证明.tex']);
assert.throws(()=>folderPaths([a,file('a.tex','other/a.tex')],pathOf));
assert.throws(()=>folderPaths([file('a.tex','book/b.tex')],pathOf));
assert.throws(()=>folderPaths([file('a.tex','a.tex')],pathOf));
assert.throws(()=>folderPaths([a,a],pathOf));
assert.throws(()=>incomingPaths([file('A.tex'),file('a.tex')],false,pathOf));
assert.throws(()=>incomingPaths([file('e\u0301.tex'),file('é.tex')],false,pathOf));
const main=new TextEncoder().encode('\\documentclass{article}\\begin{document}正文\\end{document}'),binary=Uint8Array.of(0,255,1);
const rows=[{path:'book/main.tex',content:main},{path:'book/figures/a.png',content:binary}];
assert.equal(wrapperRoot(rows),'book');
const out=unwrapRows(rows,'book',pathOf);
assert.deepEqual(out.map(x=>x.path),['main.tex','figures/a.png']);
assert.equal(out[1].content,binary);assert.equal(rows[0].path,'book/main.tex');
assert.equal(wrapperRoot([...rows,{path:'README.txt',content:main}]),null);
assert.throws(()=>unwrapRows(rows,'wrong',pathOf));
const imported=[{path:'z.tex',content:main},{path:'main.tex',content:main}];
assert.equal(chooseImportedMain(imported,'z.tex',false,chooseMain),'z.tex');
assert.equal(chooseImportedMain(imported,'z.tex',true,chooseMain),'main.tex');
assert.equal(chooseImportedMain(imported,'gone.tex',false,chooseMain),'main.tex');
console.log('Project import paths, wrapped ZIP, attachment bytes and main selection passed.');

// Both front ends now share the same policy; folder imports retain exact file objects.
assert.equal(pathOf,portableProjectPath);
for(const path of ['章节/证明.tex','e\u0301.tex','a/b.png'])assert.equal(portableProjectPath(path),path.normalize('NFC'));
for(const path of ['', '../main.tex','a//b','CON.tex','a.','__proto__','a\\b','a:b'])assert.throws(()=>portableProjectPath(path));

// Main-site import and configuration ownership regressions (merged from historical test).
{
const enc=new TextEncoder(),decode=bytes=>new TextDecoder('utf-8',{fatal:true}).decode(bytes);
const valid=enc.encode('中文数学'),other=enc.encode('other'),bad=Uint8Array.of(255,254),blank=enc.encode(' \n');
const profile={main:'main.tex',mode:'tex'};
const rows=[['main.tex',valid],['other.tex',other],['sections/a.tex',valid]];
assert.deepEqual(importCandidates(rows,profile,1024,decode).map(x=>x[0]),['main.tex','other.tex']);
for(const bytes of [bad,blank,new Uint8Array(1025)])assert.throws(()=>importCandidates([['main.tex',bytes],['other.tex',other]],profile,1024,decode),/不会自动改选/);
assert.throws(()=>importCandidates([['sections/a.tex',valid]],null,1024,decode),/根目录/);
assert.throws(()=>importSelection(rows,profile,'other.tex',true,1024,decode),/不属于/);
assert.throws(()=>importSelection(rows,profile,'sections/a.tex',false,1024,decode),/有效主文件/);
assert.deepEqual(importSelection(rows,profile,'main.tex',true,1024,decode),{source:'中文数学',mode:'tex',restore:true});
assert.deepEqual(importSelection(rows,profile,'other.tex',false,1024,decode),{source:'other',mode:'tex',restore:false});
const txt=[['notes.txt',valid]];
assert.throws(()=>importCandidates(txt,null,1024,decode));
assert.equal(importSelection(txt,{main:'notes.txt',mode:'markdown'},'notes.txt',true,1024,decode).mode,'markdown');
assert.throws(()=>importSelection(rows,null,'main.tex',true,1024,decode));
console.log('Strict main-file import and configuration ownership regression passed.');
}

// Keep the source object and exact directory structure when selecting a prefix.
const retained=folderPaths([a,b],pathOf,{keepRoot:true,prefix:'数学著作'});
assert.deepEqual(retained.map(x=>x.path),['数学著作/教材/主文件.tex','数学著作/教材/章节/证明.tex']);
assert.equal(retained[0].file,a);assert.equal(retained[1].file,b);
assert.deepEqual(folderPaths([a,b],pathOf,{prefix:'资料'}).map(x=>x.path),['资料/主文件.tex','资料/章节/证明.tex']);
assert.throws(()=>folderPaths([a,b],pathOf,{prefix:'../outside'}));
assert.throws(()=>folderPaths([file('章','book/章'),file('证明.tex','book/章/证明.tex')],pathOf),/冲突/);
assert.throws(()=>folderPaths([file('证明.tex','book/章/证明.tex'),file('章','book/章')],pathOf),/冲突/);
assert.throws(()=>folderPaths([file('a','book/a'),file('b','book/A/b')],pathOf),/冲突/);

// Historical compile-root regression suite, retained in the common project tests.
{
const paths=['book/main.tex','book/sections/proof.tex','README.txt','other/main.tex'];
const plan=compilePathPlan(paths,paths[0],'main');
assert.equal(plan.prefix,'book/');assert.equal(plan.engineMain,'main.tex');
assert.deepEqual(plan.enginePaths,['main.tex','sections/proof.tex']);
assert.deepEqual(plan.excluded,['README.txt','other/main.tex']);
assert.deepEqual(restoreCompilePaths([{path:'sections/proof.tex',line:2},{path:'unknown.tex',line:1}],plan),[{path:'book/sections/proof.tex',line:2}]);
assert.equal(compilePathPlan(paths,paths[0]).engineMain,'book/main.tex');
assert.deepEqual(compilePathPlan(paths,paths[0]).excluded,[]);
assert.throws(()=>compilePathPlan(paths,'missing.tex','main'));
assert.throws(()=>compilePathPlan(paths,paths[0],'other'));
assert.equal(compilePathPlan(['main.tex'],'main.tex','main').prefix,'');
const enc=new TextEncoder(),files=new Map(paths.map(p=>[p,enc.encode(p)]));
const snapshot=compileSnapshot(files,paths[0],{scope:'main',engine:'xe',collection:'basic',biber:false,bibtex:false,index:false},1);
assert.equal(snapshot.main,paths[0]);assert.equal(compileOptions(snapshot).mainTexPath,'main.tex');
assert.deepEqual(snapshot.additionalFiles.map(f=>f.path),['sections/proof.tex']);
assert.deepEqual(snapshot.additionalFiles[0].content,files.get(paths[1]));
assert.notEqual(snapshot.additionalFiles[0].content,files.get(paths[1]));
assert.deepEqual(restoreCompilePaths(diagnostics('./sections/proof.tex:2: Error',plan.enginePaths),plan),[{path:paths[1],line:2,message:'Error'}]);
console.log('Compile root selection, file isolation and original diagnostic path mapping passed.');
}

const enc=new TextEncoder();
const fake=enc.encode('\\begin{verbatim}\n\\documentclass{book}\n\\begin{document}\n\\end{verbatim}');
const genuine=enc.encode('\\documentclass{ctexbook}\r\\begin{document}\r中文书稿');
assert.equal(chooseMain([{path:'main.tex',content:fake},{path:'书稿.tex',content:genuine}]),'书稿.tex');
assert.equal(chooseMain([{path:'main.tex',content:enc.encode(' \r\n')},{path:'书稿.tex',content:genuine}]),'书稿.tex');
assert.throws(()=>chooseMain([{path:'main.tex',content:enc.encode(' \r\n')}]));
assert.equal(rankProjectMain([{path:'main.tex',content:Uint8Array.of(255)},{path:'书稿.tex',content:genuine}],()=>0),'书稿.tex');
assert.throws(()=>compilePathPlan(['main.tex','../bad.tex'],'main.tex'));
assert.throws(()=>compilePathPlan(['main.tex','MAIN.tex'],'main.tex'));
assert.throws(()=>compilePathPlan(['main.tex','chapters','chapters/proof.tex'],'main.tex'));
assert.throws(()=>compilePathPlan(['main.tex','e\u0301.tex'],'main.tex'));
const chinesePlan=compilePathPlan(['书稿/主文件.tex','书稿/章节/证明.tex','外部.tex'],'书稿/主文件.tex','main');
assert.deepEqual(chinesePlan.enginePaths,['主文件.tex','章节/证明.tex']);
assert.deepEqual(restoreCompilePaths([{path:'章节/证明.tex',line:3}],chinesePlan),[{path:'书稿/章节/证明.tex',line:3}]);


// Check relative static imports after historical file consolidation.
const directory=new URL("./",import.meta.url);
for(const name of readdirSync(directory).filter(n=>/\.(?:js|mjs)$/.test(n))){
 const source=readFileSync(new URL(name,directory),"utf8");
 for(const match of source.matchAll(/^\s*(?:import|export)\s+[^;\r\n]*?\sfrom\s*['"](\.[^'"]+)['"]/gm)){
  const path=match[1].split("?")[0];
  assert.ok(existsSync(new URL(path,directory)),name+" imports missing "+path);
 }
}


const reservedPaths=new Set();
reservePath(reservedPaths,'章节/证明.tex');
assert.throws(()=>reservePath(reservedPaths,'章节/证明.tex'),/重复/);
assert.throws(()=>reservePath(reservedPaths,'章节'),/冲突/);
assert.throws(()=>reservePath(reservedPaths,'章节/证明.tex/子.tex'),/冲突/);
assert.equal(reservedPaths.size,1);
