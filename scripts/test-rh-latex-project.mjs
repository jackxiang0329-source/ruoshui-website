import assert from 'node:assert/strict';
import {zipSync} from 'fflate';
import {safePath,checkPaths,pack,unpack,rootProject,preferredMain,diagnostics,lineRange,MAX_EXTRAS,directoryEntries,unchangedText,mainFromPath,changeDependency,dependencyTree,pathMentions} from '../cloudflare-rh/src/latex-project.js';
const e=new TextEncoder(),d=new TextDecoder();
const entries=[['main.tex',e.encode('中文数学稿件')],['sections/proof.tex',e.encode('proof')],['figures/a.png',Uint8Array.of(0,255,1,99)]];
const recovered=new Map(await unpack(pack(entries)));
for(const [name,value] of entries)assert.deepEqual(recovered.get(name),value);
assert.deepEqual(rootProject(entries.map(([p,b])=>['book/'+p,b])).map(x=>x[0]),entries.map(x=>x[0]));
for(const p of ['../a.tex','/a.tex','x\\a.tex','x/../a.tex','CON.tex','x//y.tex','a.','a:foo','__proto__','constructor/a.tex'])assert.throws(()=>safePath(p));
assert.throws(()=>checkPaths(['Main.tex','main.tex']));
assert.throws(()=>checkPaths(['chapters','chapters/a.tex']));
await assert.rejects(unpack(zipSync({'../main.tex':e.encode('bad')})));
await assert.rejects(unpack(zipSync({'a.tex':new Uint8Array(MAX_EXTRAS+1024*1024+1)})));
await assert.rejects(unpack(Uint8Array.of(1,2,3)));
assert.deepEqual(diagnostics('./sections/proof.tex:12: Undefined control sequence\n/other/a.tex:1: no\n! error\nl.8 bad',['main.tex','sections/proof.tex']).located,[{path:'sections/proof.tex',line:12,message:'Undefined control sequence',kind:'error'}]);
assert.equal(diagnostics('! error\nl.8 bad',['main.tex']).located.length,0);
assert.deepEqual(lineRange('a\nbc\nd',2),[2,4]);assert.equal(lineRange('a',2),null);
console.log('RHMath LaTeX project ZIP and diagnostics regression passed (Node, not WASM).');

const normal=pack(entries),broken=normal.slice();
broken[30+'main.tex'.length]^=1;
await assert.rejects(unpack(broken),/CRC/);
assert.deepEqual(new Map(await unpack(zipSync(Object.fromEntries(entries),{level:6}))),new Map(entries));
assert.equal(preferredMain([['main.tex',e.encode('chapter fragment')],['book.tex',e.encode('\\documentclass{book}\\begin{document}')]]),'book.tex');
assert.equal(preferredMain([['main.tex',e.encode('\\documentclass{article}\\begin{document}')],['book.tex',e.encode('\\documentclass{book}\\begin{document}')]]),'main.tex');

// Malformed metadata falsely declares one byte while the compressed stream emits 8192 bytes.
const dishonest=zipSync({'main.tex':new Uint8Array(8192).fill(65)},{level:6});
const view=new DataView(dishonest.buffer,dishonest.byteOffset,dishonest.byteLength),end=dishonest.length-22,central=view.getUint32(end+16,true);
view.setUint32(22,1,true);view.setUint32(central+24,1,true);
await assert.rejects(unpack(dishonest),/实际解压长度超限/);

const folder=[{name:'proof.tex',webkitRelativePath:'chapters/proof.tex'},{name:'a.png',webkitRelativePath:'chapters/figures/a.png'}];
assert.deepEqual(directoryEntries(folder,{keepRoot:true}).map(x=>x[0]),['chapters/proof.tex','chapters/figures/a.png']);
assert.deepEqual(directoryEntries(folder).map(x=>x[0]),['proof.tex','figures/a.png']);
assert.deepEqual(directoryEntries(folder,{keepRoot:true,prefix:'assets'}).map(x=>x[0]),['assets/chapters/proof.tex','assets/chapters/figures/a.png']);
assert.throws(()=>directoryEntries([{name:'x.tex',webkitRelativePath:'x.tex'}]));
assert.throws(()=>directoryEntries([...folder,{name:'x.tex',webkitRelativePath:'other/x.tex'}]));
assert.throws(()=>directoryEntries(folder,{prefix:'../bad'}));
assert.throws(()=>directoryEntries([folder[0],folder[0]]));
assert.equal(mainFromPath('book.ltx'),'book.tex');assert.throws(()=>mainFromPath('chapters/main.tex'));
assert.ok(unchangedText('a\r\nb\r\n','a\nb\n'));assert.ok(!unchangedText('a\r\nb','a\nc'));
console.log('Project directory root/prefix, main path and unchanged byte preservation regression passed.');

const blobA=new Blob(['A']),blobB=new Blob(['B']),original=new Map([['chapters/one.tex',blobA],['figures/a.png',blobB]]);
const moved=changeDependency(original,'main.tex','chapters/one.tex','chapters/two.tex');
assert.equal(moved.get('chapters/two.tex'),blobA);assert.ok(!moved.has('chapters/one.tex'));assert.ok(original.has('chapters/one.tex'));
const copied=changeDependency(original,'main.tex','chapters/one.tex','backup/one.tex',true);
assert.equal(copied.get('backup/one.tex'),blobA);assert.equal(copied.size,3);
assert.throws(()=>changeDependency(original,'main.tex','chapters/one.tex','main.tex'));
assert.throws(()=>changeDependency(original,'main.tex','chapters/one.tex','figures/a.png'));
assert.throws(()=>changeDependency(original,'main.tex','chapters/one.tex','figures/a.png/new.tex'));
assert.throws(()=>changeDependency(original,'main.tex','chapters/one.tex','../bad.tex'));
assert.deepEqual(dependencyTree(['chapters/one.tex','figures/a.png','chapters/appendix/two.tex','refs.bib']),{dirs:[{name:'chapters',dirs:[{name:'appendix',dirs:[],files:['chapters/appendix/two.tex']}],files:['chapters/one.tex']},{name:'figures',dirs:[],files:['figures/a.png']}],files:['refs.bib']});
assert.deepEqual(pathMentions([['main.tex','\\input{chapters/one}\n\\input{chapters/two}']], 'chapters/one.tex'),[{path:'main.tex',line:1}]);
console.log('File tree, immutable move/copy, path collision and literal reference hints passed.');
