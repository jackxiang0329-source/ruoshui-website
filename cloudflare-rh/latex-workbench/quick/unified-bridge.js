import {BusyTexRunner,XeLatex,PdfLatex,LuaLatex} from 'texlyre-busytex';
import {runnerOptions} from './busytex-contract.mjs';
import {validateSessionBridgeReport,sessionRuntime,runtimeResourcePrefix} from './unified-runtime-pins.mjs';
import {UNIFIED_PROTOCOL,unifiedSnapshot,unifiedOptions,unifiedResult} from './unified-compile.mjs';
const origin=location.origin, runtime=sessionRuntime(location);
const send=(type,data={},transfer=[])=>parent.postMessage({protocol:UNIFIED_PROTOCOL,type,...data},origin,transfer);
let started=false;
async function run(event){
 if(started||event.origin!==origin||event.source!==parent||event.data?.protocol!==UNIFIED_PROTOCOL||event.data.type!=='compile')return;
 started=true;window.removeEventListener('message',run);
 let runner;
 try{
  const snapshot=unifiedSnapshot(event.data.payload);
  send('progress',{stage:'init'});
  runner=new BusyTexRunner(runnerOptions('extra',()=>send('progress',{stage:'loading'}),true,runtime));
  await runner.initialize(true);
  send('progress',{stage:'compiling'});
  const classes={xe:XeLatex,pdf:PdfLatex,lua:LuaLatex};
  const result=await new classes[snapshot.settings.engine](runner).compile(unifiedOptions(snapshot,origin));
  const normalized=await unifiedResult(result,runtime);
  send('result',{result:normalized},normalized.success?[normalized.pdf.buffer]:[]);
 }catch(error){send('result',{result:{runtime,success:false,error:String(error?.message||error).slice(0,12000),log:''}})}
 finally{try{runner?.terminate()}catch{}}
}
async function ready(){
 if(parent===window)return;
 // 只有已经安装固定中文包的同源服务才握手，避免把稿件发送给错误版本。
 const options={cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(8000)};
 const url=runtimeResourcePrefix(runtime)+'rhmath-chinese-overlay.json';
 const response=await fetch(url,options);
 if(response.status!==200||response.redirected||response.url!==origin+url||response.headers.has('Content-Range')||!response.body)throw Error('统一中文资源包未安装');
 const reader=response.body.getReader(),chunks=[];let total=0,complete=false;
 try{for(;;){const {done,value}=await reader.read();if(done){complete=true;break}total+=value.byteLength;if(total>16*1024*1024)throw Error('中文资源清单过大');chunks.push(value)}}finally{
  // EOF is already a completed transfer. Cancel only incomplete/error reads,
  // not a successful manifest stream. Keep the lock cleanup on both paths.
  if(!complete){try{await reader.cancel()}catch{}}
  reader.releaseLock();
 }
 const bytes=new Uint8Array(total);let offset=0;for(const part of chunks){bytes.set(part,offset);offset+=part.byteLength}
 const report=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
 if(validateSessionBridgeReport(report,location)!==runtime)throw Error('统一引擎版本不匹配');
 window.addEventListener('message',run);send('ready',{runtime});
}
ready().catch(error=>send('error',{message:String(error?.message||error).slice(0,2000)}));
