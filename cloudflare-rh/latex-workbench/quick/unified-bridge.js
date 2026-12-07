import {BusyTexRunner,XeLatex,PdfLatex,LuaLatex} from 'texlyre-busytex';
import {runnerOptions} from './busytex-contract.mjs';
import {UNIFIED_PROTOCOL,UNIFIED_RUNTIME,unifiedSnapshot,unifiedOptions,unifiedResult} from './unified-compile.mjs';
const origin=location.origin;
const send=(type,data={},transfer=[])=>parent.postMessage({protocol:UNIFIED_PROTOCOL,type,...data},origin,transfer);
let started=false;
async function run(event){
 if(started||event.origin!==origin||event.source!==parent||event.data?.protocol!==UNIFIED_PROTOCOL||event.data.type!=='compile')return;
 started=true;window.removeEventListener('message',run);
 let runner;
 try{
  const snapshot=unifiedSnapshot(event.data.payload);
  send('progress',{stage:'init'});
  runner=new BusyTexRunner(runnerOptions('extra',()=>send('progress',{stage:'loading'}),true));
  await runner.initialize(true);
  send('progress',{stage:'compiling'});
  const classes={xe:XeLatex,pdf:PdfLatex,lua:LuaLatex};
  const result=await new classes[snapshot.settings.engine](runner).compile(unifiedOptions(snapshot,origin));
  const normalized=await unifiedResult(result);
  send('result',{result:normalized},normalized.success?[normalized.pdf.buffer]:[]);
 }catch(error){send('result',{result:{runtime:UNIFIED_RUNTIME,success:false,error:String(error?.message||error).slice(0,12000),log:''}})}
 finally{try{runner?.terminate()}catch{}}
}
async function ready(){
 if(parent===window)return;
 // 只有已经安装固定中文包的同源服务才握手，避免把稿件发送给错误版本。
 const options={cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(8000)};
 const url='/texlyre/core/busytex/rhmath-chinese-overlay.json';
 const response=await fetch(url,options);
 if(!response.ok||!response.body)throw Error('统一中文资源包未安装');
 const reader=response.body.getReader(),chunks=[];let total=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>16*1024*1024)throw Error('中文资源清单过大');chunks.push(value)}}finally{try{await reader.cancel()}catch{}reader.releaseLock()}
 const bytes=new Uint8Array(total);let offset=0;for(const part of chunks){bytes.set(part,offset);offset+=part.byteLength}
 const report=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
 if(report.kind!=='rhmath-chinese-overlay'||report.resourceRoot!=='/texmf/texmf-dist/'||
 report.assets?.['texlive-rhmath-zh.js']?.sha256!=='8996e6cb64fa432c3a74b8a4ca3aee276ed464d2e6fb664585618d611b6fce8a'||
 report.assets?.['texlive-rhmath-zh.data']?.sha256!=='9b8ef339713b5843b79db36012d809241859b61f2467477e220dc90d32517995')throw Error('统一中文补充包版本不匹配');
 window.addEventListener('message',run);send('ready',{runtime:UNIFIED_RUNTIME});
}
ready().catch(error=>send('error',{message:String(error?.message||error).slice(0,2000)}));
