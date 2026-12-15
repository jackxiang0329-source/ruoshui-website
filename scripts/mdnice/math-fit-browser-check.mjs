// Independent real-browser test of the exact repository helper, without a server or Markdown parser.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
const source=await readFile(process.argv[2],'utf8');
const start=source.indexOf('export function fitPreviewMath(root){');
assert.ok(start>=0);
const end=source.indexOf('\nexport ',start+1);
assert.ok(end>start,'Missing next export boundary');
const code=source.slice(start,end).replace('export function fitPreviewMath','function fitPreviewMath');
assert.doesNotThrow(()=>new Function(code));
const browser=await chromium.launch();
try{
 for(const width of [320,390,1280]){
  const page=await browser.newPage({viewport:{width,height:900}});
  const terms='<mi>abcdefghij</mi><mo>+</mo>'.repeat(7)+'<mn>1</mn>';
  const extreme='<mi>abcdefghij</mi><mo>+</mo>'.repeat(150)+'<mn>1</mn>';
  await page.setContent('<style>body{margin:0;padding:12px}#preview{overflow:auto;width:100%}section{max-width:680px;padding:14px}math{font-size:20px}</style><div id="preview"><section><div data-rh-formula="test" data-rh-display="1"><math display="block"><mrow>'+terms+'</mrow></math></div><p>文字 <span data-rh-formula="short" data-rh-display="0"><math><mi>x</mi></math></span></p><p><strong><span data-rh-formula="longinline" data-rh-display="0"><math><mrow>'+terms+'</mrow></math></span></strong></p><div data-rh-formula="huge" data-rh-display="1"><math display="block"><mrow>'+extreme+'</mrow></math></div></section></div>');
  await page.addScriptTag({content:code});
  const result=await page.evaluate(()=>{
   const root=document.getElementById('preview'),result=fitPreviewMath(root);
   return {result,items:[...root.querySelectorAll('[data-rh-formula]')].map(x=>({fit:x.dataset.rhFit,wrapper:x.clientWidth,scroll:x.scrollWidth,math:x.querySelector('math').getBoundingClientRect().width,zoom:x.querySelector('math').style.zoom})),width:document.documentElement.scrollWidth};
  });
  assert.ok(result.width<=width+1);
  assert.ok(result.items[0].math<=result.items[0].wrapper+1);
  assert.ok(result.items[2].math<=result.items[2].wrapper+1);
  assert.equal(result.items[1].zoom,'1');
  assert.equal(result.items[3].fit,'scroll');
  assert.ok(result.items[3].scroll>result.items[3].wrapper);
  assert.deepEqual(result.result,{fitted:2,fallback:1});
  console.log(browser.version(),width,'7 math-fit assertions passed');
  await page.close();
 }
}finally{await browser.close()}
