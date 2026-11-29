// API checked against BusyTeX 1.4.1 source and TeXlyre's locked dependency.
// Combined WASM supports all three drivers; opt-in same-origin resources only; no shell handlers.
export function runnerOptions(collection,onDownloadProgress){
 if(!['basic','recommended','extra'].includes(collection))throw Error('无效宏包集');
 const base='/texlyre/core/busytex';
 return {busytexBasePath:base,engineMode:'combined',preloadDataPackages:[base+'/texlive-'+collection+'.js'],catalogDataPackages:[],initRetries:0,onDownloadProgress};
}
// Only the browser's own origin is passed by the caller; never read an endpoint from a project.
export const REMOTE_PACKAGE_PATH='/rhmath-texlive';
export function packageEndpoint(enabled,origin){
 if(enabled===undefined||enabled===false)return undefined;
 if(enabled!==true)throw Error('无效按需宏包设置');
 // Strict origin syntax; no path, query, fragment, credentials or non-local plain HTTP.
 if(typeof origin!=='string'||!(/^(?:https:\/\/(?:[a-z0-9.-]+|\[[0-9a-f:]+\])|http:\/\/(?:localhost|127\.0\.0\.1|\[::1\]))(?::[0-9]{1,5})?$/i.test(origin)))throw Error('按需宏包服务仅允许同源 HTTPS 或本机 HTTP');
 return origin+REMOTE_PACKAGE_PATH;
}
// HEAD only: fixed public resource names, no manuscript contents, no redirects.
export async function probePackageService(origin,fetcher,signal,engine){
 if(!['xe','pdf','lua'].includes(engine))throw Error('按需资源预检需要明确编译引擎');
 const base=packageEndpoint(true,origin),options={method:'HEAD',cache:'no-store',credentials:'omit',redirect:'error',signal};
 const response=await fetcher(base+'/0/rhmath-health.json',options);
 if(response.status!==200||response.headers.get('X-RHMath-TexLive')!=='2026'||response.headers.get('X-RHMath-Resource-Protocol')!=='1'||response.headers.get('X-RHMath-Engine-Routing')!=='1'||!/^application\/json(?:;|$)/i.test(response.headers.get('Content-Type')||''))throw Error('按需资源服务未就绪或协议不兼容（需要 TeX Live 2026 及三引擎路由）');
 const resource=await fetcher(base+'/'+engine+'/26/article.cls',options),size=resource.headers.get('Content-Length')||'';
 if(resource.status!==200||resource.headers.get('fileid')!=='article.cls'||!/^application\/octet-stream(?:;|$)/i.test(resource.headers.get('Content-Type')||'')||!/^[1-9][0-9]{0,8}$/.test(size)||Number(size)>64*1024*1024)throw Error('当前引擎的基础宏包读取预检失败：article.cls');
 return true;
}
export function compileOptions(snapshot,origin){
 const {biber,bibtex,index,remotePackages,engine}=snapshot.settings,baseEndpoint=packageEndpoint(remotePackages,origin);
 if(baseEndpoint&&!['xe','pdf','lua'].includes(engine))throw Error('按需宏包模式需要明确编译引擎');
 const remoteEndpoint=baseEndpoint?baseEndpoint+'/'+engine:undefined;
 return {input:snapshot.input,mainTexPath:snapshot.plan?.engineMain??snapshot.main,additionalFiles:snapshot.additionalFiles,biber,bibtex,makeindex:index,rerun:true,shellEscape:false,shellHandlerScripts:[],verbose:'info',...(remoteEndpoint?{remoteEndpoint}:{})};
}
export function permitsLocalCache(settings){return settings?.remotePackages!==true}
export function progressText(progress){
 const p=progress?.percent;
 if(typeof p!=='number'||!Number.isFinite(p)||p<0||p>100)return '正在加载编译资源…';
 return '正在加载编译资源：'+Math.floor(p)+'%（当前资源，不代表整个工程）';
}
export function syncArtifact(bytes){
 if(!(bytes instanceof Uint8Array)||!bytes.byteLength)return null;
 const gzip=bytes[0]===31&&bytes[1]===139;
 return {bytes,suffix:gzip?'.synctex.gz':'.synctex',mime:gzip?'application/gzip':'text/plain'};
}
export function standardPage(page){
 return page?.rotate===0&&page?.userUnit===1&&page.view?.[0]===0&&page.view?.[1]===0;
}

// Limit page dimensions and pixel count even for unusually large TeX papers.
export function previewGeometry(width,height,available,zoom,dpr=1){
 if(![width,height,available,zoom,dpr].every(Number.isFinite)||width<=0||height<=0||available<=0||zoom<0.5||zoom>2||dpr<=0)throw Error('无效 PDF 页面尺寸或缩放');
 const cssWidth=Math.max(160,Math.min(1200,available))*zoom;
 const scale=Math.min(3,cssWidth*Math.min(dpr,2)/width,2400/Math.max(width,height),Math.sqrt(4000000/(width*height)));
 return {scale,cssWidth:Math.min(cssWidth,width*scale*2)};
}
export function previewPage(input,total){
 if(!/^\d+$/.test(String(input)))return null;
 const n=Number(input);return Number.isSafeInteger(n)&&n>=1&&n<=total?n:null;
}
// Keep the first failure and final passes. Never invent file:line records.
const omitted='[RHMath：中间日志已省略]';
export function boundedLog(value,limit=4*1024*1024){
 const raw=String(value||'');
 if(raw.length<=limit)return {text:raw,truncated:false};
 const half=Math.floor(limit/2),head=raw.slice(0,half),tail=raw.slice(-half),a=head.lastIndexOf('\n'),b=tail.indexOf('\n');
 return {text:(a<0?'':head.slice(0,a))+'\n'+omitted+'\n'+(b<0?'':tail.slice(b+1)),truncated:true};
}
export function resultReport(result){
 const log=boundedLog(result?.log),error=boundedLog(result?.error,12000),preview=boundedLog(log.text,150000);
 const prefix=error.text?'[引擎返回错误]\n'+error.text+'\n\n[TeX 日志]\n':'';
 return {log:log.text,download:prefix+log.text,preview:prefix+(preview.text||'引擎未返回日志。'),truncated:log.truncated||error.truncated,previewTruncated:preview.truncated};
}
export function resultWarnings(log,error=''){
 const bounded=boundedLog(log),text=bounded.text;
 const rules=[
 ['tex-error',/^\s*!\s*\S|^\s*(?:"[^"\r\n]+"|[^:\r\n]+):\d+:\s*(?:LaTeX Error:|(?:Package|Class) [^\r\n]+ Error:|Undefined control sequence|Emergency stop|Fatal error|Missing [^\r\n]+ inserted)/im,'日志记录 TeX 错误，请核对实际轮次。'],
 ['missing-glyph',/Missing character:/i,'存在缺字，请检查中文及数学字体。'],
 ['font',/fontspec(?:\s+Error|[^\r\n]{0,80}error:)|font[^\r\n]{0,180}(?:cannot be found|not found|not loadable)|Font shape[^\r\n]*undefined/i,'字体加载或替换异常。'],
 ['references',/There were undefined references|Reference .{0,200} undefined/i,'存在未定义交叉引用。'],
 ['citations',/There were undefined citations|Citation .{0,200} undefined/i,'存在未定义文献引用。'],
 ['rerun',/Label\(s\) may have changed|Rerun to get cross-references right|Please \(re\)run|Please rerun|Rerun LaTeX|Please run (?:Biber|BibTeX|MakeIndex)|(?:Biber|BibTeX|MakeIndex) (?:failed|did not produce)|No file [^\r\n]+\.(?:bbl|ind)\./i,'日志包含再次编译或文献/索引工具提示；请核对最终轮次。'],
 ['layout',/Overfull \\[hv]box/i,'存在超出排版边界的内容。']
 ];
 const warnings=rules.filter(([,re])=>re.test(text)).map(([code,,message])=>({code,message}));
 if(!text.trim())warnings.push({code:'no-log',message:'引擎未返回日志，无法核验。'});
 if(bounded.truncated||text.split(/\r?\n/).includes(omitted))warnings.push({code:'truncated',message:'日志截断，无法完整核验。'});
 if(String(error||'').trim())warnings.push({code:'engine-error',message:'引擎同时返回错误信息。'});
 return warnings;
}
// BusyTeX 1.4.1 LogEntry records carry real command and exit_code, not inferred phases.
// Do not expose auxiliary document contents; only bounded local diagnostics.
export function passReport(logs){
 const warnings=[],rows=[];
 if(!Array.isArray(logs)||!logs.length)return {text:'',warnings};
 if(logs.length>64)warnings.push({code:'passes-truncated',message:'编译轮次记录超过显示上限，无法完整核验。'});
 for(const [i,entry] of logs.slice(0,64).entries()){
  if(!entry||typeof entry!=='object'){warnings.push({code:'pass-invalid',message:'编译轮次记录格式异常。'});continue}
  const cmd=typeof entry.cmd==='string'?entry.cmd.slice(0,400).replace(/[\r\n\t]+/g,' '):'未提供命令';
  const code=Number.isSafeInteger(entry.exit_code)?entry.exit_code:null;
  const font=typeof entry.missfontlog==='string'?entry.missfontlog.trim():'';
  rows.push((i+1)+'. '+cmd+' | 退出码：'+(code===null?'未知':code)+(font?' | 字体诊断：'+font.slice(0,500).replace(/[\r\n\t]+/g,' '):''));
  if(code===null||code!==0)warnings.push({code:'pass-exit',message:'第 '+(i+1)+' 轮退出码异常或缺失，请核对编译日志。'});
  if(font)warnings.push({code:'pass-font',message:'第 '+(i+1)+' 轮返回字体诊断记录，请检查字体依赖。'});
 }
 return {text:rows.join('\n'),warnings};
}
// Exact filenames from TeX's actual error records; not speculative package names.
export function missingResources(log){
 const text=boundedLog(log).text,found=new Set();
 const pattern=/\b(?:LaTeX Error:\s*)?File\s+[\x60'‘“"]([^'’”"\r\n]{1,240})['’”"]\s+not found\b/gi;
 for(const m of text.matchAll(pattern)){
  const name=m[1].trim();
  if(!name||/[\x00-\x1f\x7f]/.test(name))continue;
  found.add(name);
  if(found.size>=32)break;
 }
 return [...found];
}
export function resultQualityWarnings(result){
 const warnings=[...resultWarnings(result?.log,result?.error),...passReport(result?.logs).warnings];
 const sources=[result?.log,...(Array.isArray(result?.logs)?result.logs.slice(0,64).map(x=>x?.log):[])];
 const names=new Set();
 for(const source of sources){for(const name of missingResources(source)){names.add(name);if(names.size>=32)break}if(names.size>=32)break}
 for(const name of names)warnings.push({code:'missing-resource',message:'TeX 报告缺少文件：'+name+'。请核对工程附件、宏包集或同源按需资源服务；文件缺失不一定代表宏包未安装。'});
 return warnings;
}
export function reusableResult(result){
 return !resultQualityWarnings(result).some(w=>w.code!=='layout');
}
