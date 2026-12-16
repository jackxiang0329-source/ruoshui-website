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
const deps=process.env.RHMATH_MEDIA_BROWSER_DEPS,assets=process.env.RHMATH_MEDIA_ENGINE_DIR;if(!deps||!assets)throw Error('需要独立测试依赖及引擎资源');
const {chromium}=createRequire(join(deps,'package.json'))('playwright');
const operations=['wav','mp4','webm','mp3','speech','speech-long','mute','compress','trim','frame','subtitle'];
const selected=process.env.RHMATH_MEDIA_TEST_OPERATION;
const isolationCases={
 'probe-vp8-opus':{args:['-map','0:v:0','-map','0:a:0','-c:v','libvpx','-threads','1','-deadline','good','-cpu-used','4','-crf','20','-b:v','250k','-pix_fmt','yuv420p','-c:a','libopus','probe.webm'],video:'vp8',audio:'opus'},
 'probe-vp9-video':{args:['-map','0:v:0','-an','-c:v','libvpx-vp9','-threads','1','-row-mt','0','-deadline','good','-cpu-used','4','-crf','33','-b:v','0','-pix_fmt','yuv420p','probe.webm'],video:'vp9',audio:null},
 'probe-vp8-video':{args:['-map','0:v:0','-an','-c:v','libvpx','-threads','1','-deadline','good','-cpu-used','4','-crf','20','-b:v','250k','-pix_fmt','yuv420p','probe.webm'],video:'vp8',audio:null},
 'probe-opus-audio':{args:['-map','0:a:0','-vn','-c:a','libopus','probe.webm'],video:null,audio:'opus'}
};
const isolation=Object.hasOwn(isolationCases,selected)?isolationCases[selected]:null;
if(selected!==undefined&&!operations.includes(selected)&&!isolation)throw Error('invalid operation');
const wanted=selected?[selected]:operations;
const {env,counts}=await fileMediaFixture(assets),served=new Set();
const allowed=new Set(['/toolbox/media-local.html','/toolbox/media-local.js','/toolbox/media-local-core.js','/toolbox/media-speech-audio.js','/toolbox/media-speech-worker.js']);
const headers=await readFile(new URL('../cloudflare-rh/public/_headers',import.meta.url),'utf8');
const csp=headers.match(/\/toolbox\/\*\n(?:[^\n]+\n)*?  Content-Security-Policy: ([^\n]+)/)?.[1];
assert.ok(csp,'missing actual toolbox CSP');
const server=createServer(async(req,res)=>{try{
 const path=new URL(req.url,'http://localhost').pathname;
 if(path.startsWith(MEDIA_PREFIX)){
  const response=await mediaAssetResponse(new Request(new URL(req.url,'http://localhost'),{method:req.method,headers:req.headers}),env);
  if(response.status===200&&req.method==='GET')served.add(path);
  res.writeHead(response.status,Object.fromEntries(response.headers));
  if(response.body)await pipeline(Readable.fromWeb(response.body),res);else res.end();
  return;
 }
 if(!allowed.has(path)){res.writeHead(404);res.end();return}
 const f=new URL('../cloudflare-rh/public'+path,import.meta.url);
 const mime={'.html':'text/html','.js':'text/javascript','.json':'application/json','.wasm':'application/wasm'}[extname(path)]||'application/octet-stream';
 res.writeHead(200,{'Content-Type':mime,'Content-Security-Policy':csp});res.end(await readFile(f));
 }catch{res.destroy()}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;const tmp=await mkdtemp(join(tmpdir(),'rhmath-media-fixture-'));
// 独立 Node 进程看门狗：即使浏览器协议或清理流程卡死，也必须明确失败退出。
// 选定单项的 CI 使用此上限；多项本地回归按操作数计算，不缩短单项处理时限。
const watchdog=setTimeout(()=>{console.error('MEDIA WATCHDOG: no terminal process result',wanted.join(','),JSON.stringify(counts),[...served]);process.exit(1)},60000+wanted.length*240000);
watchdog.unref();
try{
 browser=await chromium.launch({headless:true});const page=await browser.newPage({viewport:{width:390,height:844},acceptDownloads:true});
 const origin='http://127.0.0.1:'+server.address().port;const external=[],posts=[],errors=[];
 // 捕获浏览器生命周期及 Worker 事件；只在 CI 输出原创夹具的诊断信息。
 // 崩溃是明确失败终态，不应等待失效的页面协议或五分钟看门狗。
 page.on('crash',()=>{
  console.error('MEDIA BROWSER CRASH:',wanted.join(','),JSON.stringify(counts),[...served]);
  process.exit(1);
 });
 page.on('close',()=>console.log('MEDIA BROWSER PAGE CLOSED'));
 browser.on('disconnected',()=>console.log('MEDIA BROWSER DISCONNECTED'));
 page.on('worker',worker=>{
  console.log('MEDIA WORKER START:',worker.url());
  worker.on('close',()=>console.log('MEDIA WORKER CLOSED:',worker.url()));
 });
 page.on('console',message=>{
  if(message.type()==='error'||message.type()==='warning')console.error('MEDIA BROWSER CONSOLE:',message.type(),message.text().slice(0,500));
 });
 page.on('requestfailed',request=>console.error('MEDIA REQUEST FAILED:',request.url(),request.failure()?.errorText));
 page.on('request',r=>{const u=new URL(r.url());if(!['http:','blob:'].includes(u.protocol)||u.origin!==origin||u.username||u.password)external.push(r.url());if(!['GET','HEAD'].includes(r.method()))posts.push(r.url())});page.on('pageerror',e=>errors.push(e.message));
 await page.goto(origin+'/toolbox/media-local.html');await page.waitForFunction(()=>!document.getElementById('run').disabled);
 // A hidden, previously invalid time field must never block an unrelated operation.
 await page.locator('#operation').selectOption('trim');
 await page.locator('#start').fill('0.25');
 await page.locator('#duration').fill('0.75');
 assert.equal(await page.locator('#start').evaluate(el=>el.validity.stepMismatch),true);
 assert.equal(await page.locator('#duration').evaluate(el=>el.validity.stepMismatch),true);
 await page.locator('#operation').selectOption('frame');
 assert.equal(await page.locator('#duration').isDisabled(),true);
 assert.equal(await page.locator('#start').isEnabled(),true);
 await page.locator('#operation').selectOption('mp4');
 assert.equal(await page.locator('#start').isDisabled(),true);
 assert.equal(await page.locator('#duration').isDisabled(),true);
 assert.equal(await page.locator('#quality').isDisabled(),true);
 assert.equal(await page.locator('#start').evaluate(el=>el.willValidate),false);
 assert.equal(await page.locator('#duration').evaluate(el=>el.willValidate),false);
 await page.locator('#operation').selectOption('compress');
 assert.equal(await page.locator('#quality').isEnabled(),true);
 await page.locator('#clear').click();
 assert.equal(await page.locator('#operation').inputValue(),'mp4');
 assert.equal(await page.locator('#start').isDisabled(),true);
 assert.equal(await page.locator('#duration').isDisabled(),true);
 assert.equal(await page.locator('#quality').isDisabled(),true);
 console.log('MEDIA FORM STATE: hidden invalid fields disabled; operation switch and reset verified');
 // 空白数值不能被 Number('') 悄悄解释为零；零本身仍是合法起点。
 for(const op of ['frame','trim']){
  await page.locator('#file').setInputFiles({name:'time-check.mp4',mimeType:'video/mp4',buffer:Buffer.from([0,1,2,3])});
  await page.locator('#operation').selectOption(op);
  await page.locator('#start').fill('');
  await page.locator('#run').click();
  assert.match(await page.locator('#status').innerText(),op==='frame'?/截图时间无效/:/裁剪时长/);
  assert.equal(await page.locator('#localForm').getAttribute('aria-busy'),'false');
  assert.equal(await page.locator('#save').isHidden(),true);
  if(op==='trim'){
   await page.locator('#start').fill('0');
   await page.locator('#duration').fill('');
   await page.locator('#run').click();
   assert.match(await page.locator('#status').innerText(),/裁剪时长/);
   assert.equal(await page.locator('#localForm').getAttribute('aria-busy'),'false');
  }
  await page.locator('#clear').click();
 }
 console.log('MEDIA EMPTY TIME: blank start/duration rejected without launching WASM');
 async function terminal(op,started){
  try{
   await page.waitForFunction(()=>/处理完成|处理失败|处理超时/.test(document.getElementById('status').textContent),null,{timeout:185000});
   const status=await page.locator('#status').innerText();
   console.log('WASM TERMINAL:',op,Date.now()-started,'ms',status);
   assert.match(status,/^处理完成/,op);
  }catch(error){
   console.error('WASM FAILED:',op,Date.now()-started,'ms',await page.locator('#status').innerText({timeout:5000}),JSON.stringify(counts),[...served]);
   throw error;
  }
 }
 // 生成一秒原创 440 Hz PCM 样本，无第三方媒体。
 const rate=8000,samples=rate,wav=Buffer.alloc(44+samples*2);wav.write('RIFF',0);wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(rate,24);wav.writeUInt32LE(rate*2,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(samples*2,40);for(let i=0;i<samples;i++)wav.writeInt16LE(Math.round(8000*Math.sin(2*Math.PI*440*i/rate)),44+2*i);
 // 在同一浏览器事件循环内启动及取消，避免极速样本完成导致竞态。
 await page.locator('#file').setInputFiles({name:'cancel.wav',mimeType:'audio/wav',buffer:wav});
 await page.locator('#operation').selectOption('trim');
 const cancelled=await page.evaluate(()=>{
  const get=id=>document.getElementById(id);
  get('run').click();
  const busy=['file','operation','start','duration','quality','run'].every(id=>get(id).disabled)&&!get('cancel').disabled&&get('localForm').getAttribute('aria-busy')==='true';
  get('cancel').click();
  return {busy,restored:!get('file').disabled&&!get('operation').disabled&&!get('start').disabled&&!get('duration').disabled&&get('quality').disabled&&!get('run').disabled&&get('cancel').disabled&&get('localForm').getAttribute('aria-busy')==='false',status:get('status').textContent,hidden:get('save').hidden};
 });
 assert.deepEqual(cancelled,{busy:true,restored:true,status:'已取消本地处理',hidden:true});
 await page.locator('#clear').click();
 console.log('MEDIA CANCELLATION: active form locked, cancellation restores operation-specific controls');
 if(wanted.includes('wav')){
 await page.locator('#file').setInputFiles({name:'sample.wav',mimeType:'audio/wav',buffer:wav});
 await page.locator('#operation').selectOption('wav');const wavStarted=Date.now();console.log('WASM START: wav');await page.locator('#run').click();
 await terminal('wav',wavStarted);
 const downloadPromise=page.waitForEvent('download');await page.locator('#save').click();const download=await downloadPromise;const data=await readFile(await download.path());
 assert.equal(data.toString('ascii',0,4),'RIFF');assert.equal(data.toString('ascii',8,12),'WAVE');assert.ok(data.length>170000);assert.equal(data.readUInt32LE(24),44100);assert.equal(data.readUInt16LE(22),2);
 console.log('WASM DOWNLOAD: wav',data.length,'bytes');
 }
 // FFmpeg 原生工具只生成原创测试夹具、独立核验输出；被测媒体处理仍是浏览器 WASM。
 const sub=join(tmp,'sample.srt'),video=join(tmp,'sample.mkv');
 await writeFile(sub,'1\n00:00:00,100 --> 00:00:01,600\nRHMath synthetic subtitle\n');
 execFileSync('ffmpeg',['-v','error','-y','-f','lavfi','-i','testsrc2=size=160x120:rate=12:duration=2','-f','lavfi','-i','sine=frequency=440:sample_rate=44100:duration=2','-i',sub,'-map','0:v','-map','1:a','-map','2:s','-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac','-c:s','srt','-t','2',video],{timeout:30000});
 const fixture=await readFile(video);
 if(isolation){
  // 每个隔离用例由 CI 在独立浏览器进程运行；不替代完整 UI WebM 验收。
  console.log('MEDIA ISOLATION START:',selected);
  const diagnostic=await page.evaluate(async ({input,args})=>{
   const base='/static/media-engine/';
   const {FFmpeg}=await import(base+'wrapper/index.js');
   const engine=new FFmpeg();
   const mark=stage=>console.warn('MEDIA ISOLATION STAGE:',stage);
   try{
    mark('load');
    await engine.load({coreURL:new URL(base+'core/ffmpeg-core.js',location.origin).href,wasmURL:new URL(base+'core/ffmpeg-core.wasm',location.origin).href});
    mark('write');
    await engine.writeFile('input.mkv',Uint8Array.from(input));
    mark('exec');
    const code=await engine.exec(['-nostdin','-hide_banner','-protocol_whitelist','file,pipe','-i','input.mkv','-t','2',...args],150000);
    if(code!==0)throw Error('isolation exit '+code);
    mark('read');
    const data=await engine.readFile('probe.webm');
    if(!(data instanceof Uint8Array)||!data.length||data.length>1024*1024)throw Error('invalid isolation output');
    return Array.from(data);
   }finally{engine.terminate()}
  },{input:Array.from(fixture),args:isolation.args});
  const out=join(tmp,'isolated.webm');await writeFile(out,Buffer.from(diagnostic));
  const info=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-of','json',out],{encoding:'utf8',timeout:30000}));
  assert.equal(info.streams.find(s=>s.codec_type==='video')?.codec_name??null,isolation.video);
  assert.equal(info.streams.find(s=>s.codec_type==='audio')?.codec_name??null,isolation.audio);
  // 联合编码必须实际包含可解码的完整音视频，不能仅凭容器头和编码名称通过。
  assert.equal(info.streams.length,Number(isolation.video!==null)+Number(isolation.audio!==null));
  if(isolation.video){
   const stream=info.streams.find(s=>s.codec_type==='video');
   assert.equal(stream.width,160);assert.equal(stream.height,120);
   assert.equal(stream.pix_fmt,'yuv420p');
  }
  execFileSync('ffmpeg',['-v','error','-xerror','-i',out,'-map','0','-f','null','-'],{timeout:30000});
  assert.ok(diagnostic.length>1024,'unexpectedly small isolation output');
  assert.deepEqual(external,[]);assert.deepEqual(posts,[]);assert.deepEqual(errors,[]);
  console.log('MEDIA ISOLATION VERIFIED:',selected,diagnostic.length,'bytes');
 }else{
 async function convert(op){
  await page.locator('#file').setInputFiles({name:'sample.mkv',mimeType:'video/x-matroska',buffer:fixture});
  await page.locator('#operation').selectOption(op);
  if(op==='trim'||op==='frame')await page.locator('#start').fill('0.2');
  if(op==='trim')await page.locator('#duration').fill('0.8');
  if(op==='compress')await page.locator('#quality').selectOption('small');
  const invalid=await page.locator('#localForm').evaluate(form=>Array.from(form.elements).filter(el=>el.willValidate&&!el.validity.valid).map(el=>({id:el.id,error:el.validationMessage})));
  assert.deepEqual(invalid,[],op+' invalid fixture controls');
  const started=Date.now();console.log('WASM START:',op);
  // 使用独立的 Node 心跳，区分页面协议卡死与正常转换等待。
  let pending=false;
  const heartbeat=setInterval(()=>{
   if(pending){console.error('WASM HEARTBEAT: browser status pending',op,Date.now()-started);return}
   pending=true;
   page.evaluate(()=>({status:document.getElementById('status').textContent,busy:document.getElementById('localForm').getAttribute('aria-busy'),saveHidden:document.getElementById('save').hidden})).then(state=>console.log('WASM HEARTBEAT:',op,Date.now()-started,JSON.stringify(state)),error=>console.error('WASM HEARTBEAT ERROR:',op,String(error).slice(0,200))).finally(()=>{pending=false});
  },15000);heartbeat.unref();
  try{await page.locator('#run').click();console.log('WASM CLICK RETURNED:',op,Date.now()-started);await terminal(op,started)}finally{clearInterval(heartbeat)}
  const event=page.waitForEvent('download');await page.locator('#save').click();const download=await event;
  const path=join(tmp,download.suggestedFilename());await download.saveAs(path);
  const data=await readFile(path);console.log('WASM DOWNLOAD:',op,data.length,'bytes');return {path,data};
 }
 for(const op of wanted.filter(op=>op!=='wav')){
  const output=await convert(op);assert.ok(output.data.length>0,op);
  if(op==='subtitle'){assert.match(output.data.toString('utf8'),/RHMath synthetic subtitle/);assert.match(output.data.toString('utf8'),/00:00:00,1\d\d --> 00:00:01,6\d\d/);continue}
  if(op==='frame'){assert.deepEqual([...output.data.subarray(0,8)],[137,80,78,71,13,10,26,10]);assert.equal(output.data.readUInt32BE(16),160);assert.equal(output.data.readUInt32BE(20),120);continue}
  const info=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-show_format','-of','json',output.path],{encoding:'utf8',timeout:30000}));
  const v=info.streams.find(s=>s.codec_type==='video'),a=info.streams.find(s=>s.codec_type==='audio');
  if(op==='speech'||op==='speech-long'){assert.equal(a?.codec_name,'pcm_s16le');assert.equal(a?.sample_rate,'16000');assert.equal(a?.channels,1);assert.equal(v,undefined);const speech=inspectSpeechWav(output.data);assert.ok(speech.seconds>=1.8&&speech.seconds<=2.2);assert.match(await page.locator('#status').innerText(),/尚未执行语音识别/)}
  else if(op==='mp3'){assert.equal(a?.codec_name,'mp3');assert.equal(v,undefined)}
  else {assert.equal(v?.codec_name,op==='webm'?'vp8':'h264');assert.equal(v.width%2,0);assert.equal(v.height%2,0);if(op==='mute')assert.equal(a,undefined);else assert.equal(a?.codec_name,op==='webm'?'opus':'aac')}
  if(op==='webm'){
   assert.equal(info.streams.length,2,'WebM must contain exactly one video and one audio stream');
   assert.equal(v.pix_fmt,'yuv420p');
   assert.equal(v.width,160);assert.equal(v.height,120);
   assert.match(info.format.format_name,/(^|,)webm(,|$)/);
   const duration=Number(info.format.duration);
   assert.ok(duration>=1.8&&duration<=2.3,'WebM duration '+duration);
   execFileSync('ffmpeg',['-v','error','-xerror','-i',output.path,'-map','0','-f','null','-'],{timeout:30000});
   console.log('MEDIA WEBM VERIFIED: complete downloaded audio/video decoded successfully');
  }
  if(op==='trim'){const d=Number(info.format.duration);assert.ok(d>=0.6&&d<=1.1,'trim duration '+d)}
 }
 // 最后一项必须确实生成了下载，随后变更参数必须撤销其对象 URL。
 assert.equal(await page.locator('#save').isVisible(),true);
 const oldURL=await page.locator('#save').getAttribute('href');
 assert.ok(oldURL?.startsWith('blob:'),'missing real output URL');
 const last=wanted.filter(op=>op!=='wav').at(-1)||'wav';
 if(last==='trim'||last==='frame')await page.locator('#start').fill('0.4');
 else if(last==='compress')await page.locator('#quality').selectOption('balanced');
 else await page.locator('#file').setInputFiles({name:'replacement.wav',mimeType:'audio/wav',buffer:wav});
 // 必须在失焦前确认旧结果已经撤销，不能依赖 change 事件。
 if(last==='trim'||last==='frame'){
  assert.equal(await page.locator('#start').evaluate(el=>document.activeElement===el),true);
  assert.equal(await page.locator('#save').isHidden(),true,'numeric input must invalidate before blur');
 }
 assert.equal(await page.locator('#save').isHidden(),true);
 assert.equal(await page.locator('#save').getAttribute('href'),null);
 assert.match(await page.locator('#status').innerText(),/参数已改变/);
 assert.equal(await page.evaluate(async url=>{try{await fetch(url);return false}catch{return true}},oldURL),true,'stale object URL still readable');
 console.log('MEDIA RESULT INVALIDATION: real output revoked after input/parameter change');
 console.log('真实 WASM 已核验操作：'+wanted.join(','));
 assert.deepEqual(external,[]);assert.deepEqual(posts,[]);assert.deepEqual(errors,[]);
 assert.ok(counts.head>=9);assert.ok(counts.get>0);for(const name of ['manifest.json','wrapper/index.js','wrapper/worker.js','core/ffmpeg-core.js','core/ffmpeg-core.wasm'])assert.ok(served.has(MEDIA_PREFIX+name),'资源未经过正式路由：'+name);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await page.locator('#clear').click();assert.ok(await page.locator('#save').isHidden());
 console.log('真实 FFmpeg.wasm Chromium：所选操作、真实下载字节、本地隐私及移动视口验收通过：'+wanted.join(','));
 }
}finally{await browser?.close();server.closeAllConnections();await new Promise(r=>server.close(r));await rm(tmp,{recursive:true,force:true});clearTimeout(watchdog)}
