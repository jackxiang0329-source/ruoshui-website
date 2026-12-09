// Actual Chromium tests of the editor helpers, without loading the production controller.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {browserFixtureSource} from './browser-fixture-source.mjs';
const source=await readFile(process.argv[2],'utf8');
const code=browserFixtureSource(source,{start:'// Literal editor operations',end:'// Emergency snapshots'});
const browser=await chromium.launch();
try{
 for(const width of [320,390,1280]){
  const page=await browser.newPage({viewport:{width,height:900}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.setContent('<style>body{margin:8px}textarea,input{box-sizing:border-box;max-width:100%}</style><textarea id="source">甲乙甲</textarea><button data-insert="bold">加粗</button><details id="findPanel"><input id="findQuery" value="甲"><input id="replaceText" value="丙"><button id="findNext">查找</button><button id="replaceOne">替换</button><button id="replaceAll">全部</button></details><p id="findStatus"></p><p id="editorStats"></p>');
  await page.addScriptTag({content:code});
  const checks=await page.evaluate(()=>{
   const src=document.querySelector('#source'),$=id=>document.getElementById(id);let edits=0,starts=0;
   const tools=mountEditorTools(document,src,()=>edits++,()=>starts++);
   const results=[],check=(name,v)=>{if(!v)throw Error(name);results.push(name)};
   src.dispatchEvent(new CompositionEvent('compositionstart'));src.value='甲乙甲';src.setSelectionRange(0,1);
   src.dispatchEvent(new InputEvent('input',{isComposing:true}));
   check('composition active',tools.isComposing());
   check('no commit during composition',edits===0&&starts===1);
   document.querySelector('[data-insert=bold]').click();check('format blocked',src.value==='甲乙甲'&&$('findStatus').textContent.includes('先完成输入法'));
   $('findNext').click();check('search blocked',src.selectionStart===0&&src.selectionEnd===1);
   $('replaceOne').click();$('replaceAll').click();check('replace blocked',src.value==='甲乙甲'&&edits===0);
   src.dispatchEvent(new KeyboardEvent('keydown',{key:'b',ctrlKey:true,cancelable:true}));check('shortcut blocked',src.value==='甲乙甲'&&edits===0);
   src.dispatchEvent(new CompositionEvent('compositionend'));check('composition committed',!tools.isComposing()&&edits===1);
   document.querySelector('[data-insert=bold]').click();check('format resumes',src.value==='**甲**乙甲'&&edits===2);
   check('layout',document.documentElement.scrollWidth<=innerWidth+1);
   return results;
  });
  assert.equal(checks.length,9);assert.deepEqual(errors,[]);
  console.log(browser.version(),width,'9 composition checks passed');await page.close();
 }
}finally{await browser.close()}
