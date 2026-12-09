import {assessCompileResult,starter} from './latex-starters.js';
import {compileFailureKind} from './latex-diagnose.js';
// Self-test uses a fixed, non-user document. The runtime probe never uploads project data.
export const smokeSource=String.raw`\documentclass{article}
\usepackage{amsmath}
\begin{document}
RHMath runtime acceptance
\[
\int_0^1 x^2\,dx=\frac{1}{3}.
\]
\end{document}
`;
export const assetNames=['worker.js','busytex.js','xzwasm.js','xzwasm.wasm'];
import {latexRuntimeManifestSha256} from '../../src/services/latexRuntime.ts';
export const PINNED_MANIFEST_SHA256=latexRuntimeManifestSha256;
export function validateRuntimeManifest(manifest,release,expectedDigest=null){
 if(!manifest||manifest.schema!==1||manifest.release!==release||!/^[a-f0-9]{64}$/.test(manifest.upstreamManifestSha256||''))throw Error('编译资源版本标记无效或不一致。');
 if(expectedDigest&&manifest.upstreamManifestSha256!==expectedDigest)throw Error('远程运行时清单摘要与固定版本不一致。');
 for(const name of assetNames){const x=manifest.assets?.[name];if(!x||!/^[a-f0-9]{64}$/.test(x.sha256||'')||!Number.isSafeInteger(x.bytes)||x.bytes<1||x.bytes>25*1024*1024)throw Error('资源清单无效：'+name)}
 return manifest;
}
// Bound decoded bytes, not Content-Length (which may describe compressed data).
// Copy each chunk directly into a fixed-size buffer and cancel the reader on overflow.
export async function readBounded(response,limit,signal,exact=false){
 if(!Number.isSafeInteger(limit)||limit<1||limit>25*1024*1024)throw Error('资源读取上限无效');
 if(!response.body)throw Error('资源响应无可读取内容');
 const reader=response.body.getReader(),bytes=new Uint8Array(limit);let offset=0;
 try{
  while(true){
   signal.throwIfAborted();const part=await reader.read();signal.throwIfAborted();
   if(part.done)break;
   if(!(part.value instanceof Uint8Array)||part.value.byteLength>limit-offset)throw Error('资源响应超过允许大小');
   bytes.set(part.value,offset);offset+=part.value.byteLength;
  }
  if(exact&&offset!==limit)throw Error('资源文件长度不匹配');
  return bytes.subarray(0,offset);
 }finally{try{await reader.cancel()}catch{}reader.releaseLock()}
}
export async function runtimeProbe(release,signal,fetcher=fetch,expectedDigest=null){
 const options={cache:'no-store',signal,credentials:'same-origin',redirect:'error'};
 const r=await fetcher('/static/latex/runtime-status.json',options);
 if(!r.ok)throw Error('无法读取部署资源清单 HTTP '+r.status);
 const raw=await readBounded(r,16384,signal);
 const m=validateRuntimeManifest(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw)),release,expectedDigest);
 const checked=[];
 for(const name of assetNames){
  signal.throwIfAborted();
  const res=await fetcher('/static/latex/'+name,options);
  if(!res.ok)throw Error(name+' HTTP '+res.status);
  const type=res.headers.get('content-type')||'';
  if(name.endsWith('.wasm')?!/^application\/wasm(?:;|$)/i.test(type):!/(?:javascript|ecmascript|octet-stream)/i.test(type))throw Error(name+' 返回错误资源类型：'+type);
  const bytes=await readBounded(res,m.assets[name].bytes,signal,true);
  if(name.endsWith('.wasm')&&!wasmHeader(bytes))throw Error(name+' WASM 文件头无效');
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
  if(hash!==m.assets[name].sha256)throw Error(name+' 完整性校验失败');
  checked.push(name);
 }
 return checked;
}

// All diagnostic cases contain original public test content only, never the active project.
export const chineseXeSource=String.raw`\documentclass[fontset=fandol]{ctexart}
\usepackage{amsmath}
\begin{document}
中文编译验收 RHMathXeChinese
\input{sections/proof}
\end{document}
`;
export const chinesePdfSource=String.raw`\documentclass{article}
\usepackage{CJKutf8,amsmath}
\begin{document}
\begin{CJK*}{UTF8}{gbsn}
中文编译验收 RHMathPdfChinese
\[
a^2+b^2\ge 2ab.
\]
\end{CJK*}
\end{document}
`;
export const chineseProof=String.raw`\[
(a-b)^2\ge 0.
\]
RHMathChildMarker 中文证明。
`;
// Independent optional cases; these exercise the actual engine and bibliography pipeline.
const referenceSource=String.raw`\documentclass{article}
\usepackage{amsmath}
\begin{document}
\setcounter{equation}{6}
\begin{equation}\label{eq:probe}
(a-b)^2\geq0
\end{equation}
RHMathReference \ref{eq:probe}.
\end{document}
`;
const bibliographySource=String.raw`\documentclass{article}
\begin{document}
RHMathCitation~\cite{probe}.
\bibliographystyle{plain}
\bibliography{references}
\end{document}
`;
const bibliographyData=String.raw`@book{probe,
 author={Probe, Ada},
 title={{RHMathBibliographyMarker}},
 publisher={RHMath Test},
 year={2026}
}
`;
const tikzSource=String.raw`\documentclass{article}
\usepackage{tikz}
\begin{document}
\begin{tikzpicture}
\draw[->] (0,0)--(2,0);
\draw[->] (0,0)--(0,2);
\draw (0,0)--(1,1)--(2,1);
\node[above] at (1,1) {RHMathTikZMarker};
\end{tikzpicture}
\end{document}
`;
export function runtimeCases(suite='basic',{unified=false}={}){
 if(suite==='extended'){
 const book=starter('ctexbook');
 const bookSource=book.main.replace('\\end{document}','RHMathBookReference \\ref{eq:basic}.\n\\end{document}');
 const cases=[
  {id:'pdf-reference',label:'pdfLaTeX 多轮公式交叉引用',engine:'pdflatex',source:referenceSource,files:{},arphic:false},
  {id:'pdf-bibtex',label:'pdfLaTeX 自动 BibTeX 与文献编号',engine:'pdflatex',source:bibliographySource,files:{'references.bib':bibliographyData},arphic:false},
  {id:'pdf-tikz',label:'pdfLaTeX TikZ 数学图形及节点文本',engine:'pdflatex',source:tikzSource,files:{},arphic:false},
  {id:'xe-reference',label:'XeLaTeX 多轮公式交叉引用',engine:'xelatex',source:referenceSource,files:{},arphic:false},
  {id:'xe-bibtex',label:'XeLaTeX 自动 BibTeX 与文献编号',engine:'xelatex',source:bibliographySource,files:{'references.bib':bibliographyData},arphic:false},
  {id:'xe-book',label:'XeLaTeX 中文 ctexbook 多章节、目录与交叉引用',engine:'xelatex',source:bookSource,files:Object.fromEntries(book.files),arphic:false}
 ];
 if(unified)for(const item of cases.filter(x=>x.engine==='xelatex')){
  cases.push({...item,id:item.id.replace(/^xe-/,'lua-'),label:item.label.replace('XeLaTeX','LuaLaTeX'),engine:'lualatex'});
 }
 return cases;
 }
 if(suite!=='basic')throw Error('未知自检类型');
 const cases=[
  {id:'pdf-basic',label:'pdfLaTeX 基础公式',engine:'pdflatex',source:smokeSource,files:{},arphic:false},
  {id:'xe-basic',label:'XeLaTeX 基础公式',engine:'xelatex',source:smokeSource,files:{},arphic:false},
  {id:'pdf-chinese',label:'pdfLaTeX 中文 CJK 字体',engine:'pdflatex',source:chinesePdfSource,files:{},arphic:true},
  {id:'xe-chinese',label:'XeLaTeX 中文 Fandol 与子文件',engine:'xelatex',source:chineseXeSource,files:{'sections/proof.tex':chineseProof},arphic:false}
 ];
 if(!unified)return cases;
 // Unified BusyTeX explicitly does not support the legacy Arphic request.
 // Test Lua as its own real engine; never silently replace a requested engine.
 const lua=cases.filter(x=>x.engine==='xelatex').map(item=>({...item,id:item.id.replace(/^xe-/,'lua-'),label:item.label.replace('XeLaTeX','LuaLaTeX'),engine:'lualatex'}));
 return [...cases.filter(x=>!x.arphic),...lua];
}
// Do not include engine logs in the portable report; they are not a stable diagnostic API.
export function classifyProbe(result,pdfValid,{unified=false}={}){
 const failureKind=compileFailureKind(result?.error,result?.log,result?.engineTrace);
 if(failureKind!=='tex-failure'){
  return {outcome:'failed',failureKind,reason:failureKind==='runtime-capacity'?'浏览器内存或 TeX 容量不足；未通过验收':'底层字体初始化失败；未通过验收'};
 }
 if(!result?.success)return {outcome:'failed',failureKind,reason:'引擎返回失败'};
 if(!pdfValid(result.pdf))return {outcome:'failed',reason:'未返回完整 PDF'};
 const quality=assessCompileResult(result,{unified});
 if(!quality.reusable)return {outcome:'failed',reason:'日志质量未通过：'+quality.warnings.join('、')+'（日志可能包含早期编译轮次）'};
 return {outcome:'passed',bytes:result.pdf.byteLength};
}
export async function runRuntimeCases({signal,run,pdfValid,extractText=null,onCase=()=>{},suite='basic',unified=false}){
 const results=[];
 for(const item of runtimeCases(suite,{unified})){
  signal.throwIfAborted();
  onCase(item,null);
  let outcome;
  try{const result=await run(item);outcome=classifyProbe(result,pdfValid,{unified});if(outcome.outcome==='passed'&&suite==='extended'&&!extractText){outcome={outcome:'failed',reason:'专项自检必须核对 PDF 文本标记'}}else if(outcome.outcome==='passed'&&extractText){try{const missing=missingMarkers(item.id,await extractText(result.pdf,signal));outcome=missing.length?{outcome:'failed',reason:'PDF 文本缺少固定验收标记：'+missing.join('、')}:{...outcome,textVerified:true}}catch{signal.throwIfAborted();outcome={outcome:'failed',reason:'PDF 文本提取不可用，未验证内容'}}}}
  catch(e){signal.throwIfAborted();const failureKind=compileFailureKind(e?.message||String(e),'');outcome=failureKind==='tex-failure'?{outcome:'failed',reason:'资源初始化、字体加载或引擎执行失败'}:classifyProbe({success:false,error:e?.message||String(e)},pdfValid,{unified});}
  signal.throwIfAborted();
  const row={id:item.id,label:item.label,...outcome};results.push(row);onCase(item,row);
 }
 return results;
}

// Check the WASM v1 magic/version, not the complete resource or its cryptographic digest.
export function wasmHeader(bytes){
 return bytes.length>=8&&[0,97,115,109,1,0,0,0].every((v,i)=>bytes[i]===v);
}
export async function probeWasm(origin,signal,fetcher=fetch){
 const response=await fetcher(origin+'/wasm/busytex.wasm',{method:'GET',headers:{Range:'bytes=0-7'},credentials:'omit',redirect:'error',signal});
 const body=response.body;
 try{
  if(response.status!==200&&response.status!==206)throw Error('WASM HTTP '+response.status);
  const type=(response.headers.get('content-type')||'').split(';')[0].trim().toLowerCase();
  if(!['application/wasm','application/octet-stream'].includes(type))throw Error('WASM 资源类型不符：'+type);
  const range=response.headers.get('content-range');
  // Cross-origin Content-Range may not be exposed; validate it when available.
  if(response.status===206&&range&&!/^bytes 0-\d+\/(?:\d+|\*)$/i.test(range))throw Error('WASM Range 起点无效');
  if(!body)throw Error('WASM 响应无可读取内容');
  const reader=body.getReader(),prefix=new Uint8Array(8);let offset=0;
  try{
   while(offset<8){signal.throwIfAborted();const part=await reader.read();if(part.done)break;const count=Math.min(8-offset,part.value.byteLength);prefix.set(part.value.subarray(0,count),offset);offset+=count}
   if(offset!==8||!wasmHeader(prefix))throw Error('WASM 文件头或版本不正确');
   return {status:response.status,rangeSupported:response.status===206};
  }finally{try{await reader.cancel()}catch{}reader.releaseLock()}
 }finally{if(body&&!body.locked)try{await body.cancel()}catch{}}
}
export function expectedMarkers(id){
 const markers={
  'pdf-basic':['RHMath runtime acceptance'],
  'xe-basic':['RHMath runtime acceptance'],
  'pdf-chinese':['RHMathPdfChinese','中文编译验收'],
  'xe-chinese':['RHMathXeChinese','中文编译验收','RHMathChildMarker','中文证明'],
  'pdf-reference':['RHMathReference 7.'],
  'pdf-bibtex':['RHMathCitation [1].','RHMathBibliographyMarker'],
  'pdf-tikz':['RHMathTikZMarker'],
  'xe-reference':['RHMathReference 7.'],
  'xe-bibtex':['RHMathCitation [1].','RHMathBibliographyMarker'],
  'xe-book':['RHMathChineseBookMarker','中文数学证明','RHMathBookReference 1.1.','基本不等式','练习']
 };
 return markers[id.startsWith('lua-')?id.replace(/^lua-/,'xe-'):id]||[];
}
export function missingMarkers(id,text){
 const compact=String(text).normalize('NFC').replace(/\s+/gu,'');
 return expectedMarkers(id).filter(x=>!compact.includes(x.normalize('NFC').replace(/\s+/gu,'')));
}
