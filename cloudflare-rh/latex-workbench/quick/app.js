import {BusyTexRunner,XeLatex,PdfLatex,LuaLatex} from "texlyre-busytex";
import {pathOf,validate,pdfOK,LIMIT,diagnostics,lineRange,checkNewPath,editChanged,chooseMain,scanProjectProfile,importedSettings,compileSnapshot,currentCompile,chapterCandidates,completionIndex,MATH_SNIPPETS} from "./policy.mjs";
import {packZip,unpackZip} from "./zip.mjs";
import {incomingPaths,wrapperRoot,unwrapRows,chooseImportedMain,compilePathPlan,restoreCompilePaths} from "./project-import.mjs";
import {addProfile,readProfile,publicationTemplate} from "./project-profile.mjs";
import {loadProject,saveProject,clearProject,revisionOf,autoPreference,hasUnsavedChanges} from "./persistence.mjs";
import "./style.css";
import {loadPublicationCoverage,coverageText} from "./publication-coverage.mjs";
import {searchProject,isProjectTextPath,planProjectReplacement} from "./project-search.mjs";
import {bindSyncView} from "./sync-view.js";
import {runnerOptions,compileOptions,progressText,syncArtifact,resultQualityWarnings,passReport,resultReport,failureSummary,reusableResult,permitsLocalCache,probePackageService,runtimeCapacityFailure,runtimeCapacityEvidence} from "./busytex-contract.mjs";
import {rememberResult,cachedResult,lastFullPdf,idleScheduler,needsFollowup,phaseDeadline,compileFailure,COMPILE_MS,auxSeed,auxResultOK,retainAux,trialAux,applyTrialAux,recommendChangedChapter,warmKey,warmPool} from "./compile-session.mjs";
const $=id=>document.getElementById(id),enc=new TextEncoder(),dec=new TextDecoder();
$("compileBudget").textContent=String(COMPILE_MS/60000);
const chineseOverlay=import.meta.env.VITE_RHMATH_CHINESE_OVERLAY==="1";
$("chineseOverlayInfo").hidden=!chineseOverlay;
let coverageRecord=null;
function renderCoverage(){if(coverageRecord)$("coverageInfo").textContent=coverageText(coverageRecord,$("collection").value)}
$("coverageCheck").onclick=async()=>{
 $("coverageCheck").disabled=true;$("coverageInfo").textContent="正在读取本机预置资源审计…";
 try{coverageRecord=await loadPublicationCoverage(fetch,AbortSignal.timeout(8000));renderCoverage()}
 catch{coverageRecord=null;$("coverageInfo").textContent="预置资源审计不可用；不据此推断编译能力。可继续手动编译。"}
 finally{$("coverageCheck").disabled=false}
};
$("collection").addEventListener("change",renderCoverage);
const sample="\\documentclass{article}\n\\usepackage{amsmath}\n\\begin{document}\n\\[\\sum_{k=1}^n k=\\frac{n(n+1)}2.\\]\n\\end{document}\n";
let files=new Map(),selected="",editing="",baseline="",job=null,urls=[],loading=false,persistTimer=null,persistQueue=Promise.resolve(),persistRevision=0,storedRevision=null,localPersistenceEnabled=true,storageBlocked=false,editGeneration=0,savedGeneration=0;
let resultCache=null,auxBaseline=null,composing=false,projectTemplate='paper';
const fullPdfHistory=lastFullPdf(url=>URL.revokeObjectURL(url));
const warm=warmPool({dispose:terminate,onIdle:reason=>{$("warmInfo").textContent=reason==="retained"?"已保留一个空闲引擎；45 秒内最多再实编两次。":reason==="expired"?"空闲超时，已释放引擎。":"已释放空闲引擎。"}});
$("warmEngine").onchange=()=>{warm.clear();$("warmInfo").textContent=$("warmEngine").checked?"热启动实验已开启；下次符合条件的实编后尝试保留。":"热启动关闭。"};
const auto=idleScheduler({eligible:()=>!!$("autoCompile").checked&&!$("chapterTrial").value&&!job&&!loading&&!document.hidden&&!composing,generation:()=>editGeneration,run:()=>void compile(false)});
function queueCompile(){if(auto.schedule())$("compileInfo").textContent="停止输入 5 秒后自动编译。";else if(job&&$("autoCompile").checked)$("compileInfo").textContent="当前任务结束后合并最新修改。"}
$("autoCompile").onchange=()=>{auto.cancel();if($("chapterTrial").value){$("autoCompile").checked=false;$("compileInfo").textContent="分章试编仅支持手动编译。";return}$("compileInfo").textContent=$("autoCompile").checked?"自动编译开启，仅源码输入触发。":"自动编译关闭。"};
for(const id of ["source","professionalHost"]){
 $(id).addEventListener("compositionstart",()=>{composing=true;auto.cancel()});
 $(id).addEventListener("compositionend",()=>{composing=false;queueCompile()});
}
const AUTO_KEY="rhmath.quick.autosave.enabled";
function preference(){try{return autoPreference(localStorage.getItem(AUTO_KEY))}catch{return true}}
function rememberPreference(on){try{localStorage.setItem(AUTO_KEY,on?"1":"0")}catch{}}
function showSave(message){$("saveInfo").textContent=message}
function setAuto(on){localPersistenceEnabled=on;$("autoSave").checked=on;}
function pauseStorage(error){storageBlocked=true;setAuto(false);clearTimeout(persistTimer);showSave("自动保存已暂停："+error.message+"；请导出 ZIP，再刷新核对。");}
function status(s){$("status").textContent=s}
let professional=null,professionalEpoch=0,projectSearchHits=[],navigationEpoch=0;
function clearProjectSearch(message=""){projectSearchHits=[];$("projectSearchResults").replaceChildren();$("projectSearchInfo").textContent=message}
async function navigateSource(path,line,column=1,match=null){
 if(job||loading)return false;
 save();const generation=editGeneration,pending=path===editing?null:editFile(path),epoch=++navigationEpoch;
 if(pending)await pending;
 if(epoch!==navigationEpoch||generation!==editGeneration||path!==editing||job||loading)return false;
 const source=$("source").value,range=lineRange(source,line);
 if(!range)throw Error("定位行号已失效，请重新检查");
 const from=range[0]+column-1,to=match===null?range[1]:from+match.length;
 if(from>range[1]||to>range[1]||(match!==null&&source.slice(from,to)!==match))throw Error("搜索结果已失效，请重新搜索");
 focusSource(from,to);return true;
}
async function openProjectSearchHit(index){if(job||loading)return;const hit=projectSearchHits[index];if(!hit)return;try{if(await navigateSource(hit.path,hit.line,hit.column,hit.match))status("已定位 "+hit.path+":"+hit.line+":"+hit.column)}catch(error){status(error.message)}}
function runProjectSearch(){if(job||loading)return;try{save();const found=searchProject(files,editing,$("source").value,$("projectSearchQuery").value);projectSearchHits=found.results;const list=$("projectSearchResults");list.replaceChildren();for(let i=0;i<projectSearchHits.length;i++){const hit=projectSearchHits[i],item=document.createElement("li"),button=document.createElement("button");button.type="button";button.disabled=!!job||loading;button.textContent=hit.path+":"+hit.line+":"+hit.column+" — "+hit.excerpt;button.addEventListener("click",()=>void openProjectSearchHit(i));item.append(button);list.append(item)}const suffix=found.truncated?"；已达到 500 条显示上限":"";const skipped=found.skippedFiles?"；"+found.skippedFiles+" 个文件因大小或编码限制跳过":"";$("projectSearchInfo").textContent="找到 "+found.results.length+" 处；扫描 "+found.scannedFiles+" 个文本文件"+suffix+skipped+"。"}catch(error){clearProjectSearch(error.message)}}
$("projectSearchButton").onclick=runProjectSearch;
$("projectReplaceButton").onclick=()=>{
 if(job||loading)return;
 try{
  save();
  const query=$("projectSearchQuery").value, replacement=$("projectReplacement").value;
  const plan=planProjectReplacement(files,query,replacement);
  if(!plan.count){status("没有需要替换的匹配项");return}
  const next=new Map(files);
  for(const [path,bytes] of plan.changes)next.set(path,bytes);
  validate([...next].map(([path,content])=>({path,content})),selected);
  const names=[...plan.changes.keys()],summary=names.slice(0,12).join("、")+(names.length>12?" 等 "+names.length+" 个文件":"");
  if(!confirm("将 "+names.length+" 个文件中的 "+plan.count+" 处字面匹配替换为 "+(replacement?JSON.stringify(replacement):"空文本（删除）")+"。\n文件："+summary+"\n此操作不能通过单文件撤销恢复；请先导出工程 ZIP。确认继续？"))return;
  // 原工程仅在校验与确认均成功后一次性更新。
  files=next;
  resetChapterTrial();
  if(plan.changes.has(editing))void editFile(editing);
  clearProjectSearch("已替换 "+plan.count+" 处、"+names.length+" 个文件；请重新搜索。");
  invalidate();schedulePersist();
  status("全工程替换完成："+plan.count+" 处、"+names.length+" 个文件；请重新编译核验。");
 }catch(error){status(error.message)}
};

$("projectSearchQuery").addEventListener("keydown",event=>{if(event.key==="Enter"){event.preventDefault();runProjectSearch()}});
document.addEventListener("keydown",event=>{if((event.ctrlKey||event.metaKey)&&event.shiftKey&&!event.altKey&&event.key.toLowerCase()==="f"){event.preventDefault();$("projectSearchQuery").focus();$("projectSearchQuery").select()}});
$("mathSnippet").replaceChildren(new Option("选择数学代码片段",""),...MATH_SNIPPETS.map(x=>new Option(x.label,x.id)));
$("insertSnippet").onclick=()=>{if(loading||!professional)return;const id=$("mathSnippet").value;if(!id)return;$("snippetInfo").textContent=professional.insertSnippet(id)?"已插入代码片段；Tab/Shift+Tab 切换参数，Esc 退出。":"请在可编辑 TeX 文件中放置单个光标（不要选中文字），再插入。"};
function editorNotice(text){$("editorInfo").textContent=text}
function closeProfessional(){$("snippetTools").hidden=true;$("professionalDiagnostics").hidden=true;professionalEpoch++;professional?.destroy();professional=null;$("professionalHost").hidden=true;$("source").hidden=false}
async function refreshProfessional(){
 closeProfessional();
 if(!$("professionalToggle").checked||!editing){editorNotice("普通编辑器已启用。");return}
 const epoch=professionalEpoch;editorNotice("正在加载专业编辑器…");
 try{
  const {createProfessionalEditor}=await import("./professional-editor.js");
  if(epoch!==professionalEpoch||!$("professionalToggle").checked)return;
  const restoreFocus=document.activeElement===$("source");
  let indexedText=null,indexedGeneration=-1,indexed=null;
  const getCompletionIndex=text=>{
   if(indexed&&indexedText===text&&indexedGeneration===editGeneration)return indexed;
   const plan=compilePathPlan([...files.keys()],selected,$("compileScope").value),rows=[];let remaining=4*1024*1024;
   for(const [path,original] of plan.pairs){if(original===editing)continue;const bytes=files.get(original);let content;
    if(/\.(tex|ltx|sty|cls|tikz|bib)$/i.test(path)&&bytes.byteLength<=1024*1024&&bytes.byteLength<=remaining){try{content=new TextDecoder("utf-8",{fatal:true}).decode(bytes);remaining-=bytes.byteLength}catch{}}
    rows.push({path,text:content});
   }
   const active=plan.pairs.find(([,original])=>original===editing)?.[0]||editing;
   indexed=completionIndex(rows,active,text);indexedText=text;indexedGeneration=editGeneration;return indexed;
  };
  professional=createProfessionalEditor({getCompletionIndex,parent:$("professionalHost"),source:$("source"),path:editing,onCompile:()=>{if(!$("compile").disabled)$("compile").click()},onSave:()=>{if(!$("saveLocal").disabled)$("saveLocal").click()}});
  $("professionalHost").hidden=false;$("source").hidden=true;$("professionalDiagnostics").hidden=!/\.(tex|ltx)$/i.test(editing);$("snippetTools").hidden=!/\.(tex|ltx|cls|sty|tikz)$/i.test(editing);$("snippetInfo").textContent="插入后用 Tab 切换参数；数学片段须放在相应数学环境。";if(restoreFocus&&!$("source").disabled)professional.focus();
  editorNotice("CodeMirror 6 · 行号、语法高亮、查找替换、工程内补全（Ctrl+Space）、数学片段及环境静态提示；明确未闭合的独立 begin 行按 Enter 可补齐。切换文件时重置撤销历史。")
 }catch(e){if(epoch===professionalEpoch){closeProfessional();$("professionalHost").replaceChildren();$("professionalToggle").checked=false;const reason=String(e?.message||e||"未知错误").replace(/[\r\n\t]+/g," ").slice(0,600);editorNotice("专业编辑器加载失败，已保留普通编辑器和源码。原因："+reason)}}
}
$("professionalDiagnostics").onclick=()=>{if(!professional?.openDiagnostics())editorNotice("当前文件不支持环境静态诊断。")};
$("professionalToggle").onchange=()=>{if(job||loading)return;void refreshProfessional()};
function focusSource(from,to=from){if(professional)professional.focusRange(from,to);else{$("source").focus();$("source").setSelectionRange(from,to)}}
const syncView=bindSyncView({onPreviewFailure:()=>{if($("preview").hasAttribute("src")){$("nativePreview").checked=true;$("preview").hidden=false}},root:$("syncPanel"),canvas:$("syncCanvas"),info:$("syncInfo"),prev:$("syncPrev"),next:$("syncNext"),forward:$("syncForward"),pageInput:$("pdfPage"),pageGo:$("pdfGo"),zoom:$("pdfZoom"),pointInfo:$("pointInfo"),navigationControls:{outlineButton:$("pdfOutlineLoad"),outlineList:$("pdfOutline"),outlineInfo:$("pdfOutlineInfo"),query:$("pdfQuery"),first:$("pdfFirst"),last:$("pdfLast"),searchButton:$("pdfSearch"),cancelButton:$("pdfSearchCancel"),results:$("pdfResults"),searchInfo:$("pdfSearchInfo")},currentSource:()=>({path:editing,line:professional?professional.line():$("source").value.slice(0,$("source").selectionStart).split("\n").length}),onSource:async p=>{try{if(await navigateSource(p.path,p.line))status("已近似定位 "+p.path+":"+p.line)}catch(e){status(e.message)}}});
$("nativePreview").onchange=()=>{$("preview").hidden=!$("nativePreview").checked};
function renderPreviousPdf(show){
 const previous=show?fullPdfHistory.previous():null;
 $("previousPdf").hidden=!previous;
 for(const id of ["previousPdfOpen","previousPdfDownload"]){
  if(previous)$(id).href=previous.url;else $(id).removeAttribute("href");
 }
 if(previous){$("previousPdfDownload").download=previous.name.replace(/\.pdf$/i,"-previous.pdf");$("previousPdfName").textContent=previous.name;}
 else $("previousPdfName").textContent="";
}
function clearOutput(keepPrevious=false){$("warningList").replaceChildren();$("passInfo").textContent="";$("resourceProgress").textContent="";$("artifactInfo").textContent="";syncView.clear();$("preview").removeAttribute("src");for(const k of ["download","synctex","logDownload"]){$(k).hidden=true;$(k).removeAttribute("href")}for(const u of urls)URL.revokeObjectURL(u);urls=[];if(!keepPrevious)fullPdfHistory.clear();renderPreviousPdf(keepPrevious);$("log").textContent="";$("diagnostics").replaceChildren()}
function save(){if(editing&&files.has(editing)&&editChanged(baseline,$("source").value)){const bytes=enc.encode($("source").value);const rows=[...files].map(([path,content])=>({path,content:path===editing?bytes:content}));validate(rows,selected);files.set(editing,bytes);baseline=$("source").value;}}
function scopeInfo(){const plan=compilePathPlan([...files.keys()],selected,$("compileScope").value);$("compileRootInfo").textContent="编译根："+(plan.prefix||"工程根目录")+"；传入引擎："+plan.engineMain+(plan.excluded.length?"；本次不传入根目录外 "+plan.excluded.length+" 个文件（如有依赖请选工程根目录）。":"。");}
function resetChapterTrial(){warm.clear();$("warmEngine").checked=false;$("warmInfo").textContent="热启动关闭。";auxBaseline=null;$("changeInfo").textContent="尚未分析相对于上次全文的修改。";$("retainAux").checked=false;$("auxInfo").textContent="辅助文件复用关闭。";$("chapterTrial").replaceChildren(new Option("全文编译",""));$("chapterInfo").textContent="点击识别章节可选主文件中的直接 include。"}
function renderTree(){const tree=$("tree");tree.replaceChildren();for(const path of [...files.keys()].sort()){const item=document.createElement("li");if(isProjectTextPath(path)){const button=document.createElement("button");button.type="button";button.className="tree-file";button.textContent=path;button.title=path;button.disabled=!!job||loading;if(path===editing)button.setAttribute("aria-current","page");button.addEventListener("click",()=>{if(job||loading)return;if(path===editing){navigationEpoch++;if(professional)professional.focus();else $("source").focus();return}try{save();const pending=editFile(path),epoch=navigationEpoch;void pending.then(()=>{if(epoch!==navigationEpoch||path!==editing||job||loading)return;if(professional)professional.focus();else $("source").focus();status("已打开 "+path)}).catch(error=>status(error.message))}catch(error){status(error.message)}});item.append(button)}else{const label=document.createElement("span");label.textContent=path+"（资源文件）";item.append(label)}tree.append(item)}}
function show(main){resetChapterTrial();clearProjectSearch("工程已更新；可搜索全部文本文件。");selected=main;$("main").replaceChildren(...[...files.keys()].filter(x=>/\.tex$/i.test(x)).map(x=>new Option(x,x)));$("main").value=main;const editable=[...files.keys()].filter(isProjectTextPath);$("edit").replaceChildren(...editable.map(x=>new Option(x,x)));editFile(main);scopeInfo()}
function editFile(path){if(!files.has(path)||!isProjectTextPath(path))throw Error("该文件不是可编辑的工程文本");const text=new TextDecoder("utf-8",{fatal:true}).decode(files.get(path));navigationEpoch++;editing=path;$("edit").value=path;$("source").value=text;baseline=$("source").value;renderTree();return refreshProfessional();}
function persistSnapshot(){save();return {version:1,updatedAt:Date.now(),main:selected,editing,settings:{template:projectTemplate,scope:$("compileScope").value,engine:$("engine").value,collection:$("collection").value,biber:$("biber").checked,bibtex:$("bibtex").checked,index:$("index").checked},files:[...files].map(([path,content])=>({path,content}))};}
function persistNow(manual=false){
 if((!localPersistenceEnabled&&!manual)||storageBlocked||!files.size||(!manual&&!hasUnsavedChanges(editGeneration,savedGeneration)))return Promise.resolve();
 let snapshot;try{snapshot=persistSnapshot()}catch(error){showSave("未保存："+error.message+"；请导出 ZIP 备份");return Promise.resolve()}
 const revision=++persistRevision,generation=editGeneration;
 const task=persistQueue.then(async()=>{if(storageBlocked||(!localPersistenceEnabled&&!manual)||(!manual&&generation===savedGeneration))return;try{storedRevision=await saveProject(snapshot,storedRevision);savedGeneration=generation;if(revision===persistRevision&&editGeneration===generation)showSave("本机工程已保存 · "+new Date().toLocaleTimeString("zh-CN"))}catch(error){pauseStorage(error)}});
 persistQueue=task.catch(error=>pauseStorage(error));return persistQueue;
}
function schedulePersist(){editGeneration++;resultCache=null;auto.cancel();if(!localPersistenceEnabled||storageBlocked)return;clearTimeout(persistTimer);showSave("有未保存修改…");persistTimer=setTimeout(()=>{persistTimer=null;void persistNow()},500);}
async function restoreProject(){
 const saved=await loadProject();storedRevision=revisionOf(saved);
 if(!saved)return false;
 if(saved.version!==1||!Array.isArray(saved.files))throw Error("本机保存的工程格式无效");
 const main=saved.main;validate(saved.files,main);const restored=new Map(saved.files.map(row=>[row.path,row.content]));
 const utf8=new TextDecoder("utf-8",{fatal:true});utf8.decode(restored.get(main));
 const settings=saved.settings;
 if(!settings||!["project","main"].includes(settings.scope??"project")||!["xe","pdf","lua"].includes(settings.engine)||!["recommended","basic","extra"].includes(settings.collection)||["biber","bibtex","index"].some(k=>typeof settings[k]!=="boolean"))throw Error("本机保存的编译设置无效");
 if(saved.editing&&restored.has(saved.editing)&&isProjectTextPath(saved.editing))utf8.decode(restored.get(saved.editing));
 projectTemplate=publicationTemplate(settings.template);
 files=restored;$("remotePackages").checked=false;$("remoteInfo").textContent="按需资源服务关闭。";$("compileScope").value=settings.scope??"project";show(main);$("engine").value=settings.engine;$("collection").value=settings.collection;renderCoverage();for(const key of ["biber","bibtex","index"])$(key).checked=settings[key];
 if(saved.editing&&files.has(saved.editing)&&isProjectTextPath(saved.editing))editFile(saved.editing);
 clearOutput();status("已恢复本机浏览器自动保存的工程（仅此设备，不云同步）");return true;
}
async function clearLocalSnapshot(){
 setAuto(false);rememberPreference(false);clearTimeout(persistTimer);persistTimer=null;
 await persistQueue;++persistRevision;
 try{storedRevision=await clearProject(storedRevision);storageBlocked=false;savedGeneration=-1;showSave("本机备份已删除，自动保存关闭。")}catch(error){pauseStorage(error);throw error}
}
function profileScanInfo(scan){return "静态检查 "+scan.scanned+" 个引用文件"+(scan.skipped?"，跳过 "+scan.skipped+" 个过大或非 UTF-8 文件":"")+(scan.dynamic?"；部分引用无法静态解析":"")+(scan.excluded?"；编译根外 "+scan.excluded+" 个文件未扫描":"")+"。不代表实际宏包或字体已安装。"}
function applyImportedSettings(source,profile=null,main=null){
 projectTemplate=publicationTemplate(profile?.template);
 $("remotePackages").checked=false;$("remoteInfo").textContent="按需资源服务关闭。";
 const scan=main?scanProjectProfile(files,main,profile?.advanced?.scope??"project"):null;
 const s=importedSettings(source,profile,scan?.suggestion);
 $("compileScope").value=s.scope;
 for(const key of ["engine","collection"])$(key).value=s[key];renderCoverage();
 for(const key of ["biber","bibtex","index"])$(key).checked=s[key];
 $("profileInfo").textContent=(profile?.advanced?"已恢复工程配置，请核对宏包与字体。":"新工程不继承旧编译参数；按可识别的源码建议引擎及宏包集，文献与索引关闭。请点击识别并建议编译设置。")+(scan?" "+profileScanInfo(scan):"");
}
function reset(){files=new Map([["main.tex",enc.encode(sample)]]);applyImportedSettings(sample);show("main.tex");clearOutput();status("样例就绪");schedulePersist()}
$("autoSave").onchange=()=>{if(storageBlocked){setAuto(false);showSave("请先导出 ZIP 并刷新核对另一标签页的工程。");return}setAuto($("autoSave").checked);rememberPreference(localPersistenceEnabled);clearTimeout(persistTimer);if(localPersistenceEnabled)void persistNow(true);else showSave("自动保存已关闭，可手动保存或导出 ZIP。")};
$("saveLocal").onclick=()=>{if(loading)return;if(storageBlocked){showSave("保存已暂停，请先导出 ZIP 并刷新核对。");return}clearTimeout(persistTimer);void persistNow(true)};
function busy(on){if(on)auto.cancel();const writing=on&&!!job&&!loading;for(const k of ["folder","files","zip","exportZip","main","edit","compileScope","engine","collection","remotePackages","scanChapters","chapterTrial","retainAux","analyzeChanges","warmEngine","compile","reset","source","mathSnippet","insertSnippet","newPath","newFile","deleteFile","clearLocal","recommendProfile","autoSave","saveLocal","professionalToggle","forceCompile","autoCompile","includeProfile","projectSearchQuery","projectSearchButton","projectReplacement","projectReplaceButton"])$(k).disabled=on&&!(writing&&["source","mathSnippet","insertSnippet","saveLocal","autoCompile"].includes(k));professional?.setBusy(on&&!writing);for(const button of $("projectSearchResults").querySelectorAll("button"))button.disabled=on;for(const button of $("tree").querySelectorAll("button"))button.disabled=on;$("cancel").disabled=!on||!job}
async function load(list,folder){if(job||loading)return;loading=true;busy(true);try{save();const next=folder?new Map():new Map(files),incoming=incomingPaths(list,folder,pathOf);if(incoming.length>512||incoming.reduce((s,{file})=>s+file.size,0)>LIMIT)throw Error("导入超过上限");let projected=[...next.values()].reduce((s,b)=>s+b.byteLength,0);for(const {file:f,path:name} of incoming){if(next.has(name)&&!(next.size===1&&name==="main.tex"&&dec.decode(next.get(name))===sample))throw Error("文件已存在："+name);projected+=f.size-(next.get(name)?.byteLength||0);if(projected>LIMIT||(!next.has(name)&&next.size>=512))throw Error("合并后的工程超过上限");const bytes=new Uint8Array(await f.arrayBuffer());if(bytes.byteLength!==f.size)throw Error("文件大小发生变化");next.set(name,bytes)}const root=chooseImportedMain([...next].map(([path,content])=>({path,content})),selected,folder,chooseMain);validate([...next].map(([path,content])=>({path,content})),root);new TextDecoder("utf-8",{fatal:true}).decode(next.get(root));if(folder&&!confirm("导入目录将替换当前工程，是否继续？"))return;const previousEdit=editing;files=next;if(folder)applyImportedSettings(dec.decode(next.get(root)),null,root);show(root);if(!folder&&previousEdit&&files.has(previousEdit)&&previousEdit!==root)editFile(previousEdit);clearOutput();status("已导入 "+files.size+" 个文件");schedulePersist()}finally{loading=false;busy(false)}}
for(const key of ["folder","files"])$(key).addEventListener("change",async e=>{try{await load(e.target.files,key==="folder")}catch(err){status(err.message)}finally{e.target.value=""}});
$("main").addEventListener("change",()=>{try{save();const candidate=$("main").value;validate([...files].map(([path,content])=>({path,content})),candidate);new TextDecoder("utf-8",{fatal:true}).decode(files.get(candidate));selected=candidate;resetChapterTrial();scopeInfo();clearOutput();schedulePersist()}catch(e){$("main").value=selected;status(e.message)}});
$("edit").addEventListener("change",()=>{try{save();editFile($("edit").value)}catch(e){$("edit").value=editing;status(e.message)}});
$("reset").onclick=()=>{if(confirm("重置将清除当前工程，是否继续？"))reset()};
$("zip").addEventListener("change",async e=>{if(job||loading)return;const file=e.target.files[0];if(!file)return;loading=true;busy(true);try{if(file.size>LIMIT+2*1024*1024)throw Error("ZIP 文件过大");let decoded=await unpackZip(new Uint8Array(await file.arrayBuffer()));const outer=wrapperRoot(decoded);if(outer&&confirm("ZIP 中所有文件位于外层目录 "+outer+"。去除这一层目录，使相对引用从该目录开始？取消则保留原始路径。"))decoded=unwrapRows(decoded,outer,pathOf);const data=readProfile(decoded.map(x=>[x.path,x.content])),rows=data.entries.map(([path,content])=>({path,content})),profile=data.profile;if(profile?.mode==='markdown')throw Error("原始 Markdown 工程请在 RHMath 主站导出可编译 TeX ZIP");const root=profile?.main||chooseMain(rows);if(profile&&!/\.tex$/i.test(root))throw Error('高级编译器目前要求 .tex 主文件，请从主站导出可编译 TeX ZIP。');validate(rows,root);new TextDecoder("utf-8",{fatal:true}).decode(rows.find(x=>x.path===root).content);if(!confirm("导入 ZIP 将替换当前工程，是否继续？"+(profile?"\n清单主文件："+root+"；引擎："+profile.engine:"\n建议主文件："+root)))return;const restore=profile&&confirm("恢复 ZIP 中的兼容编译配置？不会自动编译。");files=new Map(rows.map(x=>[x.path,x.content]));applyImportedSettings(dec.decode(files.get(root)),restore?profile:null,root);show(root);clearOutput();status("ZIP 工程已导入："+files.size+" 个文件"+(restore?"；已恢复兼容配置":""));schedulePersist()}catch(err){status(err.message)}finally{loading=false;busy(false);e.target.value=""}});
$("exportZip").onclick=()=>{try{save();void persistNow();let entries=[...files];if($("includeProfile").checked)entries=addProfile(entries,{main:selected,mode:"tex",engine:{xe:"xelatex",pdf:"pdflatex",lua:"lualatex"}[$("engine").value],template:projectTemplate,advanced:{collection:$("collection").value,biber:$("biber").checked,bibtex:$("bibtex").checked,index:$("index").checked,scope:$("compileScope").value}});const bytes=packZip(entries.map(([path,content])=>({path,content})),selected);const url=URL.createObjectURL(new Blob([bytes],{type:"application/zip"}));const a=document.createElement("a");a.href=url;a.download="rhmath-project.zip";a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);status("工程 ZIP 已生成")}catch(e){status(e.message)}};
$("newFile").onclick=()=>{if(job||loading)return;try{
  save();const path=checkNewPath($("newPath").value.trim(),[...files.keys()]);
  const next=new Map(files);next.set(path,new Uint8Array());validate([...next].map(([path,content])=>({path,content})),selected);
  files=next;show(selected);editFile(path);$("newPath").value="";clearOutput();focusSource(0);status("已新建 "+path);schedulePersist();
}catch(e){status(e.message)}};
$("deleteFile").onclick=()=>{if(job||loading)return;try{
  save();const path=editing;if(!files.has(path))throw Error("请选择需要删除的文件");
  if(path===selected)throw Error("不能删除当前主文件，请先选择其他主文件");
  if(!confirm("删除 "+path+"？此操作无法撤销，请先导出备份。"))return;
  const next=new Map(files);next.delete(path);validate([...next].map(([path,content])=>({path,content})),selected);
  files=next;show(selected);clearOutput();status("已删除 "+path);schedulePersist();
}catch(e){status(e.message)}};
function invalidate(){if(loading)return;$("changeInfo").textContent="工程或编译设置已修改；请重新分析。";clearOutput(true);status(job?"当前稿件已修改；正在编译旧快照，结果不会覆盖当前稿件。":"工程或编译设置已修改，请重新编译。")}
$("source").addEventListener("input",()=>{clearProjectSearch("源码已修改，请重新搜索。");invalidate();schedulePersist();if(!composing)queueCompile()});
$("remotePackages").onchange=async()=>{
 if(job||loading)return;warm.clear();
 const enabled=$("remotePackages").checked;
 if(enabled&&!confirm("按需宏包服务将接收 TeX 查找的文件名（可能含稿件相关名称）、IP 等网络信息；不主动上传整个工程。仅在信任本站部署方时启用。是否继续？")){$("remotePackages").checked=false;return}
 auto.cancel();$("autoCompile").checked=false;
 if(enabled){
  loading=true;busy(true);$("remoteInfo").textContent="检查同源资源服务…";
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),8000);
  try{let audit="";await probePackageService(location.origin,fetch,controller.signal,$("engine").value,info=>{audit=info});$("remoteInfo").textContent="资源服务基础文件预检通过；已额外核对数学、文献及索引文件；XeLaTeX/LuaLaTeX 额外检查对应中文宏包和 Fandol 字体可读取性。仅核对固定资源，不代表实际编译通过。"+audit}
  catch(e){$("remotePackages").checked=false;$("remoteInfo").textContent="资源服务不可用，保留本地模式："+(e?.message||String(e));return}
  finally{clearTimeout(timer);loading=false;busy(false)}
 }else $("remoteInfo").textContent="按需资源服务关闭。";
 resultCache=null;invalidate();schedulePersist();$("compileInfo").textContent=enabled?"已启用同源按需宏包请求；每次实际编译，不复用结果。":"已关闭按需宏包，恢复本地宏包集。";
};
for(const id of ["engine","collection","biber","bibtex","index","compileScope"])$(id).addEventListener("change",()=>{warm.clear();if(id==="compileScope"){resetChapterTrial();scopeInfo()}if(id==="engine"&&$("remotePackages").checked)$("remoteInfo").textContent="引擎已切换；原预检不适用于新引擎，将在下次实际编译前重新检查。";invalidate();schedulePersist()});
function captureSnapshot(chapter=""){return compileSnapshot(files,selected,{scope:$("compileScope").value,engine:$("engine").value,collection:$("collection").value,biber:$("biber").checked,bibtex:$("bibtex").checked,index:$("index").checked,remotePackages:$("remotePackages").checked,chapter},editGeneration)}
$("analyzeChanges").onclick=()=>{
 if(job||loading)return;
 try{
  save();const snapshot=captureSnapshot(),advice=recommendChangedChapter($("retainAux").checked?auxBaseline:null,snapshot);
  const labels={"no-baseline":"没有合格的全文基线；先开启辅助文件保留并完成全文编译。",configuration:"主文件或编译配置已变，建议全文编译。",main:"主文件已变，建议全文编译。",structure:"工程文件集合已变，建议全文编译。",shared:"公共依赖、文献或非直接章节文件已变，建议全文编译。",multiple:"多个直接章节已变，建议全文编译。",unchanged:"与上次全文基线一致，不需要分章试编。",incompatible:"变更章节不符合辅助文件复用条件，建议全文编译。",chapter:"仅一个直接章节文件变化，可考虑分章试编（不是完整依赖证明）。"};
  const message=labels[advice.kind]+(advice.changed.length?" 变更："+advice.changed.slice(0,12).join("、")+(advice.changed.length>12?" 等 "+advice.changed.length+" 个文件":""):"");
  $("changeInfo").textContent=message;
  const desired=advice.kind==="chapter"?advice.chapter:"";
  if(desired===$("chapterTrial").value)return;
  if(!confirm(message+" 应用建议编译范围？不会立即编译。"))return;
  const chapters=chapterCandidates(snapshot.source,snapshot.plan);
  $("chapterTrial").replaceChildren(new Option("全文编译",""),...chapters.map(x=>new Option(x,x)));
  $("chapterTrial").value=desired;$("chapterTrial").onchange();$("changeInfo").textContent=message+" 已应用，等待手动编译。";
 }catch(e){$("changeInfo").textContent="分析失败："+(e?.message||String(e))}
};
$("scanChapters").onclick=()=>{
 if(job||loading)return;
 try{save();const plan=compilePathPlan([...files.keys()],selected,$("compileScope").value),source=new TextDecoder("utf-8",{fatal:true}).decode(files.get(selected));
 const chapters=chapterCandidates(source,plan),previous=$("chapterTrial").value;
 $("chapterTrial").replaceChildren(new Option("全文编译",""),...chapters.map(x=>new Option(x,x)));
 if(chapters.includes(previous))$("chapterTrial").value=previous;
 else if(previous){editGeneration++;resultCache=null;invalidate();auto.cancel()}
 $("chapterInfo").textContent=chapters.length?"识别 "+chapters.length+" 个可选章节；只在临时快照插入 includeonly。":"未发现符合条件的独立 include，或主文件已含 includeonly；不改写 input 或动态命令。";
 }catch(e){status(e.message)}
};
$("retainAux").onchange=()=>{if(job||loading)return;warm.clear();auxBaseline=null;resultCache=null;auto.cancel();$("autoCompile").checked=false;invalidate();$("auxInfo").textContent=$("retainAux").checked?"下次符合条件的全文实编成功后尝试保留 AUX；仅本页面会话。":"辅助文件复用关闭。"};
$("chapterTrial").onchange=()=>{
 if(job||loading)return;warm.clear();
 auto.cancel();$("autoCompile").checked=false;editGeneration++;resultCache=null;invalidate();
 $("chapterInfo").textContent=$("chapterTrial").value?"仅试编 "+$("chapterTrial").value+"；编号、引用、目录、文献和索引可能不完整，结果不缓存。":"已恢复全文编译。";
};
function renderDiagnostics(log,plan,passes){
  const nodes=restoreCompilePaths(diagnostics(log,plan.enginePaths,passes),plan).map(d=>{
    const button=document.createElement("button");button.type="button";button.textContent=(d.pass?"第 "+d.pass+" 轮 · ":"")+d.path+":"+d.line+" — "+d.message;
    button.addEventListener("click",async()=>{try{if(await navigateSource(d.path,d.line))status("已定位 "+d.path+":"+d.line)}catch(e){status(e.message)}});
    const li=document.createElement("li");li.append(button);return li;
  });$("diagnostics").replaceChildren(...nodes);
}
function blobLink(id,bytes,mime,suffix=null){const url=URL.createObjectURL(new Blob([bytes],{type:mime}));urls.push(url);$(id).href=url;const stem=selected.split("/").pop().replace(/\.tex$/i,"");$(id).download=stem+(suffix||{download:".pdf",synctex:".synctex.gz",logDownload:".log"}[id]);$(id).hidden=false;return url}
$("recommendProfile").onclick=()=>{if(job||loading)return;try{
 save();const scan=scanProjectProfile(files,selected,$("compileScope").value),p=scan.suggestion;
 $("profileInfo").textContent=(p.elegant?"检测到 "+p.elegant+"；原版类、字体和依赖须实际提供。":"检测到常见编译需求。")+" 建议："+p.engine+" / "+p.collection+(p.biber?" / Biber":"")+(p.bibtex?" / BibTeX":"")+(p.index?" / MakeIndex":"")+"；"+profileScanInfo(scan);
 if(p.conflict){$("profileInfo").textContent+=" 检测到可能冲突的文献后端；请手动选择 BibTeX 或 Biber。";return}
 if(!confirm("应用建议编译设置？不会自动开始编译。"))return;
 warm.clear();for(const key of ["engine","collection"])$(key).value=p[key];renderCoverage();for(const key of ["biber","bibtex","index"])$(key).checked=p[key];invalidate();schedulePersist()
}catch(e){status(e.message)}};
function terminate(runner){try{runner?.terminate()}catch{}}
function abortJob(current,message){if(!current||current.cancelled)return;current.cancelled=true;current.deadline?.stop();current.probe?.abort();terminate(current.runner);current.reject(Error(message))}
$("cancel").onclick=()=>{auto.cancel();$("autoCompile").checked=false;$("compileInfo").textContent="已停止并关闭自动编译。";abortJob(job,"已停止编译")};
// Stop automatic compilation on a confirmed capacity fault in the current snapshot.
function pauseCapacityAuto(){
 auto.cancel();$("autoCompile").checked=false;
}
function capacityRecoveryInfo(detail=""){
 return "引擎内存或 TeX 容量不足；已关闭自动编译。保留原稿和日志，可手动导出工程 ZIP；按章节拆分或使用已可用的原生 TeX Live，不自动改稿或切换引擎。"+detail;
}
function publishResult(result,plan,reused=false,chapter="",auxUsed=false){
 const report=resultReport(result),log=report.log,passes=passReport(result.logs),faults=failureSummary(result);
 const summary=faults?"[实际错误摘要（按返回轮次）]\n"+faults+"\n\n":"";
 $("passInfo").textContent=reused?(result.passSummary||"缓存未包含逐轮记录。"):(passes.text||"引擎未返回逐轮记录。");
 $("log").textContent=(report.truncated?"日志或错误信息过长，下载亦为节选。\n":report.previewTruncated?"页面显示日志首尾，下载获取完整保留日志。\n":"")+summary+report.preview;
 if(report.download||passes.text||summary)blobLink("logDownload",summary+report.download+(passes.text?"\n\n[编译轮次]\n"+passes.text:""),"text/plain;charset=utf-8");renderDiagnostics(log,plan,result.logs);
 const warnings=resultQualityWarnings(result),capacity=warnings.find(w=>w.code==="runtime-capacity");
 if(capacity)pauseCapacityAuto();
 for(const warning of warnings){const li=document.createElement("li");li.textContent=warning.message;$("warningList").append(li)}
 if(!pdfOK(result)){if(capacity){$("compileInfo").textContent=capacityRecoveryInfo(" "+capacity.message);throw Error("编译失败：引擎内存或 TeX 容量不足；请查看编译警告和日志。")}const missing=warnings.filter(w=>w.code==="missing-resource"),fonts=warnings.filter(w=>w.code==="missing-font");$("compileInfo").textContent=warnings.some(w=>w.code==="native-font-runtime")?"实际引擎报告底层字体初始化故障；请保留完整日志，不自动更换字体或引擎。":missing.length||fonts.length?"检测到 "+missing.length+" 个缺失文件、"+fonts.length+" 个缺失字体；请查看编译警告，不自动替换字体或安装宏包。":"编译未生成有效 PDF；请查看实际引擎日志。";throw Error("编译失败，退出码："+(result?.exitCode??"未知")+"；请检查日志")}
 const reusable=reusableResult(result);
 const pdfUrl=blobLink("download",result.pdf,"application/pdf",chapter?"-partial.pdf":null);
 if(fullPdfHistory.remember(pdfUrl,$("download").download,chapter,reusable)){
  // 全文 URL 归历史记录所有；当前预览与历史下载共享同一 URL，不重复保存 PDF。
  urls=urls.filter(url=>url!==pdfUrl);renderPreviousPdf(false);
 }else renderPreviousPdf(true);
 $("preview").src=pdfUrl;$("preview").hidden=!$("nativePreview").checked;
 const sync=syncArtifact(result.synctex);if(sync){blobLink("synctex",sync.bytes,sync.mime,sync.suffix);$("artifactInfo").textContent="已返回真实 SyncTeX 文件；定位预览仍需解析成功。";}else $("artifactInfo").textContent="PDF 已生成，但引擎未返回 SyncTeX 数据；本次不能进行源码定位。";
 void syncView.open(result.pdf,sync?.bytes||null,plan,$("engine").value);
 if(chapter){status("分章试编 PDF 已生成："+result.pdf.byteLength+" 字节（非完整书稿）");$("compileInfo").textContent="仅试编 "+chapter+(auxUsed?"；已注入上次全文 AUX，编号与引用仍须核验。":"；未保留其他章节 AUX，编号与引用可能不完整。")+" 目录、文献及索引可能不完整，不缓存结果。"+(capacity?" "+capacityRecoveryInfo(" "+capacity.message):"");return}
 status("真实 PDF 已生成："+result.pdf.byteLength+" 字节"+(reused?"（复用未修改工程的上次成功结果）":reusable?"":"；日志待核验，请查看编译警告。"));
 $("compileInfo").textContent=reused?"未重新运行 TeX；可选择强制重新编译。":reusable?"本次真实引擎编译完成。":"PDF 可预览及下载，但日志待核验，不缓存本次结果，也不覆盖上次合格全文。";
 if(capacity)$("compileInfo").textContent+=" "+capacityRecoveryInfo(" "+capacity.message);
}
async function compile(force=false){
 auto.cancel();if(job||loading)return;clearOutput(true);let current;
 try{
  save();void persistNow();
  const previous=force||$("remotePackages").checked||$("chapterTrial").value||$("retainAux").checked?null:cachedResult(resultCache,editGeneration);
  if(previous){publishResult(previous,compilePathPlan([...files.keys()],selected,$("compileScope").value),true);return}
  resultCache=null; // A failed/cancelled real attempt must not revive the older result.
  const snapshot=captureSnapshot($("chapterTrial").value);
  const seed=$("retainAux").checked?auxSeed(snapshot):null;
  const restored=$("retainAux").checked?trialAux(auxBaseline,snapshot):[];
  if(!snapshot.settings.chapter){auxBaseline=null;if($("retainAux").checked)$("auxInfo").textContent=seed?"正在准备全文 AUX 基线…":"此工程不符合 AUX 基线条件；仍正常编译全文。"}
  else if($("retainAux").checked)$("auxInfo").textContent=restored.length?"已匹配 "+restored.length+" 个上次全文 "+(restored.some(x=>!x.path.endsWith(".aux"))?"辅助文件":"AUX")+"（仅临时注入）。":"没有兼容 AUX 基线；本次普通分章试编。";
  const {engine,collection}=snapshot.settings,classes={xe:XeLatex,pdf:PdfLatex,lua:LuaLatex};
  const key=warmKey(snapshot,$("warmEngine").checked,$("retainAux").checked);
  if(force||!key)warm.clear();
  const existing=warm.take(key);
  let runner=existing?.runner;
  if(!runner)runner=new BusyTexRunner(runnerOptions(collection,p=>{if(job?.runner===runner&&!job.cancelled)$("resourceProgress").textContent=progressText(p)},chineseOverlay));
  const lease=existing||{runner,key,runs:1,warm:false};
  let reject;const cancellation=new Promise((_,r)=>{reject=r});current={runner,lease,reject,cancelled:false,snapshot,phase:null,keepWarm:false};job=current;busy(true);
  $("warmInfo").textContent=existing?"本次复用已初始化引擎，仍重新运行 TeX。":key?"本次冷启动；成功后可保留引擎。":"本次独立冷启动，不保留引擎。";
  current.deadline=phaseDeadline((message,phase)=>{if(phase==="probe"){auto.cancel();$("autoCompile").checked=false;$("remoteInfo").textContent=message;$("compileInfo").textContent="远程预检超时；自动编译已关闭。"}abortJob(current,message)});
  const result=await Promise.race([(async()=>{
   if(snapshot.settings.remotePackages){
    current.phase="probe";current.probe=new AbortController();current.deadline.start("probe");status("重新检查同源按需资源服务…");
    let audit="";
    try{await probePackageService(location.origin,fetch,current.probe.signal,snapshot.settings.engine,info=>{audit=info})}
    finally{current.probe=null}
    if(current.cancelled)throw Error("已停止");
    $("remoteInfo").textContent="本次编译前资源服务固定资源预检通过；仅核对固定资源，不代表实际编译通过。"+audit;
   }
   if(!existing){
    current.phase="initialize";current.deadline.start("initialize");status("加载真实 WebAssembly 引擎…");
    await runner.initialize(true);if(current.cancelled){terminate(runner);throw Error("已停止")}
   }
   $("resourceProgress").textContent=existing?"复用已初始化的 WASM 引擎。":"编译资源初始化完成。";
   current.phase="compile";current.deadline.start("compile");
   status(currentCompile(current,job,editGeneration)?"正在编译当前快照…":"正在编译旧快照…");
   const options=applyTrialAux(compileOptions(snapshot,location.origin),restored);
   if(restored.some(x=>x.path.endsWith('.bbl')))$("auxInfo").textContent+=snapshot.settings.biber?" 文献沿用上次全文 BBL，不重新运行 Biber；警告仍保留。":" 文献沿用上次全文 BBL，不重新运行 BibTeX。";
   if(restored.some(x=>x.path.endsWith('.toc')))$("auxInfo").textContent+=" 目录来自上次全文 TOC，页码待全文更新。";
   if(restored.some(x=>x.path.endsWith('.ind')))$("auxInfo").textContent+=" 索引沿用上次全文 IND，不重新运行 MakeIndex，条目和页码可能过时。";
   const compiled=await new classes[engine](runner).compile(options);
   if(seed&&currentCompile(current,job,editGeneration)&&pdfOK(compiled)&&auxResultOK(compiled,seed)){
    current.deadline.stop();status("正在读取实际 AUX 辅助文件…");
    let captureTimer;
    try{
     const rows=await Promise.race([runner.readProjectFiles(),new Promise(resolve=>{captureTimer=setTimeout(()=>resolve(null),8000)})]);
     if(currentCompile(current,job,editGeneration))auxBaseline=retainAux(seed,rows);
    }catch{}finally{clearTimeout(captureTimer)}
   }
   if(seed&&currentCompile(current,job,editGeneration))$("auxInfo").textContent=auxBaseline?"已保留 "+auxBaseline.aux.size+" 个实际 "+(auxBaseline.expected.some(x=>!x.endsWith(".aux"))?"辅助文件（AUX/TOC/BBL/IND 按实际需要）":"AUX")+"；仅修改所选章节时可复用。":"未取得完整且合格的 AUX；不影响全文 PDF。";
   return compiled
  })(),cancellation]);
  if(!currentCompile(current,job,editGeneration)){
   status(pdfOK(result)?"旧快照编译成功；当前稿件已修改，未发布旧 PDF。请重新编译。":"旧快照编译失败；当前稿件已修改，未显示旧日志。请重新编译。");return
  }
  publishResult(result,snapshot.plan,false,snapshot.settings.chapter,restored.length>0);
  resultCache=!snapshot.settings.chapter&&permitsLocalCache(snapshot.settings)?rememberResult(result,editGeneration,pdfOK):null;
  if(!permitsLocalCache(snapshot.settings))$("compileInfo").textContent+=" 本次启用按需宏包服务，不缓存结果。";
  current.keepWarm=!!key&&pdfOK(result)&&reusableResult(result)&&currentCompile(current,job,editGeneration)&&!document.hidden&&!current.noWarm;
 }catch(e){
  let message=current?.cancelled?String(e?.message||e):compileFailure(e,current?.phase);
  if(current&&!current.cancelled&&current.phase!=="probe"&&currentCompile(current,job,editGeneration)&&runtimeCapacityFailure(message)){
   pauseCapacityAuto();$("compileInfo").textContent=capacityRecoveryInfo(runtimeCapacityEvidence(message));
   if(!$("log").textContent){const report=resultReport({error:message});$("log").textContent=report.preview;blobLink("logDownload",report.download,"text/plain;charset=utf-8")}
   message="编译失败：引擎内存或 TeX 容量不足；请查看日志。";
  }
  if(current?.phase==="probe"&&!current.cancelled){auto.cancel();$("autoCompile").checked=false;$("remoteInfo").textContent=message;$("compileInfo").textContent="远程预检失败；自动编译已关闭。可手动关闭按需服务后再编译。"}
  if(current&&!current.cancelled&&!currentCompile(current,job,editGeneration))status("旧快照未完成；当前稿件未受影响，请重新编译。");
  else {if(current&&!current.cancelled&&!$("log").textContent){const report=resultReport({error:message});$("log").textContent=report.preview;blobLink("logDownload",report.download,"text/plain;charset=utf-8")}status(message)}
 }
 finally{current?.deadline?.stop();current?.probe?.abort();if(current)$("resourceProgress").textContent="";if(!current?.keepWarm||!warm.keep(current.lease)){terminate(current?.runner);if(current?.lease?.key)$("warmInfo").textContent=current.cancelled?"已停止并释放引擎。":"本次引擎已释放（达到次数上限、异常或结果不适合复用）。"}const next=needsFollowup(current,editGeneration,$("autoCompile").checked);if(job===current)job=null;busy(false);if(next)queueCompile()}
}
$("compile").onclick=()=>void compile(false);
$("forceCompile").onclick=()=>void compile(true);
$("clearLocal").onclick=async()=>{if(job||loading)return;if(!confirm("清除本机自动保存的数据？当前内存中的工程不会删除。"))return;loading=true;busy(true);try{await clearLocalSnapshot();status("本机自动保存已清除；当前工程仍在内存中。请导出 ZIP 备份。")}catch(e){status("清除失败："+e.message)}finally{loading=false;busy(false)}};
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="hidden"){warm.clear();if(job)job.noWarm=true;auto.cancel();clearTimeout(persistTimer);persistTimer=null;void persistNow()}});
addEventListener("pagehide",()=>{warm.clear();if(job)job.noWarm=true;auto.cancel();$("autoCompile").checked=false;resultCache=null;closeProfessional();abortJob(job,"页面已关闭");clearTimeout(persistTimer);void persistNow();clearOutput()});
(async()=>{loading=true;busy(true);setAuto(preference());try{if(!await restoreProject())reset();if(!localPersistenceEnabled)showSave("自动保存已关闭，可手动保存或导出 ZIP。");else if(storedRevision)showSave("已恢复本机备份。")}catch(e){pauseStorage(e);files=new Map([["main.tex",enc.encode(sample)]]);show("main.tex");clearOutput();status("本地工程恢复失败；请先备份旧数据："+e.message)}finally{loading=false;busy(false)}})();
