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
