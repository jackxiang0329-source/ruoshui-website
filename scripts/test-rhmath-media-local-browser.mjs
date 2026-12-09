import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {resolve,join,extname} from 'node:path';
const deps=process.env.RHMATH_MEDIA_BROWSER_DEPS,assets=process.env.RHMATH_MEDIA_ENGINE_DIR;if(!deps||!assets)throw Error('需要独立测试依赖及引擎资源');
const {chromium}=createRequire(join(deps,'package.json'))('playwright');
const allowed=new Set(['/toolbox/media-local.html','/toolbox/media-local.js','/toolbox/media-local-core.js']);
const server=createServer(async(req,res)=>{try{
 const path=new URL(req.url,'http://localhost').pathname;
 const asset=path.startsWith('/static/media-engine/')?path.slice('/static/media-engine/'.length):null;
 if(!allowed.has(path)&&!(asset&&/^(?:manifest\.json|(?:wrapper|core)\/[a-zA-Z0-9_.-]+)$/.test(asset))){res.writeHead(404);res.end();return}
 const f=asset?resolve(assets,asset):new URL('../cloudflare-rh/public'+path,import.meta.url);
 const mime={'.html':'text/html','.js':'text/javascript','.json':'application/json','.wasm':'application/wasm'}[extname(path)]||'application/octet-stream';
 res.writeHead(200,{'Content-Type':mime,'Content-Security-Policy':"default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'unsafe-inline'; worker-src 'self'; connect-src 'self'; form-action 'none'; base-uri 'none'"});res.end(await readFile(f));
 }catch{res.destroy()}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try{
 browser=await chromium.launch({headless:true});const page=await browser.newPage({viewport:{width:390,height:844},acceptDownloads:true});
 const origin='http://127.0.0.1:'+server.address().port;const external=[],posts=[],errors=[];
 page.on('request',r=>{if(!r.url().startsWith(origin)&&!r.url().startsWith('blob:'))external.push(r.url());if(r.method()==='POST')posts.push(r.url())});page.on('pageerror',e=>errors.push(e.message));
 await page.goto(origin+'/toolbox/media-local.html');await page.waitForFunction(()=>!document.getElementById('run').disabled);
 // 生成一秒原创 440 Hz PCM 样本，无第三方媒体。
 const rate=8000,samples=rate,wav=Buffer.alloc(44+samples*2);wav.write('RIFF',0);wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(rate,24);wav.writeUInt32LE(rate*2,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(samples*2,40);for(let i=0;i<samples;i++)wav.writeInt16LE(Math.round(8000*Math.sin(2*Math.PI*440*i/rate)),44+2*i);
 await page.locator('#file').setInputFiles({name:'sample.wav',mimeType:'audio/wav',buffer:wav});
 await page.locator('#operation').selectOption('wav');await page.locator('#run').click();
 await page.waitForFunction(()=>/处理完成|处理失败|处理超时/.test(document.getElementById('status').textContent),{},{timeout:185000});
 assert.match(await page.locator('#status').innerText(),/^处理完成/);
 const downloadPromise=page.waitForEvent('download');await page.locator('#save').click();const download=await downloadPromise;const data=await readFile(await download.path());
 assert.equal(data.toString('ascii',0,4),'RIFF');assert.equal(data.toString('ascii',8,12),'WAVE');assert.ok(data.length>170000);assert.equal(data.readUInt32LE(24),44100);assert.equal(data.readUInt16LE(22),2);
 assert.deepEqual(external,[]);assert.deepEqual(posts,[]);assert.deepEqual(errors,[]);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await page.locator('#clear').click();assert.ok(await page.locator('#save').isHidden());
 console.log('真实 FFmpeg.wasm Chromium：原创 PCM 音频转码、44.1kHz 双声道、真实下载字节、本地隐私及移动视口验收通过');
}finally{await browser?.close();server.closeAllConnections();await new Promise(r=>server.close(r))}
