import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ASR_PREFIX,ASR_VERSION,ASR_MODEL,ASR_REVISION,ASR_RELEASE} from '../cloudflare-rh/public/toolbox/media-asr-contract.js';
class Element{constructor(){this.handlers={};this.value='';this.files=[];this.hidden=true;this.disabled=false;this.checked=false;this.textContent=''}addEventListener(n,f){this.handlers[n]=f}fire(n){return this.handlers[n]?.({preventDefault(){}})}removeAttribute(n){delete this[n]}reset(){}}
const nodes=new Map(),get=id=>{if(!nodes.has(id))nodes.set(id,new Element());return nodes.get(id)},events={};
globalThis.document={getElementById:get};globalThis.addEventListener=(n,f)=>events[n]=f;
const wav=Buffer.alloc(44+32000);wav.write('RIFF');wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(16000,24);wav.writeUInt32LE(32000,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(32000,40);
let readCount=0,fetches=0,mode='disabled',pending=null;const blob=()=>wav.buffer.slice(wav.byteOffset,wav.byteOffset+wav.byteLength);
get('file').files=[{name:'lecture.wav',size:wav.length,arrayBuffer:async()=>{readCount++;return blob()}}];get('language').value='chinese';get('sourceOffset').value='0';
const manifest={enabled:true,version:ASR_VERSION,model:ASR_MODEL,revision:ASR_REVISION,release:ASR_RELEASE,bytes:100};
globalThis.fetch=async(url,options)=>{fetches++;assert.equal(url,ASR_PREFIX+'manifest.json');assert.equal(options.cache,'no-store');if(mode==='delayed')return new Promise(r=>pending=r);return mode==='disabled'?new Response(null,{status:503}):Response.json(manifest)};
const workers=[];globalThis.Worker=class{constructor(url,options){assert.equal(url,'/toolbox/media-asr-worker.js');assert.deepEqual(options,{type:'module'});this.terminated=false;workers.push(this)}postMessage(data,transfer){assert.equal(data.language,'chinese');this.request=data;if(data.type==='batch'){assert.equal(data.target,10);assert.equal(data.file,get('file').files[0]);assert.equal(transfer,undefined)}else{assert.equal(data.type,'start');assert.ok(data.wav instanceof ArrayBuffer);assert.equal(transfer[0],data.wav)}}terminate(){this.terminated=true}send(data){this.onmessage({data})}};
const urls=[],revoked=[];URL.createObjectURL=()=>{const s='blob:test/'+urls.length;urls.push(s);return s};URL.revokeObjectURL=s=>revoked.push(s);
await import('../cloudflare-rh/public/toolbox/media-asr.js');
const submit=()=>get('form').fire('submit'),idle=async()=>{for(let i=0;i<12;i++)await new Promise(setImmediate)};
submit();await idle();assert.equal(fetches,0);get('consent').checked=true;submit();await idle();assert.equal(fetches,1);assert.equal(readCount,0);assert.equal(workers.length,0);assert.match(get('status').textContent,/尚未启用/);
mode='delayed';submit();assert.equal(get('run').disabled,true);get('cancel').fire('click');pending(Response.json(manifest));await idle();assert.equal(readCount,0);assert.equal(workers.length,0);
mode='enabled';submit();await idle();assert.equal(workers.length,1);workers[0].send({type:'stage',stage:'inference'});assert.match(get('status').textContent,/正在本机识别/);get('cancel').fire('click');assert.equal(workers[0].terminated,true);
const result={srt:'1\n00:00:00,000 --> 00:00:01,000\n测试\n',count:1,warnings:[]};workers[0].send({type:'result',result});assert.equal(get('save').hidden,true);
submit();await idle();workers[1].send({type:'result',result});assert.equal(workers[1].terminated,true);assert.equal(get('save').hidden,false);assert.match(get('preview').value,/测试/);assert.equal(get('run').disabled,false);
get('language').fire('change');assert.equal(get('save').hidden,true);assert.deepEqual(revoked,urls);submit();await idle();workers[2].send({type:'result',result:{...result,count:2}});assert.equal(get('save').hidden,true);assert.match(get('status').textContent,/校验失败/);assert.equal(workers[2].terminated,true);
submit();await idle();events.pagehide();assert.equal(workers[3].terminated,true);assert.equal(get('run').disabled,false);
const html=readFileSync(new URL('../cloudflare-rh/public/toolbox/media-asr.html',import.meta.url),'utf8'),js=readFileSync(new URL('../cloudflare-rh/public/toolbox/media-asr.js',import.meta.url),'utf8');for(const m of js.matchAll(/\$\('([^']+)'\)/g))assert.ok(html.includes('id="'+m[1]+'"'),m[1]);assert.ok(!/\b(?:innerHTML|localStorage|sessionStorage|indexedDB)\b/.test(js));
console.log('ASR 页面控制器：禁用资源、明确同意、取消、迟到消息、SRT 校验、资源释放及离页保护通过（模拟 DOM/Worker）');

get('sourceOffset').value='120.125';get('sourceOffset').fire('change');submit();await idle();const latest=workers.at(-1);latest.send({type:'result',result});assert.match(get('preview').value,/00:02:00,125 --> 00:02:01,125/);assert.match(get('status').textContent,/120.125 秒/);
get('sourceOffset').value='-1';get('sourceOffset').fire('change');const beforeFetch=fetches;submit();await idle();assert.equal(fetches,beforeFetch);assert.equal(get('save').hidden,true);assert.match(get('status').textContent,/原媒体起点/);
console.log('分段原媒体起点校验、偏移预览与失效下载清理通过');

get('sourceOffset').value='0';get('batchMode').checked=true;get('batchTarget').value='10';get('batchMode').fire('change');assert.equal(get('batchTarget').disabled,false);
const readBefore=readCount;submit();await idle();const batchWorker=workers.at(-1);assert.equal(batchWorker.request.type,'batch');assert.equal(readCount,readBefore);
batchWorker.send({type:'stage',stage:'inference',index:2,total:3});assert.equal(get('batchProgress').value,1);assert.match(get('status').textContent,/第 2 \/ 3 段/);
get('cancel').fire('click');assert.equal(batchWorker.terminated,true);assert.equal(get('batchProgress').hidden,true);batchWorker.send({type:'result',result:{...result,samples:16000,segments:1,skipped:0}});assert.equal(get('save').hidden,true);
submit();await idle();workers.at(-1).send({type:'result',result:{...result,samples:16000,segments:1,skipped:0}});assert.equal(get('save').hidden,false);assert.match(get('status').textContent,/共 1 段/);
submit();await idle();workers.at(-1).send({type:'result',result:{...result,samples:16000,segments:1,skipped:1}});assert.equal(get('save').hidden,true);assert.match(get('status').textContent,/统计无效/);
submit();await idle();workers.at(-1).send({type:'result',result:{...result,samples:8000,segments:1,skipped:0}});assert.equal(get('save').hidden,true);assert.match(get('status').textContent,/超出输入时间轴/);
get('batchTarget').value='9';get('batchTarget').fire('change');const fetchBefore=fetches;submit();await idle();assert.equal(fetches,fetchBefore);assert.match(get('status').textContent,/目标分段长度/);
console.log('长音频页面：Worker持有文件、进度、取消、迟到结果、统计和时间轴校验通过（模拟DOM/Worker）');

get('batchMode').checked=false;get('batchMode').fire('change');get('preprocessMode').value='enhanced';get('preprocessMode').fire('change');submit();await idle();
assert.equal(workers.at(-1).request.mode,'enhanced');
const quality={samples:16000,beforeRms:.2,afterRms:.02,beforePeak:.4,afterPeak:.05,attenuatedFrames:1,gateApplied:true};
workers.at(-1).send({type:'result',result:{...result,enhancement:quality}});
assert.equal(get('save').hidden,false);assert.equal(get('enhancementReport').hidden,false);assert.match(get('enhancementReport').textContent,/dBFS/);assert.match(get('enhancementReport').textContent,/不等于/);
get('preprocessMode').fire('change');assert.equal(get('enhancementReport').hidden,true);assert.equal(get('save').hidden,true);
submit();await idle();workers.at(-1).send({type:'result',result:{...result,enhancement:{...quality,afterRms:NaN}}});assert.equal(get('save').hidden,true);assert.match(get('status').textContent,/增强报告无效/);
console.log('传统增强页面：模式传递、电平报告、非法指标拦截及旧结果清理通过（模拟DOM/Worker）');

get('batchMode').checked=true;get('batchTarget').value='10';get('batchMode').fire('change');get('batchRetry').checked=true;get('batchRetry').fire('change');get('preprocessMode').value='enhanced60';get('preprocessMode').fire('change');
submit();await idle();assert.equal(workers.at(-1).request.retry,true);assert.equal(workers.at(-1).request.mode,'enhanced60');
workers.at(-1).send({type:'stage',stage:'retry',index:1,total:1,attempt:1});assert.match(get('status').textContent,/重试/);
workers.at(-1).send({type:'result',result:{...result,samples:16000,segments:1,skipped:0,retries:1,enhancement:quality}});assert.equal(get('save').hidden,false);assert.match(get('status').textContent,/重试 1 次/);
submit();await idle();workers.at(-1).send({type:'result',result:{...result,samples:16000,segments:1,skipped:0,retries:4,enhancement:quality}});assert.equal(get('save').hidden,true);assert.match(get('status').textContent,/重试统计无效/);
console.log('网页重试与电源频率模式：参数传递、重试进度和统计校验通过');

get('batchRetry').checked=false;get('batchRetry').fire('change');get('preprocessMode').value='standard';get('preprocessMode').fire('change');
get('checkpointEnabled').checked=true;get('checkpointEnabled').fire('change');assert.equal(get('checkpointFile').disabled,false);
const imported={name:'checkpoint.json',size:100};get('checkpointFile').files=[imported];get('checkpointFile').fire('change');submit();await idle();
const checkpointWorker=workers.at(-1);assert.equal(checkpointWorker.request.checkpoint,true);assert.equal(checkpointWorker.request.checkpointFile,imported);
checkpointWorker.send({type:'stage',stage:'hashing'});assert.match(get('status').textContent,/校验完整音频/);
checkpointWorker.send({type:'stage',stage:'resumed',index:1,total:1});assert.match(get('status').textContent,/复用断点/);
checkpointWorker.send({type:'checkpoint',text:'{"records":[]}',completed:1});assert.equal(get('checkpointSave').hidden,false);assert.match(get('checkpointStatus').textContent,/已完成 1 段/);
const checkpointUrl=get('checkpointSave').href;checkpointWorker.send({type:'error',message:'模拟中断'});assert.equal(get('checkpointSave').hidden,false);assert.equal(get('save').hidden,true);assert.equal(checkpointWorker.terminated,true);
get('checkpointEnabled').fire('change');assert.equal(get('checkpointSave').hidden,true);assert.ok(revoked.includes(checkpointUrl));
submit();await idle();workers.at(-1).send({type:'result',result:{...result,samples:16000,segments:1,skipped:0,resumed:1}});assert.equal(get('save').hidden,false);assert.match(get('status').textContent,/复用 1 段/);
get('checkpointFile').files=[{name:'big.json',size:8*1024*1024+1}];get('checkpointFile').fire('change');const beforeLarge=fetches;submit();await idle();assert.equal(fetches,beforeLarge);assert.match(get('status').textContent,/断点文件大小无效/);
console.log('断点页面：显式选择、哈希和恢复进度、失败后保留下载、参数变化释放及大小拦截通过（模拟DOM/Worker）');
