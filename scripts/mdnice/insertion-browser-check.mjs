// Real DOM and image decode, with the committed insertion helper.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {browserFixtureSource} from './browser-fixture-source.mjs';
const code=browserFixtureSource(await readFile(process.argv[2],'utf8'),{start:'// Async insertion uses',end:'// Validate downloaded and explicitly published'});
const browser=await chromium.launch();
try{
 for(const width of [320,390,1280]){
  const page=await browser.newPage({viewport:{width,height:844}});
  await page.setContent('<style>body{margin:12px}textarea{width:100%;box-sizing:border-box}</style><textarea id="source"></textarea>');
  await page.addScriptTag({content:code});
  const tests=await page.evaluate(async()=>{
   const el=document.querySelector('#source'),tests=[];const check=(name,v)=>{if(!v)throw Error(name);tests.push(name)};
   const reset=()=>{el.value='甲乙丙';el.setSelectionRange(1,2)};reset();
   const snap=insertionSnapshot('doc',el,2);check('immutable',Object.isFrozen(snap));
   const reject=(name,fn)=>{let bad=false;try{fn()}catch{bad=true}check(name,bad)};
   reject('document',()=>commitInsertion(snap,'other',el,2,'X'));
   reject('epoch',()=>commitInsertion(snap,'doc',el,3,'X'));
   reject('composition',()=>commitInsertion(snap,'doc',el,2,'X',true));
   el.setSelectionRange(0,2);reject('selection moved',()=>commitInsertion(snap,'doc',el,2,'X'));reset();
   el.value='另一个正文';el.setSelectionRange(1,2);reject('text changed',()=>commitInsertion(snap,'doc',el,2,'X'));reset();
   reject('length',()=>commitInsertion(snap,'doc',el,2,'x'.repeat(50001)));check('no mutation after errors',el.value==='甲乙丙');
   const canvas=document.createElement('canvas');canvas.width=2;canvas.height=2;canvas.getContext('2d').fillRect(0,0,2,2);const data=canvas.toDataURL('image/png');const img=new Image();img.src=data;await img.decode();check('real image decoded',img.naturalWidth===2);
   el.setSelectionRange(0,0);reject('cursor moved during image decode',()=>commitInsertion(snap,'doc',el,2,'![图]('+data+')'));reset();
   commitInsertion(snap,'doc',el,2,'![图]('+data+')');check('correct insertion',el.value==='甲![图]('+data+')丙');check('selection collapsed',el.selectionStart===el.selectionEnd&&el.selectionEnd===el.value.length-1);
   reject('replay',()=>commitInsertion(snap,'doc',el,2,'X'));check('viewport width',document.documentElement.scrollWidth<=innerWidth+1);return tests;
  });
  assert.equal(tests.length,14);console.log(browser.version(),width,tests.length,'insertion checks passed');await page.close();
 }
}finally{await browser.close()}
