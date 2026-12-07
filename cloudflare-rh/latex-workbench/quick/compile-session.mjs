import {createDeferredAction} from './persistence.mjs';
import {reusableResult,passReport,resultQualityWarnings,resultWarnings,missingResources,passDiagnosticChannels} from './busytex-contract.mjs';
import {chapterCandidates,classicBibSnapshot,biberSnapshot,indexSnapshot,hasLiteralToc} from './policy.mjs';
// Conservative one-result cache, invalidated by any project generation change.
// No byte comparison, no persistent PDF storage, no reuse after reverting edits.
export const MAX_RESULT=30*1024*1024;
export function rememberResult(result,generation,valid){
 if(!valid(result)||!reusableResult(result))return null;
 const log=String(result.log||''),raw=result.synctex,passSummary=passReport(result.logs).text;
 if(!(result.pdf instanceof Uint8Array))return null;
 if(raw!=null&&!(raw instanceof Uint8Array)&&!(raw instanceof ArrayBuffer))return null;
 if(result.pdf.byteLength+(raw?.byteLength||0)+ (log.length+passSummary.length)*2>MAX_RESULT)return null;
 const sync=raw?.byteLength?(raw instanceof Uint8Array?new Uint8Array(raw):new Uint8Array(raw.slice(0))):null;
 return {generation,pdf:new Uint8Array(result.pdf),synctex:sync,log,passSummary,success:true,exitCode:0};
}
export function cachedResult(cache,generation){
 if(!cache||cache.generation!==generation)return null;
 return {...cache,pdf:cache.pdf.slice(),synctex:cache.synctex?.slice()||null};
}
// 历史全文 PDF 与当前结果缓存分离，只保留一个对象 URL，不保存旧 SyncTeX。
export function lastFullPdf(revoke){
 let record=null;
 function clear(){if(record){revoke(record.url);record=null}}
 function remember(url,name,chapter="",qualified=true){
  // The caller still owns unqualified or partial PDF URLs for current preview.
  if(chapter||qualified!==true)return false;
  if(typeof url!=="string"||!url||typeof name!=="string"||!name)throw Error("无效全文 PDF 记录");
  if(record?.url!==url)clear();
  record={url,name};return true;
 }
 function previous(){return record?{...record}:null}
 return {remember,clear,previous};
}
export function idleScheduler({eligible,generation,run,setTimer=setTimeout,clearTimer=clearTimeout,delay=5000}){return createDeferredAction({eligible,generation,run,setTimer,clearTimer,delay})}
export function needsFollowup(job,generation,enabled){return !!enabled&&!!job&&!job.cancelled&&job.snapshot.generation!==generation}

// BusyTeX 1.4.1 has a 120 s initialization inactivity timeout and 180 s compile timeout.
// The outer deadline must not consume the actual compile budget during a slow first download.
export const COMPILE_MS=typeof __RHMATH_COMPILE_MS__==='number'&&__RHMATH_COMPILE_MS__===600000?600000:180000;
export const PHASE_LIMITS=Object.freeze({probe:8000,initialize:300000,compile:COMPILE_MS+5000});
const PHASE_MESSAGES={probe:'按需资源服务预检超时（8秒）',initialize:'引擎或宏包资源初始化超时（5分钟）',compile:'引擎编译等待超时（BusyTeX 内部上限'+COMPILE_MS/60000+'分钟）'};
export function phaseDeadline(onTimeout,setTimer=setTimeout,clearTimer=clearTimeout){
 let handle=null,epoch=0;
 function stop(){epoch++;if(handle!==null)clearTimer(handle);handle=null}
 function start(phase){
  if(!Object.hasOwn(PHASE_LIMITS,phase))throw Error('未知编译阶段');
  stop();const token=epoch;
  handle=setTimer(()=>{if(token!==epoch)return;handle=null;epoch++;onTimeout(PHASE_MESSAGES[phase],phase)},PHASE_LIMITS[phase]);
 }
 return {start,stop};
}
export function compileFailure(error,phase){
 const text=String(error?.message||error);
 if(/Timeout waiting for BusyTeX worker to initialize/i.test(text))return 'BusyTeX 引擎初始化连续约2分钟无有效下载进度；请检查网络和资源文件。';
 if(/Compilation timeout/i.test(text))return 'BusyTeX 1.4.1 编译超过内部'+COMPILE_MS/60000+'分钟限制；请尝试分章编译或在本机完整 TeX Live 中运行。';
 if(phase==='probe')return '按需资源服务不可用；本次未启动编译，未自动切换本地模式：'+text;
 return text;
}

// Explicit in-memory AUX baseline; no generated files persisted or exported.
export const AUX_INPUT_LIMIT=16*1024*1024,AUX_LIMIT=2*1024*1024;
const auxSettings=s=>JSON.stringify([s.scope??'project',s.engine,s.collection,s.biber,s.bibtex,s.index,!!s.remotePackages]);
export function auxSeed(snapshot){
 const {plan,settings,source,additionalFiles}=snapshot;
 if(settings.chapter||settings.remotePackages||!/^[-A-Za-z0-9_]+\.tex$/.test(plan.engineMain))return null;
 const chapters=chapterCandidates(source,plan);
 if(chapters.length<2||chapters.length>128||plan.enginePaths.some(x=>/\.(aux|toc|bbl|bcf|ind|out|lof|lot|idx)$/i.test(x)))return null;
 if(source.length*2+additionalFiles.reduce((n,x)=>n+x.content.byteLength,0)>AUX_INPUT_LIMIT)return null;
 const stem=plan.engineMain.replace(/\.tex$/,'');
 if(settings.bibtex||settings.biber||settings.index){
  let children;
  try{children=additionalFiles.filter(x=>/\.(tex|sty|cls|ltx)$/i.test(x.path)).map(x=>new TextDecoder('utf-8',{fatal:true}).decode(x.content))}catch{return null}
  if(settings.bibtex&&!classicBibSnapshot(source,children)||settings.biber&&!biberSnapshot(source,children)||settings.index&&!indexSnapshot(source,children))return null;
 }
 const expected=[stem+'.aux',...chapters.map(x=>x+'.aux')];
 if(hasLiteralToc(source))expected.push(stem+'.toc');
 if(settings.bibtex||settings.biber)expected.push(stem+'.bbl');
 if(settings.index)expected.push(stem+'.ind');
 return {main:snapshot.main,source,settings:auxSettings(settings),chapters,expected,classicBib:!!settings.bibtex,biber:!!settings.biber,index:!!settings.index,files:new Map(additionalFiles.map(x=>[x.path,x.content.slice()]))};
}
export function auxResultOK(result,seed=null){
 if(!result?.success||result.exitCode!==0||!Array.isArray(result.logs)||!result.logs.length||result.logs.length>64)return false;
 if(resultQualityWarnings(result).some(w=>!['layout','references','citations','rerun'].includes(w.code)))return false;
 if(seed?.classicBib&&!result.logs.some(x=>/^(?:bibtex8?|bibtexu)(?:\s|$)/i.test(x?.cmd||'')&&x.exit_code===0))return false;
 if(seed?.biber&&!result.logs.some(x=>/^biber(?:\s|$)/i.test(x?.cmd||'')&&x.exit_code===0))return false;
 if(seed?.index&&!result.logs.some(x=>/^makeindex(?:\s|$)/i.test(x?.cmd||'')&&x.exit_code===0))return false;
 const tex=result.logs.filter(x=>/^(?:pdf|xe|lua(?:hb)?)latex(?:\s|$)/.test(x?.cmd||'')).at(-1);
 return !!tex&&tex.exit_code===0&&typeof tex.log==='string'&&!!tex.log.trim()&&passDiagnosticChannels(tex).every(channel=>!resultWarnings(channel).some(w=>w.code!=='layout')&&!missingResources(channel).length);
}
export function retainAux(seed,rows){
 if(!seed||!Array.isArray(rows)||rows.length>2048)return null;
 const expected=new Set(seed.expected),found=new Map();let size=0;
 for(const row of rows){
  if(!expected.has(row?.path))continue;
  if(found.has(row.path)||!(row.content instanceof Uint8Array)||!row.content.length||row.content.length>512*1024)return null;
  size+=row.content.byteLength;if(size>AUX_LIMIT)return null;
  const prefix=String.fromCharCode(...row.content.subarray(0,128));
  if(row.path.endsWith('.aux')&&!/^\s*\\relax(?:\s|$)/.test(prefix))return null;
  if(row.path.endsWith('.bbl')){
   if(seed.biber?!/^% \$ biblatex auxiliary file \$\r?\n% \$ biblatex bbl format version [0-9.]+ \$/.test(prefix):!/^\s*\\begin\{thebibliography\}/.test(prefix))return null;
  }
  if(row.path.endsWith('.ind')&&!/^\s*\\begin\{theindex\}/.test(prefix))return null;
  if(row.path.endsWith('.toc')&&!/^\s*\\/.test(prefix))return null;
  if(row.content.includes(0))return null;
  found.set(row.path,row.content.slice());
 }
 if(found.size!==expected.size)return null;
 return {...seed,aux:found};
}
function sameBytes(a,b){return !!a&&a.length===b.length&&a.every((x,i)=>x===b[i])}
export function trialAux(record,snapshot){
 const chapter=snapshot.settings.chapter;
 if(!record||!chapter||!record.chapters.includes(chapter)||record.main!==snapshot.main||record.source!==snapshot.source||record.settings!==auxSettings(snapshot.settings))return [];
 const files=snapshot.additionalFiles;
 if(files.length!==record.files.size||files.some(x=>!record.files.has(x.path)||x.path!==chapter+'.tex'&&!sameBytes(record.files.get(x.path),x.content)))return [];
 if(record.biber||record.classicBib||record.index){
  let children;
  try{children=files.filter(x=>/\.(tex|sty|cls|ltx)$/i.test(x.path)).map(x=>new TextDecoder('utf-8',{fatal:true}).decode(x.content))}catch{return []}
  if(record.biber&&!biberSnapshot(snapshot.source,children)||record.classicBib&&!classicBibSnapshot(snapshot.source,children)||record.index&&!indexSnapshot(snapshot.source,children))return [];
 }
 return [...record.aux].map(([path,content])=>({path,content:content.slice()}));
}

// Do not mutate project settings. Only suppress a tool when its real output is injected.
export function applyTrialAux(options,restored){
 const next={...options,additionalFiles:[...options.additionalFiles,...restored]};
 if(restored.some(x=>x.path.endsWith('.bbl'))){next.bibtex=false;next.biber=false}
 if(restored.some(x=>x.path.endsWith('.ind')))next.makeindex=false;
 return next;
}

// Compare the current validated snapshot with the last successful full AUX baseline.
// No inferred transitive dependency graph: any changed non-chapter file requires a full build.
export function recommendChangedChapter(record,snapshot){
 const result=(kind,changed=[],chapter='')=>({kind,changed,chapter});
 if(!record)return result('no-baseline');
 if(record.main!==snapshot.main||record.settings!==auxSettings(snapshot.settings))return result('configuration');
 if(record.source!==snapshot.source)return result('main',[snapshot.main]);
 const current=new Map(snapshot.additionalFiles.map(x=>[x.path,x.content]));
 const paths=new Set([...record.files.keys(),...current.keys()]);
 const changed=[...paths].filter(path=>!current.has(path)||!record.files.has(path)||!sameBytes(record.files.get(path),current.get(path))).sort();
 if(current.size!==record.files.size||changed.some(path=>!current.has(path)||!record.files.has(path)))return result('structure',changed);
 if(!changed.length)return result('unchanged');
 const allowed=new Set(record.chapters.map(x=>x+'.tex'));
 if(changed.some(path=>!allowed.has(path)))return result('shared',changed);
 if(changed.length!==1)return result('multiple',changed);
 const chapter=changed[0].slice(0,-4);
 if(!chapterCandidates(snapshot.source,snapshot.plan).includes(chapter)||!trialAux(record,{...snapshot,settings:{...snapshot.settings,chapter}}).length)return result('incompatible',changed);
 return result('chapter',changed,chapter);
}

// One idle Worker at most. Experimental local-only reuse; never a cross-project pool.
export const WARM_IDLE_MS=45000,WARM_MAX_RUNS=3;
export function warmKey(snapshot,enabled,retain=false){
 const {settings:s,plan}=snapshot;
 if(!enabled||retain||s.remotePackages||s.chapter||s.biber||s.bibtex||s.index||!['pdf','xe'].includes(s.engine))return null;
 return JSON.stringify([snapshot.main,plan.engineMain,s.scope??'project',s.engine,s.collection]);
}
export function warmPool({dispose,onIdle=()=>{},now=()=>Date.now(),setTimer=setTimeout,clearTimer=clearTimeout}){
 let slot=null,timer=null;
 function detach(){
  const old=slot;slot=null;if(timer!==null)clearTimer(timer);timer=null;return old;
 }
 function clear(reason='released'){
  const old=detach();if(old){dispose(old.runner);onIdle(reason)}
 }
 function take(key){
  if(!slot)return null;
  if(!key||slot.key!==key||slot.expires<=now()){clear('released');return null}
  const old=detach();return {runner:old.runner,key:old.key,runs:old.runs+1,warm:true};
 }
 function keep(lease){
  clear();
  if(!lease?.key||lease.runs>=WARM_MAX_RUNS)return false;
  const item={...lease,expires:now()+WARM_IDLE_MS};slot=item;
  timer=setTimer(()=>{if(slot===item)clear('expired')},WARM_IDLE_MS);
  onIdle('retained');return true;
 }
 return {take,keep,clear};
}
