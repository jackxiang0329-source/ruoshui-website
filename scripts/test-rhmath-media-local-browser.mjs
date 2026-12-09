import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,writeFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {join,extname} from 'node:path';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {MEDIA_PREFIX,mediaAssetResponse} from '../cloudflare-rh/src/media-asset-route.mjs';
import {fileMediaFixture} from './rhmath-media-test-assets.mjs';
import {inspectSpeechWav} from '../cloudflare-rh/public/toolbox/media-speech-audio.js';
const deps=process.env.RHMATH_MEDIA_BROWSER_DEPS,assets=process.env.RHMATH_MEDIA_ENGINE_DIR,previewOnly=process.env.RHMATH_MEDIA_PREVIEW_ONLY==='1';if(!deps||(!previewOnly&&!assets))throw Error('需要独立测试依赖及引擎资源');
const {chromium}=createRequire(join(deps,'package.json'))('playwright');
const {env,counts}=previewOnly?{env:{},counts:{}}:await fileMediaFixture(assets),served=new Set();
const allowed=new Set(['/toolbox/media-local.html','/toolbox/media-local.js','/toolbox/media-local-core.js','/toolbox/media-speech-audio.js','/toolbox/media-speech-worker.js']);
const server=createServer(async(req,res)=>{try{
 const path=new URL(req.url,'http://localhost').pathname;
 if(path.startsWith(MEDIA_PREFIX)){
  if(previewOnly){res.writeHead(503,{'Content-Type':'application/json'});res.end('{}');return}
  const response=await mediaAssetResponse(new Request(new URL(req.url,'http://localhost'),{method:req.method,headers:req.headers}),env);
  if(response.status===200&&req.method==='GET')served.add(path);
  res.writeHead(response.status,Object.fromEntries(response.headers));
  if(response.body)await pipeline(Readable.fromWeb(response.body),res);else res.end();
  return;
 }
 if(!allowed.has(path)){res.writeHead(404);res.end();return}
 const f=new URL('../cloudflare-rh/public'+path,import.meta.url);
 const mime={'.html':'text/html','.js':'text/javascript','.json':'application/json','.wasm':'application/wasm'}[extname(path)]||'application/octet-stream';
 res.writeHead(200,{'Content-Type':mime,'Content-Security-Policy':"default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'unsafe-inline'; worker-src 'self'; connect-src 'self'; media-src blob:; form-action 'none'; base-uri 'none'"});res.end(await readFile(f));
 }catch{res.destroy()}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;const tmp=await mkdtemp(join(tmpdir(),'rhmath-media-fixture-'));
try{
 browser=await chromium.launch({headless:true});const page=await browser.newPage({viewport:{width:390,height:844},acceptDownloads:true});
 const origin='http://127.0.0.1:'+server.address().port;const external=[],posts=[],errors=[];
 page.on('request',r=>{if(!r.url().startsWith(origin)&&!r.url().startsWith('blob:'))external.push(r.url());if(r.method()==='POST')posts.push(r.url())});page.on('pageerror',e=>errors.push(e.message));
 await page.goto(origin+'/toolbox/media-local.html');await page.waitForFunction(()=>!document.getElementById('engineStatus').textContent.includes('检查'));assert.equal(await page.locator('#run').isDisabled(),previewOnly);
 // 长 WAV 自动分段：真实浏览器中规划并下载，逐字节核对原始样本。
 const long=Buffer.alloc(44+11*16000*2);long.write('RIFF');long.writeUInt32LE(long.length-8,4);long.write('WAVEfmt ',8);long.writeUInt32LE(16,16);long.writeUInt16LE(1,20);long.writeUInt16LE(1,22);long.writeUInt32LE(16000,24);long.writeUInt32LE(32000,28);long.writeUInt16LE(2,32);long.writeUInt16LE(16,34);long.write('data',36);long.writeUInt32LE(long.length-44,40);
 for(let i=0;i<11*16000;i++)long.writeInt16LE(i>=8*16000&&i<9*16000?0:Math.round(4000*Math.sin(2*Math.PI*440*i/16000)),44+i*2);
 await page.locator('#batchFile').setInputFiles({name:'long.wav',mimeType:'audio/wav',buffer:long});
 await page.locator('#batchTarget').fill('10');await page.locator('#batchPlan').click();
 await page.waitForFunction(()=>!document.getElementById('batchResults').hidden&&!document.getElementById('batchSave').hidden);
 assert.equal(await page.locator('#batchSegment option').count(),2);
 assert.match(await page.locator('#batchDetail').innerText(),/低能量切点/);
 let cursor=0,firstSamples=0;
 for(let i=0;i<2;i++){
  await page.locator('#batchSegment').selectOption(String(i));await page.locator('#batchSave').waitFor({state:'visible'});const event=page.waitForEvent('download');await page.locator('#batchSave').click();const dl=await event;
  const bytes=await readFile(await dl.path()),info=inspectSpeechWav(bytes);assert.equal(dl.suggestedFilename(),'rhmath-speech-'+cursor/16+'ms.wav');assert.deepEqual(bytes.subarray(44),long.subarray(44+cursor*2,44+(cursor+info.samples)*2));if(i===0)firstSamples=info.samples;cursor+=info.samples;
 }
 assert.equal(cursor,11*16000);
 await page.locator('#batchSegment').selectOption('0');await page.locator('#batchSave').waitFor({state:'visible'});
 await page.locator('#previewRun').click();await page.locator('#previewResults').waitFor({state:'visible'});assert.match(await page.locator('#previewSummary').innerText(),/dBFS/);
 assert.ok(await page.locator('#previewOriginal').getAttribute('src').then(x=>x.startsWith('blob:')));assert.ok(await page.locator('#previewEnhanced').getAttribute('src').then(x=>x.startsWith('blob:')));
 for(const id of ['previewOriginal','previewEnhanced']){
  await page.locator('#'+id).evaluate(a=>{a.preload='metadata';a.load()});
  await page.waitForFunction(id=>document.getElementById(id).readyState>=1,id,{timeout:15000});
  assert.ok(Math.abs(await page.locator('#'+id).evaluate(a=>a.duration)-firstSamples/16000)<.001);
 }
 for(const id of ['previewWave','previewSpectrum'])assert.ok(await page.locator('#'+id).evaluate(c=>{const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;for(let i=0;i<d.length;i+=4)if(d[i]>100&&d[i+1]>100)return true;return false}));
 for(const id of ['originalSpectrogram','enhancedSpectrogram']){
  assert.ok(await page.locator('#'+id).evaluate(c=>{const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let bright=false,dark=false;for(let i=0;i<d.length;i+=4){if(d[i]>150)bright=true;if(d[i]<30)dark=true}return bright&&dark}));
 }
 await page.locator('#previewSeek').fill('500');assert.match(await page.locator('#previewPosition').innerText(),/原始 WAV 时间/);
 await page.locator('#previewSeekApply').click();
 const seekTime=(firstSamples-1)/32000;
 for(const id of ['previewOriginal','previewEnhanced'])await page.waitForFunction(({id,t})=>Math.abs(document.getElementById(id).currentTime-t)<.05,{id,t:seekTime},{timeout:15000});
 const previewDownload=page.waitForEvent('download');await page.locator('#previewSave').click();const previewFile=await previewDownload;const previewBytes=await readFile(await previewFile.path());assert.equal(inspectSpeechWav(previewBytes).samples,firstSamples);
 await page.locator('#batchSegment').selectOption('1');assert.ok(await page.locator('#previewResults').isHidden());assert.equal(await page.locator('#previewOriginal').getAttribute('src'),null);assert.equal(await page.locator('#previewEnhanced').getAttribute('src'),null);assert.ok(await page.locator('#previewSeek').isDisabled());
 await page.locator('#batchSave').waitFor({state:'visible'});await page.locator('#batchTarget').fill('20');await page.locator('#batchTarget').blur();assert.ok(await page.locator('#batchResults').isHidden());await page.locator('#batchClear').click();
 // 拦住 Worker 脚本加载，让取消发生在确定的运行阶段，不依赖 CPU 速度。
 let requested,unblock;const requestSeen=new Promise(r=>requested=r),gate=new Promise(r=>unblock=r);
 await page.route('**/toolbox/media-speech-worker.js',async route=>{requested();await gate;await route.continue().catch(()=>{})});
 await page.locator('#batchFile').setInputFiles({name:'long.wav',mimeType:'audio/wav',buffer:long});await page.locator('#batchPlan').click();await requestSeen;
 assert.ok(await page.locator('#batchProgress').isVisible());assert.ok(await page.locator('#run').isDisabled());
 await page.locator('#batchCancel').click();unblock();await page.unroute('**/toolbox/media-speech-worker.js');assert.ok(await page.locator('#batchResults').isHidden());assert.ok(await page.locator('#batchProgress').isHidden());assert.match(await page.locator('#batchStatus').innerText(),/已取消/);assert.equal(await page.locator('#run').isDisabled(),previewOnly);await page.locator('#batchClear').click();
 console.log('真实浏览器长 WAV 自动分段及逐字节下载核验通过');
 if(previewOnly){
  assert.deepEqual(external,[]);assert.deepEqual(posts,[]);assert.deepEqual(errors,[]);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  console.log('无FFmpeg资源的真实Chromium预处理独立验收通过');
 }else{
 // 生成一秒原创 440 Hz PCM 样本，无第三方媒体。
 const rate=8000,samples=rate,wav=Buffer.alloc(44+samples*2);wav.write('RIFF',0);wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(rate,24);wav.writeUInt32LE(rate*2,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(samples*2,40);for(let i=0;i<samples;i++)wav.writeInt16LE(Math.round(8000*Math.sin(2*Math.PI*440*i/rate)),44+2*i);
 await page.locator('#file').setInputFiles({name:'sample.wav',mimeType:'audio/wav',buffer:wav});
 await page.locator('#operation').selectOption('wav');await page.locator('#run').click();
 await page.waitForFunction(()=>/处理完成|处理失败|处理超时/.test(document.getElementById('status').textContent),{},{timeout:185000});
 assert.match(await page.locator('#status').innerText(),/^处理完成/);
 const downloadPromise=page.waitForEvent('download');await page.locator('#save').click();const download=await downloadPromise;const data=await readFile(await download.path());
 assert.equal(data.toString('ascii',0,4),'RIFF');assert.equal(data.toString('ascii',8,12),'WAVE');assert.ok(data.length>170000);assert.equal(data.readUInt32LE(24),44100);assert.equal(data.readUInt16LE(22),2);
 // FFmpeg 原生工具只生成原创测试夹具、独立核验输出；被测媒体处理仍是浏览器 WASM。
 const sub=join(tmp,'sample.srt'),video=join(tmp,'sample.mkv');
 await writeFile(sub,'1\n00:00:00,100 --> 00:00:01,600\nRHMath synthetic subtitle\n');
 execFileSync('ffmpeg',['-v','error','-y','-f','lavfi','-i','testsrc2=size=160x120:rate=12:duration=2','-f','lavfi','-i','sine=frequency=440:sample_rate=44100:duration=2','-i',sub,'-map','0:v','-map','1:a','-map','2:s','-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac','-c:s','srt','-t','2',video],{timeout:30000});
 const fixture=await readFile(video);
 async function convert(op){
  await page.locator('#file').setInputFiles({name:'sample.mkv',mimeType:'video/x-matroska',buffer:fixture});
  await page.locator('#operation').selectOption(op);
  if(op==='trim'||op==='frame')await page.locator('#start').fill('0.25');
  if(op==='trim')await page.locator('#duration').fill('0.75');
  if(op==='compress')await page.locator('#quality').selectOption('small');
  await page.locator('#run').click();
  await page.waitForFunction(()=>/处理完成|处理失败|处理超时/.test(document.getElementById('status').textContent),{},{timeout:185000});
  assert.match(await page.locator('#status').innerText(),/^处理完成/,op);
  const event=page.waitForEvent('download');await page.locator('#save').click();const download=await event;
  const path=join(tmp,download.suggestedFilename());await download.saveAs(path);
  return {path,data:await readFile(path)};
 }
 for(const op of ['mp4','webm','mp3','speech','speech-long','mute','compress','trim','frame','subtitle']){
  const output=await convert(op);assert.ok(output.data.length>0,op);
  if(op==='subtitle'){assert.match(output.data.toString('utf8'),/RHMath synthetic subtitle/);assert.match(output.data.toString('utf8'),/00:00:00,1\d\d --> 00:00:01,6\d\d/);continue}
  if(op==='frame'){assert.deepEqual([...output.data.subarray(0,8)],[137,80,78,71,13,10,26,10]);assert.equal(output.data.readUInt32BE(16),160);assert.equal(output.data.readUInt32BE(20),120);continue}
  const info=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-show_format','-of','json',output.path],{encoding:'utf8',timeout:30000}));
  const v=info.streams.find(s=>s.codec_type==='video'),a=info.streams.find(s=>s.codec_type==='audio');
  if(op==='speech'||op==='speech-long'){assert.equal(a?.codec_name,'pcm_s16le');assert.equal(a?.sample_rate,'16000');assert.equal(a?.channels,1);assert.equal(v,undefined);const speech=inspectSpeechWav(output.data);assert.ok(speech.seconds>=1.8&&speech.seconds<=2.2);assert.match(await page.locator('#status').innerText(),/尚未执行语音识别/)}
  else if(op==='mp3'){assert.equal(a?.codec_name,'mp3');assert.equal(v,undefined)}
  else {assert.equal(v?.codec_name,op==='webm'?'vp9':'h264');assert.equal(v.width%2,0);assert.equal(v.height%2,0);if(op==='mute')assert.equal(a,undefined);else assert.equal(a?.codec_name,op==='webm'?'opus':'aac')}
  if(op==='trim'){const d=Number(info.format.duration);assert.ok(d>=0.6&&d<=1.1,'trim duration '+d)}
 }
 console.log('真实 WASM 十一项操作：WAV/转写专用 PCM/MP3、MP4/WebM、静音、压缩、裁剪、PNG、SRT 输出检查完成');
 assert.deepEqual(external,[]);assert.deepEqual(posts,[]);assert.deepEqual(errors,[]);
 assert.ok(counts.head>=9);assert.ok(counts.get>0);for(const name of ['manifest.json','wrapper/index.js','wrapper/worker.js','core/ffmpeg-core.js','core/ffmpeg-core.wasm'])assert.ok(served.has(MEDIA_PREFIX+name),'资源未经过正式路由：'+name);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await page.locator('#clear').click();assert.ok(await page.locator('#save').isHidden());
 console.log('真实 FFmpeg.wasm Chromium：原创 PCM 音频转码、44.1kHz 双声道、真实下载字节、本地隐私及移动视口验收通过');
 }
}finally{await browser?.close();server.closeAllConnections();await new Promise(r=>server.close(r));await rm(tmp,{recursive:true,force:true})}
