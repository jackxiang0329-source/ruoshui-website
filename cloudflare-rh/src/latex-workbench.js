import { SiglumCompiler } from '@siglum/engine/compiler';
import { prepareLatexSource, latexFromReply, latexEngine } from '../../src/services/markdown/latexExport.ts';
import { checkReplyFormulas, latexProblem } from '../../src/services/markdown/latexPreflight.ts';
import { latexRuntimeOrigin } from '../../src/services/latexRuntime.ts';

const $=id=>document.getElementById(id);
const MAX_MAIN=1024*1024, MAX_FILES=100, MAX_EXTRAS=20*1024*1024;
const key='rhmath.latex.draft.v1';
const modes=['tex','markdown'],engines=['auto','pdflatex','xelatex'],templates=['paper','book','notes','exercises','minimal'];
const example=String.raw`\documentclass[11pt,a4paper]{article}
\usepackage{amsmath,amssymb,amsthm}
\usepackage[margin=25mm]{geometry}
\usepackage{CJKutf8}
\newtheorem{theorem}{定理}
\begin{document}
\begin{CJK*}{UTF8}{gbsn}
\section*{数学研究札记}
\begin{theorem}
对于任意实数 $a,b$，有
\[
2ab\le a^2+b^2.
\]
\end{theorem}
\begin{proof}
由 $(a-b)^2\ge0$，展开即得。
\end{proof}
\end{CJK*}
\end{document}
`;
const mdExample='# 数学研究札记\n\n对于任意实数 $a,b$，有\n\n$$\n2ab\\le a^2+b^2.\n$$\n\n**证明：** 由 $(a-b)^2\\ge0$ 展开即得。';
let files=new Map(),active=null,pdfUrl=null,pdfFile=null,logText='';
const controls=['mode','engine','template','mainFile','source','example','saveDraft','restoreDraft','clearDraft','openMain','extras','directory','clearFiles','compile','downloadSource','downloadTex'];
function status(message){$('status').textContent=message}
function setBusy(b){for(const id of controls)$(id).disabled=b;$('cancel').disabled=!b;if(!b)$('template').disabled=$('mode').value!=='markdown';for(const b of $('files').querySelectorAll('button'))b.disabled=!!active}
function safePath(name){
 const p=String(name).replaceAll('\\','/');
 if(!p||p.length>240||p.startsWith('/')||/[:\x00-\x1f\x7f]/.test(p)||p.split('/').some(x=>!x||x==='.'||x==='..'))throw Error('项目路径无效：'+name);
 return p;
}
function mainName(){const p=safePath($('mainFile').value.trim());if(p.includes('/')||!p.toLowerCase().endsWith('.tex'))throw Error('主文件名必须为不带目录的 .tex 文件');return p}
function clearResult(){
 $('preview').hidden=true;$('preview').removeAttribute('src');$('pdfActions').hidden=true;
 $('pdfDownload').removeAttribute('href');$('pdfOpen').removeAttribute('href');
 if(pdfUrl)URL.revokeObjectURL(pdfUrl);pdfUrl=null;pdfFile=null;
 logText='';$('log').textContent='暂无日志。';$('downloadLog').disabled=true;
}
function invalidate(){clearResult();status('稿件或项目已更新，请重新编译。')}
function showLog(s){logText=String(s||'');$('log').textContent=logText||'引擎未返回日志。';$('downloadLog').disabled=!logText}
function download(data,name,type){const u=URL.createObjectURL(new Blob([data],{type}));const a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),30000)}
function settings(){return {source:$('source').value,mode:$('mode').value,engine:$('engine').value,template:$('template').value,mainFile:mainName()}}
function prepare(){
 const s=settings();if(!s.source.trim())throw Error('请输入稿件正文。');
 if(new TextEncoder().encode(s.source).length>MAX_MAIN)throw Error('主文件超过 1 MiB。');
 if(s.mode==='markdown'){const issues=checkReplyFormulas(s.source);if(issues.length)throw Error(issues.join('\n'))}
 const doc=s.mode==='markdown'?latexFromReply(s.source,s.template):prepareLatexSource(s.source);
 if(new TextEncoder().encode(doc).length>MAX_MAIN)throw Error('生成的 TeX 超过 1 MiB。');
 if(/^%\s*!\s*tex\s+program\s*=\s*lualatex\b/im.test(doc))throw Error('此稿件声明使用 LuaLaTeX；当前工作台支持 pdfLaTeX 和 XeLaTeX。');
 return {doc,name:s.mainFile,engine:s.engine==='auto'?latexEngine(doc):s.engine}
}
function drawFiles(){
 const root=$('files');root.replaceChildren();
 for(const [path,file] of files){
  const li=document.createElement('li'),b=document.createElement('button');
  li.append(document.createTextNode(path+' · '+file.size.toLocaleString('zh-CN')+' B '));
  b.type='button';b.textContent='移除';b.disabled=!!active;b.onclick=()=>{if(active)return;files.delete(path);drawFiles();invalidate()};li.append(b);root.append(li);
 }
}
function addFiles(list,directory){
 try{
  const next=new Map(files);for(const file of list){const name=safePath(directory?file.webkitRelativePath.split('/').slice(1).join('/')||file.name:file.name);if(name===mainName()||next.has(name))throw Error('项目中存在同名文件：'+name);next.set(name,file)}
  if(next.size>MAX_FILES||[...next.values()].reduce((s,f)=>s+f.size,0)>MAX_EXTRAS)throw Error('依赖超过 100 个或合计 20 MiB。');
  files=next;drawFiles();invalidate();
 }catch(e){status(e.message)}
}
$('source').value=example;
$('example').onclick=()=>{if(!$('source').value.trim()||confirm('用示例替换当前正文？')){$('source').value=$('mode').value==='markdown'?mdExample:example;invalidate()}};
for(const id of ['source','mode','engine','template','mainFile'])$(id).addEventListener(id==='source'||id==='mainFile'?'input':'change',()=>{$('template').disabled=$('mode').value!=='markdown';invalidate()});
$('saveDraft').onclick=()=>{try{const s=settings();if(new TextEncoder().encode(s.source).length>MAX_MAIN)throw Error('正文超过 1 MiB。');localStorage.setItem(key,JSON.stringify(s));status('已保存本机草稿（不含附件）。')}catch(e){status('保存失败：'+e.message)}};
$('restoreDraft').onclick=()=>{try{const raw=localStorage.getItem(key);if(!raw)throw Error('没有本机草稿。');const s=JSON.parse(raw);if(typeof s.source!=='string'||new TextEncoder().encode(s.source).length>MAX_MAIN||!modes.includes(s.mode)||!engines.includes(s.engine)||!templates.includes(s.template)||!/^[-\p{L}\p{N}_. ]+\.tex$/iu.test(s.mainFile))throw Error('草稿格式无效。');if(!confirm('用本机草稿替换当前正文和设置？'))return;for(const id of ['source','mode','engine','template','mainFile'])$(id).value=s[id];$('template').disabled=s.mode!=='markdown';invalidate();status('已恢复正文与设置；请重新添加依赖。')}catch(e){status('恢复失败：'+e.message)}};
$('clearDraft').onclick=()=>{try{localStorage.removeItem(key);status('已删除本机草稿，当前编辑正文未改动。')}catch(e){status('删除失败：'+e.message)}};
$('openMain').onchange=async e=>{const f=e.target.files?.[0];e.target.value='';if(!f)return;if(f.size>MAX_MAIN){status('主文件超过 1 MiB。');return}try{if(!confirm('打开文件并替换当前正文？'))return;const body=await f.text();if(active)return;if(new TextEncoder().encode(body).length>MAX_MAIN)throw Error('正文超过 1 MiB。');const mode=/\.(?:md|txt)$/i.test(f.name)?'markdown':'tex';const name=safePath(f.name.replace(/\.[^.]+$/,'.tex'));if(name.includes('/'))throw Error('文件名无效');$('source').value=body;$('mode').value=mode;$('mainFile').value=name;$('template').disabled=mode!=='markdown';invalidate()}catch(err){status(err.message)}};
for(const id of ['extras','directory'])$(id).onchange=e=>{addFiles(e.target.files,id==='directory');e.target.value=''};
$('clearFiles').onclick=()=>{files.clear();drawFiles();invalidate()};
$('downloadSource').onclick=()=>{try{const s=settings();download(s.source,s.mode==='markdown'?s.mainFile.replace(/\.tex$/i,'.md'):s.mainFile,'text/plain;charset=utf-8')}catch(e){status(e.message)}};
$('downloadTex').onclick=()=>{try{const p=prepare();download(p.doc,p.name,'application/x-tex')}catch(e){status(e.message)}};
$('downloadLog').onclick=()=>download(logText,'compile.log','text/plain;charset=utf-8');
function release(job){clearTimeout(job.timer);try{job.compiler?.unload()}catch{}}
function stop(message){const job=active;if(!job)return;active=null;job.abort.abort();release(job);setBusy(false);status(message)}
$('cancel').onclick=()=>stop('编译已取消。');
function displayPdf(bytes,name){
 const blob=new Blob([bytes],{type:'application/pdf'});if(blob.size<5)throw Error('引擎未返回有效 PDF 内容。');
 pdfFile=new File([blob],name.replace(/\.tex$/i,'.pdf'),{type:'application/pdf'});
 pdfUrl=URL.createObjectURL(pdfFile);$('pdfDownload').href=pdfUrl;$('pdfDownload').download=pdfFile.name;$('pdfOpen').href=pdfUrl;
 $('preview').src=pdfUrl;$('preview').hidden=false;$('pdfActions').hidden=false;
 $('sharePdf').hidden=!(navigator.canShare?.({files:[pdfFile]})&&navigator.share);
}
$('sharePdf').onclick=async()=>{try{if(pdfFile)await navigator.share({files:[pdfFile],title:pdfFile.name})}catch(e){if(e.name!=='AbortError')status('分享失败，请使用下载 PDF。')}};
$('compile').onclick=async()=>{
 if(active)return;clearResult();
 let p;try{p=prepare();if(files.has(p.name))throw Error('主文件与依赖同名：'+p.name)}catch(e){status(e.message);return}
 const job={abort:new AbortController(),compiler:null,timer:null};active=job;setBusy(true);
 job.timer=setTimeout(()=>{if(active===job)stop('编译超时（240 秒）。请检查网络、宏包和字体后重试。')},240000);
 try{
  status('正在读取项目文件与初始化 TeX 引擎…');
  const additionalFiles=Object.fromEntries(await Promise.all([...files].map(async([name,file])=>[name,new Uint8Array(await file.arrayBuffer())])));
  job.abort.signal.throwIfAborted();
  job.compiler=new SiglumCompiler({wasmUrl:latexRuntimeOrigin+'/wasm/busytex.wasm',bundlesUrl:latexRuntimeOrigin+'/bundles',ctanProxyUrl:latexRuntimeOrigin,workerUrl:'/static/latex/worker.js',jsUrl:'/static/latex/busytex.js',xzwasmUrl:'/static/latex/xzwasm.js',enableDocCache:false});
  await job.compiler.init();job.abort.signal.throwIfAborted();
  if(p.engine==='pdflatex'&&/\\begin\{CJK\*?\}\{UTF8\}\{(?:gbsn|gkai|bsmi|bkai)\}/.test(p.doc)){
   status('正在加载中文字体…');
   if(!await job.compiler.ctanFetcher.fetchTexLivePackage('arphic'))throw Error('中文字体下载失败，请检查网络后重试。');
  }
  job.abort.signal.throwIfAborted();status('正在使用 '+p.engine+' 编译 PDF…');
  const result=await job.compiler.compile(p.doc,{engine:p.engine,mainFile:p.name,additionalFiles,useCache:false});
  if(active!==job)return;showLog(result.log);
  if(!result.success){$('logDetails').open=true;status('编译失败：'+latexProblem(result.error,result.log||''));return}
  const bytes=result.pdf;const prefix=new Uint8Array(bytes instanceof ArrayBuffer?bytes:bytes.buffer,bytes instanceof ArrayBuffer?0:bytes.byteOffset,5);
  if(String.fromCharCode(...prefix)!=='%PDF-')throw Error('引擎返回的数据不是 PDF。');
  displayPdf(bytes,p.name);status(/Missing character:/i.test(logText)?'PDF 已生成，但存在字体缺字，请检查日志。':'PDF 已生成。请核对数学内容和排版。');
 }catch(e){if(active===job){status('编译失败：'+(e?.message||String(e)));$('logDetails').open=true}}
 finally{release(job);if(active===job){active=null;setBusy(false)}}
};
window.addEventListener('pagehide',()=>{if(active)stop('页面离开，编译已停止。');clearResult()});
