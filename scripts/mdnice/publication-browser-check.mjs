// Independent real Chromium publication diagnostics, reading the candidate source.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
const source=await readFile(process.argv[2],'utf8'),marker='// Publication diagnostics inspect only locally generated HTML';
assert.ok(source.includes(marker));
const code=source.slice(source.indexOf(marker)).replace(/^export function /gm,'function ');
const browser=await chromium.launch();
try{
 for(const width of [320,390,1280]){
  const page=await browser.newPage({viewport:{width,height:844}});
  await page.setContent('<style>body{margin:12px}textarea{box-sizing:border-box;width:100%;min-height:100px}#warnings{overflow-wrap:anywhere}</style><textarea readonly id="manual"></textarea><p id="warnings"></p>');
  await page.addScriptTag({content:code});
  const count=await page.evaluate(()=>{
   let n=0;const check=v=>{if(!v)throw Error('assertion '+n);n++};
   const html='<html><body><h1>测试</h1><span data-rh-formula="x^2" data-rh-display="0"><math><mi>x</mi></math></span><div data-rh-formula="bad" data-rh-display="1" data-rh-math-error="1"><code>bad</code></div><img src="data:image/png;base64,AAAA"><img src="data:image/svg+xml;charset=utf-8,%3Csvg%3E"><span data-rh-blocked-image="1">外部图片</span><table><tr><td>1</td></tr></table><a href="#anchor">链接</a></body></html>';
   const r=publicationReport(html),warnings=publicationWarnings(r,'wechat');
   check(r.formulas===2);check(r.invalidMath===1);check(r.raster===1);check(r.svg===1);check(r.blockedImages===1);check(r.otherImages===0);check(r.links===1);check(r.tables===1);check(r.bytes===new TextEncoder().encode(html).byteLength);check(warnings.length===8);check(warnings.some(x=>x.includes('MathML')));check(warnings.some(x=>x.includes('微信')));
   let rejected=false;try{publicationReport('')}catch{rejected=true}check(rejected);
   document.querySelector('#warnings').textContent=warnings.join('\n');const manual=document.querySelector('#manual');manual.value='手动复制 x^2';manual.focus();manual.select();check(manual.value.slice(manual.selectionStart,manual.selectionEnd)==='手动复制 x^2');check(document.documentElement.scrollWidth<=innerWidth+1);
   return n;
  });
  assert.equal(count,15);console.log(browser.version(),width,count,'publication diagnostics assertions passed');await page.close();
 }
}finally{await browser.close()}
