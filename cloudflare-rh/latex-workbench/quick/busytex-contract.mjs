// API checked against BusyTeX 1.4.1 source and TeXlyre's locked dependency.
// Combined WASM supports all three drivers; opt-in same-origin resources only; no shell handlers.
import {RELEASE,runtimeResourcePrefix} from './unified-runtime-pins.mjs';
export function runnerOptions(collection,onDownloadProgress,chineseOverlay=false,runtime=RELEASE){
 if(!['basic','recommended','extra'].includes(collection))throw Error('无效宏包集');
 if(typeof chineseOverlay!=='boolean')throw Error('无效中文补充包配置');
 const base=runtimeResourcePrefix(runtime).slice(0,-1);
 const preloadDataPackages=[base+'/texlive-'+collection+'.js'];
 if(chineseOverlay&&collection==='extra')preloadDataPackages.push(base+'/texlive-rhmath-zh.js');
 return {busytexBasePath:base,engineMode:'combined',preloadDataPackages,catalogDataPackages:[],initRetries:0,onDownloadProgress};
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
// 旧版服务没有此可选响应头时仍可使用；未知值不作就绪判断。
export function elegantAuditSummary(header){
 const templates=['ElegantBook','ElegantNote','ElegantPaper'];
 const labels={missing:'类文件缺失',different:'类文件与固定原版不同',pinned:'原版类已匹配，字体条件未齐','pinned-ready':'所列原版类与字体条件通过'};
 if(typeof header!=='string'||header.length>200)return 'Elegant 原版资源审计状态未知。';
 const pairs=header.split(','),values=new Map();
 if(pairs.length!==templates.length)return 'Elegant 原版资源审计状态未知。';
 for(const item of pairs){
  const [name,state,...extra]=item.split('=');
  if(extra.length||!templates.includes(name)||!Object.hasOwn(labels,state)||values.has(name))return 'Elegant 原版资源审计状态未知。';
  values.set(name,state);
 }
 return templates.map(name=>name+'：'+labels[values.get(name)]).join('；')+'。仅为资源审计，不代表实际编译通过。';
}
// Fixed publication resource plan: no manuscript-derived filenames or arbitrary requests.
export function publicationResourcePlan(engine){
 if(!['xe','pdf','lua'].includes(engine))throw Error('按需资源预检需要明确编译引擎');
 const common=['article.cls','amsmath.sty','biblatex.sty','makeidx.sty'].map(name=>[26,name,1]);
 if(engine==='pdf')return common;
 return [...common,...['ctexbook.cls','ctexart.cls','fontspec.sty',engine==='xe'?'xeCJK.sty':'luatexja.sty'].map(name=>[26,name,1]),[26,'busytex-fontindex.txt',18],...['FandolSong-Regular','FandolSong-Bold','FandolHei-Regular','FandolHei-Bold','FandolKai-Regular','FandolFang-Regular'].map(name=>[47,name+'.otf',12])];
}
// HEAD only: fixed public resource names, no manuscript contents, no redirects.
export async function probePackageService(origin,fetcher,signal,engine,onAudit){
 const plan=publicationResourcePlan(engine);
 const base=packageEndpoint(true,origin),options={method:'HEAD',cache:'no-store',credentials:'omit',redirect:'error',signal};
 const response=await fetcher(base+'/0/rhmath-health.json',options);
 if(response.status!==200||response.headers.get('X-RHMath-TexLive')!=='2026'||response.headers.get('X-RHMath-Resource-Protocol')!=='1'||response.headers.get('X-RHMath-Engine-Routing')!=='1'||!/^application\/json(?:;|$)/i.test(response.headers.get('Content-Type')||''))throw Error('按需资源服务未就绪或协议不兼容（需要 TeX Live 2026 及三引擎路由）');
 // First confirm the base class, then verify actual reachable fixed Chinese resources.
 async function checkResource(format,name,minSize=1){
  const resource=await fetcher(base+'/'+engine+'/'+format+'/'+name,options),size=resource.headers.get('Content-Length')||'';
  if(resource.status!==200||resource.headers.get('fileid')!==name||!/^application\/octet-stream(?:;|$)/i.test(resource.headers.get('Content-Type')||'')||!/^[1-9][0-9]{0,8}$/.test(size)||Number(size)<minSize||Number(size)>64*1024*1024)throw Error('当前引擎的资源读取预检失败：'+name);
 }
 // Bound parallel requests to avoid exhausting the resource service connection slots.
 await checkResource(...plan[0]);
 for(let i=1;i<plan.length;i+=4)await Promise.all(plan.slice(i,i+4).map(row=>checkResource(...row)));
 if(typeof onAudit==='function')onAudit(elegantAuditSummary(response.headers.get('X-RHMath-Elegant-Audit')));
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
 if(!/^\d+$/.test(String(input).trim())||!Number.isSafeInteger(total)||total<1)return null;
 const n=Number(input);return Number.isSafeInteger(n)&&n>=1&&n<=total?n:null;
}
// Keep the first failure and final passes. Never invent file:line records.
const omitted='[RHMath：中间日志已省略]';
export function boundedLog(value,limit=4*1024*1024){
 const raw=String(value||'');
 if(raw.length<=limit)return {text:raw,truncated:false};
 const marker='\n'+omitted+'\n';
 if(limit<=marker.length)return {text:marker.slice(0,Math.max(0,limit)),truncated:true};
 const half=Math.floor((limit-marker.length)/2),head=raw.slice(0,half),tail=raw.slice(raw.length-half);
 const a=Math.max(head.lastIndexOf('\n'),head.lastIndexOf('\r')),b=tail.search(/[\r\n]/);
 const skip=b>=0&&tail[b]==='\r'&&tail[b+1]==='\n'?2:1;
 return {text:(a<0?'':head.slice(0,a).replace(/\r$/,''))+marker+(b<0?'':tail.slice(b+skip)),truncated:true};
}
export function resultReport(result){
 const log=boundedLog(result?.log),error=boundedLog(result?.error,12000),preview=boundedLog(log.text,150000);
 const prefix=error.text?'[引擎返回错误]\n'+error.text+'\n\n[TeX 日志]\n':'';
 return {log:log.text,download:prefix+log.text,preview:prefix+(preview.text||'引擎未返回日志。'),truncated:log.truncated||error.truncated,previewTruncated:preview.truncated};
}

// Preserve actual diagnostics before long kpathsea traces drown out the first fault.
// This is a display summary, never synthetic TeX output or a replacement for pass logs.
// Distinguish a known native initialization failure from ordinary missing fonts.
// Upstream variants have different punctuation; the short message alone does not
// prove which ICU converter, linked data table, or other build component failed.
export function nativeFontRuntimeFailure(value){
 return /internal error[;,]\s*cannot read font names|cannot read font names\s*\(ucnv_open failed\)|XeTeX\s*\(FontMgr\)\s*(?:fontconfig|FreeType) initialization failed/i.test(String(value??''));
}
export function runtimeCapacityFailure(value){
 return /TeX capacity exceeded|out of memory|fatal:\s*memory exhausted|memory access out of bounds|allocation failed|not\s+enough\s+mem\s*o\s*ry\s+for\s+buffer\s+allocation|cannot\s+allocate\s+memory|cannot\s+enlarge\s+memory,\s*requested\s+\d+\s+bytes,\s*but\s+the\s+limit\s+is\s+\d+\s+bytes/i.test(String(value??''));
}
// 只读取单一真实日志通道中的同一行，不以宿主内存推算 WASM 上限。
export function runtimeCapacityDetails(...channels){
 for(const channel of channels){
  const text=boundedLog(channel).text;
  for(const match of text.matchAll(/cannot[ \t]+enlarge[ \t]+memory,[ \t]*requested[ \t]+(\d{1,16})[ \t]+bytes,[ \t]*but[ \t]+the[ \t]+limit[ \t]+is[ \t]+(\d{1,16})[ \t]+bytes\b/gi)){
   const requestedBytes=Number(match[1]),limitBytes=Number(match[2]);
   if(Number.isSafeInteger(requestedBytes)&&Number.isSafeInteger(limitBytes)&&limitBytes>0&&requestedBytes>limitBytes)
    return {requestedBytes,limitBytes};
  }
 }
 return null;
}
export function runtimeCapacityEvidence(...channels){
 const detail=runtimeCapacityDetails(...channels);
 return detail?' 日志明确记录请求 '+detail.requestedBytes+' 字节、上限 '+detail.limitBytes+' 字节；这是引擎报告的限制，不是设备可用内存。':'';
}
export function failureSummary(result){
 const entries=Array.isArray(result?.logs)?result.logs.slice(0,64):[];
 const sections=[],seen=new Set();
 const important=/^\s*(?:!\s*\S|(?:Package|Class|LaTeX|fontspec)[^\r\n]{0,150}Error:|[^:\r\n]{1,240}:\d+:\s*(?:LaTeX Error:|Package [^\r\n]+ Error:|Undefined control sequence|Emergency stop|Fatal error|Missing [^\r\n]+ inserted)|(?:x?dvipdfmx|biber|bibtex|makeindex|luahbtex|xetex|pdftex):\s*(?:fatal|error)|ERROR\s+-|Missing character:|Emergency stop|Fatal error|No output PDF file written|I couldn't open (?:database|style) file|I can't find file)/i;
 let total=0;
 for(const [i,entry] of [...entries,{cmd:'汇总日志',log:result?.log,stderr:result?.error},{cmd:'引擎回调',log:result?.engineTrace}].entries()){
  if(total>=48)continue;
  const matches=[];
  // Inspect all returned diagnostic channels; never treat a resource lookup trace as an error.
  const channels=[entry?.log,entry?.stdout,entry?.stderr,entry?.missfontlog];
  for(const raw of channels){
   if(typeof raw!=='string'||!raw.trim()||matches.length>=12||total>=48)continue;
   // Match line-by-line without splitting a potentially huge log into an array.
   const text=boundedLog(raw).text;let previous=null;
   for(const row of text.matchAll(/[^\r\n]+/g)){
   const line=row[0].trim();
   // TeX wraps "memory" at its log print width. Preserve the two original
   // adjacent lines, never join separate channels or across omitted lines.
   const adjacent=previous&&/^(?:\r\n|\r|\n)$/.test(text.slice(previous.end,row.index));
   const pair=adjacent?previous.line+'\n'+line:'';
   const candidate=runtimeCapacityFailure(line)||nativeFontRuntimeFailure(line)||important.test(line)?line:
     pair&&!runtimeCapacityFailure(previous.line)&&runtimeCapacityFailure(pair)?pair:'';
   previous={line,end:row.index+row[0].length};
   if(!candidate)continue;
   const clipped=candidate.slice(0,600);
   if(seen.has(clipped))continue;
   seen.add(clipped);matches.push(clipped);total++;
   if(matches.length>=12||total>=48)break;
   }
  }
  if(matches.length){
   const cmd=String(entry.cmd||'未知命令').replace(/[\r\n\t]+/g,' ').slice(0,240);
   sections.push('['+(i<entries.length?'第 '+(i+1)+' 轮：':'')+cmd+']\n'+matches.join('\n'));
  }
 }
 return sections.join('\n\n');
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
 if(nativeFontRuntimeFailure(text)||nativeFontRuntimeFailure(boundedLog(error,12000).text))warnings.unshift({code:'native-font-runtime',message:'引擎报告底层字体初始化失败；不等同于普通字体缺失，不能仅凭日志确定具体库根因。保留原稿和日志，不自动替换字体或引擎。'});
 if(runtimeCapacityFailure(text)||runtimeCapacityFailure(boundedLog(error,12000).text))warnings.unshift({code:'runtime-capacity',message:'引擎报告内存或容量故障；不得作为已核验成果复用。请保留原稿，按章节拆分或选择可用的原生引擎。'+runtimeCapacityEvidence(text,boundedLog(error,12000).text)});
 if(!text.trim())warnings.push({code:'no-log',message:'引擎未返回日志，无法核验。'});
 if(bounded.truncated||text.split(/\r\n|\r|\n/).includes(omitted))warnings.push({code:'truncated',message:'日志截断，无法完整核验。'});
 if(String(error||'').trim())warnings.push({code:'engine-error',message:'引擎同时返回错误信息。'});
 const bib=bibliographyLogReport(log);
 const add=(code,message)=>{if(!warnings.some(w=>w.code===code))warnings.push({code,message})};
 if(bib.counts.missing)add('citations','存在未定义文献引用。');
 if(bib.counts.rerun)add('rerun','文献后端提示需要再次编译。');
 if(bib.counts.duplicate)add('bib-duplicate','文献键重复，需核对定义。');
 if(bib.counts.backendError)add('bib-error','文献后端报告错误。');
 if(bib.counts.backendWarning)add('bib-warning','文献后端报告警告，需人工核验。');
 if(bib.evidenceLimited&&bib.requiresReview)add('bib-incomplete','文献日志证据不完整，需人工核验。');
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
// 从实际错误记录提取资源名称；不根据文件名猜测宏包归属，不自动安装。
// biblatex's default numeric model and user override are optional lookups.
// Match only the exact standalone upstream Info message, never a filename
// globally. Actual warnings/errors for these same names must remain blocking.
// https://github.com/plk/biblatex/issues/719
const optionalBiblatexProbe=/^[ \t]*Package biblatex Info: \.\.\. file '(numeric\.dbx|biblatex-dm\.cfg)' not found\.[ \t]*$/;
export function optionalBiblatexResourceProbes(log){
 const names=new Set();
 for(const line of boundedLog(log).text.split(/\r\n|\r|\n/)){
  const match=optionalBiblatexProbe.exec(line);if(match)names.add(match[1]);
 }
 return [...names];
}
function extractNames(log,patterns,{ignoreOptionalBiblatex=false}={}){
 const bounded=boundedLog(log).text;
 const text=ignoreOptionalBiblatex?bounded.replace(/[^\r\n]+/g,line=>optionalBiblatexProbe.test(line)?' '.repeat(line.length):line):bounded,found=new Set();
 for(const pattern of patterns){
  for(const m of text.matchAll(pattern)){
   const name=m[1].trim();
   if(!name||name.length>240||/[\x00-\x1f\x7f]/.test(name))continue;
   found.add(name);if(found.size>=32)return [...found];
  }
 }
 return [...found];
}
export function missingResources(log){
 return extractNames(log,[
 /\bFile\s+[\x60'‘“"]([^'’”"\r\n]{1,240})['’”"]\s+not found\b/gi,
 /\bI can't find file\s+[\x60'‘“"]([^'’”"\r\n]{1,240})['’”"]/gi,
 /\bI couldn't open (?:database|style) file\s+([^\r\n]{1,240}?)(?=\r|\n|$)/gi,
 /\bCannot find\s+['"]([^'"\r\n]{1,240}\.bib)['"]\s*[.!]?(?=\r|\n|$)/gi
 ],{ignoreOptionalBiblatex:true});
}
export function missingFonts(log){
 return extractNames(log,[
 /\bThe font\s+["“]([^"”\r\n]{1,240})["”]\s*(?:(?:\r\n|\r|\n)\s*(?:\(fontspec\)\s*)?)?cannot be found\b/gi,
 /\bFont\s+[\x60'"]([^'"\r\n]{1,240})['"]\s+(?:not found|not loadable|cannot be found)\b/gi
 ]);
}
function resourceAdvice(name){
 if(/^(?:ctex(?:art|book|rep|beamer)?\.(?:cls|sty)|xeCJK\.sty|Fandol[^/]*\.otf)$/i.test(name))return '固定上游 WASM 预置资源不保证中文语言集合完整；请使用经实编验证的同源资源服务或原生 TeX Live 2026。仅切换 Extra 不保证修复。';
 if(/\.(?:sty|cls|def|clo|ldf|bbx|cbx|lbx|dbx|cfg|bst)$/i.test(name))return '请核对工程自带的类或宏包文件、宏包集，或已配置的同源按需资源服务。';
 if(/\.(?:otf|ttf|ttc|pfb|tfm|vf|map)$/i.test(name))return '请核对实际字体文件及字体配置；浏览器不自动使用操作系统字体。';
 if(/\.(?:bib|bbl)$/i.test(name))return '请核对文献数据库路径及所选 BibTeX/Biber 后端。';
 if(/\.(?:png|jpe?g|pdf|eps|svg)$/i.test(name))return '请核对图片附件及相对于编译根目录的路径。';
 return '请核对工程附件和编译根目录，必要时检查宏包集。';
}
const texPass=entry=>/^(?:pdf|xe|lua(?:hb)?)latex(?:\s|$)/i.test(entry?.cmd||'');
const transientTexWarnings=new Set(['references','citations','rerun']);
// Bound each real diagnostic channel separately. Do not read texmflog, which lists lookups rather than errors.
export function passDiagnosticChannels(entry){
 return [entry?.log,entry?.stdout,entry?.stderr,entry?.missfontlog].filter(v=>typeof v==='string'&&v.trim());
}
// BusyTeX 1.4.1 returns a transcript that joins every pass, including prior stdout/stderr.
// Match that format exactly before treating earlier TeX rerun notices as superseded.
function completePassTranscript(result,entries,finalTex){
 const {log}=result||{};
 if(result?.success!==true||typeof finalTex?.log!=='string'||!finalTex.log.trim()||result.logs.length!==entries.length||
    typeof log!=='string'||log.length>4*1024*1024||log.includes(omitted))return false;
 const sections=[];
 let length=0;
 for(const entry of entries){
  if(entry?.exit_code!==0||!['cmd','texmflog','missfontlog','log','stdout','stderr']
   .every(key=>typeof entry[key]==='string'&&entry[key].length<=log.length-length))return false;
  const section=[`$ ${entry.cmd}`,'EXITCODE: 0','','TEXMFLOG:',entry.texmflog,'==','MISSFONTLOG:',entry.missfontlog,'==',
   'LOG:',entry.log,'==','STDOUT:',entry.stdout,'==','STDERR:',entry.stderr,'======'].join('\n');
  length+=section.length+(sections.length?2:0);
  if(length>log.length)return false;
  sections.push(section);
 }
 return length===log.length&&sections.join('\n\n')===log;
}
// Forward only exact, bounded pass evidence; the receiver rechecks equality
// with the unmodified aggregate log before settling transient notices.
export function verifiedPassEvidence(result){
 const logs=result?.logs;
 if(!Array.isArray(logs)||!logs.length||logs.length>64)return null;
 const finalTex=logs.filter(texPass).at(-1);
 if(!completePassTranscript(result,logs,finalTex))return null;
 return logs.map(({cmd,exit_code,texmflog,missfontlog,log,stdout,stderr})=>({cmd,exit_code,texmflog,missfontlog,log,stdout,stderr}));
}
export function resultQualityWarnings(result){
 const entries=Array.isArray(result?.logs)?result.logs.slice(0,64):[];
 const finalTex=entries.filter(texPass).at(-1);
 const complete=completePassTranscript(result,entries,finalTex);
 const summaryWarnings=resultWarnings(result?.log,result?.error);
 const warnings=[...summaryWarnings.filter(w=>!complete||!transientTexWarnings.has(w.code)),...passReport(result?.logs).warnings];
 const seen=new Set(warnings.map(w=>w.code));
 // The callback is a distinct channel: only preserve explicit runtime faults,
 // not incidental resource messages or transient reference warnings.
 for(const warning of resultWarnings(result?.engineTrace))if(['native-font-runtime','runtime-capacity'].includes(warning.code)&&!seen.has(warning.code)){seen.add(warning.code);warnings.unshift(warning)}
 // Even an incomplete pass transcript may contain an explicit runtime fault.
 // Never dismiss that fault because a later pass reports success.
 if(!seen.has('native-font-runtime'))for(const entry of entries){
  const evidence=passDiagnosticChannels(entry);
  if(evidence.some(v=>nativeFontRuntimeFailure(boundedLog(v).text))){
   seen.add('native-font-runtime');warnings.unshift({code:'native-font-runtime',message:'编译轮次记录报告底层字体初始化失败；不得作为已核验成果复用。'});break;
  }
 }
 // A verified transcript lets the final TeX pass settle earlier TeX rerun notices.
 if(typeof finalTex?.log==='string'&&finalTex.log.trim()){
  // Final-pass unresolved notices are actionable even if the aggregate transcript is incomplete.
  for(const channel of passDiagnosticChannels(finalTex))for(const warning of resultWarnings(channel)){
   if(!seen.has(warning.code)){seen.add(warning.code);warnings.push(warning)}
  }
 }
 // TeX may emit a PDF and exit 0 despite missing glyphs or other hard errors.
 // Inspect every returned pass for hard faults; early reference/rerun notices are not
 // hard faults on their own. An empty intermediate log is not evidence of failure.
 const hardCodes=new Set(['native-font-runtime','runtime-capacity','tex-error','font','missing-glyph','truncated','bib-duplicate','bib-error','bib-warning','bib-incomplete']);
 for(const entry of entries){
  for(const entryLog of passDiagnosticChannels(entry))for(const warning of resultWarnings(entryLog)){
   const backend=/^(?:biber|bibtex8?|bibtexu)(?:\s|$)/i.test(entry.cmd||'');
   if((hardCodes.has(warning.code)||backend&&warning.code==='citations'||
       complete&&!texPass(entry)&&transientTexWarnings.has(warning.code))&&!seen.has(warning.code)){seen.add(warning.code);warnings.push(warning)}
  }
 }
 const sources=[result?.log,result?.error,...entries.flatMap(passDiagnosticChannels)];
 const names=new Set(),fonts=new Set();
 for(const source of sources){
  if(names.size<32)for(const name of missingResources(source)){names.add(name);if(names.size>=32)break}
  if(fonts.size<32)for(const name of missingFonts(source)){fonts.add(name);if(fonts.size>=32)break}
  if(names.size>=32&&fonts.size>=32)break;
 }
 for(const name of names)warnings.push({code:'missing-resource',message:'TeX 报告缺少文件：'+name+'。'+resourceAdvice(name)});
 for(const name of fonts)warnings.push({code:'missing-font',message:'TeX 报告找不到字体：'+name+'。请使用当前引擎可访问的字体或合法的工程字体文件；不自动替换字体。'});
 return warnings;
}
export function reusableResult(result){
 return !resultQualityWarnings(result).some(w=>w.code!=='layout');
}

// Shared log primitives. Preserve complete lines and never infer a source path from l.N.
export function boundedLogParts(value,limit){
 const raw=String(value??'');
 if(raw.length<=limit)return {head:raw,tail:'',truncated:false};
 const half=Math.floor(limit/2),head=raw.slice(0,half),tail=raw.slice(-half);
 const a=Math.max(head.lastIndexOf('\n'),head.lastIndexOf('\r')),b=tail.search(/[\r\n]/);
 return {head:a<0?'':head.slice(0,a),tail:b<0?'':tail.slice(b+1),truncated:true};
}
export function explicitLogLocation(row){
 const m=String(row).match(/^\s*(?:"([^"\r\n]+)"|([^:\r\n]+)):(\d+):\s*(.+)$/);
 if(!m)return null;
 return {name:(m[1]??m[2]).replace(/^\.\//,'').normalize('NFC'),line:Number(m[3]),message:m[4].trim()};
}

// Evidence from the supplied log only, not an assertion that a backend ran.
// Do not infer a source path from a TeX line number or Biber section number.
export function bibliographyLogReport(log){
 const raw=String(log||''),limit=4*1024*1024;
 const bounded=boundedLog(raw,limit),text=bounded.text;
 const incomplete=bounded.truncated||raw.includes('[RHMath：中间日志已省略]');
 const counts={missing:0,duplicate:0,backendError:0,backendWarning:0,rerun:0},rows=[],keys=new Set(),seen=new Set(),tools=new Set();
 let omitted=0,keyOverflow=false,longLine=false;
 function add(kind,tool,message,key=null){
  if(key&&!/^[^\s{}(),%#"\\\x00-\x1f\x7f]{1,240}$/.test(key))key=null;
  const signature=kind+'\0'+tool+'\0'+message;
  if(seen.has(signature))return;
  if(seen.size>=2000){omitted++;return}
  seen.add(signature);counts[kind]++;
  if(key){if(keys.size<200||keys.has(key))keys.add(key);else keyOverflow=true}
  if(rows.length<100)rows.push({kind,tool,key,message:message.slice(0,350)});
 }
 for(const line of text.split(/\r\n|\r|\n/)){
  const row=line.trim();
  if(row.length>12000){longLine=true;continue}
  if(!row)continue;
  if(/^(?:This is Biber\b|(?:\[\d+\]\s+\S+:\d+>\s*)?INFO - This is Biber\b)/i.test(row))tools.add('Biber');
  if(/^This is BibTeX\b/i.test(row))tools.add('BibTeX');
  let m=row.match(/^LaTeX Warning: Citation ['\x60]([^'\x60]+)['\x60].*\bundefined\b/i);
  if(m){add('missing','LaTeX',row,m[1]);continue}
  m=row.match(/^(?:\[\d+\]\s+\S+:\d+>\s*)?WARN - I didn't find a database entry for ['"]([^'"]+)['"]/i);
  if(m){tools.add('Biber');add('missing','Biber',row,m[1]);continue}
  m=row.match(/^Warning--I didn't find a database entry for ["']([^"']+)["']/i);
  if(m){tools.add('BibTeX');add('missing','BibTeX',row,m[1]);continue}
  m=row.match(/^(?:\[\d+\]\s+\S+:\d+>\s*)?WARN - Duplicate entry key: ['"]([^'"]+)['"]/i);
  if(m){tools.add('Biber');add('duplicate','Biber',row,m[1]);continue}
  if(/^Repeated entry---line\b/i.test(row)){tools.add('BibTeX');add('duplicate','BibTeX',row);continue}
  if(/^(?:\[\d+\]\s+\S+:\d+>\s*)?ERROR - /i.test(row)){tools.add('Biber');add('backendError','Biber',row);continue}
  if(/^(?:I couldn't open (?:database|style|auxiliary) file|I found no (?:\\citation|\\bibdata|\\bibstyle) command|I was expecting a .+---line|Illegal end of database file|There (?:was|were) \d+ error message)/i.test(row)){tools.add('BibTeX');add('backendError','BibTeX',row);continue}
  if(/^(?:Biber|BibTeX) (?:failed|did not produce)/i.test(row)){add('backendError','文献工具',row);continue}
  if(/^(?:\[\d+\]\s+\S+:\d+>\s*)?WARN - /i.test(row)){tools.add('Biber');add('backendWarning','Biber',row);continue}
  if(/^Warning--/i.test(row)){tools.add('BibTeX');add('backendWarning','BibTeX',row);continue}
  if(/^Package biblatex Warning: The following entry could not be found/i.test(row)){add('missing','biblatex',row);continue}
  if(/^(?:Package biblatex Warning:\s*)?Please (?:\(re\)run|rerun|run) (?:Biber|BibTeX)\b|^No file [^\r\n]+\.bbl\./i.test(row)){add('rerun','LaTeX',row);continue}
 }
 const evidenceLimited=incomplete||longLine||omitted>0||keyOverflow||seen.size>rows.length;
 return {counts,rows,keys:[...keys],tools:[...tools],evidenceLimited,requiresReview:Object.values(counts).some(Boolean)||incomplete||longLine||omitted>0};
}
