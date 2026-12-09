// Real browser static shell check: reads the actual committed HTML, without loading its controller.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
const raw=await readFile(process.argv[2],'utf8');
const html=raw.replace('<script type="module" src="/toolbox/mdnice.js"></script>','');
assert.notEqual(html,raw);assert.doesNotMatch(html,/<script\b/i);
const browser=await chromium.launch();
try{
 for(const width of [320,390,1280])for(const scheme of ['light','dark']){
  const page=await browser.newPage({viewport:{width,height:900},colorScheme:scheme});
  await page.setContent(html);
  const measured=await page.evaluate(()=>{
   const $=s=>document.querySelector(s);
   return {width:document.documentElement.scrollWidth,bg:getComputedStyle(document.body).backgroundColor,preview:getComputedStyle($('#preview')).backgroundColor,buttons:[...document.querySelectorAll('#workbenchNav a')].map(e=>e.getBoundingClientRect().height),columns:getComputedStyle($('#columns')).gridTemplateColumns.split(' ').length,editor:$('#source').getBoundingClientRect().height};
  });
  assert.ok(measured.width<=width+1,'initial shell overflow');
  assert.equal(measured.bg,scheme==='light'?'rgb(247, 250, 248)':'rgb(20, 32, 29)');
  assert.equal(measured.preview,'rgb(255, 255, 255)');
  assert.ok(measured.buttons.every(h=>h>=44));
  assert.equal(measured.columns,width<=720?1:2);
  assert.ok(measured.editor>=(width<=720?270:360));
  await page.locator('#recoveryPanel summary').click();
  assert.ok(await page.locator('#recoveryDraft').isVisible());
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'recovery overflow');
  await page.close();
  console.log(browser.version(),width,scheme,'8 shell layout assertions passed');
 }
}finally{await browser.close()}
