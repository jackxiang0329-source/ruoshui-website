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
export const assetNames=['worker.js','busytex.js','xzwasm.js'];
export function validateRuntimeManifest(manifest,release){
 if(!manifest||manifest.schema!==1||manifest.release!==release||!/^[a-f0-9]{64}$/.test(manifest.upstreamManifestSha256||''))throw Error('编译资源版本标记无效或不一致。');
 for(const name of assetNames){const x=manifest.assets?.[name];if(!x||!/^[a-f0-9]{64}$/.test(x.sha256||'')||!Number.isSafeInteger(x.bytes)||x.bytes<1||x.bytes>25*1024*1024)throw Error('资源清单无效：'+name)}
 return manifest;
}
export async function runtimeProbe(release,signal,fetcher=fetch){
 const r=await fetcher('/static/latex/runtime-status.json',{cache:'no-store',signal});
 if(!r.ok)throw Error('无法读取部署资源清单 HTTP '+r.status);
 const m=validateRuntimeManifest(await r.json(),release);
 const checked=[];
 for(const name of assetNames){
  signal.throwIfAborted();
  const res=await fetcher('/static/latex/'+name,{cache:'no-store',signal});
  if(!res.ok)throw Error(name+' HTTP '+res.status);
  const type=res.headers.get('content-type')||'';
  if(!/(?:javascript|ecmascript|octet-stream)/i.test(type))throw Error(name+' 返回错误资源类型：'+type);
  const bytes=await res.arrayBuffer();
  if(bytes.byteLength!==m.assets[name].bytes)throw Error(name+' 文件长度不匹配');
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
export function runtimeCases(){
 return [
  {id:'pdf-basic',label:'pdfLaTeX 基础公式',engine:'pdflatex',source:smokeSource,files:{},arphic:false},
  {id:'xe-basic',label:'XeLaTeX 基础公式',engine:'xelatex',source:smokeSource,files:{},arphic:false},
  {id:'pdf-chinese',label:'pdfLaTeX 中文 CJK 字体',engine:'pdflatex',source:chinesePdfSource,files:{},arphic:true},
  {id:'xe-chinese',label:'XeLaTeX 中文 Fandol 与子文件',engine:'xelatex',source:chineseXeSource,files:{'sections/proof.tex':chineseProof},arphic:false}
 ];
}
// Do not include engine logs in the portable report; they are not a stable diagnostic API.
export function classifyProbe(result,pdfValid){
 if(!result?.success)return {outcome:'failed',reason:'引擎返回失败'};
 if(!pdfValid(result.pdf))return {outcome:'failed',reason:'未返回完整 PDF'};
 if(/Missing character:|fontspec Error|undefined (?:references|citations)/i.test(String(result.log||'')))return {outcome:'failed',reason:'日志含缺字、字体或引用错误'};
 return {outcome:'passed',bytes:result.pdf.byteLength};
}
export async function runRuntimeCases({signal,run,pdfValid,onCase=()=>{}}){
 const results=[];
 for(const item of runtimeCases()){
  signal.throwIfAborted();
  onCase(item,null);
  let outcome;
  try{outcome=classifyProbe(await run(item),pdfValid)}
  catch(e){signal.throwIfAborted();outcome={outcome:'failed',reason:'资源初始化、字体加载或引擎执行失败'};}
  signal.throwIfAborted();
  const row={id:item.id,label:item.label,...outcome};results.push(row);onCase(item,row);
 }
 return results;
}
