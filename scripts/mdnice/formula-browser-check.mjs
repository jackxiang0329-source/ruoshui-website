// Real MathJax SVG generation, independent of the full page and remote services.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {chromium} from 'playwright';
const root=process.argv[2],asset=await readFile(join(root,'mdnice-mathjax.js'));
assert.equal(createHash('sha256').update(asset).digest('hex'),'87d82f5c3b1fe8c1e0c95379a881204a4c7077fee45602414a11850266728e12');
import {browserFixtureSource} from './browser-fixture-source.mjs';
const source=await readFile(join(root,'mdnice-formula.js'),'utf8');
const code=browserFixtureSource(source,{start:'const SVG=',prepend:'async function engine(){await MathJax.startup.promise;return MathJax;}\n'});
const browser=await chromium.launch();
try{
 const page=await browser.newPage({viewport:{width:390,height:844}});
 const errors=[],external=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',route=>{external.push(route.request().url());return route.abort()});
 await page.setContent('<main id="preview"></main>');
 await page.evaluate(()=>{globalThis.MathJax={startup:{typeset:false},tex:{packages:['base','ams'],maxBuffer:4096,maxMacros:500},svg:{fontCache:'none'},options:{enableMenu:false}}});
 await page.addScriptTag({content:asset.toString('utf8')});
 await page.evaluate(async()=>{await MathJax.startup.promise});
 await page.addScriptTag({content:code});
 const checks=await page.evaluate(async()=>{
  const tests=[],check=(name,v)=>{if(!v)throw Error(name);tests.push(name)};
  const tex=['x^2+1','\\frac{1}{2}+\\sqrt{x}','\\begin{pmatrix}1&2\\\\3&4\\end{pmatrix}','\\int_0^1 x^2\\,dx'];
  const output=await Promise.all(tex.map(x=>renderFormulaSvg(x)));
  for(let i=0;i<output.length;i++){
   const svg=new DOMParser().parseFromString(output[i],'image/svg+xml').documentElement;
   check('real SVG '+i,svg.localName==='svg'&&!!svg.querySelector('path')&&!svg.querySelector('script,foreignObject,parsererror')&&Number(svg.getAttribute('width'))<=4096&&Number(svg.getAttribute('height'))<=4096);
   const img=new Image();img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(output[i]);await img.decode();
   check('image decode '+i,img.naturalWidth>0&&img.naturalHeight>0);
  }
  for(const bad of ['\\href{https://example.org}{x}','\\frac{1}{','x'.repeat(2001)]){
   let rejected=false;try{await renderFormulaSvg(bad)}catch{rejected=true}check('reject invalid formula',rejected);
  }
  check('queue survives rejection',(await renderFormulaSvg('y^2')).includes('<path'));
  let node=document.createElementNS('http://www.w3.org/2000/svg','g'),child=node;
  for(let i=0;i<81;i++){const n=document.createElementNS('http://www.w3.org/2000/svg','g');child.append(n);child=n}
  let rejected=false;try{sanitize(node)}catch{rejected=true}check('depth bound',rejected);
  const png=await formulaPng(output[0]);check('actual PNG signature',png.startsWith('data:image/png;base64,iVBORw0KGgo'));
  const raster=new Image();raster.src=png;await raster.decode();check('PNG dimensions',raster.naturalWidth<=2048&&raster.naturalHeight<=2048);
  const canvas=document.createElement('canvas');canvas.width=raster.naturalWidth;canvas.height=raster.naturalHeight;const ctx=canvas.getContext('2d');ctx.drawImage(raster,0,0);
  check('opaque background',ctx.getImageData(0,0,1,1).data[3]===255);
  const input='<html><body><p>A <span data-rh-formula="x^2" data-rh-display="0"><math><mi>x</mi></math></span></p><p><span data-rh-formula="x^2" data-rh-display="0"><math><mi>x</mi></math></span></p><code>$literal$</code></body></html>';
  let calls=0;const result=await articleFormulaSvg(input,{format:'png',convert:async(...args)=>{calls++;return renderFormulaSvg(...args)}});
  check('batch PNG and deduplication',result.count===2&&result.format==='png'&&calls===1&&(result.html.match(/data:image\/png;base64,/g)||[]).length===2);
  check('preserve code and remove MathML',result.html.includes('$literal$')&&!result.html.includes('<math'));
  check('plain text preserves formula alternatives',articleClipboardText(result.html).includes('x^2')&&articleClipboardText(result.html).includes('$literal$'));
  let canceled=false;try{await articleFormulaSvg(input,{format:'png',isCurrent:()=>false})}catch{canceled=true}check('cancel batch',canceled);
  const recoverable='<html><body><p><span data-rh-formula="x^2" data-rh-display="0" data-rh-math-error="1"><code>x^2</code></span></p></body></html>';
  const recovered=await articleFormulaSvg(recoverable,{format:'png'});
  check('successful conversion clears old error marker',publicationReport(recovered.html).invalidMath===0);
  check('converted image retains TeX',articleClipboardText(recovered.html)==='x^2');
  let active=true,cancelLast=false;
  try{await articleFormulaSvg(recoverable,{onProgress:()=>{active=false},isCurrent:()=>active})}catch{cancelLast=true}
  check('cancel on final progress prevents export',cancelLast);
  check('table plain text retains column separators',articleClipboardText('<table><tr><th>A</th><th>B</th></tr><tr><td>1</td><td>2</td></tr></table>')==='A\tB\n1\t2');
  check('display math has line boundaries',articleClipboardText('<p>前</p><div data-rh-formula="x^2" data-rh-display="1"><math><mi>x</mi></math></div><p>后</p>').includes('\nx^2\n'));
  return tests;
 });
 assert.equal(checks.length,25);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 console.log(browser.version(),'25 independent real MathJax SVG checks passed');
}finally{await browser.close()}
