// Real browser raster decoding; no media service requests.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {browserFixtureSource} from './browser-fixture-source.mjs';
const code=browserFixtureSource(await readFile(process.argv[2],'utf8'),{start:'// Validate downloaded and explicitly published',end:'// Emergency snapshots'});
const browser=await chromium.launch();
try{
 for(const width of [320,390,1280]){
  const page=await browser.newPage({viewport:{width,height:844}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.setContent('<style>body{margin:12px}canvas{max-width:100%}</style><canvas width="16" height="12"></canvas>');
  await page.addScriptTag({content:code});
  const tests=await page.evaluate(async()=>{
   const tests=[],check=(name,v)=>{if(!v)throw Error(name);tests.push(name)},reject=async(name,fn)=>{let rejected=false;try{await fn()}catch{rejected=true}check(name,rejected)};
   const c=document.querySelector('canvas'),ctx=c.getContext('2d');ctx.fillStyle='#285548';ctx.fillRect(0,0,16,12);
   const jpeg=c.toDataURL('image/jpeg',.8),png=c.toDataURL('image/png'),webp=c.toDataURL('image/webp');
   const j=rasterAssetBytes(jpeg);check('jpeg bytes',j.type==='jpeg'&&j.bytes[0]===255&&j.bytes[1]===216);
   check('png bytes',rasterAssetBytes(png).bytes[0]===137);
   check('webp bytes',rasterAssetBytes(webp).type==='webp');
   let created=0,revoked=0;const origCreate=URL.createObjectURL,origRevoke=URL.revokeObjectURL;
   URL.createObjectURL=function(...a){created++;return origCreate.apply(this,a)};URL.revokeObjectURL=function(...a){revoked++;return origRevoke.apply(this,a)};
   const bytes=await verifyPublicJpeg(jpeg);check('actual decode',bytes.length===j.bytes.length);check('success URL revoked',created===1&&revoked===1);
   await reject('invalid length',()=>rasterAssetBytes('data:image/jpeg;base64,A'));
   await reject('noncanonical padding',()=>rasterAssetBytes('data:image/jpeg;base64,AB=='));
   await reject('oversize',()=>rasterAssetBytes('data:image/jpeg;base64,'+'A'.repeat(36000)));
   await reject('wrong media type',()=>verifyPublicJpeg(png));
   await reject('incorrect signature',()=>verifyPublicJpeg('data:image/jpeg;base64,QUJDREVGR0g='));
   const fake='data:image/jpeg;base64,'+btoa(String.fromCharCode(255,216,255,224,0,2,255,217));
   await reject('fake JPEG markers but no decode',()=>verifyPublicJpeg(fake));check('failure URL revoked',created===2&&revoked===2);
   const before=new AbortController();before.abort();await reject('pre-abort',()=>verifyPublicJpeg(jpeg,before.signal));check('pre-abort no URL',created===2);
   const mid=new AbortController(),pending=verifyPublicJpeg(jpeg,mid.signal);mid.abort();await reject('abort during decode',()=>pending);check('abort URL revoked',created===3&&revoked===3);
   const decode=HTMLImageElement.prototype.decode;let fallbackCalls=0;
   try{
    HTMLImageElement.prototype.decode=function(){if(this.src.startsWith('blob:'))return Promise.reject(Error('fixture blob failure'));fallbackCalls++;return decode.call(this)};
    const recovered=await verifyPublicJpeg(jpeg);check('bounded data URL recovery',recovered.length===j.bytes.length&&fallbackCalls===1);
    await reject('corrupt JPEG still rejected on fallback',()=>verifyPublicJpeg(fake));
    check('fallback URLs revoked',created===5&&revoked===5);
   }finally{HTMLImageElement.prototype.decode=decode}
   check('viewport',document.documentElement.scrollWidth<=innerWidth+1);return tests;
  });
  assert.equal(tests.length,20);assert.deepEqual(errors,[]);console.log(browser.version(),width,tests.length,'raster decode checks passed');await page.close();
 }
}finally{await browser.close()}
