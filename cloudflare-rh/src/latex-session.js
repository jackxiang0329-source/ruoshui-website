import {SiglumCompiler} from '@siglum/engine/compiler';
import {singleOperationCompiler} from './latex-engine-gate.js';
import {protocol} from './latex-session-client.js';
import {boundedSync} from './latex-sync.js';
import {latexRuntimeOrigin} from '../../src/services/latexRuntime.ts';
const origin=new URL(document.baseURI).origin;
const absolute=path=>new URL(path,document.baseURI).href;
const Compiler=singleOperationCompiler(SiglumCompiler);
const send=(type,data={},transfer=[])=>parent.postMessage({protocol,type,...data},origin,transfer);
let started=false;
async function run(e){
 if(started||e.source!==parent||e.origin!==origin||e.data?.protocol!==protocol||e.data.type!=='compile')return;
 started=true;window.removeEventListener('message',run);
 let compiler;
 try{
  const p=e.data.payload;
  if(!p||typeof p.source!=='string'||!['pdflatex','xelatex'].includes(p.engine)||typeof p.mainFile!=='string'||typeof p.arphic!=='boolean'||!p.additionalFiles||typeof p.additionalFiles!=='object')throw Error('无效编译请求');
  send('progress',{stage:'init'});
  compiler=new Compiler({onProgress:stage=>send('progress',{stage}),wasmUrl:latexRuntimeOrigin+'/wasm/busytex.wasm',bundlesUrl:latexRuntimeOrigin+'/bundles',ctanProxyUrl:latexRuntimeOrigin,workerUrl:absolute('/static/latex/worker.js'),jsUrl:absolute('/static/latex/busytex.js'),xzwasmUrl:absolute('/static/latex/xzwasm.js'),enableDocCache:false});
  await compiler.init();
  if(p.arphic){send('progress',{stage:'loading'});if(!await compiler.ctanFetcher.fetchTexLivePackage('arphic'))throw Error('中文字体下载失败，请检查网络后重试。')}
  const result=await compiler.compile(p.source,{engine:p.engine,mainFile:p.mainFile,additionalFiles:p.additionalFiles,useCache:false});
  const data={success:result.success===true,log:String(result.log||''),error:String(result.error||'')};
  if(data.success){data.syncTexData=boundedSync(result.syncTexData);data.pdf=new Uint8Array(result.pdf);send('result',{result:data},[data.pdf.buffer])}
  else send('result',{result:data});
 }catch(e){send('error',{message:e?.message||String(e)})}
 finally{try{compiler?.unload()}catch{}}
}
if(parent!==window){window.addEventListener('message',run);send('ready')}
