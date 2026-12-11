import assert from 'node:assert/strict';
import {readFile,readdir,access} from 'node:fs/promises';
import {validateSnapshot,checkRevision} from '../cloudflare-rh/src/latex-persistence.js';
const good={schema:1,settings:{source:'中文数学文稿',mainFile:'main.tex',mode:'tex',engine:'auto',template:'paper'},files:[{path:'chapters/a.tex',blob:new Blob(['original'])},{path:'figures/a.png',blob:new Blob([Uint8Array.of(0,255,1)])}],edit:{path:'chapters/a.tex',text:'unsaved'}};
assert.equal(validateSnapshot(good),good);
const luaDraft={...good,settings:{...good.settings,engine:'lualatex'}};
assert.equal(validateSnapshot(luaDraft).settings.engine,'lualatex');
assert.throws(()=>validateSnapshot({...good,settings:{...good.settings,engine:'lua'}}));
assert.equal(await good.files[0].blob.text(),'original');
assert.equal(good.edit.text,'unsaved');
assert.throws(()=>validateSnapshot({...good,edit:{path:'missing.tex',text:'a'}}));
assert.throws(()=>validateSnapshot({...good,files:[...good.files,{path:'Main.tex',blob:new Blob()}]}));
assert.throws(()=>validateSnapshot({...good,files:[{path:'../evil.tex',blob:new Blob()}]}));
assert.throws(()=>validateSnapshot({...good,settings:{...good.settings,engine:'invalid'}}));
assert.throws(()=>validateSnapshot({...good,settings:{...good.settings,source:'x'.repeat(1048577)}}));
assert.doesNotThrow(()=>checkRevision(null,null));
assert.doesNotThrow(()=>checkRevision({revision:'a'},'a'));
assert.throws(()=>checkRevision({revision:'b'},'a'),/另一标签页/);
assert.throws(()=>checkRevision(null,'a'));
const html=await readFile('cloudflare-rh/public/latex.html','utf8'),js=await readFile('cloudflare-rh/src/latex-workbench.js','utf8');
const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(x=>x[1]);
assert.equal(new Set(ids).size,ids.length);
const engineMenu=html.match(/<select id="engine">([\s\S]*?)<\/select>/)?.[1];
assert.deepEqual([...engineMenu.matchAll(/<option value="([^"]+)"/g)].map(x=>x[1]),['auto','pdflatex','xelatex','lualatex']);
for(const [,id] of js.matchAll(/\$\('([^']+)'\)/g))assert.ok(ids.includes(id),'missing element '+id);
console.log('RHMath LaTeX snapshot validation, revision conflicts and DOM contracts passed (not a browser IndexedDB or PDF test).');

const handoff={lua:true,advanced:{collection:'extra',biber:true,bibtex:false,index:true}};
assert.equal(validateSnapshot({...good,handoff}).handoff,handoff);
assert.throws(()=>validateSnapshot({...good,handoff:{lua:true,advanced:{collection:'extra',biber:true,bibtex:true,index:false}}}));
assert.throws(()=>validateSnapshot({...good,handoff:{lua:true,execute:'bad'}}));


// Historical module merges must leave no dangling relative imports in the main site.
const sourceDir=new URL('../cloudflare-rh/src/',import.meta.url);
for(const name of (await readdir(sourceDir)).filter(n=>/^latex-.*\.(?:js|mjs)$/.test(n))){
 const source=await readFile(new URL(name,sourceDir),'utf8');
 for(const match of source.matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s*)['"](\.[^'"]+)['"]/g)){
  const dependency=match[1].split('?')[0];
  try{await access(new URL(dependency,sourceDir))}
  catch{assert.fail(name+' imports missing '+dependency)}
 }
}
