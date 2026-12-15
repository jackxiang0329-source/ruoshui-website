import {parseProject,MAX_MANIFEST,projectPlanningMessages,parseProjectPlanningReply,validateProjectBatchProposal} from '../public/research-project-core.mjs';
import {openProjects,listProjects,getProject} from '../public/research-project-store.mjs';
import {mountOfficeDownloadControls} from './latex-ai-office-download.js';
import {toolReviewReasons} from './latex-ai-tool-review.js';
import {probeModel,createVisionProbe,describeModelProbe} from './latex-ai-capability.mjs';
import {aiEndpoint,aiMessages,parseAiProject,requestAiProject,requestAiChatStream,aiRepairable,aiRepairPrompt,aiPublicationRequest,aiTaskPrompt,resolveAiMode,attachmentVisionPolicy,AI_INPUT_LIMIT,AI_MAX_IMAGES,AI_IMAGE_LIMIT} from './latex-ai-project.js';
import {readAiAttachment,resolveAiAttachment} from './latex-ai-attachments.js';
import {preflightAiProject} from './latex-ai-preflight.js';
import {layoutLogReport,prepareProjectLayoutTrial,compareLayoutTrial} from './latex-ai-layout.js';
import {createDeliveryManifest,createLayoutCandidateManifest,createOfficeDeliveryManifest,digestDeliveryFile,summarizeToolReport,verifiedCompileDelivery,deliveryNeedsReview} from './latex-ai-delivery.js';
import {createTaskProgress,advanceTask,markTask,TASK_LABELS} from './latex-ai-progress.js';
import {taskPreset,describeTaskOptions,resolvePublicationAutomation} from './latex-ai-presets.js';
import {zipSync,unzipSync} from 'fflate';
import {routedVisionPolicy,transcribeVisionImages} from './latex-ai-vision.js';
import {auditAiPdf,renderVisualReview,parseVisualReview,VISUAL_REVIEW_PROMPT} from './latex-ai-pdf-audit.js';
import {calculateExact,runExactPlan,plotCoordinates,plotAssetName,analyzeExperimentCsv,autoAnalyzeExperimentCsv,experimentPlotCoordinates} from './latex-ai-exact.js';
import {renderAiReply} from './latex-ai-render.js';
import {requestSymbolic,decodeScientificPlot} from './latex-ai-symbolic.js';
import {allowsSmartMath,needsMathTools,runUnifiedMath} from './latex-ai-tools.js';
import {CHAT_ORIGIN,RHMATH_ORIGIN,handoffNonce,readHandoffEnvelope} from '../../src/services/rhmathHandoff.mjs';
import {officeTargets,officeSystem,requestsPdfOutput,generateOfficeArtifacts} from './latex-ai-office-generate.js';
import {jointPublicationSystem,parseJointPublication,prepareJointOffice,jointOfficeBundle} from './latex-ai-joint-publication.js';
import {importOfficeVisualReceipt,officeManifestWithReceipt,matchOfficeVisualCandidate} from './latex-ai-office-visual-receipt.js';
let aiHandoffDraft=null,aiHandoffFiles=[];
import {generateStagedBook,bookInputFingerprint} from './latex-ai-book.js';
import {loadStoredBook,saveStoredBook,deleteStoredBook,bookScopeHash} from './latex-ai-book-storage.js';
let aiBookCheckpoint=null,aiBookRevision=null,aiBookStorageBusy=false;
function showBookCheckpoint(message=''){
 const c=aiBookCheckpoint?.checkpoint;
 $('aiBookResumeInfo').textContent=message||(c?'已保留 '+c.completed.length+' / '+c.plan.chapters.length+' 章。'+(aiBookRevision?'存在本机保存记录；刷新后点击载入进度。':'仅本页内存保留。'):'暂无已载入进度；可检查本机保存记录。');
 $('aiBookDiscard').disabled=aiBookStorageBusy;
 $('aiBookLoad').disabled=aiBookStorageBusy;
}
function clearAiBookCheckpoint(){aiBookCheckpoint=null;aiBookRevision=null;showBookCheckpoint()}
let aiReplyRaw='',aiExactEvidence='',aiPreviousMode='',aiVisualFindings=null;
import aiProviderPresets from '../../src/services/deviceApiPresets.json';
import {mountModelProfile,bindModelEdits} from './latex-ai-shared-profile.js';
import {isProjectTextPath} from '../latex-workbench/quick/project-search.mjs';
import {createPrivateJournal,validatePrivateJournal,withPrivateJournalLock,PRIVATE_JOURNAL_KEY,PRIVATE_JOURNAL_MAX_AGE} from './latex-private-journal.js';
import { SiglumCompiler } from '@siglum/engine/compiler';
import {createEngineGate,singleOperationCompiler,engineStage,engineMountOptions,createEngineTrace} from './latex-engine-gate.js';
import {compileInSession,explicitCapacityPreview,explicitCapacityProduction} from './latex-session-client.js';
import { prepareLatexSource, latexFromReply, latexEngine } from '../../src/services/markdown/latexExport.ts';
import { checkReplyFormulas, latexProblem } from '../../src/services/markdown/latexPreflight.ts';
import { latexRuntimeOrigin, latexRuntimeRelease } from '../../src/services/latexRuntime.ts';

const $=id=>document.getElementById(id);
import { MAX_MAIN, MAX_FILES, MAX_EXTRAS, MAX_ARCHIVE, safePath, checkPaths, pack, unpack, rootProject, preferredMain, diagnostics, lineRange, directoryEntries, stageDependencyEdit, stageDependencySwitch, mainFromPath, changeDependency, planReferenceMove, dependencyTree, pathMentions } from './latex-project.js';
import {loadLargeDraft,saveLargeDraft,deleteLargeDraft,createLargeAutosave} from './latex-large-persistence.js';
import {loadProject,saveProject,deleteProject,validateSnapshot,listCheckpoints,addCheckpoint,readCheckpoint,removeCheckpoint} from './latex-persistence.js';
import {createPdfView} from './latex-pdf-view.js';
import {boundedSync,locateSync,sourceLine,nativeSyncText,locateLargeSync,sourceLineRange} from './latex-sync.js';
import {bindEditor} from './latex-editor.js';
import {bibliographyLibrary,planBibFieldEdit,planBibAppend,planBibKeyRename,auditBibliography} from './latex-bib-library.mjs';
import {createFileTabs} from './latex-file-tabs.mjs';
import {examEditionEntries,compileExamEdition,createExamResultStore} from './latex-exam-editions.mjs';
import {starter,inspectProject,logWarnings,pdfValid,assessCompileLog} from './latex-starters.js';
import {createProfessionalPanel,loadElegantAssets,professionalOcrRoute,readProfessionalOcr,companionTarget,convertCompanion} from './latex-ai-professional.js';
import {bindAdvanced} from './latex-advanced.js';
import {suggestProjectProfile} from '../latex-workbench/quick/policy.mjs';
import {runtimeProbe,runRuntimeCases,probeWasm,PINNED_MANIFEST_SHA256} from './latex-health.js';
import {extractProbePdfText} from './latex-probe-pdf.js';
import {compileAdvice,needsArphic,runCompileAttempts,compileFailureKind,retainRuntimeTrace} from './latex-diagnose.js';
import {engineReport,logExcerpt} from './latex-log.js';
import {bibliographyLogReport} from '../latex-workbench/quick/busytex-contract.mjs';
import {nativeProjectCheck,nativeFingerprint,nativeFileSnapshot,compareNativeSnapshots,readNativeResult,nativeLocalOrigin,probeNativeLocal,compileNativeLocal,cancelNativeLocal,nativeLocalStatus,nativeCacheIdentity,nativeCacheScope,createNativeCache,NATIVE_MANIFEST,nativeBuildConfig,nativeManifestConfig,nativeDependencySummary,nativeGraphicRow,nativeEnvironmentLock,privateNativeOrigin,probePrivateNative,privateNativeRequest,privateReadySyncQuery,probePrivateChunks,privateUploadMetadata,privateUploadRequest,sendPrivateChunks,retryPrivateNative,submitPrivateNativeOnce,PrivateNativeHttpError,privateNativeCacheIdentity,privateNativeCacheScope,parseNativeFontCatalog,searchNativeFonts,FONT_CATALOG_MAX_BYTES,nativeFontSample,nativeFontCoverage,nativeChapterPreview,nativeChapterEvidence,PACKAGE_CATALOG_MAX_BYTES,parseNativePackageCatalog,parseNativePackageFileAudit,matchNativePackageFileAudit,PACKAGE_AUDIT_MAX_BYTES,parseNativePublicationAudit,matchNativePublicationAudit,PUBLICATION_AUDIT_MAX_BYTES,nativeMissingPackageReview,searchNativePackages,compareNativePackageCatalogs,prepareNativeArchive,NATIVE_ARCHIVE_LIMIT,openNativeArchive,searchNativeArchiveFiles,stageNativeArchiveText,rebuildNativeArchive,mutateNativeArchive,planNativeAttachments,appendNativeAttachments,planNativeReferenceMove} from './latex-native-handoff.js';
import {searchProject,indexProject,lookupProjectKey,planLiteralReplacement,canUndoProjectReplacement,citationInventory} from './latex-index.js';
import {planTeX,linkedEngineInfo} from './latex-source-plan.js';
import {importCandidates,importSelection} from '../latex-workbench/quick/project-import.mjs';
import {addProfile,readProfile,mainProfile,handoffFromProfile,validateHandoff,portableSettings,handoffBlock,requireRootProfile,profileScope,advancedExportSettings} from '../latex-workbench/quick/project-profile.mjs';
import {compileIdentity,reusableCompile,boundedCompileRecord,createIdleCompile,idleCompileEligible,resultIsCurrent,shouldCompileNext} from './latex-compile-cache.js';
import {createProjectHistory,compareProjectSnapshots} from './latex-history.js';
const key='rhmath.latex.draft.v1'; // legacy main-file-only backup
const modes=['tex','markdown'],engines=['auto','pdflatex','xelatex','lualatex'],templates=['paper','book','notes','exercises','minimal'];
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
let nativeResultUrl=null,nativeMissingDeps=null,largeMissingDeps=null,largeDiagnosticIdentity=null;
const publicationStates=new Map(['nativePublication','nativeLargePublication'].map(prefix=>[prefix,{epoch:0,pdf:null,report:null}]));
const nativeCache=createNativeCache();
let nativeBaseline=null,chapterPdf=null,chapterArchive=null;
const fileTabs=createFileTabs(12);
let fileTabsRenderKey=null;
let aiPendingTrace=null,aiDeliveryRecord=null,pdfCompileIdentity=null,aiTaskProgress=null,aiCandidateMain=null;
let aiPending=null,aiPendingGeneration=-1,aiAbort=null,aiHistory=[],aiScope='',aiRepairConfig=null,aiPreserveSettings=false;
let files=new Map(),active=null,pdfUrl=null,pdfFile=null,logText='',logDownloadText='',editing=null,pendingZip=null,pendingProfile=null,ioBusy=false,handoff=null;
const projectHistory=createProjectHistory();let historyCurrent=null,historyRestoring=false;
let largeCatalog=null,largeOffset=0,largeCatalogEpoch=0,largeReadEpoch=0,largePageRows=[],largeEdits=new Map(),largeOpened=null,largeLoaded='',largeDirty=false,largeRestoredFile=null,largeDraftRevision=null,largeSavedFile=null,largeUnsaved=false,largeAutosave=null;
const controls=['mode','engine','template','mainFile','source','example','saveDraft','restoreDraft','clearDraft','openMain','extras','directory','clearFiles','compile','downloadSource','downloadTex','importZip','zipMain','applyZip','discardZip','exportZip','exportCompileZip','exportAdvancedZip','examTitle','examQuestions','examSolutions','examQuestionsZip','examSolutionsZip','examQuestionsCompile','examSolutionsCompile','newFile','newPath','dependencyText','saveDependency','closeDependency','autoSave','previewMode','findQuery','replaceQuery','findNext','replaceAll','snippetChoice','insertSnippet','outlineList','goLine','goLineButton','starterChoice','loadStarter','projectCheck','checkpointName','checkpointList','checkpointSave','checkpointLoad','checkpointCompare','checkpointDelete','checkpointRefresh','syntaxEnabled','runtimeCheck','runtimeDeepCheck','assistEnabled','assistList','assistApply','assistClose','projectKeyButton','lintButton','projectQuery','projectFind','projectKeyLookup','projectIndex','projectBibSearch','projectBibDuplicates','projectBibDoiDuplicates','projectBibMetadataDuplicates','projectBibAudit','bibAuditFilter','bibEditField','bibEditValue','bibEditApply','bibAppendPath','bibAppendType','bibAppendKey','bibAppendAuthor','bibAppendTitle','bibAppendYear','bibAppendJournal','bibAppendBooktitle','bibAppendPublisher','bibAppendSchool','bibAppendVolume','bibAppendNumber','bibAppendPages','bibAppendDoi','bibAppendApply','bibRenameOld','bibRenameNew','bibRenameApply','projectReplacement','projectReplace','projectUndo','historyUndo','historyRedo','autoCompile','forceCompile','importFolder','folderKeepRoot','folderPrefix','fileFilter','fileTarget','fileNewPath','fileMove','fileCopy','fileMoveRefs','downloadRuntimeReport','liveHighlight','includeProfile','restoreProfile','clearHandoff','isolatedCompile','unifiedBusytex','nativeExport','nativeImport','nativeToken','nativeRun','nativeChapterRun','privateChapterRun','nativeChapterPath','nativeEngine','nativeReuse','nativeForce','nativeClearCache','nativeConfigLoad','nativeConfigSave','nativeIndexMode','nativeGraphics','nativeGlossaries','nativeMinted','nativeEnvironmentLock','privateNativeRun','privateNativeToken','privateNativeKeepSync','privateNativeReuse','privateNativeClearCache','privateNativeRecover','privateNativeForget','privateNativeJournalReset','privateNativeChunks','privateNativeResumeZip','privateNativeAbortUpload','nativeLargeRun','nativeLargeZip','nativeLargeMain','nativeLargeKeepSync','nativeLargeEngine','nativeLargeInspect','nativeLargeForget','nativeLargeQuery','nativeLargeScope','nativeLargeFiles','nativeLargePrev','nativeLargeNext','nativeLargeChooseMain','nativeLargeRead','nativeLargeText','nativeLargeApply','nativeLargeDiscard','nativeLargeResetEdits','nativeLargeExport','nativeLargeDraftSave','nativeLargeDraftRestore','nativeLargeDraftDelete','nativeLargeAutoSave','nativeLargeTarget','nativeLargeAdd','nativeLargeRename','nativeLargeRemove','nativeLargeClose','nativeLargeAttachPrefix','nativeLargeAttachments','nativeLargeAttach','nativeLargeRewriteRefs'];
function status(message){$('status').textContent=message}
const engineGate=createEngineGate(busy=>{if(!active)$('engineProgress').textContent=busy?'上一引擎仍在执行或清理。':'旧引擎已清理，可以重新编译。';});
const SingleOperationCompiler=singleOperationCompiler(SiglumCompiler);
function updateHistoryControls(){
 const locked=!!active||ioBusy||composingSource||composingChild;
 $('historyUndo').disabled=locked||!projectHistory.canUndo();
 $('historyRedo').disabled=locked||!projectHistory.canRedo();
 const u=projectHistory.undoCount,r=projectHistory.redoCount;
 $('historyInfo').textContent=u||r?'工程历史：可撤销 '+u+' 步 · 可重做 '+r+' 步（当前页面内存）':'工程历史：暂无可撤销操作。页面关闭后历史清空。';
}
function captureHistoryState(){
 return {source:$('source').value,mode:$('mode').value,engine:$('engine').value,template:$('template').value,mainFile:$('mainFile').value,
  handoff:handoff?JSON.parse(JSON.stringify(handoff)):null,files:new Map(files),editing,childText:editing?$('dependencyText').value:null};
}
function resetProjectHistory(){projectHistory.clear();historyCurrent=captureHistoryState();updateHistoryControls()}
function trackProjectHistory(group=null){
 if(historyRestoring||!historyCurrent)return;
 const after=captureHistoryState();
 const result=projectHistory.record(historyCurrent,after,group);
 historyCurrent=after;updateHistoryControls();
 if(result.reason==='too-large')$('historyInfo').textContent='工程较大，超过 64 MiB 历史预算；为避免占用过多内存，撤销历史已清空。请使用“另存新副本”保留版本。';
}
function setBusy(b){if(b)idleCompile.cancel();const editable=b&&active&&!active.probe&&!active.exam&&!ioBusy;for(const id of controls)$(id).disabled=b&&!(editable&&['source','dependencyText','saveDraft','autoCompile'].includes(id));if(!b)$('privateNativeChunks').disabled=$('privateNativeChunks').dataset.supported!=='1';$('cancel').disabled=!active;$('examCancel').disabled=!active?.exam;renderExamResults();renderFileTabs();$('projectUndo').disabled=b||!canUndoProjectReplacement(replacementUndo,editGeneration,editing);if(!b)$('template').disabled=$('mode').value!=='markdown';for(const b of $('files').querySelectorAll('button'))b.disabled=!!active||ioBusy;if(!b){refreshLargeCatalogControls();queueLargeAutosave();$('applyZip').disabled=!pendingZip;for(const id of ['fileTarget','fileMove','fileCopy','fileMoveRefs'])$(id).disabled=!files.size}updateHistoryControls();for(const button of $('compileAdvice').querySelectorAll('button[data-advanced-handoff]'))button.disabled=b}
function mainName(){const p=safePath($('mainFile').value.trim());if(p.includes('/')||!p.toLowerCase().endsWith('.tex'))throw Error('主文件名必须为不带目录的 .tex 文件');return p}
let currentSync=null,syncPoints=[],syncGeneration=-1,ordinaryExactSession=null;
let editor=null,lastGood=null,lastGoodUrl=null,lastCompile=null,composingSource=false,composingChild=false,editGeneration=0;
const idleCompile=createIdleCompile({eligible:()=>!aiAbort&&idleCompileEligible({enabled:$('autoCompile').checked,active,engineBusy:engineGate.busy,ioBusy,pendingZip,composingSource,composingChild,hidden:document.hidden,source:$('source').value}),run:()=>{ $('autoCompileInfo').textContent='正在执行空闲自动编译…';void compileProject(false)}});
function queueAutoCompile(){if(active&&!active.probe&&$('autoCompile').checked){$('autoCompileInfo').textContent='当前快照正在编译；结束后将合并最新主文件及子文件修改。';return}if(idleCompile.schedule())$('autoCompileInfo').textContent='停止输入 4 秒后编译完整工程，可继续编辑主文件或当前子文件。'}
$('autoCompile').onchange=()=>{idleCompile.cancel();$('autoCompileInfo').textContent=$('autoCompile').checked?'已开启：主文件及当前子文件输入后触发，不会在载入工程时自动编译。':'已关闭自动编译。'};
$('source').addEventListener('compositionstart',()=>{composingSource=true;idleCompile.cancel();renderFileTabs();updateHistoryControls()});
$('source').addEventListener('compositionend',()=>{composingSource=false;renderFileTabs();updateHistoryControls();queueAutoCompile()});
$('dependencyText').addEventListener('compositionstart',()=>{composingChild=true;idleCompile.cancel();renderFileTabs();updateHistoryControls()});
$('dependencyText').addEventListener('compositionend',()=>{composingChild=false;renderFileTabs();updateHistoryControls();if(editing)queueAutoCompile()});
document.addEventListener('visibilitychange',()=>{if(document.hidden)idleCompile.cancel()});
const LAST_PDF_LIMIT=30*1024*1024;
function discardLastGood(){lastCompile=null;if(lastGoodUrl)URL.revokeObjectURL(lastGoodUrl);lastGoodUrl=null;lastGood=null;$('lastGoodActions').hidden=true;$('lastGoodDownload').removeAttribute('href');$('lastGoodInfo').textContent='';}
function rememberLastGood(file,name,engine){discardLastGood();if(file.size>LAST_PDF_LIMIT)return;lastGood=file;lastGoodUrl=URL.createObjectURL(file);$('lastGoodDownload').href=lastGoodUrl;$('lastGoodDownload').download=name.replace(/\.tex$/i,'')+'-previous.pdf';$('lastGoodInfo').textContent='上次成功编译 · '+engine+' · '+new Date().toLocaleTimeString('zh-CN')+' · '+(file.size/1048576).toFixed(2)+' MiB';$('lastGoodActions').hidden=false;}
$('clearLastGood').onclick=discardLastGood;
const pdfView=createPdfView({root:$('canvasPreview'),canvas:$('pdfCanvas'),prev:$('pagePrev'),next:$('pageNext'),pageInfo:$('pageInfo'),pageInput:$('pageJump'),pageButton:$('pageGo'),zoom:$('pageZoom'),message:$('pdfMessage'),navigationControls:{outlineButton:$('pdfOutlineLoad'),outlineList:$('pdfOutline'),outlineInfo:$('pdfOutlineInfo'),query:$('pdfQuery'),first:$('pdfFirst'),last:$('pdfLast'),searchButton:$('pdfSearch'),cancelButton:$('pdfSearchCancel'),results:$('pdfResults'),searchInfo:$('pdfSearchInfo')},syncInfo:$('syncInfo'),onReverse:(hit,current)=>{if(!ordinaryExactSession)return false;void queryOrdinaryExact({direction:'reverse',page:hit.page,x:hit.x,y:hit.y},current,hit.pages);return true},onSource:point=>{if(active||ioBusy||syncGeneration!==editGeneration||!syncPoints.length)return;if(point.path===mainName()){jump($('source'),point.line);$('syncInfo').textContent='近似源码定位：'+point.path+':'+point.line}else{void openDependency(point.path,point.line);$('syncInfo').textContent='请求近似源码定位：'+point.path+':'+point.line}}});
function clearResult(){
 pdfCompileIdentity=null;clearAiDelivery();
 dropOrdinaryExact(ordinaryExactSession?'当前结果已失效；请在私有恢复面板释放原任务。':'默认近似定位。');
 resetPublication('nativePublication');
 if(nativeResultUrl)URL.revokeObjectURL(nativeResultUrl);nativeResultUrl=null;
 $('nativeResultDownload').hidden=true;$('nativeResultDownload').removeAttribute('href');
 $('nativeDependencyReport').hidden=true;$('nativeDependencyReport').onclick=null;$('nativeDependencyReportInfo').textContent='';
 nativeMissingDeps=null;$('nativeMissingReview').hidden=true;$('nativeMissingReview').open=false;$('nativeMissingReviewInfo').textContent='';$('nativeMissingReviewRows').replaceChildren();$('nativeMissingReviewExport').disabled=true;$('nativeMissingReviewExport').onclick=null;
 pdfView.close();currentSync=null;syncPoints=[];syncGeneration=-1;$('syncInfo').textContent='';$('syncDownload').disabled=true;$('syncMain').disabled=true;$('syncChild').disabled=true;
 $('preview').hidden=true;$('preview').removeAttribute('src');$('pdfActions').hidden=true;
 $('pdfDownload').removeAttribute('href');$('pdfOpen').removeAttribute('href');
 if(pdfUrl)URL.revokeObjectURL(pdfUrl);pdfUrl=null;pdfFile=null;
 logText='';logDownloadText='';$('retryReport').textContent='';$('engineTrace').textContent='';$('nativeBuildLog').textContent='';$('logLimitInfo').textContent='';$('compileAdvice').replaceChildren();$('diagnostics').replaceChildren();$('diagnosticSummary').textContent='';$('bibLogSummary').textContent='';$('bibLogRows').replaceChildren();$('log').textContent='暂无日志。';$('downloadLog').disabled=true;
}
function invalidate(group=null){if(document.getElementById('aiPartialJointMarker'))clearOfficeDelivery();resetChapterPreview();trackProjectHistory(group);$('checkpointDiff').textContent='';clearReplacementUndo();editGeneration++;idleCompile.cancel();renderFileTabs();clearIndex();$('projectNotes').replaceChildren();clearResult();status(active&&!active.probe?'正在编译旧快照；当前稿件有新修改，旧结果不会覆盖新稿件。':'稿件或项目已更新，请重新编译。旧 PDF 仅可在上次成功结果区下载。');scheduleSave();editor?.refresh()}
// Explicit, local-only transfer for runtime failure or unsupported advanced profile.
function appendAdvancedHandoff(root,id){
 const button=document.createElement('button');button.type='button';button.id=id;button.dataset.advancedHandoff='1';button.textContent='导出当前工程供独立高级编译';
 const generation=editGeneration;button.disabled=!!active||ioBusy;
 button.onclick=()=>{if(generation!==editGeneration||active||ioBusy||!button.isConnected)return;void exportCompileProject(true)};
 root.append(document.createTextNode(' '),button);
 const note=document.createElement('p');note.className='muted';note.textContent='仅下载本机工程 ZIP；独立高级编译器须另行可用，导入后核对引擎及文献设置。不会自动传送稿件、切换引擎或宣称 PDF 已生成。';root.append(note);
}
// Only an explicit user action may change the runtime; never compile here.
function appendManualBusytexRecovery(root){
 const toggle=$('unifiedBusytex');
 if(toggle.checked)return;
 const button=document.createElement('button');button.type='button';button.id='fontFailureBusytex';button.dataset.advancedHandoff='1';button.textContent='手动选择 BusyTeX 中文内核';
 const generation=editGeneration;button.disabled=!!active||ioBusy;
 button.onclick=()=>{
  if(generation!==editGeneration||active||ioBusy||engineGate.busy||!button.isConnected||toggle.disabled||toggle.checked)return;
  // Disable idle compilation before switching; keep the existing change handler.
  $('autoCompile').checked=false;idleCompile.cancel();toggle.checked=true;
  toggle.dispatchEvent(new Event('change',{bubbles:true}));
  $('autoCompileInfo').textContent='自动编译已关闭；请确认同源资源可用后手动编译。';
  status('已手动选择 BusyTeX 中文内核，尚未编译；资源须另行可用。原稿不变，请手动编译。');
 };
 const note=document.createElement('p');note.className='muted';note.textContent='仅切换内核，不改变 TeX 引擎选择、不启动编译。建议先下载本次诊断日志；切换将清除当前诊断和旧编译缓存。中文资源未安装时仍可能失败。';
 root.append(document.createTextNode(' '),button,note);
}
// Only called after the current snapshot has been verified. Hard runtime
// faults must stop idle retries without changing source or the chosen engine.
function pauseRuntimeAuto(kind){
 if(kind!=='runtime-capacity'&&kind!=='native-font-runtime')return false;
 idleCompile.cancel();$('autoCompile').checked=false;
 $('autoCompileInfo').textContent='引擎故障，已关闭自动编译；保留原稿，请查看日志并手动恢复。';
 return true;
}
function showAdvice(error,log,engineTrace=''){
 const root=$('compileAdvice');root.replaceChildren();
 for(const item of compileAdvice(error,log,engineTrace)){
  const li=document.createElement('li');li.textContent=item.text;root.append(li);
  if(item.code==='native-font-runtime'){appendAdvancedHandoff(li,'fontFailureHandoff');appendManualBusytexRecovery(li)}
  if(item.code==='capacity')appendAdvancedHandoff(li,'capacityFailureHandoff');
 }
}
function showAdvancedProfileBlock(message){
 const root=$('compileAdvice'),li=document.createElement('li');
 li.textContent=message;root.replaceChildren(li);
 appendAdvancedHandoff(li,'profileFailureHandoff');
 $('logDetails').open=true;
}
function showLog(s,compiledDoc,error=''){
 const output=engineReport(error,s);logText=output.log;logDownloadText=output.download;$('log').textContent=output.preview;$('downloadLog').disabled=!logDownloadText;
 $('logLimitInfo').textContent=output.truncated?'引擎返回信息过长，已保留首尾（日志最多约 4 Mi 字符，错误最多约 1.2 万字符）；下载也为节选。':output.previewTruncated?'页面仅显示日志首尾；下载可获取本次完整保留日志。':'';
 const bib=bibliographyLogReport(logText),bibRoot=$('bibLogRows');bibRoot.replaceChildren();
 const c=bib.counts;
 $('bibLogSummary').textContent='本次保留日志：缺失文献提示 '+c.missing+'，重复 '+c.duplicate+'，后端错误 '+c.backendError+'，后端警告 '+c.backendWarning+'，重跑提示 '+c.rerun+'。'+(bib.tools.length?'观察到工具标记：'+bib.tools.join('、')+'。':'未观察到明确的文献工具标记。')+(bib.evidenceLimited?' 日志或结果节选，证据不完整。':'')+' 不代表文献后端执行成功；多轮日志中的早期警告也需复核。';
 for(const item of bib.rows){const li=document.createElement('li');li.textContent=item.tool+(item.key?' · '+item.key:'')+' · '+item.message;bibRoot.append(li)}
 const root=$('diagnostics');root.replaceChildren();const p=mainName(),generation=editGeneration;
 const report=diagnostics(logText,[p,...files.keys()]);
 $('diagnosticSummary').textContent='可定位 '+report.located.length+' 条；未定位 '+report.unlocated.length+' 条（各最多 40 条）。'+(report.truncated?'日志过长，分析首尾各 20 万字符。':'')+' 未定位错误请查阅保留的日志，不猜测源码行。';
 for(const d of report.located){
  const b=document.createElement('button');b.type='button';b.textContent=(d.kind==='warning'?'警告':'错误')+' · '+d.path+':'+d.line+' · '+d.message;
  b.onclick=()=>{if(active||ioBusy||generation!==editGeneration)return;if(d.path===p){if($('mode').value!=='tex'||compiledDoc!==$('source').value){status('行号对应生成的 TeX，请下载编译用 .tex 核对。');return}jump($('source'),d.line)}else if(editing===d.path)jump($('dependencyText'),d.line);else void openDependency(d.path,d.line)};
  root.append(b)
 }
 for(const d of report.unlocated){const item=document.createElement('p');item.className='muted';item.textContent=(d.kind==='warning'?'未定位警告：':'未定位错误：')+d.message;root.append(item)}
}

function download(data,name,type){const u=URL.createObjectURL(new Blob([data],{type}));const a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),30000)}
function showHandoff(preserveExportChoice=false){const root=$('handoffInfo');root.hidden=!handoff;if(!handoff){root.textContent='';$('clearHandoff').hidden=true;return}const a=handoff.advanced;root.textContent='保留的高级配置：'+(handoff.lua?'LuaLaTeX；':'')+(a?[a.collection,a.biber?'Biber':'',a.bibtex?'BibTeX':'',a.index?'MakeIndex':'',a.scope==='main'?'主文件目录编译':''].filter(Boolean).join(' / '):'')+'。'+(handoffBlock(handoff,{allowLua:$('unifiedBusytex').checked})||(handoff.lua?'统一内核可按保留的 LuaLaTeX 设置编译。':''));$('clearHandoff').hidden=false;if(!preserveExportChoice)$('includeProfile').checked=true}
function setHandoff(value){handoff=validateHandoff(value);showHandoff()}
$('clearHandoff').onclick=()=>{if(active||ioBusy||!handoff)return;if(confirm('清除保留的高级编译配置？不会改动源码或附件。')){setHandoff(null);invalidate();status('已清除迁移配置。请重新检查编译引擎和依赖。')}};
function settings(){return {source:$('source').value,mode:$('mode').value,engine:$('engine').value,template:$('template').value,mainFile:mainName()}}
async function prepare(allowLua=false,engineOverride='auto'){
 const s=settings();if(!s.source.trim())throw Error('请输入稿件正文。');
 if(new TextEncoder().encode(s.source).length>MAX_MAIN)throw Error('主文件超过 1 MiB。');
 if(s.mode==='markdown'){const issues=checkReplyFormulas(s.source);if(issues.length)throw Error(issues.join('\n'))}
 const config=portableSettings(s,handoff);if(engineOverride!=='auto')config.engine=engineOverride;
 const initial=planTeX(config,latexFromReply,prepareLatexSource,latexEngine,{allowLua:true});
 const {linked,skipped}=await linkedEngineInfo(s.mainFile,initial.doc,new Map(files));
 const p=planTeX(config,latexFromReply,prepareLatexSource,latexEngine,{allowLua,linked});
 if(skipped.length)p.warnings.push('部分明确引用文件因 UTF-8、单文件 1 MiB 或累计 8 MiB 扫描预算未能检查：'+skipped.slice(0,8).join('、')+'。');
 if(new TextEncoder().encode(p.doc).length>MAX_MAIN)throw Error('生成的 TeX 超过 1 MiB。');
 return {...p,name:s.mainFile,linkedPaths:linked.map(item=>item.path)}
}
const enc=new TextEncoder();const decoder=new TextDecoder('utf-8',{fatal:true});
const textFile=isProjectTextPath;
function jump(field,line){const r=lineRange(field.value,line);field.focus();if(r)field.setSelectionRange(...r);else status('日志行号超出当前文件。')}
function renderFileTabs(){
 const root=$('fileTabs'),locked=!!active||ioBusy||composingSource||composingChild;
 fileTabs.reconcile([...files].filter(([path,file])=>textFile(path)&&file.size<=MAX_MAIN).map(([path])=>path),editing);
 const paths=fileTabs.list(),mainLabel=($('mainFile').value||'main.tex')+'（主文件）';
 const signature=JSON.stringify([locked,editing,mainLabel,paths]);
 if(signature===fileTabsRenderKey)return;
 fileTabsRenderKey=signature;root.replaceChildren();
 const add=(path,label)=>{
  const row=document.createElement('span'),button=document.createElement('button');
  button.type='button';button.textContent=label;button.title=path||'主文件';
  button.disabled=locked;button.setAttribute('aria-pressed',String(path===editing));
  button.onclick=()=>{if(path)void openDependency(path);else void activateMainTab()};
  row.append(button);
  if(path){
   const close=document.createElement('button');close.type='button';close.textContent='×';close.title='关闭标签 '+path;close.setAttribute('aria-label','关闭标签 '+path);close.disabled=locked;
   close.onclick=()=>void closeFileTab(path);row.append(close);
  }
  root.append(row);
 };
 add(null,mainLabel);
 for(const path of paths)add(path,path);
 $('fileTabsInfo').textContent='已打开 '+paths.length+' / 12 个子文件标签；主文件始终可用。';
}
function captureChildView(){
 const field=$('dependencyText');
 return {length:field.value.length,start:field.selectionStart,end:field.selectionEnd,direction:field.selectionDirection||'none',top:Math.max(0,field.scrollTop),left:Math.max(0,field.scrollLeft)};
}
function rememberChildView(path,view){if(path)fileTabs.saveView(path,files.get(path),view)}
function restoreChildView(path,line){
 const field=$('dependencyText');
 if(line){jump(field,line);return}
 const view=fileTabs.readView(path,files.get(path),field.value.length);
 field.focus({preventScroll:true});
 field.setSelectionRange(view?.start??0,view?.end??0,view?.direction??'none');
 field.scrollTop=view?.top??0;field.scrollLeft=view?.left??0;
 field.dispatchEvent(new Event('scroll'));
 editor?.refresh();
}
async function activateMainTab(closePath=null){
 if(active||ioBusy||composingSource||composingChild)return;
 if(!editing){$('source').focus();return}
 const path=editing,view=captureChildView();
 ioBusy=true;setBusy(true);let switched=false;
 try{
  await commitDependencyBuffer();
  rememberChildView(path,view);
  closeEdit();
  if(closePath)fileTabs.remove(closePath);
  switched=true;
  status('已保存当前子文件，返回主文件。');
 }catch(e){status('未切换，当前草稿保留：'+e.message)}
 finally{ioBusy=false;setBusy(false);if(switched)$('source').focus()}
}
async function closeFileTab(path){
 if(active||ioBusy||composingSource||composingChild)return;
 if(path===editing){await activateMainTab(path);return}
 fileTabs.remove(path);renderFileTabs();
}
function closeEdit(){projectHistory.breakGroup();clearReplacementUndo();idleCompile.cancel();composingChild=false;clearIndex();editing=null;$('dependencyEditor').hidden=true;$('dependencyText').value='';renderFileTabs();scheduleSave();editor?.refresh();if(historyCurrent){historyCurrent=captureHistoryState();updateHistoryControls()}}
async function openDependency(path,line){
 if(ioBusy||active)return;
 if(composingSource||composingChild){status('请先完成中文输入。');return}
 if(editing===path){fileTabs.touch(path);renderFileTabs();$('dependencyEditor').closest('details').open=true;if(line)jump($('dependencyText'),line);else $('dependencyText').focus();return}
 const f=files.get(path);
 if(!f||!textFile(path)||f.size>MAX_MAIN){status('仅支持编辑 1 MiB 内的 UTF-8 文本依赖。');return}
 const previous=editing,view=previous?captureChildView():null;
 ioBusy=true;setBusy(true);
 let opened=false;
 try{
  const staged=await stageDependencySwitch(files,editing,$('dependencyText').value,path,checkProject);
  if(staged.changed){files=staged.files;drawFiles();invalidate()}else clearIndex();
  if(previous)rememberChildView(previous,view);
  projectHistory.breakGroup();clearReplacementUndo();composingChild=false;editing=path;fileTabs.touch(path);$('dependencyName').textContent=path;$('dependencyText').value=staged.text;
  $('dependencyEditor').hidden=false;$('dependencyEditor').closest('details').open=true;
  scheduleSave();editor?.refresh();opened=true;historyCurrent=captureHistoryState();updateHistoryControls();
  if(staged.changed)status('上一子文件已保存；已打开 '+path+'。');
 }catch(e){status('切换子文件失败，当前草稿保留：'+e.message)}
 finally{ioBusy=false;setBusy(false);if(opened)restoreChildView(path,line)}
}
function checkProject(next,main=mainName()){checkPaths([main,...next.keys()]);if(next.size>MAX_FILES||[...next.values()].reduce((s,f)=>s+f.size,0)>MAX_EXTRAS)throw Error('依赖超过 100 个或合计 20 MiB。')}
const collapsedDirectories=new Set();
function drawFiles(resetIndex=true){
 refreshNativeDependencies();
 renderFileTabs();
 if(resetIndex)clearIndex();
 const root=$('files');root.replaceChildren();const target=$('fileTarget'),previous=target.value;target.replaceChildren();
 for(const path of [...files.keys()].sort((a,b)=>a.localeCompare(b,'zh-CN'))){const option=document.createElement('option');option.value=path;option.textContent=path;target.append(option)}
 if(files.has(previous))target.value=previous;
 const query=$('fileFilter').value.trim().toLocaleLowerCase(),visible=[...files.keys()].filter(path=>path.toLocaleLowerCase().includes(query));
 function fileRow(path){const file=files.get(path);
  const li=document.createElement('li'),b=document.createElement('button');
  li.append(document.createTextNode(path+' · '+file.size.toLocaleString('zh-CN')+' B '));
  const get=document.createElement('button');get.type='button';get.textContent='下载';get.disabled=!!active||ioBusy;get.onclick=()=>{if(active||ioBusy)return;download(file,path.split('/').at(-1),file.type||'application/octet-stream')};li.append(get);const manage=document.createElement('button');manage.type='button';manage.textContent='管理';manage.disabled=!!active||ioBusy;manage.onclick=()=>{$('fileTarget').value=path;$('fileNewPath').value=path;$('fileNewPath').focus()};li.append(manage);b.type='button';b.textContent='移除';b.disabled=!!active||ioBusy;b.onclick=()=>{if(active||ioBusy)return;if(editing===path&&!confirm('移除正在编辑的文件？'))return;if(editing===path)closeEdit();files.delete(path);drawFiles();invalidate()};li.append(b);if(textFile(path)&&file.size<=MAX_MAIN){const edit=document.createElement('button');edit.type='button';edit.textContent='编辑';edit.disabled=!!active||ioBusy;edit.onclick=()=>openDependency(path);li.append(edit)}
 return li}
 function render(node,parent,prefix=''){
  for(const child of node.dirs){const path=prefix+child.name;const li=document.createElement('li'),details=document.createElement('details'),summary=document.createElement('summary'),list=document.createElement('ul');summary.textContent=child.name+'/';details.open=!!query||!collapsedDirectories.has(path);details.ontoggle=()=>{if(query)return;if(details.open)collapsedDirectories.delete(path);else collapsedDirectories.add(path)};details.append(summary,list);li.append(details);parent.append(li);render(child,list,path+'/')}
  for(const path of node.files)parent.append(fileRow(path))
 }
 render(dependencyTree(visible),root);
 $('fileCount').textContent='显示 '+visible.length+' / '+files.size+' 个依赖文件';
 if(!active&&!ioBusy){$('fileTarget').disabled=!files.size;$('fileMove').disabled=!files.size;$('fileCopy').disabled=!files.size;$('fileMoveRefs').disabled=!files.size}
}
$('fileFilter').oninput=()=>drawFiles(false);
$('fileTarget').onchange=()=>{$('fileNewPath').value=$('fileTarget').value};
async function changeFile(copy){
 if(active||ioBusy)return;if(editing){status('请先保存或关闭正在编辑的子文件。');return}
 const from=$('fileTarget').value,to=$('fileNewPath').value.trim();ioBusy=true;setBusy(true);
 try{
  const next=changeDependency(files,mainName(),from,to,copy);
  const {items,skipped}=await projectSources();
  const hits=copy?[]:pathMentions(items,from);
  const note=hits.length?'\n可能引用旧路径的位置：\n'+hits.map(x=>x.path+':'+x.line).join('\n'):'';
  if(!confirm((copy?'复制':'移动或重命名')+' '+from+' → '+safePath(to)+'？'+(copy?'':'\n不会自动重写 TeX 引用，请核对 input/include/图片/文献/宏包路径。'+note+(skipped.length?'\n有 '+skipped.length+' 个文本文件未扫描。':''))))return;
  files=next;if(!copy)fileTabs.rename(from,safePath(to));drawFiles();$('fileTarget').value=safePath(to);$('fileNewPath').value=safePath(to);invalidate();
  status(copy?'文件已复制，保留原始字节。':'文件已移动，保留原始字节；请核对引用并重新编译。');
 }catch(e){status(e.message)}finally{ioBusy=false;setBusy(false)}
}
$('fileMove').onclick=()=>void changeFile(false);
$('fileCopy').onclick=()=>void changeFile(true);
$('fileMoveRefs').onclick=async()=>{
 if(active||ioBusy||composingSource||composingChild)return;
 if(editing){status('请先保存并关闭当前子文件，再同步重命名引用。');return}
 if($('mode').value!=='tex'){status('同步引用仅支持 TeX 模式；Markdown 请使用普通移动。');return}
 const from=$('fileTarget').value;
 ioBusy=true;setBusy(true);
 try{
  const to=safePath($('fileNewPath').value.trim());
  const plan=await planReferenceMove(files,mainName(),$('source').value,from,to,textFile);
  checkProject(plan.files);
  if(!confirm('移动 '+from+' → '+to+' 并修改 '+plan.count+' 处明确字面引用？\n'+plan.changedPaths.slice(0,12).join('\n')+'\n动态宏、无花括号引用、图像搜索路径和复杂语法不会自动更新。请先备份 ZIP，完成后重新编译核对。'))return;
  files=plan.files;fileTabs.rename(from,to);$('source').value=plan.source;drawFiles();$('fileTarget').value=to;$('fileNewPath').value=to;invalidate();
  status('文件已移动，更新 '+plan.count+' 处字面引用；请核对未解析引用并重新编译。');
 }catch(e){status('同步移动未执行：'+e.message)}finally{ioBusy=false;setBusy(false)}
};
function addFiles(list,directory){
 try{
  const next=new Map(files);const incoming=directory?directoryEntries(list,{keepRoot:$('folderKeepRoot').checked,prefix:$('folderPrefix').value.trim()}):Array.from(list,file=>[safePath(file.name),file]);for(const [name,file] of incoming){if(name===mainName()||next.has(name))throw Error('项目中存在同名文件：'+name);next.set(name,file)}
  checkProject(next);
  files=next;drawFiles();invalidate();
 }catch(e){status(e.message)}
}

let indexEpoch=0,replacementUndo=null,bibEditTarget=null;
function clearReplacementUndo(){replacementUndo=null;$('projectUndo').disabled=true}
function clearIndex(){bibEditTarget=null;$('bibEditTarget').textContent='尚未选择文献';$('bibEditValue').value='';indexEpoch++;$('projectResults').replaceChildren();$('projectIndexStatus').textContent=''}
async function projectSources(bibOnly=false){
 const main=mainName(),items=[[main,$('source').value]],skipped=[];
 for(const [path,file] of files){
  if(!textFile(path)||bibOnly&&!/\.bib$/i.test(path))continue;
  if(file.size>MAX_MAIN){skipped.push(path);continue}
  try{const text=path===editing?$('dependencyText').value:decoder.decode(await file.arrayBuffer());if(enc.encode(text).length>MAX_MAIN){skipped.push(path);continue}items.push([path,text])}catch{skipped.push(path)}
 }
 if(!bibOnly&&enc.encode(items[0][1]).length>MAX_MAIN)throw Error('主文件超过 1 MiB。');
 return {items,skipped};
}
function addIndexRow(result,label,epoch,bibEdit=false){
 const li=document.createElement('li'),button=document.createElement('button');button.type='button';button.textContent=result.path+':'+result.line+' · '+label;
 button.onclick=()=>{if(active||ioBusy||epoch!==indexEpoch)return;if(result.path===mainName())jump($('source'),result.line);else if(result.path===editing)jump($('dependencyText'),result.line);else void openDependency(result.path,result.line)};
 li.append(button);
 if(bibEdit){const select=document.createElement('button');select.type='button';select.textContent='选择编辑 '+result.key;select.onclick=()=>{if(active||ioBusy||epoch!==indexEpoch||composingSource||composingChild)return;bibEditTarget={path:result.path,key:result.key,line:result.line,epoch};$('bibEditTarget').textContent=result.path+':'+result.line+' · '+result.key;$('bibEditValue').value='';$('bibEditValue').closest('details').open=true;$('bibEditValue').focus()};li.append(select)}
 $('projectResults').append(li)
}
async function runProjectIndex(kind){
 if(active||ioBusy||composingSource||composingChild)return;
 clearIndex();const epoch=indexEpoch;ioBusy=true;setBusy(true);$('projectIndexStatus').textContent='正在读取本机文本文件…';
 try{
  const {items,skipped}=await projectSources(kind==='bib'||kind==='bib-duplicates'||kind==='bib-doi-duplicates'||kind==='bib-metadata-duplicates');
  if(epoch!==indexEpoch)return;
  const extra=skipped.length?'；跳过 '+skipped.length+' 个超限或非 UTF-8 文本文件。':'。';
  if(kind==='find'){
   const r=searchProject(items,$('projectQuery').value);
   for(const item of r.results)addIndexRow(item,item.preview,epoch);
   $('projectIndexStatus').textContent='找到 '+r.results.length+' 行'+(r.truncated?'（仅显示前 200 行）':'')+extra;
  }else if(kind==='bib-audit'){
   const r=auditBibliography(items,citationInventory(items),{skipped:skipped.length,filter:$('bibAuditFilter').value});
   const labels={duplicate:'观察到重复定义',missing:'未发现字面定义',unreferenced:'未发现字面引用',resolved:'观察到定义与引用',unknown:'状态未确定'};
   for(const item of r.results)addIndexRow(item.location,labels[item.status]+'：'+item.key+' · 定义 '+item.definitions+' · 引用 '+item.citations,epoch);
   const c=r.counts;
   $('projectIndexStatus').textContent='文献关系审计：'+r.keys+' 个键（'+r.bibFiles+' 个 .bib、'+r.texFiles+' 个 TeX 类文件）；重复定义 '+c.duplicate+'，未发现定义 '+c.missing+'，未发现引用 '+c.unreferenced+'，观察到定义与引用 '+c.resolved+'，未确定 '+c.unknown+'。匹配 '+r.matched+' 条。'+(r.incomplete?' 扫描不完整，停止作缺失或未引用判断。':'')+(r.wildcard?' 发现 nocite 通配符，未引用判断已抑制。':'')+(r.resultsTruncated?' 仅显示前 200 个键。':'')+extra+' 计数仅为静态字面观察，不代表实际编译结果。不可据此删除文献。';
  }else if(kind==='bib'||kind==='bib-duplicates'||kind==='bib-doi-duplicates'||kind==='bib-metadata-duplicates'){
   const r=bibliographyLibrary(items,{query:kind==='bib' ? $('projectQuery').value : '',duplicatesOnly:kind==='bib-duplicates',doiDuplicatesOnly:kind==='bib-doi-duplicates',metadataDuplicatesOnly:kind==='bib-metadata-duplicates'});
   for(const item of r.results){
    const details=['@'+item.type,item.key,item.fields.title,item.fields.author,item.fields.year,item.fields.journaltitle||item.fields.journal,item.fields.publisher,item.fields.doi].filter(Boolean);
    if(item.duplicateCount>1)details.push('可能重复 ×'+item.duplicateCount);
    if(item.doiDuplicateCount>1)details.push('相同字面 DOI ×'+item.doiDuplicateCount);
    if(item.metadataDuplicateCount>1)details.push('题名/作者/年份候选重复 ×'+item.metadataDuplicateCount);
    if(item.metadataDoiConflict)details.push('候选组字面 DOI 冲突，须人工复核');
    if(item.metadataLimited)details.push('字段仅部分识别');
    addIndexRow(item,details.join(' · '),epoch,item.duplicateCount===1&&!r.truncated&&!r.unparsed&&!skipped.length);
   }
   for(const item of r.issues.slice(0,Math.max(0,200-r.results.length)))addIndexRow(item,item.reason,epoch);
   const incomplete=r.truncated||r.unparsed||skipped.length;
   $('projectIndexStatus').textContent='文献库 '+r.files+' 个已扫描 .bib 文件，识别 '+r.entries+' 条，匹配 '+r.matched+' 条，发现 '+r.duplicateKeys+' 个可能重复键、'+r.duplicateDOIs+' 组相同字面 DOI、'+r.duplicateMetadata+' 组题名/作者/年份候选重复（其中 '+r.metadataDoiConflicts+' 组字面 DOI 冲突）。'+(incomplete?'扫描不完整：超限、无法解析或跳过文件，不能判断其余文献是否存在；':'')+(r.unparsed?'无法解析 '+r.unparsed+' 处；':'')+(r.resultsTruncated?'最多显示 200 条；':'')+extra+' 仅检索字面键及部分字段预览，不展开宏，不判断真实编译使用的文献。DOI 筛查仅针对可完整解析的简单字面条目，不联网验证，不自动合并或删除。题名/作者/年份筛查只比较完整简单字面字段，经大小写与空白规范化，不能证明同一文献；不展开宏或重排作者。';
  }else if(kind==='key'){
   const r=lookupProjectKey(items,$('projectQuery').value);
   const labels={label:'标签定义',bib:'文献定义',reference:'标签引用',citation:'文献引用'};
   for(const item of r.results)addIndexRow(item,labels[item.kind]+'：'+item.key,epoch);
   $('projectIndexStatus').textContent='精确键 '+r.key+'：标签定义 '+r.counts.label+'，标签引用 '+r.counts.reference+'，文献定义 '+r.counts.bib+'，文献引用 '+r.counts.citation+'。'+(r.indexTruncated?'索引达到上限，计数不完整；':'')+(r.resultsTruncated?'最多展示 200 条；':'')+extra+' 静态扫描包含未参与编译的文件，不展开宏。';
  }else{
   const {entries,warnings,truncated,warningsTruncated}=indexProject(items);
   for(const item of warnings)addIndexRow(item,item.issue+'：'+item.key,epoch);
   const remaining=Math.max(0,200-warnings.length),defs=entries.filter(x=>x.kind==='label'||x.kind==='bib');
   for(const item of defs.slice(0,remaining))addIndexRow(item,(item.kind==='label'?'标签：':'文献：')+item.key,epoch);
   $('projectIndexStatus').textContent='索引 '+entries.length+' 个字面标签/引用/文献记录；'+(truncated?'达到扫描上限，未判断缺失与重复。':'发现 '+warnings.length+(warningsTruncated?'+':'')+' 条静态风险；')+'展示最多 200 条。'+extra+' 所有已导入 TeX/Bib 文件均参与，不代表真实编译可解析。';
  }
 }catch(e){if(epoch===indexEpoch)$('projectIndexStatus').textContent='检查失败：'+e.message}finally{ioBusy=false;setBusy(false)}
}
$('projectFind').onclick=()=>void runProjectIndex('find');
$('projectKeyLookup').onclick=()=>void runProjectIndex('key');
$('projectIndex').onclick=()=>void runProjectIndex('index');
$('projectBibSearch').onclick=()=>void runProjectIndex('bib');
$('projectBibDuplicates').onclick=()=>void runProjectIndex('bib-duplicates');
$('projectBibDoiDuplicates').onclick=()=>void runProjectIndex('bib-doi-duplicates');
$('projectBibMetadataDuplicates').onclick=()=>void runProjectIndex('bib-metadata-duplicates');
$('projectBibAudit').onclick=()=>void runProjectIndex('bib-audit');
async function readBibFilesStrict(){
 const inputs=[],strict=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true});
 for(const [path,file] of files){
  if(!/\.bib$/i.test(path))continue;
  if(file.size>MAX_MAIN)throw Error('文献文件超过 1 MiB：'+path);
  inputs.push([path,strict.decode(await file.arrayBuffer())]);
 }
 return inputs;
}
$('bibEditApply').onclick=async()=>{
 if(active||ioBusy||composingSource||composingChild)return;
 const target=bibEditTarget;
 if(!target||target.epoch!==indexEpoch){$('projectIndexStatus').textContent='请先检索并选择唯一文献。';return}
 if(editing){$('projectIndexStatus').textContent='请先保存并关闭当前子文件，然后重新检索文献。';return}
 ioBusy=true;setBusy(true);
 try{
  const inputs=await readBibFilesStrict();
  if(target.epoch!==indexEpoch)throw Error('工程已变化，请重新检索。');
  const plan=planBibFieldEdit(inputs,{...target,field:$('bibEditField').value,value:$('bibEditValue').value});
  if(!plan.changed){$('projectIndexStatus').textContent='字段未变化；原文件保持不变。';return}
  const bytes=enc.encode(plan.source);
  if(bytes.length>MAX_MAIN)throw Error('修改后文献文件超过 1 MiB。');
  const next=new Map(files);next.set(plan.path,new File([bytes],plan.path.split('/').at(-1),{type:'text/plain'}));checkProject(next);
  if(!confirm('修改 '+plan.path+' 中 '+plan.key+' 的 '+plan.field+' 字段？\n原值：'+plan.before+'\n新值：'+plan.after+'\n不修改文献键或其他字段。可使用工程撤销。'))return;
  projectHistory.breakGroup();files=next;drawFiles();invalidate();
  $('projectIndexStatus').textContent='已精确修改文献字段，其他源码保持原样。请重新检索和编译核对；可使用工程撤销。';
 }catch(e){$('projectIndexStatus').textContent='文献修改未执行：'+(e?.message||String(e))}
 finally{ioBusy=false;setBusy(false)}
};

$('bibAppendApply').onclick=async()=>{
 if(active||ioBusy||composingSource||composingChild)return;
 if(editing){$('projectIndexStatus').textContent='请先保存并关闭当前子文件，再新增文献。';return}
 const fields={};
 for(const name of ['author','title','year','journal','booktitle','publisher','school','volume','number','pages','doi']){
  fields[name]=$('bibAppend'+name[0].toUpperCase()+name.slice(1)).value;
 }
 const draft={path:$('bibAppendPath').value.trim(),type:$('bibAppendType').value,key:$('bibAppendKey').value.trim(),fields};
 const epoch=indexEpoch;
 ioBusy=true;setBusy(true);
 try{
  draft.path=safePath(draft.path);
  const inputs=await readBibFilesStrict();
  if(epoch!==indexEpoch)throw Error('工程已变化，请重试。');
  const plan=planBibAppend(inputs,draft),bytes=enc.encode(plan.source);
  if(bytes.length>MAX_MAIN)throw Error('追加后文献文件超过 1 MiB。');
  const next=new Map(files);next.set(plan.path,new File([bytes],plan.path.split('/').at(-1),{type:'text/plain'}));checkProject(next);
  if(!confirm((plan.created?'新建文献文件 ':'追加到文献文件 ')+plan.path+'？\n'+plan.entry+'\n不会自动修改主文件的文献配置或引用命令。可使用工程撤销。'))return;
  projectHistory.breakGroup();files=next;drawFiles();invalidate();
  $('projectIndexStatus').textContent='已新增 '+plan.key+' 至 '+plan.path+'。原有文献源码保持原样；请核对文献配置并重新编译。可使用工程撤销。';
 }catch(e){$('projectIndexStatus').textContent='新增文献未执行：'+(e?.message||String(e))}
 finally{ioBusy=false;setBusy(false)}
};
$('bibRenameApply').onclick=async()=>{
 if(active||ioBusy||composingSource||composingChild)return;
 if(editing||$('mode').value!=='tex'){$('projectIndexStatus').textContent='请先保存并关闭子文件，切换到 LaTeX 模式。';return}
 const oldKey=$('bibRenameOld').value.trim(),newKey=$('bibRenameNew').value.trim(),epoch=indexEpoch;
 ioBusy=true;setBusy(true);
 try{
  const main=mainName(),source=$('source').value,inputs=[[main,source]],strict=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true});
  let bytes=enc.encode(source).byteLength;
  if(bytes>MAX_MAIN)throw Error('主文件超过 1 MiB。');
  for(const [path,file] of files){
   if(!textFile(path)&&!/\.(?:aux|bbl|bcf|xml|dtx|ins|lua|latex|log|toc|out|lof|lot|idx|ind|gls)$/i.test(path))continue;
   if(file.size>MAX_MAIN||bytes+file.size>16*MAX_MAIN)throw Error('存在未完整扫描的文本文件：'+path);
   bytes+=file.size;inputs.push([path,strict.decode(await file.arrayBuffer())]);
  }
  if(epoch!==indexEpoch)throw Error('工程已变化，请重试。');
  const plan=planBibKeyRename(inputs,{oldKey,newKey}),next=new Map(files);
  let nextSource=source;
  for(const change of plan.changes){
   const data=enc.encode(change.source);
   if(data.length>MAX_MAIN)throw Error('重命名后文件超过 1 MiB：'+change.path);
   if(change.path===main)nextSource=change.source;
   else next.set(change.path,new File([data],change.path.split('/').at(-1),{type:files.get(change.path).type||'text/plain'}));
  }
  checkProject(next);
  if(!confirm('文献键 '+oldKey+' → '+newKey+'？\n1 个文献定义、'+plan.citations+' 处字面引用、'+plan.changes.length+' 个文件。\n'+plan.changes.slice(0,20).map(x=>x.path+' · '+x.citations+' 处引用').join('\n')+'\n仅静态字面扫描，不展开宏或外部文件。请先备份工程，完成后重新编译核对。可使用工程撤销。'))return;
  projectHistory.breakGroup();files=next;$('source').value=nextSource;drawFiles();invalidate();
  $('projectIndexStatus').textContent='已重命名文献键并同步 '+plan.citations+' 处字面引用。请重新编译核对；可使用工程撤销。';
 }catch(e){$('projectIndexStatus').textContent='重命名未执行：'+(e?.message||String(e))}
 finally{ioBusy=false;setBusy(false)}
};
$('projectReplace').onclick=async()=>{
 if(active||ioBusy||composingSource||composingChild)return;
 ioBusy=true;setBusy(true);
 try{
  const original={source:$('source').value,files:new Map(files),editing,child:$('dependencyText').value};
  const staged=editing?await stageDependencyEdit(files,editing,original.child,checkProject):{files};
  const plan=await planLiteralReplacement(mainName(),original.source,staged.files,textFile,$('projectQuery').value,$('projectReplacement').value);
  if(!plan.count){$('projectIndexStatus').textContent='没有需要替换的内容；未保存或修改任何文件。';return}
  checkProject(plan.files);
  const child=editing?decoder.decode(await plan.files.get(editing).arrayBuffer()):'';
  if(!confirm('确认字面替换 '+plan.count+' 处、'+plan.changedPaths.length+' 个文件？\n'+plan.changedPaths.slice(0,12).join('\n')+'\n包含当前子文件草稿。仅本次会话、下一次修改或切换文件前可整体撤销；建议先导出备份。'))return;
  files=plan.files;$('source').value=plan.source;
  if(editing)$('dependencyText').value=child;
  drawFiles();invalidate();replacementUndo={...original,generation:editGeneration};
  $('projectIndexStatus').textContent='已替换 '+plan.count+' 处；可立即整体撤销。';status('全工程替换完成，请重新编译核对。');
 }catch(e){$('projectIndexStatus').textContent='替换未执行：'+e.message}
 finally{ioBusy=false;setBusy(false)}
};
$('historyUndo').onclick=()=>{if(active||ioBusy||composingSource||composingChild)return;const state=projectHistory.undo();if(state)restoreProjectHistory(state,'已撤销最近一次工程修改。')};
$('historyRedo').onclick=()=>{if(active||ioBusy||composingSource||composingChild)return;const state=projectHistory.redo();if(state)restoreProjectHistory(state,'已重做工程修改。')};
function restoreProjectHistory(state,message){
 historyRestoring=true;
 try{
  idleCompile.cancel();clearReplacementUndo();
  $('source').value=state.source;$('mode').value=state.mode;$('engine').value=state.engine;$('template').value=state.template;$('mainFile').value=state.mainFile;
  fileTabs.clearViews();setHandoff(state.handoff??null);files=new Map(state.files);editing=state.editing&&files.has(state.editing)?state.editing:null;
  $('dependencyEditor').hidden=!editing;$('dependencyText').value=editing?(state.childText??''):'';
  if(editing){$('dependencyName').textContent=editing;$('dependencyEditor').closest('details').open=true}
  clearZip();drawFiles();$('template').disabled=state.mode!=='markdown';invalidate();historyCurrent=captureHistoryState();status(message);$('historyInfo').textContent=message;
 }finally{historyRestoring=false;updateHistoryControls()}
}
$('projectUndo').onclick=()=>{
 if(active||ioBusy||composingSource||composingChild||!canUndoProjectReplacement(replacementUndo,editGeneration,editing))return;
 if(!confirm('撤销最近一次全工程替换，恢复当时的正文、附件及子文件草稿？'))return;
 fileTabs.clearViews();const previous=replacementUndo;files=previous.files;$('source').value=previous.source;
 if(editing)$('dependencyText').value=previous.child;
 drawFiles();invalidate();$('projectIndexStatus').textContent='已整体撤销最近一次替换。';status('已恢复替换前的工程和编辑草稿。');setBusy(false);
};


$('source').value=example;resetProjectHistory();
$('loadStarter').onclick=async()=>{if(active||ioBusy||aiAbort||pendingZip)return;
 const key=$('starterChoice').value;
 if(!confirm('载入新模板会替换当前正文及全部依赖。请先导出重要工程，是否继续？'))return;
 const generation=editGeneration;ioBusy=true;setBusy(true);
 try{
  const s=starter(key),assets=await loadElegantAssets(key);
  if(generation!==editGeneration||composingSource||composingChild)throw Error('模板加载期间工程已变化。');
  const next=new Map([...s.files,...assets].map(([path,source])=>[path,new File([source],path.split('/').at(-1),{type:'text/plain'})]));
  checkProject(next,'main.tex');closeEdit();fileTabs.clear();setHandoff(null);files=next;$('source').value=s.main;$('mainFile').value='main.tex';$('mode').value='tex';$('engine').value=s.engine;$('template').disabled=true;clearZip();drawFiles();invalidate();
  status(assets.length?'已载入原版 Elegant 类文件及许可。仍需真实引擎宏包与字体；请实际编译。':'已载入模板。请检查依赖并实际编译。');
 }catch(e){status(e.message)}finally{ioBusy=false;setBusy(false)}
};
async function checkReferences(plan,job=null){
 const main=plan.name,snapshotFiles=new Map(job?.identity?.files||files),sources=[[main,plan.doc]],unreadable=[];
 for(const path of plan.linkedPaths){
  job?.abort.signal.throwIfAborted();
  const file=snapshotFiles.get(path);
  if(!file)continue;
  try{sources.push([path,decoder.decode(await file.arrayBuffer())])}catch{unreadable.push(path)}
 }
 job?.abort.signal.throwIfAborted();
 if(job&&!resultIsCurrent(job,active,editGeneration))return [];
 const notes=inspectProject(sources,[main,...snapshotFiles.keys()]);
 for(const text of plan.warnings)notes.unshift({file:main,text});
 if(unreadable.length)notes.unshift({file:main,text:'部分依赖无法读取：'+unreadable.slice(0,8).join('、')});
 const root=$('projectNotes');root.replaceChildren();
 for(const item of notes){const li=document.createElement('li');li.textContent=item.file+'：'+item.text;root.append(li)}
 const scope=document.createElement('li');scope.textContent='本次检查主文件和 '+(sources.length-1)+' 个明确引用的子文件或本地宏包；动态路径、条件分支及未引用附件未全面解析。'+(!notes.length?'未发现上述静态风险，不等于编译通过。':'');root.append(scope);
 return notes
}
$('projectCheck').onclick=async()=>{if(active||ioBusy)return;ioBusy=true;setBusy(true);try{if(editing)await commitDependencyBuffer();const p=await prepare(true);checkProject(files);await checkReferences(p);status('静态工程检查完成。请核对提示后编译。')}catch(e){status(e.message)}finally{ioBusy=false;setBusy(false)}};
$('example').onclick=()=>{if(!$('source').value.trim()||confirm('用示例替换当前正文？')){setHandoff(null);$('source').value=$('mode').value==='markdown'?mdExample:example;invalidate()}};
for(const id of ['source','mode','engine','template','mainFile'])$(id).addEventListener(id==='source'||id==='mainFile'?'input':'change',e=>{if(id==='engine'&&handoff?.lua)setHandoff(handoff.advanced?{lua:false,advanced:handoff.advanced}:null);$('template').disabled=!!active||ioBusy||$('mode').value!=='markdown';invalidate(id==='source'?'source':null);if(id==='source'&&!e.isComposing&&!composingSource)queueAutoCompile()});
let revision=null,saveTimer=null,saveQueue=Promise.resolve(),ready=false,dirty=false,sequence=0;
const autoKey='rhmath.latex.autosave.enabled';
function rememberAuto(value){try{localStorage.setItem(autoKey,value?'1':'0')}catch{}}
function preferredAuto(){try{return localStorage.getItem(autoKey)!=='0'}catch{return true}}
const autoStatus=message=>$('saveStatus').textContent=message;
function snapshot(){
 return validateSnapshot({schema:1,settings:settings(),handoff,files:[...files].map(([path,blob])=>({path,blob})),edit:editing?{path:editing,text:$('dependencyText').value}:null});
}
function stopAuto(message){
 $('autoSave').checked=false;clearTimeout(saveTimer);autoStatus(message);
}
function enqueue(action){const work=saveQueue.then(action);saveQueue=work.catch(()=>{});return work}
async function refreshCheckpoints(selected){$('checkpointDiff').textContent='';const rows=await listCheckpoints();const field=$('checkpointList');field.replaceChildren();for(const r of rows){const opt=document.createElement('option');opt.value=r.id;opt.textContent=r.name+' · '+new Date(r.createdAt).toLocaleString('zh-CN')+' · '+(r.bytes/1048576).toFixed(2)+' MiB';field.append(opt)}if(selected&&rows.some(r=>r.id===selected))field.value=selected;$('checkpointStatus').textContent=rows.length+' / 12 份本机副本；不会云同步。'}
async function libraryAction(action){if(active||ioBusy)return;ioBusy=true;setBusy(true);try{await action()}catch(e){$('checkpointStatus').textContent='工程库操作失败：'+e.message}finally{ioBusy=false;setBusy(false)}}
$('checkpointRefresh').onclick=()=>void libraryAction(()=>refreshCheckpoints());
$('checkpointSave').onclick=()=>void libraryAction(async()=>{if(composingSource||composingChild)throw Error('请先完成中文输入。');if(editing)await commitDependencyBuffer();const id=await addCheckpoint($('checkpointName').value,snapshot());await refreshCheckpoints(id);$('checkpointName').value='';$('checkpointStatus').textContent='当前完整工程已另存为独立副本。'});
$('checkpointList').onchange=()=>{$('checkpointDiff').textContent=''};
$('checkpointCompare').onclick=()=>void libraryAction(async()=>{
 const id=$('checkpointList').value;if(!id)throw Error('请选择工程副本。');
 if(composingSource||composingChild)throw Error('请先完成中文输入。');
 const current=snapshot(),previous=await readCheckpoint(id),diff=await compareProjectSnapshots(previous,current);
 const labels={added:'新增',removed:'删除',modified:'修改'};
 const settings={mainFile:'主文件名',mode:'输入模式',engine:'编译引擎',template:'模板',handoff:'高级编译配置'};
 const rows=['方向：所选历史副本 → 当前工程（只读，不恢复、不保存草稿）。',
  diff.main?'主文件正文有变化'+(diff.main.firstLine?'，首个不同文本行 '+diff.main.firstLine:'（换行格式等差异）'):'主文件正文一致。',
  '设置变化：'+(diff.settings.map(k=>settings[k]).join('、')||'无'),
  '附件变化 '+diff.changes.length+' 个：'];
 for(const item of diff.changes)rows.push(labels[item.kind]+' '+item.path+(item.kind==='modified'&&item.firstLine?' · 首个不同文本行 '+item.firstLine:''));
 $('checkpointDiff').textContent=rows.join('\n');$('checkpointStatus').textContent='只读比较完成，当前工程和副本均未修改。';
});
$('checkpointLoad').onclick=()=>void libraryAction(async()=>{const id=$('checkpointList').value;if(!id)throw Error('请选择工程副本。');if(!confirm('打开副本会替换当前编辑工程；请先另存或导出重要修改。是否继续？'))return;clearTimeout(saveTimer);await saveQueue;const data=await readCheckpoint(id);applySnapshot(data);scheduleSave();status('已打开工程副本，请重新编译。');$('checkpointStatus').textContent='副本本身未修改；当前编辑工程可另存新版本。'});
$('checkpointDelete').onclick=()=>void libraryAction(async()=>{const id=$('checkpointList').value;if(!id)throw Error('请选择工程副本。');if(!confirm('永久删除选中的本机副本？当前编辑工程不受影响。'))return;await removeCheckpoint(id);await refreshCheckpoints()});
function scheduleSave(){
 if(!ready)return;
 dirty=true;sequence++;if(!$('autoSave').checked)return;
 clearTimeout(saveTimer);saveTimer=setTimeout(()=>void persist(false),800);autoStatus('有未保存改动…');
}
function persist(manual){
 if(!ready)return Promise.resolve();
 clearTimeout(saveTimer);
 if(!manual&&!$('autoSave').checked)return Promise.resolve();
 let data;const n=sequence;
 try{data=snapshot()}catch(e){autoStatus('未保存：'+e.message+' 请修正或导出 ZIP。');return Promise.resolve()}
 return enqueue(async()=>{
  try{revision=await saveProject(data,revision);if(n===sequence){dirty=false;autoStatus('本机工程已保存 · '+new Date().toLocaleTimeString('zh-CN'))}}
  catch(e){stopAuto('保存失败，自动保存已暂停：'+e.message)}
 });
}
function applySnapshot(raw){
 $('checkpointDiff').textContent='';clearReplacementUndo();idleCompile.cancel();const data=validateSnapshot(raw),s=data.settings;
 for(const id of ['source','mode','engine','template','mainFile'])$(id).value=s[id];setHandoff(data.handoff??null);
 fileTabs.clear();files=new Map(data.files.map(f=>[f.path,new File([f.blob],f.path.split('/').at(-1),{type:f.blob.type})]));
 composingChild=false;editing=null;$('dependencyEditor').hidden=true;$('dependencyText').value='';
 if(data.edit){editing=data.edit.path;$('dependencyName').textContent=editing;$('dependencyText').value=data.edit.text;$('dependencyEditor').hidden=false;$('dependencyEditor').closest('details').open=true}
 clearZip();drawFiles();clearResult();$('template').disabled=s.mode!=='markdown';dirty=false;sequence++;editor?.refresh();resetProjectHistory();
}
$('dependencyText').addEventListener('input',e=>{
 if(!editing)return;
 // Every edit, including while no PDF exists or a previous snapshot is running, invalidates its generation.
 invalidate('child:'+editing);
 $('diagnosticSummary').textContent='子文件草稿已修改；新编译将先校验并保存当前子文件。';
 if(!e.isComposing&&!composingChild)queueAutoCompile();
});
$('autoSave').onchange=()=>{rememberAuto($('autoSave').checked);if($('autoSave').checked){autoStatus('正在保存当前工程…');void persist(true)}else{clearTimeout(saveTimer);autoStatus('自动保存已暂停。可手动保存或导出 ZIP。')}};
$('saveDraft').onclick=()=>void persist(true);
$('restoreDraft').onclick=async()=>{
 if(active||ioBusy)return;if(!confirm('恢复本机工程会替换当前正文及全部依赖。是否继续？'))return;
 ioBusy=true;setBusy(true);clearTimeout(saveTimer);
 try{await saveQueue;const saved=await loadProject();if(!saved)throw Error('没有完整工程备份。');
  revision=saved.revision;applySnapshot(saved);autoStatus('已恢复本机工程及子文件编辑草稿。');status('本机工程已恢复，请重新编译。');
 }catch(e){stopAuto('恢复失败：'+e.message)}finally{ioBusy=false;setBusy(false)}
};
$('clearDraft').onclick=async()=>{
 if(active||ioBusy)return;if(!confirm('删除本机完整工程备份？当前页面内存中的稿件不会删除，但刷新前应导出 ZIP。'))return;
 ioBusy=true;setBusy(true);stopAuto('正在删除本机备份…');rememberAuto(false);
 try{await saveQueue;revision=await deleteProject(revision);localStorage.removeItem(key);autoStatus('已删除本机备份；自动保存已关闭。')}
 catch(e){autoStatus('删除未完成：'+e.message)}finally{ioBusy=false;setBusy(false)}
};
async function initializeStorage(){
 ioBusy=true;setBusy(true);autoStatus('正在检查本机工程…');
 try{
  const saved=await loadProject();
  if(saved){revision=saved.revision;applySnapshot(saved);autoStatus('已自动恢复本机完整工程。')}
  else{
   const legacy=localStorage.getItem(key);
   if(legacy){const s=JSON.parse(legacy);const migrated={schema:1,settings:s,files:[],edit:null};applySnapshot(migrated);autoStatus('已恢复旧版正文草稿；请重新添加附件。')}
   else autoStatus('自动保存已开启；正文及附件仅保存在当前浏览器。');
  }
  $('autoSave').checked=preferredAuto();ready=true;
  if(!$('autoSave').checked)autoStatus('自动保存已关闭；可手动保存或导出 ZIP。');
  if(!saved&&$('autoSave').checked)void persist(true);
 }catch(e){ready=true;stopAuto('本机工程读取失败：'+e.message+' 请先导出 ZIP，避免覆盖旧备份。')}
 finally{try{await refreshCheckpoints()}catch(e){$('checkpointStatus').textContent='本机工程库暂不可用：'+e.message}ioBusy=false;setBusy(false)}
}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'&&dirty&&$('autoSave').checked)void persist(false)});
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=''}});
$('openMain').onchange=async e=>{const f=e.target.files?.[0];e.target.value='';if(!f||active||ioBusy)return;if(f.size>MAX_MAIN){status('主文件超过 1 MiB。');return}try{if(!confirm('打开文件并替换当前正文？'))return;ioBusy=true;setBusy(true);const body=decoder.decode(await f.arrayBuffer());if(new TextEncoder().encode(body).length>MAX_MAIN)throw Error('正文超过 1 MiB。');const mode=/\.(?:md|txt)$/i.test(f.name)?'markdown':'tex';const name=mainFromPath(f.name);checkProject(files,name);setHandoff(null);$('source').value=body;$('mode').value=mode;$('mainFile').value=name;$('template').disabled=mode!=='markdown';invalidate()}catch(err){status(err.message)}finally{ioBusy=false;setBusy(false)}};
for(const id of ['extras','directory'])$(id).onchange=e=>{addFiles(e.target.files,id==='directory');e.target.value=''};
$('clearFiles').onclick=()=>{if(!confirm('清除所有项目依赖？'))return;closeEdit();files.clear();drawFiles();invalidate()};
$('newFile').onclick=()=>{try{if(editing)throw Error('请先保存或关闭当前子文件，再新建。');const path=safePath($('newPath').value.trim());if(!textFile(path))throw Error('请输入受支持的文本文件名，例如 sections/proof.tex。');const next=new Map(files);checkPaths([mainName(),...next.keys(),path]);next.set(path,new File([''],path.split('/').at(-1),{type:'text/plain'}));checkProject(next);files=next;$('newPath').value='';drawFiles();invalidate();openDependency(path)}catch(e){status(e.message)}};
$('closeDependency').onclick=()=>{if(active||ioBusy||composingSource||composingChild)return;if(confirm('关闭子文件编辑？未保存修改会丢失。')){fileTabs.forgetView(editing);closeEdit()}};
async function commitDependencyBuffer(){
 if(!editing)return false;
 const staged=await stageDependencyEdit(files,editing,$('dependencyText').value,checkProject);
 if(staged.changed){files=staged.files;drawFiles();invalidate()}
 return staged.changed;
}
$('saveDependency').onclick=async()=>{if(active||ioBusy)return;if(composingSource||composingChild){status('请先完成中文输入。');return}ioBusy=true;setBusy(true);try{if(!editing)throw Error('未选择子文件');const path=editing,view=captureChildView();const changed=await commitDependencyBuffer();rememberChildView(path,view);closeEdit();status(changed?'子文件已保存至当前工程。':'子文件内容未变，保留原始文件字节（含 BOM/CRLF）。')}catch(e){status(e.message)}finally{ioBusy=false;setBusy(false)}};
function clearZip(applied=false){if(!applied&&aiPending&&aiPending===pendingZip)taskEnd('cancelled','候选已丢弃，未应用。');aiCandidateMain=null;aiPendingTrace=null;aiPending=null;aiPendingGeneration=-1;aiRepairConfig=null;aiPreserveSettings=false;$('aiApply').disabled=true;pendingZip=null;pendingProfile=null;$('zipProfileInfo').textContent='';$('restoreProfile').checked=false;$('profileRestoreRow').hidden=true;$('zipPicker').hidden=true;$('zipMain').replaceChildren();$('applyZip').disabled=true}
$('discardZip').onclick=()=>clearZip();
function stageImport(entries,label){
 const data=readProfile(entries);requireRootProfile(data.profile);entries=data.entries;pendingProfile=data.profile;
 const candidates=importCandidates(entries,pendingProfile,MAX_MAIN,bytes=>decoder.decode(bytes));
 for(const [p] of candidates){const option=document.createElement('option');option.value=p;option.textContent=p;$('zipMain').append(option)}
 $('zipMain').value=pendingProfile?pendingProfile.main:preferredMain(candidates);
 $('profileRestoreRow').hidden=!pendingProfile;
 if(pendingProfile)$('zipProfileInfo').textContent='已识别配置：'+pendingProfile.main+' · '+pendingProfile.engine+' · '+pendingProfile.template+'。'+(pendingProfile.engine==='lualatex'?' 统一模式可恢复 LuaLaTeX；旧模式及不支持的高级流程仍需高级工作台。':'')+(profileScope(pendingProfile)==='main'?' 保留主文件目录编译设置。':'');
 pendingZip=entries;$('zipPicker').hidden=false;status(label+' 已读取。请选择主文件，再确认替换当前工程。');
}
$('importZip').onchange=async e=>{
 const f=e.target.files?.[0];e.target.value='';if(!f||active||ioBusy)return;
 clearZip();ioBusy=true;setBusy(true);
 try{if(f.size>MAX_ARCHIVE)throw Error('ZIP 超过 22 MiB。');status('正在读取 ZIP 工程…');stageImport(rootProject(await unpack(new Uint8Array(await f.arrayBuffer()))),'ZIP 工程')}
 catch(err){clearZip();status('ZIP 导入失败：'+err.message)}finally{ioBusy=false;setBusy(false)}
};
$('importFolder').onchange=async e=>{
 const list=Array.from(e.target.files||[]);e.target.value='';if(!list.length||active||ioBusy)return;
 clearZip();ioBusy=true;setBusy(true);
 try{const items=directoryEntries(list);if(items.length>MAX_FILES+1||items.reduce((n,[,f])=>n+f.size,0)>MAX_MAIN+MAX_EXTRAS)throw Error('工程文件数量或大小超限。');
  const entries=await Promise.all(items.map(async([path,f])=>[path,new Uint8Array(await f.arrayBuffer())]));stageImport(entries,'目录工程');
 }catch(err){clearZip();status('目录导入失败：'+err.message)}finally{ioBusy=false;setBusy(false)}
};
$('zipMain').onchange=()=>{const matches=pendingProfile?.main===$('zipMain').value;if(!matches)$('restoreProfile').checked=false;$('profileRestoreRow').hidden=!matches;};
function showAiPreflight(report){$('aiPreflight').hidden=false;$('aiPreflight').textContent='编译前静态检查：'+report.scannedFiles+' 个源码文件；'+(report.blocked?'存在阻断项':report.requiresReview?'存在待复核项':'未发现所检查的明显问题')+'。\n'+report.findings.map(f=>(f.level==='block'?'阻断':'待核对')+' · '+f.path+'：'+f.message).join('\n')+(report.truncated?'\n报告已截断。':'')+'\n'+report.scope;}
function applyPendingProject(authorizedAi=null){
 if(active||ioBusy||aiAbort)return;try{if(!pendingZip)return;if(aiPending===pendingZip&&(aiPendingGeneration!==editGeneration||composingSource||composingChild)){clearZip();throw Error('生成候选后当前稿件发生变化，已取消旧候选，请重新生成。')}const path=$('zipMain').value;if(aiPending===pendingZip&&path!==aiCandidateMain)throw Error('AI 候选主文件必须与预检时一致；请恢复原主文件选择。');const selection=importSelection(pendingZip,pendingProfile,path,$('restoreProfile').checked,MAX_MAIN,bytes=>decoder.decode(bytes));const source=selection.source,name=mainFromPath(path);const next=new Map(pendingZip.filter(([p])=>p!==path).map(([p,v])=>[p,new File([v],p.split('/').at(-1))]));
  checkPaths([name,...next.keys()]);if(next.size>MAX_FILES||[...next.values()].reduce((s,f)=>s+f.size,0)>MAX_EXTRAS)throw Error('工程依赖超限');
  const preauthorized=authorizedAi!==null&&authorizedAi===aiPending&&authorizedAi===pendingZip&&aiPendingGeneration===editGeneration;
  if(!preauthorized&&!confirm('替换当前主文件及全部依赖？请先备份重要稿件。'+(path!==name?'\n主文件编辑入口将使用 '+name+'，请核对依赖中的原文件名引用。':'')))return;
  const wasAi=aiPending===pendingZip;
  const aiCompile=wasAi&&!aiRepairConfig?.noCompile&&(preauthorized||$('aiAutoCompile').checked||!!aiRepairConfig?.companion||!!aiPendingTrace?.jointOffice);
  const repair=aiCompile?aiRepairConfig:null,trace=wasAi?aiPendingTrace:null;
  const preserve=wasAi&&aiPreserveSettings&&name===mainName();
  const previous=preserve?{engine:$('engine').value,template:$('template').value,handoff}:null;
  const restored=selection.restore?mainProfile(pendingProfile,path,{allowLua:$('unifiedBusytex').checked}):null;
  closeEdit();fileTabs.clear();files=next;$('source').value=source;$('mainFile').value=name;$('mode').value=selection.mode;setHandoff(previous?previous.handoff:restored?handoffFromProfile(pendingProfile):null);$('engine').value=previous?.engine??restored?.engine??'auto';$('template').value=previous?.template??restored?.template??'paper';clearZip(true);drawFiles();setBusy(false);invalidate();status('工程已导入。'+(previous?'已保留原工程编译设置。':restored?'已恢复主站支持的配置。'+restored.warning:'已重置为自动引擎与默认模板，请核对设置。'));if(wasAi){taskStep('apply','已应用候选工程');if(!aiCompile)taskEnd('done','源码已应用；未请求编译。');$('aiUseCurrent').checked=true;$('aiStyle').value='auto';aiNotice('AI 工程已导入，可继续对话修改或下载源码。')}if(aiCompile)void aiCompileWithRepair(repair,trace);return true;
 }catch(e){status('无法导入：'+e.message);if(authorizedAi){taskEnd('failed','应用失败；请检查候选。');aiNotice('一键导入失败：'+e.message)}}
}
$('applyZip').onclick=()=>applyPendingProject();
$('exportZip').onclick=async()=>{
 if(active||ioBusy)return;ioBusy=true;setBusy(true);
 try{if(composingSource||composingChild)throw Error('请先完成中文输入。');if(editing)await commitDependencyBuffer();const s=settings();checkProject(files);const body=enc.encode(s.source);if(body.length>MAX_MAIN)throw Error('主文件超过 1 MiB');const name=s.mode==='markdown'?s.mainFile.replace(/\.tex$/i,'.md'):s.mainFile;
  let entries=[[name,body],...await Promise.all([...files].map(async([p,f])=>[p,new Uint8Array(await f.arrayBuffer())]))];if($('includeProfile').checked)entries=addProfile(entries,portableSettings({main:name,mode:s.mode,engine:s.engine,template:s.template},handoff));else if(handoff&&!confirm('此次 ZIP 不含保留的高级编译配置，仍然导出？'))return;download(pack(entries),s.mainFile.replace(/\.tex$/i,'')+'-project.zip','application/zip');status('已请求下载工程 ZIP（原始正文及全部依赖）。');
 }catch(e){status('ZIP 导出失败：'+e.message)}finally{ioBusy=false;setBusy(false)}
};
async function exportCompileProject(advanced=false){
 if(active||ioBusy)return;ioBusy=true;setBusy(true);
 try{
  if(composingSource||composingChild)throw Error('请先完成中文输入。');
  if(editing)await commitDependencyBuffer();
  checkProject(files);const p=await prepare(true);
  let entries=[[p.name,enc.encode(p.doc)],...await Promise.all([...files].map(async([name,file])=>[name,new Uint8Array(await file.arrayBuffer())]))];
  const settings={main:p.name,mode:'tex',engine:p.engine,template:$('template').value};
  let summary='';
  if(advanced){
   const bytes=new Map(entries),children=[];let skipped=0;
   for(const path of p.linkedPaths){try{children.push(decoder.decode(bytes.get(path)))}catch{skipped++}}
   const suggestion=suggestProjectProfile(p.doc,children),plan=advancedExportSettings(settings,handoff,suggestion),a=plan.settings.advanced;
   summary=[plan.settings.engine,a.collection,a.biber?'Biber':a.bibtex?'BibTeX':'文献工具关闭',a.index?'MakeIndex':'索引关闭',a.scope==='main'?'主文件目录':'工程根目录'].join(' / ');
   const warnings=[...p.warnings,...(skipped?['部分子文件无法读取。']:[]),...(plan.conflict?[plan.preserved?'检测到文献配置冲突，仍保留已确认的高级参数，请在导入后人工核对。':'检测到文献后端冲突，建议清单中关闭文献工具，请在高级版手动选择。']:[])];
   if(!confirm((plan.preserved?'保留已有高级配置：':'静态建议配置：')+'\n'+summary+'\n'+(warnings.length?'注意：'+warnings.join('\n')+'\n':'')+'仅生成本地 ZIP，不上传原稿、不启动编译。确认导出？'))return;
   entries=addProfile(entries,plan.settings);
  }else if($('includeProfile').checked)entries=addProfile(entries,portableSettings(settings,handoff));
  else if(handoff&&!confirm('此次 ZIP 不含保留的高级编译配置，仍然导出？'))return;
  download(pack(entries),p.name.replace(/\.tex$/i,'')+(advanced?'-advanced.zip':'-compile.zip'),'application/zip');
  status('已请求下载'+(advanced?'高级编译工程':'可编译 TeX 工程')+'；'+(p.exact?'完整 TeX 正文原样保留。':'已生成完整 TeX 文档。')+(advanced?'配置：'+summary+'；请在高级版确认恢复配置并实编。':'建议引擎：'+p.engine+'；请在高级编译器核对。'));
 }catch(e){status('导出失败：'+e.message)}finally{ioBusy=false;setBusy(false)}
}
$('exportCompileZip').onclick=()=>void exportCompileProject(false);
$('exportAdvancedZip').onclick=()=>void exportCompileProject(true);

function exportExamEdition(edition){
 if(active||ioBusy)return;
 if(composingSource||composingChild||examComposing){$('examExportInfo').textContent='请先完成中文输入。';return}
 try{
  const title=$('examTitle').value,questions=$('examQuestions').value;
  // Deliberately do not read the answer textarea for a question-only export.
  const solutions=edition==='solutions'?$('examSolutions').value:undefined;
  const entries=examEditionEntries({title,questions,solutions},edition),zip=pack(entries);
  const label=edition==='questions'?'试题版':'解析版';
  download(zip,'RHMath-数学试卷-'+label+'.zip','application/zip');
  $('examExportInfo').textContent='已请求下载'+label+'（'+entries.length+' 个文件）。请导入 ZIP，选择 main.tex，使用 XeLaTeX 编译并核对正文及版面。';
 }catch(e){$('examExportInfo').textContent='导出失败：'+e.message}
}
$('examQuestionsZip').onclick=()=>exportExamEdition('questions');
$('examSolutionsZip').onclick=()=>exportExamEdition('solutions');

const examResults=createExamResultStore();
let examComposing=false;
function renderExamResults(){
 for(const [edition,prefix] of [['questions','examQuestions'],['solutions','examSolutions']]){
  const result=examResults.get(edition);
  $(prefix+'Pdf').disabled=!!active||ioBusy||!result;
  $(prefix+'Result').textContent=result?((result.outcome==='review'?'待复核':'已生成')+' · '+result.bytes.byteLength+' 字节'+(result.warnings.length?' · '+result.warnings.join('、'):'')):'暂无当前版本 PDF';
 }
}
function clearExamPdf(){examResults.clearAll();renderExamResults();$('examCompileLog').textContent=''}
for(const [id,field] of [['examTitle','title'],['examQuestions','questions'],['examSolutions','solutions']]){
 const invalidateExam=()=>{
  examResults.invalidate(field);renderExamResults();$('examCompileLog').textContent='';
  $('examCompileInfo').textContent=field==='solutions'?'解析已更新，试题版结果仍有效。':'标题或试题已更新，请重新编译两版。';
 };
 $(id).addEventListener('compositionstart',()=>{examComposing=true;invalidateExam()});
 $(id).addEventListener('compositionend',()=>{examComposing=false;invalidateExam()});
 $(id).addEventListener('input',invalidateExam);
}
async function compileExam(edition){
 if(active||ioBusy)return;
 if(engineGate.busy){$('examCompileInfo').textContent='上一引擎仍在清理，请稍后重试。';return}
 if(composingSource||composingChild||examComposing){$('examCompileInfo').textContent='请先完成中文输入。';return}
 const input={title:$('examTitle').value,questions:$('examQuestions').value};
 if(edition==='solutions')input.solutions=$('examSolutions').value;
 const token=examResults.begin(edition),label=edition==='questions'?'试题版':'解析版';
 $('examCompileLog').textContent='';
 const job={abort:new AbortController(),timer:null,exam:true,edition,isolated:true};
 active=job;setBusy(true);
 $('examCompileInfo').textContent='正在独立编译'+label+'（XeLaTeX），当前工程及另一版本 PDF 保持不变…';
 job.timer=setTimeout(()=>{if(active===job)stop('试卷编译超时（240 秒）。')},240000);
 try{
  const result=await compileExamEdition(input,edition,{signal:job.abort.signal,isCurrent:()=>active===job&&examResults.current(token),run:payload=>runEngine(job,payload),validPdf:pdfValid,assessLog:assessCompileLog});
  if(active!==job||!examResults.current(token))return;
  $('examCompileLog').textContent=result.log;
  if(result.outcome==='failed'){examResults.clear(edition);$('examCompileInfo').textContent=label+'编译失败：'+result.error+(result.warnings.length?'；'+result.warnings.join('、'):'');return}
  if(!examResults.publish(token,result))return;
  $('examCompileInfo').textContent=label+' PDF 已生成。'+(result.warnings.length?'需复核：'+result.warnings.join('、')+'。':'请核对数学内容、版面及答案隔离。');
 }catch(e){if(active===job){examResults.clear(edition);$('examCompileInfo').textContent='试卷编译未完成：'+(e?.message||String(e))}}
 finally{release(job);if(active===job){active=null;$('engineProgress').textContent='';setBusy(false)}}
}
$('examQuestionsCompile').onclick=()=>void compileExam('questions');
$('examSolutionsCompile').onclick=()=>void compileExam('solutions');
$('examCancel').onclick=()=>{if(active?.exam)stop('试卷编译已取消。')};
for(const [edition,id,label] of [['questions','examQuestionsPdf','试题版'],['solutions','examSolutionsPdf','解析版']]){
 $(id).onclick=()=>{
  const result=examResults.get(edition);
  if(active||ioBusy||!result||examComposing)return;
  download(result.bytes,'RHMath-数学试卷-'+label+'.pdf','application/pdf');
 };
}

function refreshNativeDependencies(){
 const paths=[...files.keys()],summary=nativeDependencySummary(paths),root=$('nativeDependencyList');
 root.replaceChildren();
 for(const [kind,label] of [['packages','私有宏包与类'],['bibliography','私有文献及样式'],['fonts','私有字体资源'],['graphics','根目录绘图源'],['invalid','不支持的 TEXMF 资源']]){
  const li=document.createElement('li');li.textContent=label+'：'+summary[kind].length+' 项'+(summary[kind].length?' · '+summary[kind].join('、'):'');root.append(li);
 }
 $('nativeManifestState').textContent=files.has(NATIVE_MANIFEST)?'已有构建清单：先读取再修改；保存时会明确确认替换。':'尚无构建清单；可生成并保存到当前工程。';
}
let packageCatalog=null,packageBaseline=null,packageOffset=0,packageGeneration=0,packageCatalogRevision=0;
function renderMissingReview(prefix,deps,identity=null){
 const panel=$(prefix),root=$(prefix+'Rows'),button=$(prefix+'Export'),info=$(prefix+'Info');
 root.replaceChildren();button.disabled=true;button.onclick=null;panel.hidden=!deps?.missing?.length;
 if(panel.hidden){panel.open=false;info.textContent='';return}
 const review=nativeMissingPackageReview(deps,packageCatalog);
 const auditByPackage=new Map(matchNativePackageFileAudit(packageFileAudit,packageCatalog).rows.map(row=>[row.name,row]));

 const states={matched:'已匹配安装数据库指纹。',unavailable:'编译结果未提供可用安装数据库。','catalog-required':'请导入本次编译对应的已安装宏包目录。','different-database':'已导入目录与编译时数据库指纹不同，不提出修复候选。'};
 info.textContent=(states[review.status]||'')+' 日志缺失 '+deps.missing.length+' 项，已登记单一修复候选 '+review.repairCandidates.length+' 个；不代表文件一定损坏。';
 const labels={'project-path':'检查工程路径或附件','no-evidence':'未提供归属记录','unmapped':'安装数据库无同名记录','ambiguous':'归属不唯一或已截断','catalog-required':'需要同数据库目录','catalog-conflict':'目录与记录不一致','not-individual':'不是可独立修复的宏包','registered-candidate':'已登记修复候选（仍须人工核查）'};
 for(const row of review.rows){
  const li=document.createElement('li'),audit=row.status==='registered-candidate'?auditByPackage.get(row.packages[0].name):null;
  li.textContent=row.file+'：'+labels[row.status]+(row.packages.length?' · '+row.packages.map(p=>p.name+' r'+p.revision).join('、'):'');
  if(audit)li.textContent+='；目录对应的离线文件审计：'+({present:'发行树文件存在且可读',issues:'发现文件问题',uncovered:'未完整覆盖'})[audit.coverage]+'（不证明本次编译使用该镜像）。';
  const lookup=review.status==='matched'?packageCatalog?.publicationLookup?.rows.find(x=>x.name===row.file):null;
  if(lookup)li.textContent+='；同数据库离线资源探针：'+({resolved:'解析到登记文件','not-found':'未找到','outside-distribution':'发行树外',unreadable:'不可读',unregistered:'未匹配登记',ambiguous:'归属歧义',error:'探针异常'})[lookup.status]+'（不证明本次编译使用该镜像）。';
  root.append(li);
 }
 if(!review.rows.length)for(const file of deps.missing){const li=document.createElement('li');li.textContent=file+'：无法核验宏包归属';root.append(li)}
 button.disabled=false;
 button.onclick=()=>download(JSON.stringify({schema:1,mode:'manual-review-only',...(identity?{project:identity}:{}),tlpdbSha256:deps.packageInventory?.tlpdbSha256??null,catalogStatus:review.status,missing:[...deps.missing],rows:review.rows,repairCandidates:review.repairCandidates,executed:false},null,2),prefix==='nativeLargeMissingReview'?'rhmath-large-missing-package-review.json':'rhmath-missing-package-review.json','application/json');
}
function renderNativeMissingReview(){renderMissingReview('nativeMissingReview',nativeMissingDeps)}
function renderLargeMissingReview(){renderMissingReview('nativeLargeMissingReview',largeMissingDeps,largeDiagnosticIdentity)}
let packageFileAudit=null,packageAuditGeneration=0;
function renderPackageFileAudit(){
 const root=$('nativePackageAuditRows'),info=$('nativePackageAuditInfo');
 root.replaceChildren();$('nativePackageAuditClear').disabled=!packageFileAudit;
 const match=matchNativePackageFileAudit(packageFileAudit,packageCatalog);
 if(match.status!=='matched'){
  info.textContent=({empty:'尚未导入运行文件审计。','catalog-required':'请导入与审计报告对应的宏包目录。','different-environment':'审计与当前目录镜像或数据库指纹不同；不显示为当前目录的证据。','catalog-conflict':'审计包名、分类或修订号与当前目录不一致。'})[match.status];return;
 }
 const counts=match.counts;
 info.textContent='镜像及数据库已匹配；发行树文件存在且可读 '+counts.present+' 包，发现问题 '+counts.issues+' 包，未完整覆盖 '+counts.uncovered+' 包。仅为离线导入报告，不验证文件内容或当前服务。';
 if(match.distribution){
  const d=match.distribution,c=d.counts;
  info.textContent+=' 全发行版巡检：已审计 '+c.audited+'/'+c.packages+' 包，失败 '+c.failed+' 包；发行树文件 '+c.present+'/'+c.distributionRunfiles+'，范围外 '+c.otherRunfiles+'；'+(d.distributionPresencePassed?'已覆盖的发行树文件存在性通过（不等于完整兼容）':'未通过或未完成')+'。';
  if(match.failedPackages.length){const li=document.createElement('li');li.textContent='未成功审计：'+match.failedPackages.slice(0,30).join('、')+(match.failedPackages.length>30?'（仅显示前 30 包）':'');root.append(li)}
 }
 const reasonLabels={missing:'缺失',outside:'越界',nonregular:'非普通文件',unreadable:'不可读'};
 const ordered=match.distribution?[...match.rows].sort((a,b)=>({issues:0,uncovered:1,present:2})[a.coverage]-({issues:0,uncovered:1,present:2})[b.coverage]):match.rows;
 if(ordered.length>100){const li=document.createElement('li');li.textContent='详情仅显示前 100 包（问题优先）；其余包请通过宏包目录搜索。';root.append(li)}
 for(const row of ordered.slice(0,100)){
  const item=document.createElement('li');
  item.textContent=row.name+' r'+row.revision+'：'+({present:'发行树运行文件存在且可读',issues:'存在文件问题',uncovered:'未完整覆盖'})[row.coverage]+' · '+row.present+'/'+row.distributionRunfiles+' 个发行树运行文件'+(row.otherRunfiles?'；发行树外未覆盖 '+row.otherRunfiles+' 个':'')+'；'+Object.entries(row.problems).filter(([,n])=>n).map(([k,n])=>reasonLabels[k]+' '+n).join('、');
  if(row.examples.length||row.omitted){
   const examples=document.createElement('ul');
   for(const example of row.examples){const li=document.createElement('li');li.textContent=reasonLabels[example.reason]+'：'+example.path;examples.append(li)}
   if(row.omitted){const li=document.createElement('li');li.textContent='另有 '+row.omitted+' 个问题未列出。';examples.append(li)}
   item.append(examples);
  }
  root.append(item);
 }
}
$('nativePackageAuditImport').onchange=async()=>{
 const epoch=++packageAuditGeneration,file=$('nativePackageAuditImport').files?.[0];$('nativePackageAuditImport').value='';if(!file)return;
 try{
  if(file.size>PACKAGE_AUDIT_MAX_BYTES)throw Error('宏包文件审计报告超过 32 MiB。');
  const report=parseNativePackageFileAudit(new Uint8Array(await file.arrayBuffer()));
  if(epoch!==packageAuditGeneration)return;
  packageFileAudit=report;renderPackageCatalog();
 }catch(e){if(epoch===packageAuditGeneration)$('nativePackageAuditInfo').textContent='导入失败：'+e.message+(packageFileAudit?'；保留之前的审计报告。':'')}
};
$('nativePackageAuditClear').onclick=()=>{packageAuditGeneration++;packageFileAudit=null;renderPackageCatalog()};
function renderPublicationLookup(){
 const info=$('nativePublicationLookupInfo'),root=$('nativePublicationLookupRows');
 root.replaceChildren();
 const lookup=packageCatalog?.publicationLookup;
 if(!lookup){info.textContent='尚未导入中文数学出版资源解析报告。';return}
 const rows=lookup.rows,passed=rows.filter(x=>x.status==='resolved').length;
 info.textContent='XeLaTeX / BibTeX 固定资源探针：'+passed+'/'+rows.length+' 项匹配发行树登记且可读文件。各模板为可选方案，不要求同时安装；此证据仅属于导入的离线镜像，不代表当前编译服务或整篇文稿通过。';
 const labels={resolved:'解析到登记文件','not-found':'未找到','outside-distribution':'发行树外','unreadable':'不可读','unregistered':'未匹配登记文件',ambiguous:'归属歧义',error:'探针异常'};
 for(const row of rows){
  const li=document.createElement('li');
  li.textContent=row.name+' · '+row.program+' · '+labels[row.status]+(row.status==='resolved'?' · '+row.package+' r'+row.revision+' · '+row.path:'');
  root.append(li);
 }
}
function renderPackageCatalog(){
 renderPublicationLookup();
 renderPackageFileAudit();
 renderNativeMissingReview();renderLargeMissingReview();
 const enabled=!!packageCatalog;
 for(const id of ['nativePackageQuery','nativePackageCategory','nativePackageBaseline'])$(id).disabled=!enabled;
 $('nativePackageRows').replaceChildren();$('nativePackageDiffRows').replaceChildren();
 if(!enabled){
  $('nativePackagePage').textContent='';$('nativePackagePrev').disabled=true;$('nativePackageNext').disabled=true;$('nativePackageDiffInfo').textContent='尚无比较基准。';return;
 }
 const r=searchNativePackages(packageCatalog,$('nativePackageQuery').value,$('nativePackageCategory').value,packageOffset);
 const matchedAudit=matchNativePackageFileAudit(packageFileAudit,packageCatalog);
 const audited=new Map(matchedAudit.rows.map(row=>[row.name,row.coverage]));
 for(const name of matchedAudit.failedPackages||[])audited.set(name,'failed');
 const auditLabels={present:'离线文件检查通过',issues:'离线文件检查有问题',uncovered:'离线文件检查未完整覆盖',failed:'巡检未成功'};
 for(const row of r.rows){const li=document.createElement('li');li.textContent=row.name+' · r'+row.revision+' · '+row.category+(audited.has(row.name)?' · '+auditLabels[audited.get(row.name)]:'');$('nativePackageRows').append(li)}
 $('nativePackagePage').textContent=r.total?'显示 '+(packageOffset+1)+'–'+(packageOffset+r.rows.length)+' / '+r.total+' 项':'无匹配宏包';
 $('nativePackagePrev').disabled=packageOffset===0;$('nativePackageNext').disabled=packageOffset+100>=r.total;
 if(!packageBaseline){$('nativePackageDiffInfo').textContent='尚无比较基准。';return}
 const d=compareNativePackageCatalogs(packageBaseline,packageCatalog),c=d.counts;
 $('nativePackageDiffInfo').textContent='基准镜像 '+packageBaseline.imageId+'；数据库'+(d.sameDatabase?'相同':'不同')+'；镜像'+(d.sameImage?'相同':'不同')+'。新增 '+c.added+'，移除 '+c.removed+'，修订号升高 '+c.updated+'，降低 '+c.downgraded+'，仅分类变更 '+c.categoryChanged+'。'+(d.omitted?'仅显示前 100 项，另有 '+d.omitted+' 项。':'')+' 修订差异不代表兼容性已验证。';
 const labels={added:'新增',removed:'移除',updated:'修订号升高',downgraded:'修订号降低',categoryChanged:'分类变更'};
 for(const row of d.rows){const li=document.createElement('li');li.textContent=labels[row.change]+' '+row.name+'：'+(row.previous?'r'+row.previous.revision+' '+row.previous.category:'无')+' → '+(row.current?'r'+row.current.revision+' '+row.current.category:'无');$('nativePackageDiffRows').append(li)}
}
$('nativePackageImport').onchange=async()=>{
 const epoch=++packageGeneration,file=$('nativePackageImport').files?.[0];$('nativePackageImport').value='';if(!file)return;
 try{
  if(file.size>PACKAGE_CATALOG_MAX_BYTES)throw Error('宏包目录超过 32 MiB。');
  const r=parseNativePackageCatalog(new Uint8Array(await file.arrayBuffer()));if(epoch!==packageGeneration)return;
  packageCatalog=r;packageCatalogRevision++;packageOffset=0;$('nativePackageQuery').value='';
  const select=$('nativePackageCategory');select.replaceChildren(new Option('全部',''));
  for(const category of [...new Set(r.packages.map(p=>p.category))].sort())select.add(new Option(category,category));
  $('nativePackageInfo').textContent='镜像 '+r.imageId+'；安装数据库 SHA-256：'+r.tlpdbSha256+'；登记 '+r.packages.length+' 项（含集合与方案）。'+(r.resources?'发行树资源 '+r.resources.length+' 项，其中可读 '+r.resources.filter(x=>x.present).length+' 项。':'未导入实际资源索引。')+'仅为导入报告。';
  renderPackageCatalog();
 }catch(e){if(epoch===packageGeneration)$('nativePackageInfo').textContent='导入失败：'+e.message+(packageCatalog?'；保留之前的目录。':'')}
};
for(const id of ['nativePackageQuery','nativePackageCategory'])$(id).addEventListener(id==='nativePackageQuery'?'input':'change',()=>{packageOffset=0;renderPackageCatalog()});
$('nativePackagePrev').onclick=()=>{packageOffset=Math.max(0,packageOffset-100);renderPackageCatalog()};
$('nativePackageNext').onclick=()=>{packageOffset+=100;renderPackageCatalog()};
$('nativePackageBaseline').onclick=()=>{if(packageCatalog){packageBaseline=packageCatalog;renderPackageCatalog()}};
$('nativePackageClear').onclick=()=>{packageGeneration++;packageCatalogRevision++;packageCatalog=null;packageBaseline=null;packageOffset=0;$('nativePackageQuery').value='';$('nativePackageCategory').replaceChildren(new Option('全部',''));$('nativePackageInfo').textContent='尚未导入宏包目录。';renderPackageCatalog()};

let nativeFontCatalog=null,nativeFontOffset=0,nativeFontGeneration=0;
const nativeFontProbeLabels={texlive:'TeX Live 发行树中找到', 'other-tree':'其他字体树中找到',missing:'未找到',unavailable:'查询失败'};
function renderNativeFonts(){
 const enabled=!!nativeFontCatalog;
 for(const id of ['nativeFontQuery','nativeFontScope','nativeFontClear'])$(id).disabled=!enabled;
 $('nativeFontRows').replaceChildren();
 if(!enabled){$('nativeFontPage').textContent='';$('nativeFontPrev').disabled=true;$('nativeFontNext').disabled=true;return}
 const result=searchNativeFonts(nativeFontCatalog,$('nativeFontQuery').value,$('nativeFontScope').value,nativeFontOffset);
 const fragment=document.createDocumentFragment();
 for(const row of result.rows){
  const item=document.createElement('li');
  item.textContent=row.kind==='probe'?row.name+' — '+nativeFontProbeLabels[row.detail]:row.name+' — '+row.detail;
  fragment.append(item);
 }
 $('nativeFontRows').append(fragment);
 $('nativeFontPage').textContent=result.total?'显示 '+(nativeFontOffset+1)+'–'+(nativeFontOffset+result.rows.length)+' / '+result.total+' 项':'无匹配结果';
 $('nativeFontPrev').disabled=nativeFontOffset===0;
 $('nativeFontNext').disabled=nativeFontOffset+100>=result.total;
}
$('nativeFontImport').onchange=async()=>{
 const generation=++nativeFontGeneration,file=$('nativeFontImport').files?.[0];
 $('nativeFontImport').value='';
 if(!file)return;
 try{
  if(file.size>FONT_CATALOG_MAX_BYTES)throw Error('字体目录超出 32 MiB 限额。');
  const catalog=parseNativeFontCatalog(new Uint8Array(await file.arrayBuffer()));
  if(generation!==nativeFontGeneration)return;
  nativeFontCatalog=catalog;nativeFontOffset=0;$('nativeFontQuery').value='';$('nativeFontScope').value='all';
  $('nativeFontInfo').textContent='目录镜像：'+catalog.imageId+'；TeX Live 文件 '+catalog.texliveFiles.length+' 项（省略 '+catalog.texliveOmitted+'）；Fontconfig 字体面 '+catalog.fontconfigFaces.length+' 项（省略 '+catalog.fontconfigOmitted+'）；探针 '+catalog.fontProbes.length+' 项。仅为导入的离线报告，不验证来源或当前服务。';
  renderNativeFonts();
 }catch(e){if(generation===nativeFontGeneration)$('nativeFontInfo').textContent='导入失败：'+e.message+(nativeFontCatalog?'；保留之前已导入的目录。':'');}
};
for(const id of ['nativeFontQuery','nativeFontScope'])$(id).addEventListener(id==='nativeFontQuery'?'input':'change',()=>{nativeFontOffset=0;renderNativeFonts()});
$('nativeFontPrev').onclick=()=>{nativeFontOffset=Math.max(0,nativeFontOffset-100);renderNativeFonts()};
$('nativeFontNext').onclick=()=>{nativeFontOffset+=100;renderNativeFonts()};
$('nativeFontClear').onclick=()=>{nativeFontGeneration++;nativeFontCatalog=null;nativeFontOffset=0;$('nativeFontQuery').value='';$('nativeFontScope').value='all';$('nativeFontInfo').textContent='尚未导入字体目录。';renderNativeFonts()};

let fontSampleGeneration=0,fontSamplePdf=null;
function resetFontSample(){
 fontSampleGeneration++;fontSamplePdf=null;$('nativeFontSamplePdf').disabled=true;
 $('nativeFontSampleRows').replaceChildren();$('nativeFontSampleInfo').textContent='尚未检查当前样张。';
}
$('nativeFontSampleProfile').onchange=resetFontSample;
$('nativeFontSampleExtra').oninput=resetFontSample;
function fontSampleSource(){return nativeFontSample($('nativeFontSampleProfile').value,$('nativeFontSampleExtra').value)}
$('nativeFontSampleExport').onclick=()=>{
 try{const source=fontSampleSource();download(pack([['main.tex',enc.encode(source)]]),'rhmath-font-sample.zip','application/zip');$('nativeFontSampleInfo').textContent='已请求下载独立样张工程；使用 XeLaTeX 原生编译后导入结果。';}
 catch(e){$('nativeFontSampleInfo').textContent=e.message}
};
$('nativeFontSampleImport').onchange=async()=>{
 const file=$('nativeFontSampleImport').files?.[0];$('nativeFontSampleImport').value='';if(!file)return;
 resetFontSample();const generation=fontSampleGeneration;
 try{
  if(file.size>124*1024*1024)throw Error('样张结果超限。');
  const source=fontSampleSource(),projectSha256=await nativeFingerprint([['main.tex',enc.encode(source)]]);
  const result=await readNativeResult(new Uint8Array(await file.arrayBuffer()),{main:'main.tex',engine:'xelatex',projectSha256});
  if(generation!==fontSampleGeneration)return;
  const coverage=nativeFontCoverage(source,result.log);
  const fragment=document.createDocumentFragment();
  for(const row of coverage.rows){const li=document.createElement('li');li.textContent=row.codepoint+' — '+({PRESENT:'字体面存在该字形',MISSING:'字体面缺少该字形',UNVERIFIED:'未取得证据'}[row.status]);fragment.append(li)}
  $('nativeFontSampleRows').append(fragment);
  fontSamplePdf=result.pdf;$('nativeFontSamplePdf').disabled=!fontSamplePdf;
  $('nativeFontSampleInfo').textContent='原生结果：'+result.status+'；'+(coverage.complete?'已取得全部码位日志标记。':'检测不完整，请检查原始编译日志。')+' 仅接受信任的结果来源；摘要匹配不等于签名。';
 }catch(e){if(generation===fontSampleGeneration)$('nativeFontSampleInfo').textContent='样张结果导入失败：'+e.message}
};
$('nativeFontSamplePdf').onclick=()=>{if(fontSamplePdf)download(fontSamplePdf,'rhmath-font-sample.pdf','application/pdf')};

$('nativeConfigLoad').onclick=async()=>{
 if(active||ioBusy)return;ioBusy=true;setBusy(true);
 try{
  if(editing)await commitDependencyBuffer();
  const file=files.get(NATIVE_MANIFEST);
  let spec={schema:1,index:'makeindex',graphics:[]};
  if(file){
   if(file.size>16384)throw Error('构建清单超过 16 KiB。');
   const parsed=JSON.parse(decoder.decode(await file.arrayBuffer()));
   if(!parsed||parsed.schema!==1||Object.keys(parsed).some(k=>!['schema','index','graphics','glossaries','minted','tlpdbSha256'].includes(k)))throw Error('现有清单格式不支持；请在子文件编辑器中核对，不自动覆盖。');
   spec=nativeBuildConfig(parsed.index??'makeindex',parsed.graphics??[],[...files.keys()],mainName(),parsed.glossaries??false,parsed.minted??false,parsed.tlpdbSha256);
  }
  $('nativeIndexMode').value=spec.index;
  $('nativeGlossaries').checked=spec.glossaries===true;
  $('nativeMinted').checked=spec.minted===true;
  $('nativeEnvironmentLock').value=spec.tlpdbSha256??'';
  $('nativeGraphics').value=spec.graphics.map(x=>x.source).join('\n');
  $('nativeConfigInfo').textContent='已读取配置；修改后须点击保存，尚未变更工程。';
 }catch(e){$('nativeConfigInfo').textContent=e.message}finally{ioBusy=false;setBusy(false)}
};
$('nativeConfigSave').onclick=async()=>{
 if(active||ioBusy)return;ioBusy=true;setBusy(true);
 try{
  if(editing)await commitDependencyBuffer();
  const rows=$('nativeGraphics').value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean).map(nativeGraphicRow);
  const spec=nativeBuildConfig($('nativeIndexMode').value,rows,[...files.keys()],mainName(),$('nativeGlossaries').checked,$('nativeMinted').checked,$('nativeEnvironmentLock').value.trim()||undefined);
  if(files.has(NATIVE_MANIFEST)&&!confirm('替换已有 rhmath-native-build.json？建议先导出工程备份。'))return;
  const next=new Map(files);
  next.set(NATIVE_MANIFEST,new File([JSON.stringify(spec,null,2)+'\n'],NATIVE_MANIFEST,{type:'application/json'}));
  checkProject(next);
  if(editing===NATIVE_MANIFEST)closeEdit();
  files=next;drawFiles();invalidate();
  $('nativeConfigInfo').textContent='构建配置已保存为工程文件，随 ZIP 导出并纳入原生编译摘要。';
 }catch(e){$('nativeConfigInfo').textContent=e.message}finally{ioBusy=false;setBusy(false)}
};

async function nativeSnapshot(){
 if(composingSource||composingChild)throw Error('请先完成中文输入。');
 if(editing)await commitDependencyBuffer();
 checkProject(files);const p=await prepare(true,$('nativeEngine').value);
 const entries=[[p.name,enc.encode(p.doc)],...await Promise.all([...files].map(async([name,file])=>[name,new Uint8Array(await file.arrayBuffer())]))];
 nativeProjectCheck(entries,p.name,p.engine);
 const manifest=entries.find(([name])=>name===NATIVE_MANIFEST)?.[1];
 const config=nativeManifestConfig(manifest,entries.map(([name])=>name),p.name,p.engine);
 const snapshot=await nativeFileSnapshot(entries);
 return {p,entries,snapshot,expected:{main:p.name,engine:p.engine,projectSha256:snapshot.projectSha256,...config}};
}
$('nativeExport').onclick=async()=>{
 if(active||ioBusy)return;ioBusy=true;setBusy(true);
 try{
  const {p,entries,expected}=await nativeSnapshot();
  download(pack(entries),p.name.replace(/\.tex$/i,'')+'-native.zip','application/zip');
  $('nativeInfo').textContent='原生编译参数：--engine '+expected.engine+' --main '+expected.main+'。工程摘要：'+expected.projectSha256+'。请使用 schema 2 原生容器编译并导入结果 ZIP。未上传工程。';
  status('已请求下载原生 TeX 工程 ZIP。');
 }catch(e){status('原生工程导出失败：'+e.message)}finally{ioBusy=false;setBusy(false)}
};
// Ordinary and large results have independent evidence and import epochs.
function resetPublication(prefix,pdf=null,automatic=null){
 const state=publicationStates.get(prefix);
 state.epoch++;state.pdf=pdf;state.report=null;state.automatic=automatic;
 const panel=$(prefix);panel.hidden=!pdf;panel.open=!!pdf&&!!automatic;
 const reasons={timeout:'检查超时','tool-unavailable':'工具不可用或执行失败','invalid-output':'工具返回内容无效'};
 $(prefix+'AutoInfo').textContent=!pdf?'':!automatic?'旧版结果未提供自动预检。':automatic.status==='unavailable'?'原生自动预检未完成：'+reasons[automatic.reason]+'。PDF 仍可下载，不能视为出版预检通过。':'原生自动预检（PDF 指纹匹配）：'+automatic.pages+' 页；字体嵌入 '+automatic.embeddedFonts+'/'+automatic.fontRecords+'；'+automatic.fontsWithoutExplicitUnicodeMap+' 个字体记录无显式 Unicode 映射。'+(automatic.embeddingPassed?'已发现字体均嵌入。':'字体嵌入需复核。')+' 未检查指定文本、数学正确性或完整版面。';
 $(prefix+'Import').value='';$(prefix+'Clear').disabled=true;
 $(prefix+'Rows').replaceChildren();
 $(prefix+'Info').textContent=pdf?'请导入针对当前下载 PDF 生成的离线预检报告。':'';
}
function renderPublication(prefix){
 const state=publicationStates.get(prefix),r=state.report,root=$(prefix+'Rows');
 root.replaceChildren();$(prefix+'Clear').disabled=!r;
 if(!r)return;
 const labels={'page-count':'页数不符','font-embedding':'字体未全部嵌入或未发现字体','text-markers':'指定文本标记缺失','explicit-unicode-maps':'显式 Unicode 映射不足'};
 const embedded=r.fonts.filter(f=>f.embedded).length;
 $(prefix+'Info').textContent='当前 PDF SHA-256 已匹配；报告'+(r.passed?'通过所选预检':'未通过所选预检')+'。'+r.pages+' 页'+(r.expectedPages!==null?'（预期 '+r.expectedPages+' 页）':'')+'；字体嵌入 '+embedded+'/'+r.fonts.length+'；'+r.fontsWithoutExplicitUnicodeMap+' 个字体记录无显式 Unicode 映射（'+(r.requireExplicitUnicodeMaps?'严格要求':'非强制')+'）；文本标记 '+(r.markersChecked-r.missingMarkerPositions.length)+'/'+r.markersChecked+'。仅为离线报告，不保证全文内容或版面正确。';
 const append=text=>{const li=document.createElement('li');li.textContent=text;root.append(li)};
 if(r.blockers.length)append('未通过项：'+r.blockers.map(k=>labels[k]).join('、'));
 if(r.missingMarkerPositions.length)append('缺失标记序号：'+r.missingMarkerPositions.join('、'));
 if(!r.markersChecked)append('未指定文本标记，不能据此判断文本提取质量。');
 for(const f of r.fonts.slice(0,100))append(f.name+'：'+(f.embedded?'已嵌入':'未嵌入')+'；'+(f.subset?'子集':'非子集')+'；'+(f.explicitUnicodeMap?'有显式 Unicode 映射':'无显式 Unicode 映射'));
 if(r.fonts.length>100)append('仅展示前 100 个字体记录，其余 '+(r.fonts.length-100)+' 个请查看原始报告。');
}
for(const prefix of publicationStates.keys()){
 $(prefix+'Import').onchange=async()=>{
  const state=publicationStates.get(prefix),pdf=state.pdf,epoch=++state.epoch,file=$(prefix+'Import').files?.[0];
  $(prefix+'Import').value='';
  if(!file||!pdf)return;
  try{
   if(file.size>PUBLICATION_AUDIT_MAX_BYTES)throw Error('PDF 出版预检报告超过 4 MiB。');
   const report=parseNativePublicationAudit(new Uint8Array(await file.arrayBuffer()));
   if(state.epoch!==epoch||state.pdf!==pdf)return;
   await matchNativePublicationAudit(report,pdf);
   if(state.epoch!==epoch||state.pdf!==pdf)return;
   state.report=report;renderPublication(prefix);
  }catch(e){
   if(state.epoch===epoch&&state.pdf===pdf)$(prefix+'Info').textContent='预检报告导入失败：'+e.message+(state.report?'；保留上次匹配报告及列表。':'');
  }
 };
 $(prefix+'Clear').onclick=()=>{
  const state=publicationStates.get(prefix);
  resetPublication(prefix,state.pdf,state.automatic);
  if(state.pdf)$(prefix).open=true;
 };
}
function publishNativeResult(result,p,decoded={raw:null,warning:''}){
  clearResult();lastCompile=null;
  showLog(result.log,p.doc,result.pdf?'':'原生编译未生成有效 PDF；退出码 '+result.exitCode);
  showAdvice('',result.log);
  const build=logExcerpt(result.buildLog,400000).text;
  if(build){$('nativeBuildLog').textContent='[原生 latexmk 构建日志（独立节选）]\n'+build;logDownloadText+='\n\n'+$('nativeBuildLog').textContent;$('downloadLog').disabled=false}
  $('logDetails').open=true;
  const deps=result.dependencies;
  if(deps){
   const counts={project:0,generated:0,texlive:0};
   for(const e of deps.entries)counts[e.kind]++;
   $('nativeDependencyReportInfo').textContent=(deps.recorder==='present'?'TeX 最后一轮文件访问记录：工程 '+counts.project+' 项，生成文件 '+counts.generated+' 项，TeX Live '+counts.texlive+' 项，外部路径仅计数 '+deps.externalInputs+' 项，省略 '+deps.omitted+' 项。':'本次无可读取的 TeX recorder 记录。')+(deps.missing.length?' 日志提示缺失文件：'+deps.missing.join('、')+'。':'')+(deps.packageInventory?(deps.packageInventory.status==='available'?' 已识别安装宏包 '+deps.packageInventory.packages.length+' 个（修订号见 JSON），未归属 '+deps.packageInventory.unmapped+' 项，歧义 '+deps.packageInventory.ambiguous+' 项；安装数据库 SHA-256：'+deps.packageInventory.tlpdbSha256+'。':' 无可核验的官方安装宏包数据库。'):'')+' 不包含外部工具的完整依赖，也不是版本锁定文件。';
   if(deps.packageInventory?.missingCandidates?.length){
    const rows=deps.packageInventory.missingCandidates.map(row=>row.file+'：'+(row.packages.length?row.packages.map(pkg=>pkg.name+' (r'+pkg.revision+')').join('、')+(row.truncated?'（仅显示前 8 项）':''):'当前安装数据库未登记同名运行文件'));
    $('nativeDependencyReportInfo').textContent+=' 安装数据库同名文件候选：'+rows.join('；')+'。仅为已登记宏包候选，不代表文件实际存在或可被引擎找到；不自动安装。';
   }
   const font=deps.fontDiagnostics;
   if(font){
    $('nativeDependencyReportInfo').textContent+=font.status==='unavailable'?' 本次无可读取的字体诊断日志。':' 字体诊断：缺字警告 '+font.missingGlyphs+' 次，字体错误标记 '+font.fontErrors+' 次，字体替代警告 '+font.substitutions+' 次。'+(font.codepoints.length?' 缺字码位（最多 64 项）：'+font.codepoints.join('、')+'。':'')+(font.fontNames.length?' 未找到的字体名称（最多 32 项）：'+font.fontNames.join('、')+'。':'')+' 仅为日志证据，零警告不保证字体覆盖完整。';
   }
   if(result.timing){
    const v=result.timing,sec=n=>(n/1000).toFixed(2)+' 秒';
    const names={graphics:'绘图预处理',latexmk:'latexmk',glossary:'术语表'};
    $('nativeDependencyReportInfo').textContent+=' 原生阶段耗时：合计 '+sec(v.elapsedMs)+'；准备 '+sec(v.prepareMs)+'，构建 '+sec(v.buildMs)+'，结果核验 '+sec(v.reviewMs)+'。'+Object.entries(v.commands).map(([k,row])=>names[k]+' '+row.runs+' 次（'+sec(row.ms)+'）').join('；')+'。不含容器启动、工具启动审计、上传、ZIP 打包及下载；缓存复用时为原编译耗时。';
   }
   nativeMissingDeps=deps;renderNativeMissingReview();
   $('nativeDependencyReport').hidden=false;
   $('nativeDependencyReport').onclick=()=>download(JSON.stringify(deps,null,2),p.name.replace(/\.tex$/i,'')+'-dependencies.json','application/json');
  }
  if(result.pdf){
   const quality=assessCompileLog(result.log,'');
   displayPdf(result.pdf,p.name,p.engine==='latex-dvips'?null:decoded.raw,{name:p.name,doc:p.doc,files:new Map(files)});
   resetPublication('nativePublication',result.pdf,result.publicationPreflight);
   if(p.engine==='latex-dvips')$('syncInfo').textContent='传统 DVI/PostScript 流程的坐标未经 PDF 验证，暂不启用双向定位；原始 SyncTeX 保留在结果 ZIP。';
   else if(decoded.warning)$('syncInfo').textContent=decoded.warning;
   status('已导入原生 TeX Live 2026 PDF（工程摘要匹配，未在浏览器重新编译）'+(result.status==='review'||!quality.reusable?'；日志待人工核验。':'。'));
   $('nativeInfo').textContent='原生结果已匹配当前工程。'+(nativeBuildEvidence(result)?nativeBuildEvidence(result)+' ':'')+(result.fileReadPolicy==='r'?'LuaLaTeX 已启用隔离容器内字体绝对路径读取兼容策略。':'')+(result.classicPipelineVerified?'LaTeX → DVI → PostScript → PDF 链路已核验。':'')+(result.mintedEnabled?(result.mintedVerified?'Minted 受限高亮及新缓存已核验。':'Minted 未取得默认新高亮缓存，需人工核验。'):'')+(p.engine==='latex-dvips'?'传统流程仅保留原始 SyncTeX，不启用双向定位。':result.hasSync?'原始 SyncTeX 保留在结果 ZIP；仅对匹配源码和受支持坐标提供近似双向定位。':'本次未返回 SyncTeX。')+(result.auxiliaryInfo?' 构建辅助记录 '+result.auxiliaryInfo.files+' 个文件，省略 '+result.auxiliaryInfo.omitted+' 个；仅供检查，不可作为编译输入。':'')+' 此 PDF 不进入 WASM 编译缓存。';
  }else{status('已导入原生编译失败记录：'+result.status+'，退出码 '+result.exitCode+'。');$('nativeInfo').textContent='原生失败记录已匹配当前工程；请核对日志后重新编译。'}
}
$('nativeImport').onchange=async()=>{
 const file=$('nativeImport').files?.[0];$('nativeImport').value='';
 if(!file||active||ioBusy)return;
 if(file.size>124*1024*1024){status('原生结果 ZIP 超限。');return}
 if(!confirm('仅导入来自您信任的本机原生编译器的结果 ZIP。工程摘要能核对输入一致性，但不是签名，也不能证明文件来源。继续？'))return;
 ioBusy=true;setBusy(true);
 try{
  const {p,expected}=await nativeSnapshot();
  const result=await readNativeResult(new Uint8Array(await file.arrayBuffer()),expected);
  const decoded=await nativeSyncText(result.sync);
  publishNativeResult(result,p,decoded);
 }catch(e){status('原生结果导入失败：'+e.message)}finally{ioBusy=false;setBusy(false)}
};


const localNativeOrigin=nativeLocalOrigin(location.origin);
if(localNativeOrigin){
 void probeNativeLocal(localNativeOrigin,fetch,AbortSignal.timeout(3000)).then(ready=>{
  $('nativeLocalPanel').hidden=!ready;
  $('nativeChapterRun').hidden=!ready;updateChapterPanel();
  if(ready)$('nativeLocalStatus').textContent='本机桥接可访问；实际版本与工程摘要在编译结果中复核。';
 });
}
function clearNativeBaseline(){
 nativeBaseline=null;$('nativeChangeInfo').textContent='尚无同一会话的成功编译比较基准。';$('nativeChangeRows').replaceChildren();
}
function showNativeChanges(scope,expected,snapshot){
 if(!scope||!nativeBaseline||nativeBaseline.scope!==scope||nativeBaseline.main!==expected.main||nativeBaseline.engine!==expected.engine){clearNativeBaseline();return}
 const diff=compareNativeSnapshots(nativeBaseline.snapshot,snapshot,nativeBaseline.dependencies);
 const c=diff.counts;
 $('nativeChangeInfo').textContent='与上次同会话成功编译比较：新增 '+c.added+'，修改 '+c.modified+'，删除 '+c.removed+'；上次 TeX 记录到 '+c.observed+' 个变更文件，未记录到 '+c.unobserved+' 个。'+(diff.omitted?'仅显示前 100 项，另有 '+diff.omitted+' 项。':'')+' 记录范围：'+({observed:'最后一轮文件访问',partial:'最后一轮文件访问（不完整）',unavailable:'无 recorder 证据'}[diff.coverage])+'。未记录不代表未使用，任何内容变化仍完整编译。';
 const fragment=document.createDocumentFragment();
 for(const row of diff.rows){const li=document.createElement('li');li.textContent=({added:'新增',modified:'修改',removed:'删除'}[row.change])+' '+row.path+'（'+(row.observed?'上次 TeX 已记录':'上次未记录')+'）';fragment.append(li)}
 $('nativeChangeRows').replaceChildren(fragment);
}
$('nativeEngine').onchange=()=>{resetChapterPreview();nativeCache.clear();clearNativeBaseline();clearResult();$('nativeCacheInfo').textContent='原生引擎已修改，已清除复用记录。';status('原生引擎已更新，请重新编译。')};
$('nativeToken').addEventListener('input',()=>{nativeCache.clear();clearNativeBaseline();$('nativeCacheInfo').textContent='本机会话已变更，已清除复用记录。'});
$('nativeReuse').onchange=()=>{if(!$('nativeReuse').checked){nativeCache.clear();clearNativeBaseline();}$('nativeCacheInfo').textContent=$('nativeReuse').checked?'已开启相同输入复用（仅当前页面）。':'已关闭并清除复用记录。'};
$('nativeClearCache').onclick=()=>{nativeCache.clear();clearNativeBaseline();$('nativeCacheInfo').textContent='已清除原生复用记录；当前 PDF 不受影响。'};
function updateChapterPanel(){
 $('nativeChapterPanel').hidden=$('nativeChapterRun').hidden&&$('privateChapterRun').hidden;
}
function resetChapterPreview(){
 chapterPdf=null;chapterArchive=null;
 $('nativeChapterPdf').disabled=true;$('nativeChapterArchive').disabled=true;
 $('nativeChapterInfo').textContent='尚未试编。';
}
function publishChapterDraft(draft,result,bytes,service){
 const chapter=draft.chapter;
 const evidence=nativeChapterEvidence(draft,result.dependencies);
 const evidenceText={observed:'最终 TeX 记录到目标章节，未记录其他字面 include 章节。',partial:'目标章节已记录，但 recorder 有省略或外部输入。','other-chapter-observed':'另有章节被记录，不能确认仅排版目标章节。',unverified:'未取得目标章节 recorder 证据。'}[evidence];
 chapterPdf=result.pdf;chapterArchive=bytes;
 $('nativeChapterPdf').disabled=!chapterPdf;$('nativeChapterArchive').disabled=false;
 $('nativeChapterInfo').textContent=service+' 章节试编 '+chapter+'：'+result.status+'；'+(chapterPdf?'已生成独立草稿 PDF。':'未生成 PDF，请检查结果 ZIP 日志。')+' '+evidenceText+' 不代表整书编号、引用、目录或出版质量。';
 }
$('nativeChapterPath').oninput=resetChapterPreview;
$('nativeChapterPdf').onclick=()=>{if(chapterPdf)download(chapterPdf,'rhmath-chapter-draft.pdf','application/pdf')};
$('nativeChapterArchive').onclick=()=>{if(chapterArchive)download(chapterArchive,'rhmath-chapter-draft-result.zip','application/zip')};
$('nativeChapterRun').onclick=()=>void runNative(false,true);
async function runNative(force=false,chapterMode=false){
 if(!localNativeOrigin||$('nativeLocalPanel').hidden||active||ioBusy)return;
 const token=$('nativeToken').value.trim();
 if(!/^[A-Za-z0-9_-]{32,128}$/.test(token)){status('请输入本机桥接启动时显示的访问令牌。');return}
 if(!confirm(chapterMode?'将完整工程的独立章节试编副本发送至本机隔离容器；不会替换整书 PDF。继续？':'将当前完整编译工程发送至本机隔离容器。仅用于您信任的稿件，不适用于未知来源项目。继续？'))return;
 if(chapterMode)resetChapterPreview();
 ioBusy=true;setBusy(true);
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),870000),jobId=crypto.randomUUID().replaceAll('-','');
 const stop=$('nativeStopWaiting');stop.disabled=false;
 $('nativeLiveLog').textContent='';$('nativeLivePhase').textContent='正在准备工程…';
 try{
  let {p,entries,expected,snapshot}=await nativeSnapshot();const generation=editGeneration;
  const chapter=chapterMode?$('nativeChapterPath').value.trim():null;
  let draft=null;
  if(chapterMode){
   draft=nativeChapterPreview(entries,expected.main,expected.engine,chapter);
   entries=draft.entries;expected={...expected,projectSha256:await nativeFingerprint(entries)};
   $('nativeChapterInfo').textContent='正在试编 '+chapter+'；独立草稿，不用于整书出版。';
  }
  const lookupStarted=performance.now();
  const identity=!chapterMode&&$('nativeReuse').checked?await nativeCacheIdentity(localNativeOrigin,fetch,token,AbortSignal.timeout(4000)):null;
  const scope=identity?await nativeCacheScope(localNativeOrigin,token,identity):null;
  if(!chapterMode)showNativeChanges(scope,expected,snapshot);
  const cached=scope?nativeCache.lookup(scope,expected,force):null;
  if(cached){
   const result=await readNativeResult(cached,expected),decoded=await nativeSyncText(result.sync);
   controller.signal.throwIfAborted();
   if(generation!==editGeneration)throw Error('工程已经修改，原生结果不覆盖当前稿件。');
   publishNativeResult(result,p,decoded);publishNativeArchive(cached,p);
   status('原生 PDF 已生成（复用本次会话完全相同的成功输入；未重新运行 TeX）。');
   $('nativeLocalStatus').textContent='相同输入复用；没有向编译服务提交新任务。';
   $('nativeLivePhase').textContent='本次未运行 TeX。';
   $('nativeCacheInfo').textContent='命中完整工程、主文件、引擎、服务实例及不可变镜像；查询与结果恢复耗时 '+((performance.now()-lookupStarted)/1000).toFixed(2)+' 秒（含身份查询及结果展示调用）。';
   return;
  }
  if(!chapterMode){nativeCache.clear();$('nativeCacheInfo').textContent=force?'强制重新编译；旧复用记录已清除。':'未命中可复用结果；正在实际编译。';}
  status('原生 TeX Live 2026 正在编译；本机容器执行 latexmk，等待结果。');
  $('nativeLocalStatus').textContent='原生任务执行中；下方显示真实构建日志尾部，等待结束后核对结果。';
  stop.hidden=false;
  let finished=false,pollTimer=null;
  const phases={receiving:'接收工程',creating:'创建隔离容器',running:'原生编译中',cleaning:'清理容器',cancelling:'取消处理中'};
  async function poll(){
   try{
    const data=await nativeLocalStatus(localNativeOrigin,fetch,token,jobId,AbortSignal.timeout(4000));
    if(!finished&&data){
     $('nativeLivePhase').textContent=phases[data.phase]+' · 已接收 '+data.receivedBytes+' 字节引擎输出';
     $('nativeLiveLog').textContent=(data.truncated?'[仅显示最近日志]\n':'')+data.log;
    }
   }catch{if(!finished)$('nativeLivePhase').textContent='暂时无法读取实时日志；编译请求仍在等待。'}
   finally{if(!finished)pollTimer=setTimeout(poll,1500)}
  }
  pollTimer=setTimeout(poll,500);
  stop.onclick=async()=>{
   stop.disabled=true;
   try{
    const accepted=await cancelNativeLocal(localNativeOrigin,fetch,token,jobId,AbortSignal.timeout(5000));
    if(!finished)$('nativeLocalStatus').textContent=accepted?'已请求取消；等待服务端确认容器清理。':'服务端未找到该任务；若仍在提交，请稍后重试。';
    if(!accepted&&!finished)stop.disabled=false;
   }catch(e){if(!finished){$('nativeLocalStatus').textContent=e.message+'；可重试取消。';stop.disabled=false}}
  };
  let bytes;
  try{bytes=await compileNativeLocal(localNativeOrigin,fetch,token,pack(entries),expected,controller.signal,jobId,identity)}
  finally{finished=true;clearTimeout(pollTimer);stop.disabled=true;$('nativeLivePhase').textContent='实时读取已结束；最终状态见编译结果。'}

  const result=await readNativeResult(bytes,expected);
  const decoded=chapterMode?null:await nativeSyncText(result.sync);
  controller.signal.throwIfAborted();
  if(generation!==editGeneration)throw Error('工程已经修改，原生结果不覆盖当前稿件。');
  if(chapterMode){
   publishChapterDraft(draft,result,bytes,'本机');
   status('独立章节试编已返回；整书 PDF 与缓存未替换。');
   $('nativeLocalStatus').textContent='章节试编结果已返回。';return;
  }
  publishNativeResult(result,p,decoded);
  publishNativeArchive(bytes,p);
  if(scope&&$('nativeReuse').checked&&result.status==='compiled'&&result.pdf)nativeBaseline={scope,main:expected.main,engine:expected.engine,snapshot,dependencies:result.dependencies};
  const kept=!!scope&&$('nativeReuse').checked&&nativeCache.store(scope,expected,bytes,result,assessCompileLog(result.log,''));
  $('nativeCacheInfo').textContent=kept?'已保留无警告成功结果；相同输入可直接复用。':$('nativeReuse').checked?(!identity?'无法核验本机服务实例与镜像；不保留缓存。':'本次结果未达到复用条件（失败、警告或归档超过 24 MiB）。'):'未开启复用。';
  $('nativeLocalStatus').textContent='已返回原生结果；可单独下载完整结果 ZIP。';
 }catch(e){
  if(chapterMode)$('nativeChapterInfo').textContent='章节试编未完成：'+e.message;
  status(e.nativeCancelled?'原生任务已取消，容器已清理。':controller.signal.aborted?'已停止等待本机结果；容器可能仍在执行，不能视为已经取消。':'本机原生编译失败：'+e.message);
  $('nativeLocalStatus').textContent=e.nativeCancelled?'服务端已确认取消；可以重新编译。':controller.signal.aborted?'本机任务可能仍在运行；稍后再尝试，服务端单任务限制仍生效。':'请检查本机编译服务及容器日志。';
 }finally{
  clearTimeout(timer);$('nativeStopWaiting').hidden=true;$('nativeStopWaiting').onclick=null;
  ioBusy=false;setBusy(false);
 }
}
function publishNativeArchive(bytes,p){
 nativeResultUrl=URL.createObjectURL(new Blob([bytes],{type:'application/zip'}));
 $('nativeResultDownload').href=nativeResultUrl;$('nativeResultDownload').download=p.name.replace(/\.tex$/i,'')+'-native-result.zip';$('nativeResultDownload').hidden=false;
}
const privateResultCache=createNativeCache();
let largeExactSession=null;
let privateRecovery=null,privateJournal=null,privateJournalWarning='',privateJournalBusy=false,privateJournalInvalid=false,privateServiceReady=false,privateChunksReady=false;
try{
 if(navigator.locks?.request)privateJournal=createPrivateJournal(localStorage);
 else privateJournalWarning='浏览器不支持跨标签页锁，恢复仅限当前页面。';
}catch{privateJournalWarning='本机存储不可用，恢复仅限当前页面。'}
function refreshPrivateJournal(){
 if(!privateJournal)return;
 try{privateRecovery=privateJournal.read();privateJournalWarning='';privateJournalInvalid=false}
 catch(e){privateJournalInvalid=true;privateJournalWarning='无法读取本机任务记录：'+e.message;throw e}
}
function writePrivateJournal(value,expectedId){
 if(privateJournal)privateRecovery=privateJournal.write(value,expectedId);
 else privateRecovery=validatePrivateJournal(value);
}
function clearPrivateJournal(){
 if(privateJournal&&privateRecovery)privateJournal.remove(privateRecovery.jobId);
 privateRecovery=null;
}
async function privateJournalAction(action,allowInvalid=false){
 if(privateJournalBusy||ioBusy||active)return;
 privateJournalBusy=true;
 try{
  const result=await withPrivateJournalLock(privateJournal?navigator.locks:null,async()=>{
   try{refreshPrivateJournal()}catch(e){if(!allowInvalid)throw e}
   showPrivateRecovery();return action();
  });
  if(!result.acquired)$('privateNativeInfo').textContent='其他标签页正在操作私有原生任务，请在原页面处理或关闭后恢复。';
 }catch(e){$('privateNativeInfo').textContent='本机任务记录操作失败：'+e.message}
 finally{privateJournalBusy=false;showPrivateRecovery()}
}
window.addEventListener('storage',event=>{
 if(event.key!==PRIVATE_JOURNAL_KEY&&event.key!==null||privateJournalBusy)return;
 try{refreshPrivateJournal()}catch{}
 showPrivateRecovery();
});
function showPrivateRecovery(){
 if(ordinaryExactSession&&(privateJournalInvalid||privateRecovery?.jobId!==ordinaryExactSession.jobId))dropOrdinaryExact('服务器任务记录已变化；已恢复近似定位。');
 $('nativeExactRelease').disabled=!ordinaryExactSession||privateJournalBusy||ioBusy||!!active;
 if(largeExactSession&&(privateJournalInvalid||privateRecovery?.jobId!==largeExactSession.jobId))dropLargeExact('服务器任务记录已变化；已恢复近似定位。');
 $('nativeLargeExactRelease').disabled=!largeExactSession||privateJournalBusy||ioBusy||!!active;
 $('privateNativeRecovery').hidden=!privateRecovery&&!privateJournalInvalid;
 $('privateNativeChunks').disabled=!privateChunksReady||privateJournalBusy||ioBusy||!!active;
 $('privateNativeUploadResume').hidden=!privateRecovery?.upload;
 $('privateNativeAbortUpload').disabled=!privateRecovery?.upload||privateJournalInvalid||privateJournalBusy||ioBusy||!!active;
 $('privateNativeResumeZip').disabled=!privateRecovery?.upload||privateJournalInvalid||privateJournalBusy||ioBusy||!!active;
 if(!privateRecovery?.upload)$('privateNativeResumeZip').value='';
 $('privateNativeJournalWarning').textContent=privateJournalWarning;
 $('privateNativeJournalReset').hidden=!privateJournalInvalid;
 $('privateNativeJournalReset').disabled=privateJournalBusy||ioBusy||!!active;
 if(privateOrigin)$('privateNativePanel').hidden=!privateServiceReady&&!privateRecovery&&!privateJournalInvalid;
 $('privateNativeRecover').disabled=!privateRecovery||privateJournalInvalid||privateJournalBusy||ioBusy||!!active;
 $('privateNativeForget').disabled=!privateRecovery||privateJournalInvalid||privateJournalBusy||ioBusy||!!active;
 $('privateNativeRecoveryInfo').textContent=(privateRecovery?'未确认任务 '+privateRecovery.jobId+'；工程 SHA-256 '+privateRecovery.expected.projectSha256+(privateRecovery.releaseOnly?'。结果已处理，仅重试释放。':privateRecovery.upload?'。可查询已提交任务，或从已确认偏移续传同一 ZIP。':'。可恢复查询，不重新上传。')+(Date.now()-privateRecovery.createdAt>PRIVATE_JOURNAL_MAX_AGE?' 已超过预计恢复窗口，服务端结果可能过期。':''):'')+(privateJournalWarning?' '+privateJournalWarning:'');
 $('privateNativeRecover').textContent=privateRecovery?.releaseOnly?'重试释放原任务':privateRecovery?.upload?'恢复分块上传或原任务结果':'恢复原任务并下载核验结果 ZIP';
}
function privateUploadProgress(offset,size){
 const bar=$('privateNativeChunkProgress');bar.hidden=false;bar.max=size;bar.value=offset;
 $('privateNativeChunkInfo').textContent='服务器已确认 '+offset+' / '+size+' 字节（'+(offset/size*100).toFixed(1)+'%）。';
}
function privateUploadRetry(action,attempt){
 $('privateNativeChunkInfo').textContent='分块连接中断：'+action+'，第 '+attempt+' 次同任务重试。';
}
async function uploadPrivateWithPause(request,archive,meta,signal,stop,resume=false){
 const pause=new AbortController();
 stop.hidden=false;stop.disabled=false;stop.textContent='暂停上传（保留暂存）';
 stop.onclick=()=>{stop.disabled=true;pause.abort(Error('上传已暂停，可恢复原任务。'))};
 try{
  await sendPrivateChunks(request,archive,meta,AbortSignal.any([signal,pause.signal]),{resume,onProgress:privateUploadProgress,onRetry:privateUploadRetry});
 }finally{
  stop.disabled=true;stop.onclick=null;stop.textContent='取消服务器任务';
 }
}
function releaseOnlyRecord(record){
 const {upload,...rest}=record;return {...rest,releaseOnly:true};
}
function privateRetryNotice(action,attempt){
 $('privateNativeInfo').textContent='原任务连接中断：'+action+'；正在第 '+attempt+' 次恢复查询或下载，不重新上传。';
}
function enablePrivateCancel(request,signal,stop,isFinished){
 stop.hidden=false;stop.disabled=false;stop.textContent='取消服务器任务';
 stop.onclick=async()=>{
  stop.disabled=true;
  try{
   await retryPrivateNative(request,'cancel',AbortSignal.any([signal,AbortSignal.timeout(35000)]));
   if(!isFinished())$('privateNativeInfo').textContent='已请求取消，等待服务端清理确认。';
  }catch(e){if(!isFinished()){$('privateNativeInfo').textContent=e.message+'；仍将查询同一任务。';stop.disabled=false}}
 };
}
async function waitPrivateJob(request,signal,stop,first=null){
 let data=first;
 for(;;){
  signal.throwIfAborted();
  if(!data)data=await retryPrivateNative(request,'status',signal,{onRetry:privateRetryNotice});
  $('privateNativeInfo').textContent='原生任务：'+data.status+' / '+data.phase;
  $('privateNativeLog').textContent=data.log;
  if(data.status!=='active'){stop.disabled=true;return data}
  data=null;
  await new Promise(resolve=>setTimeout(resolve,1500));
 }
}
async function releasePrivateJob(request){
 return retryPrivateNative(request,'release',AbortSignal.timeout(30000));
}
$('privateNativeJournalReset').onclick=()=>void privateJournalAction(()=>{
 if(!privateJournalInvalid||!privateJournal)return;
 if(!confirm('删除无法读取的本机任务记录？不会取消服务器任务。'))return;
 privateJournal.removeInvalid();refreshPrivateJournal();
},true);
$('privateNativeForget').onclick=()=>void privateJournalAction(()=>{
 if(ioBusy||active||!privateRecovery)return;
 if(!confirm('放弃本机恢复记录？不会取消服务器任务或立即释放结果；活动任务仍可能运行。'))return;
 clearPrivateJournal();showPrivateRecovery();
});
$('privateNativeAbortUpload').onclick=()=>void privateJournalAction(async()=>{
 const pending=privateRecovery,token=$('privateNativeToken').value.trim();
 if(!pending?.upload||!/^[A-Za-z0-9_-]{32,128}$/.test(token)){status('请输入原任务对应的令牌。');return}
 if(!confirm('放弃服务器尚未提交的分块暂存？已进入编译的任务不会被此操作取消。'))return;
 ioBusy=true;setBusy(true);
 try{
  await privateUploadRequest(privateOrigin,fetch,token,pending.jobId,'upload-abort',AbortSignal.timeout(10000),pending.upload,pending.expected);
  clearPrivateJournal();$('privateNativeChunkInfo').textContent='服务器已确认放弃未提交暂存。';$('privateNativeChunkProgress').hidden=true;
 }catch(e){$('privateNativeInfo').textContent=e.message+'；未确认放弃，保留恢复记录。'}
 finally{ioBusy=false;setBusy(false);showPrivateRecovery()}
});
$('privateNativeRecover').onclick=()=>void privateJournalAction(async()=>{
 if(ioBusy||active||!privateRecovery)return;
 const token=$('privateNativeToken').value.trim();
 if(!/^[A-Za-z0-9_-]{32,128}$/.test(token)){status('请填写原任务对应的私有服务令牌。');return}
 const pending=privateRecovery,signal=AbortSignal.timeout(870000),stop=$('privateNativeCancel');
 const request=(action,s)=>privateNativeRequest(privateOrigin,fetch,token,pending.jobId,action,s);
 let finished=false,releaseAllowed=false;
 ioBusy=true;setBusy(true);
 try{
  if(!pending.releaseOnly){
   let first=null;
   if(pending.upload){
    // 首先查询是否已提交，丢失 commit 响应不导致重新发送。
    try{first=await retryPrivateNative(request,'status',signal,{onRetry:privateRetryNotice})}
    catch(e){
     if(!(e instanceof PrivateNativeHttpError)||e.status!==404)throw e;
     const file=$('privateNativeResumeZip').files?.[0];
     if(!file||file.size!==pending.upload.size)throw Error('请选择原始上传 ZIP（大小和摘要必须完全一致）。');
     const archive=new Uint8Array(await file.arrayBuffer());
     const uploadRequest=(action,s,part)=>privateUploadRequest(privateOrigin,fetch,token,pending.jobId,action,s,pending.upload,pending.expected,part);
     await uploadPrivateWithPause(uploadRequest,archive,pending.upload,signal,stop,true);
    }
   }
   enablePrivateCancel(request,signal,stop,()=>finished);
   const data=await waitPrivateJob(request,signal,stop,first);
   finished=true;
   if(data.status!=='ready'){
    releaseAllowed=true;
    $('privateNativeInfo').textContent=data.status==='cancelled'?'服务已确认取消。':'原任务已结束：'+data.status;
   }else{
    const bytes=await retryPrivateNative(request,'result',signal,{onRetry:privateRetryNotice});
    await readNativeResult(bytes,pending.expected);
    signal.throwIfAborted();
    download(bytes,'rhmath-recovered-'+pending.jobId.slice(0,12)+'.zip','application/zip');
    releaseAllowed=true;
    $('privateNativeInfo').textContent='原任务结果已核验并独立下载；当前编辑器不变。'+((pending.expected.minted===undefined||pending.expected.index===undefined||pending.expected.glossaries===undefined||pending.expected.graphics===undefined)?' 旧版记录可能缺少构建配置或环境锁定条件；请保留原稿并重新核验，不能视为完整构建复核。':'');
   }
  }else releaseAllowed=true;
 }catch(e){
  $('privateNativeInfo').textContent=e.message+(pending.upload?'；保留原分块恢复记录，未新建任务。':'；未重新上传。');
  // A status 404 can mean a lost submission never reached the gateway, or
  // that the result expired. Keep the record until explicitly abandoned.
 }finally{
  finished=true;stop.disabled=true;
  if(releaseAllowed){
   try{writePrivateJournal(releaseOnlyRecord(pending),pending.jobId);await releasePrivateJob(request);clearPrivateJournal();$('privateNativeInfo').textContent+='；服务端任务已释放或不存在。'}
   catch{$('privateNativeInfo').textContent+='；未确认释放，可再次恢复。'}
  }
  stop.hidden=true;stop.onclick=null;ioBusy=false;setBusy(false);showPrivateRecovery();
 }
});
const privateOrigin=privateNativeOrigin(location.origin);
if(privateOrigin){try{refreshPrivateJournal()}catch{}showPrivateRecovery()}
function clearPrivateResultCache(message='私有原生复用记录已清除。'){
 privateResultCache.clear();$('privateNativeCacheInfo').textContent=message;
}
$('privateNativeClearCache').onclick=()=>clearPrivateResultCache();
$('privateNativeToken').addEventListener('input',()=>clearPrivateResultCache('令牌已修改，旧复用记录已清除。'));
$('privateNativeReuse').onchange=()=>clearPrivateResultCache($('privateNativeReuse').checked?'复用已开启；仅缓存完整相同且无警告的成功结果。':'复用已关闭；下一次实际编译。');
if(privateOrigin)void probePrivateNative(privateOrigin,fetch,AbortSignal.timeout(3000)).then(ok=>{privateServiceReady=ok;$('privateChapterRun').hidden=!ok;showPrivateRecovery();updateChapterPanel()});
if(privateOrigin)void probePrivateChunks(privateOrigin,fetch,AbortSignal.timeout(3000)).then(ok=>{privateChunksReady=ok;$('privateNativeChunks').dataset.supported=ok?'1':'0';if(!ok)$('privateNativeChunks').checked=false;$('privateNativeChunkInfo').textContent=ok?'服务器支持 1 MiB 分块；大型 ZIP 可选用分块模式。':'服务器未确认分块能力；仅可整包上传。';showPrivateRecovery()});
$('privateNativeRun').onclick=()=>void runPrivateNative(false);
$('privateChapterRun').onclick=()=>void runPrivateNative(true);
let largePdf=null,largeResult=null,largeSyncRaw=null,largeSyncSnapshot=null,largeSyncPoints=[],largeSyncPdf=null,largeSyncOpened=null,largeSyncEpoch=0,largeSyncReadEpoch=0,largeSyncViewOpen=false;
const largePdfView=createPdfView({root:$('nativeLargeCanvasPreview'),canvas:$('nativeLargeCanvas'),prev:$('nativeLargePagePrev'),next:$('nativeLargePageNext'),pageInfo:$('nativeLargePageInfo'),pageInput:$('nativeLargePageJump'),pageButton:$('nativeLargePageGo'),zoom:$('nativeLargePageZoom'),message:$('nativeLargePdfMessage'),syncInfo:$('nativeLargeSyncInfo'),onReverse:(hit,current)=>{if(!largeExactSession)return false;void queryLargeExact({direction:'reverse',page:hit.page,x:hit.x,y:hit.y},current,hit.pages);return true},onSource:point=>{if(!largeSyncSnapshot)return;void readLargeSyncSource(point.path,point.line)}});
function dropOrdinaryExact(message='默认近似定位。'){
 ordinaryExactSession=null;
 $('nativeExactInfo').textContent=message;$('nativeExactRelease').disabled=true;
 $('syncMain').disabled=$('syncChild').disabled=!syncPoints.length;
}
async function keepOrdinaryExact(jobId,expected,pdf,p,entries){
 // Generated Markdown, transformed sources and unsupported input modes do
 // not have a guaranteed editor-to-TeX line mapping.
 if(!pdf||!currentSync||expected.engine==='latex-dvips'||$('mode').value!=='tex'||p.doc!==$('source').value||!pdfFile||p.name!==mainName()||syncGeneration!==editGeneration)return false;
 const epoch=editGeneration,displayed=pdfFile;
 const paths=entries.filter(([path,data])=>textFile(path)&&data.length<=MAX_MAIN&&path.length<=512&&!/[^A-Za-z0-9_./-]/.test(path)&&path.split('/').every(part=>part&&part!=='.'&&part!=='..'&&!part.endsWith('.'))).map(([path])=>path);
 if(!paths.includes(expected.main)||paths.length>4096)return false;
 const pdfSha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',pdf)),b=>b.toString(16).padStart(2,'0')).join('');
 if(epoch!==editGeneration||displayed!==pdfFile||privateRecovery?.jobId!==jobId)return false;
 writePrivateJournal(releaseOnlyRecord(privateRecovery),jobId);
 ordinaryExactSession={jobId,epoch,displayed,expected:{main:expected.main,engine:expected.engine,projectSha256:expected.projectSha256,pdfSha256,paths}};
 $('syncMain').disabled=$('syncChild').disabled=false;
 $('nativeExactInfo').textContent='原生定位已启用；服务器保留原结果最长 10 分钟，不续期。结束后请释放。';
 return true;
}
async function queryOrdinaryExact(query,current=()=>true,pages=null){
 const session=ordinaryExactSession;
 if(!session)return;
 if(privateJournalBusy||ioBusy||active){$('nativeExactInfo').textContent='已有操作进行中，请稍后再次定位。';return}
 const stillCurrent=()=>session===ordinaryExactSession&&session.epoch===editGeneration&&session.displayed===pdfFile&&syncGeneration===editGeneration&&privateRecovery?.jobId===session.jobId&&current();
 return privateJournalAction(async()=>{
  if(!stillCurrent())return;
  $('nativeExactInfo').textContent='正在查询原生 SyncTeX（不重新上传稿件）…';
  try{
   const report=await privateReadySyncQuery(privateOrigin,fetch,$('privateNativeToken').value.trim(),session.jobId,session.expected,query,AbortSignal.timeout(115000));
   if(!stillCurrent())return;
   if(pages!==null&&pages!==report.pages)throw Error('定位页数与预览不一致。');
   if(!report.hits.length){$('nativeExactInfo').textContent='原生 SyncTeX 没有返回项目命中。';return}
   const hit=report.hits[0];
   if(query.direction==='forward'){
    if(!pdfView.place({...hit,path:query.source,line:query.line},report.pages))throw Error('PDF 尚未加载或页数不匹配。');
   }else{
    if(composingSource||composingChild)return;
    const main=hit.source===session.expected.main;
    if(!main)await openDependency(hit.source);
    if(!stillCurrent()||!main&&editing!==hit.source)return;
    const field=$(main?'source':'dependencyText');
    if(!lineRange(field.value,hit.line))throw Error('返回的行号超出当前源码范围。');
    jump(field,hit.line);
    $('syncInfo').textContent='原生 SyncTeX 命中：'+hit.source+':'+hit.line+'（可能为邻近行）';
   }
   if(ordinaryExactSession===session)$('nativeExactInfo').textContent='原生查询返回 '+report.hits.length+' 个命中，展示首个；可能是邻近行，非列级精确保证。';
  }catch(e){
   if(!stillCurrent())return;
   if(e instanceof PrivateNativeHttpError&&e.status===404)dropOrdinaryExact('原任务已不存在或过期；已恢复近似定位，请在恢复面板确认释放。');
   else $('nativeExactInfo').textContent='原生定位失败：'+e.message+'；可释放原任务后使用近似定位。';
  }
 });
}
$('nativeExactRelease').onclick=()=>{if(ordinaryExactSession)$('privateNativeRecover').onclick()};
function dropLargeExact(message='默认近似定位。'){
 largeExactSession=null;
 $('nativeLargeExactInfo').textContent=message;
 $('nativeLargeExactRelease').disabled=true;
}
async function keepLargeExact(jobId,expected,pdf){
 if(!largeSyncSnapshot||!largeSyncRaw||!pdf||expected.engine==='latex-dvips')return false;
 const snapshot=largeSyncSnapshot,epoch=largeSyncEpoch;
 const paths=snapshot.files.filter(f=>f.readable&&typeof f.path==='string'&&f.path.length<=512&&!/[^A-Za-z0-9_./-]/.test(f.path)&&f.path.split('/').every(p=>p&&p!=='.'&&p!=='..'&&!p.endsWith('.'))).map(f=>f.path);
 if(!paths.includes(expected.main)||paths.length>4096)return false;
 const pdfSha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',pdf)),b=>b.toString(16).padStart(2,'0')).join('');
 if(snapshot!==largeSyncSnapshot||epoch!==largeSyncEpoch||privateRecovery?.jobId!==jobId)return false;
 // Keep only in-page session metadata; refresh retains only the release journal.
 writePrivateJournal(releaseOnlyRecord(privateRecovery),jobId);
 largeExactSession={jobId,expected:{main:expected.main,engine:expected.engine,projectSha256:expected.projectSha256,pdfSha256,paths},epoch};
 const options=new Set([...$('nativeLargeSyncPath').options].map(o=>o.value));
 for(const path of paths)if(!options.has(path))$('nativeLargeSyncPath').add(new Option(path,path));
 $('nativeLargeSyncPath').disabled=false;$('nativeLargeSyncRead').disabled=false;
 $('nativeLargeExactInfo').textContent='原生定位已启用：本次就绪结果仅保留原服务器期限（最长 10 分钟，不续期）。结束后请释放；期间不能提交新私有任务。';
 return true;
}
async function queryLargeExact(query,current=()=>true,pages=null){
 const session=largeExactSession;
 if(!session)return;
 if(privateJournalBusy||ioBusy||active){$('nativeLargeExactInfo').textContent='已有操作进行中，请稍后再次定位。';return}
 return privateJournalAction(async()=>{
  if(session!==largeExactSession||session.epoch!==largeSyncEpoch||privateRecovery?.jobId!==session.jobId||!current())return;
  const token=$('privateNativeToken').value.trim();
  $('nativeLargeExactInfo').textContent='正在查询原生 SyncTeX（不重新上传稿件）…';
  try{
   const report=await privateReadySyncQuery(privateOrigin,fetch,token,session.jobId,session.expected,query,AbortSignal.timeout(115000));
   if(session!==largeExactSession||session.epoch!==largeSyncEpoch||!current())return;
   if(pages!==null&&pages!==report.pages)throw Error('定位页数与预览不一致。');
   if(!report.hits.length){$('nativeLargeExactInfo').textContent='原生 SyncTeX 没有返回项目命中；请尝试其他行或坐标。';return}
   const hit=report.hits[0];
   if(query.direction==='forward'){
    if(!largePdfView.place({...hit,path:query.source,line:query.line},report.pages))throw Error('PDF 尚未加载或页数不匹配。');
   }else await readLargeSyncSource(hit.source,hit.line,true);
   if(session===largeExactSession)$('nativeLargeExactInfo').textContent='原生查询返回 '+report.hits.length+' 个命中，展示首个；可能是邻近行，非列级精确保证。';
  }catch(e){
   if(session!==largeExactSession)return;
   if(e instanceof PrivateNativeHttpError&&e.status===404)dropLargeExact('原任务已不存在或过期；已恢复近似定位，请在恢复面板确认释放。');
   else $('nativeLargeExactInfo').textContent='原生定位失败：'+e.message+'；可结束原生定位并释放后继续近似定位。';
  }
 });
}
$('nativeLargeExactRelease').onclick=()=>{if(largeExactSession)$('privateNativeRecover').onclick()};
function clearLargeSyncSource(){
 largeSyncReadEpoch++;largeSyncOpened=null;$('nativeLargeSyncSource').value='';$('nativeLargeSyncSourceInfo').textContent='';$('nativeLargeSyncForward').disabled=true;
}
function resetLargeSync(){
 if(largeExactSession)dropLargeExact('工程已变化，原生定位停止；如仍有任务，请在恢复面板释放。');
 else dropLargeExact();
 largeSyncEpoch++;largeSyncRaw=null;largeSyncSnapshot=null;largeSyncPoints=[];largeSyncPdf=null;largeSyncViewOpen=false;
 clearLargeSyncSource();largePdfView.close();$('nativeLargeSyncPanel').hidden=true;$('nativeLargeSyncPanel').open=false;
 $('nativeLargeSyncInfo').textContent='';$('nativeLargeSyncPath').replaceChildren();$('nativeLargeSyncPath').disabled=true;$('nativeLargeSyncRead').disabled=true;$('nativeLargeSyncDownload').disabled=true;
}
async function readLargeSyncSource(path,line=null,native=false){
 const snapshot=largeSyncSnapshot,epoch=largeSyncEpoch;
 if(!snapshot||![...$('nativeLargeSyncPath').options].some(o=>o.value===path))return;
 clearLargeSyncSource();const readEpoch=largeSyncReadEpoch;
 $('nativeLargeSyncPath').value=path;$('nativeLargeSyncSourceInfo').textContent='正在读取编译快照源码…';
 try{
  const text=await snapshot.readText(path);
  if(epoch!==largeSyncEpoch||readEpoch!==largeSyncReadEpoch||snapshot!==largeSyncSnapshot)return;
  const field=$('nativeLargeSyncSource');
  field.value=text;largeSyncOpened=path;$('nativeLargeSyncForward').disabled=false;
  const range=line===null?null:sourceLineRange(field.value,line);
  $('nativeLargeSyncSourceInfo').textContent=path+(line===null?' · 编译快照只读':range?':'+line+(native?' · 原生 SyncTeX 命中（可能为邻近行）':' · 近似定位（编译快照）'):' · 定位行超出源码范围');
  if(range){field.focus();field.setSelectionRange(range.start,range.end)}
 }catch(e){if(epoch===largeSyncEpoch&&readEpoch===largeSyncReadEpoch)$('nativeLargeSyncSourceInfo').textContent='读取失败：'+e.message}
}
$('nativeLargeSyncPath').onchange=clearLargeSyncSource;
$('nativeLargeSyncRead').onclick=()=>void readLargeSyncSource($('nativeLargeSyncPath').value);
$('nativeLargeSyncForward').onclick=()=>{
 if(!largeSyncOpened||!largeSyncSnapshot||!largeSyncViewOpen)return;
 const field=$('nativeLargeSyncSource'),source=largeSyncOpened,line=sourceLine(field.value,field.selectionStart);
 if(largeExactSession){const epoch=largeSyncReadEpoch,current=largePdfView.capture();if(!current){$('nativeLargeExactInfo').textContent='请等待内置 PDF 加载后再次定位。';return}void queryLargeExact({direction:'forward',source,line},()=>current()&&largeSyncReadEpoch===epoch&&largeSyncOpened===source&&sourceLine(field.value,field.selectionStart)===line);return}
 largePdfView.forward(source,line);
};
$('nativeLargeSyncDownload').onclick=()=>{if(largeSyncRaw)download(largeSyncRaw,'rhmath-large.synctex','text/plain;charset=utf-8')};
$('nativeLargeSyncPanel').addEventListener('toggle',()=>{
 if($('nativeLargeSyncPanel').open&&largeSyncPdf&&!largeSyncViewOpen){largeSyncViewOpen=true;void largePdfView.open(largeSyncPdf,largeSyncPoints)}
});
function publishLargeSync(archive,expected,pdf,decoded){
 if(!pdf)return;
 largeSyncPdf=new Blob([pdf],{type:'application/pdf'});
 largeSyncRaw=boundedSync(decoded?.raw);
 let location={points:[],paths:[],message:decoded?.warning||'本次未返回可用 SyncTeX。'};
 if(largeSyncRaw){
  try{largeSyncSnapshot=openNativeArchive(archive);location=locateLargeSync(largeSyncRaw,largeSyncSnapshot,expected.main,expected.engine)}
  catch(e){location={points:[],paths:[],message:'无法建立快照定位：'+e.message}}
 }
 largeSyncPoints=location.points;
 for(const path of location.paths)$('nativeLargeSyncPath').add(new Option(path,path));
 $('nativeLargeSyncPath').disabled=!location.paths.length;$('nativeLargeSyncRead').disabled=!location.paths.length;$('nativeLargeSyncDownload').disabled=!largeSyncRaw;
 $('nativeLargeSyncInfo').textContent=location.message;$('nativeLargeSyncPanel').hidden=false;
}
function resetLargeDiagnostics(){
 largeMissingDeps=null;largeDiagnosticIdentity=null;
 $('nativeLargeDiagnostics').hidden=true;$('nativeLargeDiagnostics').open=false;
 $('nativeLargeDiagnosticInfo').textContent='';$('nativeLargeLog').textContent='';
 for(const id of ['nativeLargeDependencyExport','nativeLargeLogExport']){$(id).disabled=true;$(id).onclick=null}
 renderLargeMissingReview();
}
function nativeBuildEvidence(result){
 const parts=[];
 if(result.graphicsPrebuild?.length)parts.push('已记录绘图预处理 '+result.graphicsPrebuild.map(row=>row.tool+' → '+row.output).join('、')+'。');
 if(result.indexMode)parts.push(result.indexMode==='makeindex'?'索引模式 MakeIndex（按需构建，不代表已生成索引）。':'索引模式 '+result.indexMode+'：'+(result.xindyVerified?'已取得构建证据。':'未取得完整构建证据。'));
 if(result.glossariesEnabled)parts.push('术语表：'+(result.glossariesVerified?'已取得构建证据':'需复核')+'；执行 '+result.glossaryRuns+' 轮。');
 return parts.join(' ');
}
function publishLargeDiagnostics(result,expected){
 resetLargeDiagnostics();
 const deps=result.dependencies,fonts=deps?.fontDiagnostics,timing=result.timing;
 largeDiagnosticIdentity={projectSha256:expected.projectSha256,main:expected.main,engine:expected.engine};
 largeMissingDeps=deps;
 $('nativeLargeDiagnostics').hidden=false;
 $('nativeLargeDiagnostics').open=!result.pdf||result.status==='review';
 const parts=['编译状态 '+result.status+'，退出码 '+result.exitCode+'。','主文件 '+expected.main+'；引擎 '+expected.engine+'。','工程 SHA-256：'+expected.projectSha256+'。'];
 const buildEvidence=nativeBuildEvidence(result);
 if(buildEvidence)parts.push(buildEvidence);
 if(deps)parts.push('已核验依赖记录 '+deps.entries.length+' 项，缺失 '+deps.missing.length+' 项；安装数据库 '+(deps.packageInventory?.tlpdbSha256||'未提供')+'。');
 else parts.push('本次结果未提供依赖记录。');
 if(fonts)parts.push(fonts.status==='present'?'字体警告：缺字 '+fonts.missingGlyphs+'，错误 '+fonts.fontErrors+'，替代 '+fonts.substitutions+'。':'未取得可核验字体诊断。');
 if(timing)parts.push('构建耗时 '+(timing.buildMs/1000).toFixed(2)+' 秒；不含排队与网络传输。');
 $('nativeLargeDiagnosticInfo').textContent=parts.join(' ');
 const logs=[result.log?'[TeX 日志]\n'+result.log:'',result.buildLog?'[构建日志]\n'+result.buildLog:''].filter(Boolean).join('\n\n');
 const limit=160000;
 $('nativeLargeLog').textContent=logs.length>limit?'[仅预览最后 '+limit+' 字符；下载日志可查看完整内容]\n'+logs.slice(-limit):logs||'未返回编译日志。';
 $('nativeLargeLogExport').disabled=!logs;
 if(logs)$('nativeLargeLogExport').onclick=()=>download(logs,'rhmath-large-build.log','text/plain;charset=utf-8');
 $('nativeLargeDependencyExport').disabled=!deps;
 if(deps)$('nativeLargeDependencyExport').onclick=()=>download(JSON.stringify(deps,null,2),'rhmath-large-dependencies.json','application/json');
 renderLargeMissingReview();
}
function resetLargeResult(){
 resetPublication('nativeLargePublication');
 resetLargeSync();resetLargeDiagnostics();
 largePdf=null;largeResult=null;$('nativeLargePdf').disabled=true;$('nativeLargeResult').disabled=true;
 $('nativeLargeInfo').textContent='尚未提交当前大型工程。';
}

function largeSelectedFile(){return largeRestoredFile||$('nativeLargeZip').files?.[0]||null}
function largeAutoReady(){return !!largeDraftRevision&&!!largeSavedFile&&largeSavedFile===largeSelectedFile()}
function largeAutoEligible(){return $('nativeLargeAutoSave').checked&&largeAutoReady()&&largeUnsaved&&!largeDirty&&!active&&!ioBusy}
function queueLargeAutosave(){if(largeAutosave?.schedule())$('nativeLargeAutoInfo').textContent='已应用修改，空闲 5 秒后自动保存。'}
function stopLargeAutosave(message){largeAutosave?.cancel();$('nativeLargeAutoSave').checked=false;$('nativeLargeAutoInfo').textContent=message}
function markLargeUnsaved(){if(largeSelectedFile())largeUnsaved=true;resetLargeResult();queueLargeAutosave();refreshLargeCatalogControls()}
function refreshLargeCatalogControls(){
 const busy=!!active||ioBusy,enabled=!!largeCatalog&&!busy&&!largeDirty,selected=largePageRows.find(f=>f.path===$('nativeLargeFiles').value);
 for(const id of ['nativeLargeQuery','nativeLargeScope','nativeLargeFiles'])$(id).disabled=!enabled;
 $('nativeLargePrev').disabled=!enabled||largeOffset===0;
 $('nativeLargeNext').disabled=!enabled||largeOffset+100>= (largeCatalog?searchNativeArchiveFiles(largeCatalog,$('nativeLargeQuery').value,$('nativeLargeScope').value,largeOffset).total:0);
 $('nativeLargeChooseMain').disabled=!enabled||!selected?.mainCandidate;
 $('nativeLargeRead').disabled=!enabled||!selected?.readable;
 $('nativeLargeForget').disabled=busy||!largeCatalog||largeDirty||!!largeEdits.size;
 $('nativeLargeZip').disabled=busy||largeDirty||!!largeEdits.size||largeUnsaved;
 $('nativeLargeInspect').disabled=busy||largeDirty||!!largeEdits.size;
 $('nativeLargeTarget').disabled=!enabled;
 $('nativeLargeAdd').disabled=!enabled;
 $('nativeLargeAttachPrefix').disabled=!enabled;
 $('nativeLargeAttachments').disabled=!enabled;
 $('nativeLargeAttach').disabled=!enabled||!$('nativeLargeAttachments').files?.length;
 const protectedFile=!selected||selected.path===$('nativeLargeMain').value.trim()||selected.path.toLowerCase()===NATIVE_MANIFEST.toLowerCase();
 $('nativeLargeRename').disabled=!enabled||protectedFile;
 $('nativeLargeRewriteRefs').disabled=!enabled||protectedFile;
 $('nativeLargeRemove').disabled=!enabled||protectedFile;
 $('nativeLargeClose').disabled=busy||!largeSelectedFile();
 for(const id of ['nativeLargeMain','nativeLargeEngine','nativeLargeRun'])$(id).disabled=busy||largeDirty;
 $('nativeLargeText').readOnly=!largeOpened||largeOpened===NATIVE_MANIFEST||busy;
 $('nativeLargeApply').disabled=busy||!largeDirty||!largeOpened;
 $('nativeLargeDiscard').disabled=busy||!largeDirty;
 $('nativeLargeResetEdits').disabled=busy||largeDirty||!largeEdits.size;
 $('nativeLargeExport').disabled=busy||largeDirty||!largeSelectedFile();
 $('nativeLargeDraftSave').disabled=busy||largeDirty||!largeSelectedFile();
 $('nativeLargeDraftRestore').disabled=busy||largeDirty;
 $('nativeLargeDraftDelete').disabled=busy;
 $('nativeLargeAutoSave').disabled=busy||!largeAutoReady();
 $('nativeLargeEditInfo').textContent='已应用 '+largeEdits.size+' 个文件修改（当前页面内存）。'+(largeDirty?' 当前源码尚未应用，请先应用或放弃。':'')+(largeEdits.size?' 请下载 ZIP 备份；清除修改后才能更换原工程。':'');
}
function clearLargeSource(){
 largeReadEpoch++;largeOpened=null;largeLoaded='';largeDirty=false;$('nativeLargeText').value='';$('nativeLargeReadInfo').textContent='';
}
function renderLargeCatalog(){
 clearLargeSource();
 const result=largeCatalog?searchNativeArchiveFiles(largeCatalog,$('nativeLargeQuery').value,$('nativeLargeScope').value,largeOffset):{rows:[],total:0};
 largePageRows=result.rows;
 const select=$('nativeLargeFiles');select.replaceChildren();
 for(const f of result.rows)select.add(new Option(f.path+' · '+(largeEdits.get(f.path)?.length??f.size)+' B'+(largeEdits.has(f.path)?' · 已修改':''),f.path));
 if(result.rows.length)select.selectedIndex=0;
 $('nativeLargePage').textContent=result.total?'显示 '+(largeOffset+1)+'–'+(largeOffset+result.rows.length)+' / '+result.total+' 项':'无匹配文件';
 refreshLargeCatalogControls();
}
function forgetLargeCatalog(){
 $('nativeLargeRewriteRefs').checked=false;$('nativeLargeRefPreview').textContent='';
 $('nativeLargeAttachments').value='';$('nativeLargeAttachPrefix').value='';$('nativeLargeAttachInfo').textContent='尚未导入附件。';
 largeCatalogEpoch++;largeCatalog=null;largeOffset=0;
 $('nativeLargeQuery').value='';$('nativeLargeScope').value='all';
 $('nativeLargeCatalogInfo').textContent='尚未读取目录。';renderLargeCatalog();
}
$('nativeLargeZip').onchange=()=>{
 stopLargeAutosave('已更换 ZIP；请先手动保存或恢复当前工程。');
 largeRestoredFile=null;largeSavedFile=null;largeDraftRevision=null;largeUnsaved=false;
 forgetLargeCatalog();resetLargeResult();
};
$('nativeLargeForget').onclick=forgetLargeCatalog;
$('nativeLargeInspect').onclick=async()=>{
 if(active||ioBusy||largeDirty||largeEdits.size)return;
 const file=largeSelectedFile();
 if(!file||file.size>NATIVE_ARCHIVE_LIMIT){$('nativeLargeCatalogInfo').textContent='请选择 22 MiB 内的工程 ZIP。';return}
 forgetLargeCatalog();const epoch=largeCatalogEpoch;
 ioBusy=true;setBusy(true);
 try{
  const catalog=openNativeArchive(new Uint8Array(await file.arrayBuffer()));
  if(epoch!==largeCatalogEpoch||file!==largeSelectedFile())return;
  largeCatalog=catalog;
  $('nativeLargeCatalogInfo').textContent='目录 '+catalog.files.length+' 个文件，声明解压 '+(catalog.total/1048576).toFixed(2)+' MiB；ASCII 相对路径 .tex 候选 '+catalog.mainCandidates.length+' 项。尚未逐文件核验全部内容。';
  renderLargeCatalog();
 }catch(e){$('nativeLargeCatalogInfo').textContent='目录读取失败：'+e.message}
 finally{ioBusy=false;setBusy(false)}
};
for(const id of ['nativeLargeQuery','nativeLargeScope'])$(id).addEventListener(id==='nativeLargeQuery'?'input':'change',()=>{largeOffset=0;renderLargeCatalog()});
$('nativeLargePrev').onclick=()=>{largeOffset=Math.max(0,largeOffset-100);renderLargeCatalog()};
$('nativeLargeNext').onclick=()=>{largeOffset+=100;renderLargeCatalog()};
$('nativeLargeFiles').onchange=()=>{clearLargeSource();refreshLargeCatalogControls()};
$('nativeLargeChooseMain').onclick=()=>{
 const f=largePageRows.find(row=>row.path===$('nativeLargeFiles').value);
 if(!f?.mainCandidate||active||ioBusy)return;
 if($('nativeLargeMain').value!==f.path){$('nativeLargeMain').value=f.path;markLargeUnsaved()}
};
$('nativeLargeRead').onclick=async()=>{
 const f=largePageRows.find(row=>row.path===$('nativeLargeFiles').value),catalog=largeCatalog;
 if(!f?.readable||!catalog||active||ioBusy)return;
 clearLargeSource();const epoch=largeReadEpoch;
 $('nativeLargeReadInfo').textContent='正在解压及校验 '+f.path+'…';
 ioBusy=true;setBusy(true);
 try{
  const source=largeEdits.has(f.path)?new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(largeEdits.get(f.path)):await catalog.readText(f.path);
  if(epoch!==largeReadEpoch||catalog!==largeCatalog)return;
  $('nativeLargeText').value=source;largeOpened=f.path;largeLoaded=$('nativeLargeText').value;
  $('nativeLargeReadInfo').textContent=f.path+(largeEdits.has(f.path)?' · 已应用的 UTF-8 修改副本。':' · 已核验 CRC；UTF-8 源码。')+(f.path===NATIVE_MANIFEST?' 构建清单只读。':'');
 }catch(e){if(epoch===largeReadEpoch&&catalog===largeCatalog)$('nativeLargeReadInfo').textContent='读取失败：'+e.message}
 finally{ioBusy=false;setBusy(false)}
};
$('nativeLargeText').oninput=()=>{
 if(!largeOpened||largeOpened===NATIVE_MANIFEST||ioBusy||active)return;
 largeDirty=$('nativeLargeText').value!==largeLoaded;
 if(largeDirty){resetLargeResult();largeAutosave?.cancel();if($('nativeLargeAutoSave').checked)$('nativeLargeAutoInfo').textContent='源码尚未应用，自动保存暂停。'}
 else queueLargeAutosave();
 refreshLargeCatalogControls();
};
$('nativeLargeDiscard').onclick=()=>{
 if(ioBusy||active||!largeDirty)return;
 $('nativeLargeText').value=largeLoaded;largeDirty=false;refreshLargeCatalogControls();queueLargeAutosave();
};
$('nativeLargeApply').onclick=async()=>{
 if(ioBusy||active||!largeDirty||!largeOpened||!largeCatalog)return;
 const path=largeOpened,text=$('nativeLargeText').value;
 ioBusy=true;setBusy(true);
 try{
  largeEdits=await stageNativeArchiveText(largeCatalog,largeEdits,path,text);
  largeLoaded=$('nativeLargeText').value;largeDirty=false;markLargeUnsaved();
  const option=[...$('nativeLargeFiles').options].find(o=>o.value===path),file=largeCatalog.files.find(f=>f.path===path);
  if(option)option.textContent=path+' · '+(largeEdits.get(path)?.length??file.size)+' B'+(largeEdits.has(path)?' · 已修改':'');
  $('nativeLargeReadInfo').textContent=path+' · '+(largeEdits.has(path)?'修改已应用到内存副本。':'已恢复原文件内容。');
 }catch(e){$('nativeLargeReadInfo').textContent='应用失败：'+e.message}
 finally{ioBusy=false;setBusy(false)}
};
$('nativeLargeResetEdits').onclick=()=>{
 if(ioBusy||active||largeDirty||!largeEdits.size||!confirm('清除全部已应用的内存修改？原 ZIP 不会改变。'))return;
 largeEdits.clear();markLargeUnsaved();renderLargeCatalog();
};
async function largeArchiveForRun(){
 const file=largeSelectedFile();
 if(!file||file.size>NATIVE_ARCHIVE_LIMIT||largeDirty)throw Error('请选择 22 MiB 内的 ZIP 并先应用当前修改。');
 const original=new Uint8Array(await file.arrayBuffer());
 return rebuildNativeArchive(original,largeEdits);
}
$('nativeLargeExport').onclick=async()=>{
 if(ioBusy||active||largeDirty||!largeSelectedFile())return;
 ioBusy=true;setBusy(true);
 try{
  const archive=await largeArchiveForRun();
  await prepareNativeArchive(archive,$('nativeLargeMain').value.trim(),$('nativeLargeEngine').value);
  download(archive,'rhmath-large-edited.zip','application/zip');
  $('nativeLargeInfo').textContent='已请求下载完整修改副本；原 ZIP 未改动。';
 }catch(e){$('nativeLargeInfo').textContent='导出失败：'+e.message}
 finally{ioBusy=false;setBusy(false)}
};
async function saveLargeCheckpoint(automatic=false){
 if(ioBusy||active||largeDirty||!largeSelectedFile()||automatic&&!largeAutoEligible())return;
 largeAutosave?.cancel();
 ioBusy=true;setBusy(true);
 const info=$('nativeLargeDraftInfo');
 try{
  info.textContent=automatic?'正在自动核验并保存本机草稿…':'正在完整核验并保存本机草稿…';
  const archive=await largeArchiveForRun();
  const main=$('nativeLargeMain').value.trim(),engine=$('nativeLargeEngine').value;
  const prepared=await prepareNativeArchive(archive,main,engine);
  const saved=await saveLargeDraft({schema:1,archive:new Blob([archive],{type:'application/zip'}),name:'rhmath-large-draft.zip',main,engine,projectSha256:prepared.expected.projectSha256},largeDraftRevision);
  largeDraftRevision=saved.revision;largeSavedFile=largeSelectedFile();largeUnsaved=false;
  $('nativeLargeAutoInfo').textContent=$('nativeLargeAutoSave').checked?'已保存；等待下一次已应用修改。':'本机草稿已保存，可选择启用自动保存。';
  info.textContent='已保存本机草稿 '+saved.savedAt+'；'+prepared.files+' 个文件，工程 SHA-256 '+prepared.expected.projectSha256+'。不代表云端同步。';
 }catch(e){stopLargeAutosave('保存失败，已关闭自动保存；请核对冲突或下载 ZIP 备份。');info.textContent='本机保存失败：'+e.message+'；当前稿件仍保留在页面内存，请下载 ZIP 备份。'}
 finally{ioBusy=false;setBusy(false)}
}
$('nativeLargeDraftSave').onclick=()=>void saveLargeCheckpoint();
largeAutosave=createLargeAutosave({eligible:largeAutoEligible,save:()=>saveLargeCheckpoint(true)});
$('nativeLargeAutoSave').onchange=()=>{
 if(!$('nativeLargeAutoSave').checked){stopLargeAutosave('自动保存已关闭。');return}
 if(!largeAutoReady()){stopLargeAutosave('请先手动保存或恢复当前工程。');return}
 $('nativeLargeAutoInfo').textContent='自动保存已开启；仅保存已应用修改。';queueLargeAutosave();
};
$('nativeLargeDraftRestore').onclick=async()=>{
 if(ioBusy||active||largeDirty)return;
 if((largeSelectedFile()||largeEdits.size)&&!confirm('恢复本机已保存 ZIP，将替换当前大型工程及其内存修改。请先备份需要保留的版本。继续？'))return;
 ioBusy=true;setBusy(true);
 const info=$('nativeLargeDraftInfo');
 try{
  const saved=await loadLargeDraft();
  if(!saved){largeDraftRevision=null;largeSavedFile=null;stopLargeAutosave('没有可用草稿，请先手动保存。');info.textContent='尚无本机大型草稿。';return}
  const bytes=new Uint8Array(await saved.archive.arrayBuffer());
  const prepared=await prepareNativeArchive(bytes,saved.main,saved.engine);
  if(prepared.expected.projectSha256!==saved.projectSha256)throw Error('保存的工程摘要不一致。');
  const catalog=openNativeArchive(bytes),file=new File([saved.archive],saved.name,{type:'application/zip'});
  // Do not replace the active state until all bytes and settings are verified.
  stopLargeAutosave('已恢复草稿；可重新选择启用自动保存。');largeEdits.clear();forgetLargeCatalog();resetLargeResult();
  $('nativeLargeZip').value='';largeRestoredFile=file;largeCatalog=catalog;
  $('nativeLargeMain').value=saved.main;$('nativeLargeEngine').value=saved.engine;
  largeDraftRevision=saved.revision;largeSavedFile=file;largeUnsaved=false;
  $('nativeLargeCatalogInfo').textContent='已恢复本机 ZIP：'+saved.name+'；'+catalog.files.length+' 个文件，全部内容及摘要已核验。';
  renderLargeCatalog();
  info.textContent='已恢复 '+saved.savedAt+' 的本机草稿；保存时的修改已成为新基准。';
 }catch(e){info.textContent='本机恢复失败：'+e.message+'；未替换当前大型工程。'}
 finally{ioBusy=false;setBusy(false)}
};
$('nativeLargeDraftDelete').onclick=async()=>{
 if(ioBusy||active)return;
 ioBusy=true;setBusy(true);
 const info=$('nativeLargeDraftInfo');
 try{
  const saved=await loadLargeDraft();
  if(!saved){largeDraftRevision=null;info.textContent='尚无本机大型草稿。';return}
  if(!confirm('删除 '+saved.savedAt+' 的本机大型草稿？当前打开的工程不会删除。'))return;
  await deleteLargeDraft(saved.revision);largeDraftRevision=null;largeSavedFile=null;stopLargeAutosave('本机草稿已删除；自动保存已关闭。');if(largeSelectedFile())largeUnsaved=true;
  info.textContent='已删除本机大型草稿；当前打开工程不变。';
 }catch(e){info.textContent='本机删除失败：'+e.message}
 finally{ioBusy=false;setBusy(false)}
};
function publishLargeStructure(catalog,file){
 // Publish only after full preflight. Preserve the observed storage revision
 // for the same logical project, never reuse it for an unrelated upload.
 const sameSavedProject=largeAutoReady();
 largeEdits.clear();largeCatalog=catalog;largeRestoredFile=file;
 $('nativeLargeZip').value='';if(sameSavedProject)largeSavedFile=file;
 largeCatalogEpoch++;largeOffset=0;$('nativeLargeQuery').value='';$('nativeLargeScope').value='all';
 $('nativeLargeCatalogInfo').textContent='当前工程 '+catalog.files.length+' 个文件；完整内容已核验。';
 markLargeUnsaved();renderLargeCatalog();
}
async function confirmLargeReferencePlan(action,details){
 const dialog=$('nativeLargeRefDialog');
 if(typeof dialog.showModal!=='function')throw Error('当前浏览器不支持引用审查窗口。');
 $('nativeLargeRefAction').textContent=action;
 $('nativeLargeRefDetails').textContent=details;
 dialog.returnValue='cancel';
 return new Promise((resolve,reject)=>{
  function closed(){resolve(dialog.returnValue==='apply')}
  dialog.addEventListener('close',closed,{once:true});
  try{dialog.showModal()}catch(e){dialog.removeEventListener('close',closed);reject(e)}
 });
}
async function changeLargeStructure(kind){
 if(ioBusy||active||largeDirty||!largeCatalog)return;
 const selected=largePageRows.find(f=>f.path===$('nativeLargeFiles').value),target=$('nativeLargeTarget').value.trim();
 const operation=kind==='add'?{kind,path:target}:{kind,path:selected?.path,target};
 if(kind!=='add'&&!selected)return;
 const action=kind==='add'?'新增 '+target:kind==='rename'?'移动 '+selected.path+' → '+target:'删除 '+selected.path;
 const rewrite=kind==='rename'&&$('nativeLargeRewriteRefs').checked;
 if(!rewrite&&!confirm(action+'？已应用的文本修改将合并到新的内存工程基准，原 ZIP 不变；不会自动更新 TeX 引用。请确认已备份。'))return;
 ioBusy=true;setBusy(true);
 const info=$('nativeLargeStructureInfo');
 try{
  const main=$('nativeLargeMain').value.trim(),engine=$('nativeLargeEngine').value,original=await largeArchiveForRun();
  let changed;
  const preview=$('nativeLargeRefPreview');preview.textContent='';
  if(rewrite){
   info.textContent='正在扫描并生成字面引用修改计划…';
   const plan=await planNativeReferenceMove(original,main,engine,operation.path,operation.target);
   const rows=plan.details.map(d=>d.path+'：'+d.count+' 处'+d.examples.map(e=>'\n  第 '+e.line+' 行：'+e.before+'\n       → '+e.after).join(''));
   const summary='扫描 '+plan.scanned+' 个源码；拟修改 '+plan.details.length+' 个文件、'+plan.count+' 处字面引用。';
   preview.textContent=summary+'\n'+rows.join('\n')+'\n仅为静态匹配；动态引用、相对解析语义与构建清单仍需人工核对。';
   if(!await confirmLargeReferencePlan(action,preview.textContent)){
    info.textContent='已取消引用同步；原工程保持不变。';return;
   }
   changed=plan.bytes;
  }else changed=mutateNativeArchive(original,main,engine,operation);
  const prepared=await prepareNativeArchive(changed,main,engine);
  const catalog=openNativeArchive(changed),file=new File([changed],'rhmath-large-structured.zip',{type:'application/zip'});
  publishLargeStructure(catalog,file);
  $('nativeLargeRewriteRefs').checked=false;
  info.textContent=action+' 已完成'+(rewrite?'（已应用字面引用计划）':'')+'；当前工程 SHA-256 '+prepared.expected.projectSha256+'。请核对引用并保存或下载备份。';
 }catch(e){info.textContent='文件操作失败：'+e.message+'；原工程保持不变。'}
 finally{ioBusy=false;setBusy(false)}
}
$('nativeLargeAttachments').onchange=refreshLargeCatalogControls;
$('nativeLargeAttach').onclick=async()=>{
 if(ioBusy||active||largeDirty||!largeCatalog)return;
 const selected=Array.from($('nativeLargeAttachments').files||[]),prefix=$('nativeLargeAttachPrefix').value.trim();
 if(!selected.length)return;
 if(!confirm('导入 '+selected.length+' 个附件到 '+(prefix||'工程根目录')+'？不覆盖已有文件，将已应用修改合并为新内存工程；原 ZIP 不变。'))return;
 ioBusy=true;setBusy(true);
 const info=$('nativeLargeAttachInfo');
 try{
  const main=$('nativeLargeMain').value.trim(),engine=$('nativeLargeEngine').value,original=await largeArchiveForRun();
  const plan=planNativeAttachments(original,main,engine,selected,prefix);
  info.textContent='正在读取 '+selected.length+' 个附件，共 '+plan.addedSize+' 字节，并核验完整工程…';
  const changed=await appendNativeAttachments(original,main,engine,selected,prefix);
  const prepared=await prepareNativeArchive(changed,main,engine);
  const catalog=openNativeArchive(changed),file=new File([changed],'rhmath-large-attachments.zip',{type:'application/zip'});
  publishLargeStructure(catalog,file);
  $('nativeLargeAttachments').value='';
  info.textContent='已导入 '+selected.length+' 个附件；工程共 '+prepared.files+' 个文件，SHA-256 '+prepared.expected.projectSha256+'。请保存或下载备份。';
 }catch(e){info.textContent='附件导入失败：'+e.message+'；原工程保持不变。'}
 finally{ioBusy=false;setBusy(false)}
};
$('nativeLargeAdd').onclick=()=>void changeLargeStructure('add');
$('nativeLargeRename').onclick=()=>void changeLargeStructure('rename');
$('nativeLargeRemove').onclick=()=>void changeLargeStructure('delete');
$('nativeLargeClose').onclick=()=>{
 if(ioBusy||active||!largeSelectedFile())return;
 if((largeUnsaved||largeDirty)&&!confirm('关闭当前大型工程？未保存修改将丢失，本机已保存草稿不变。'))return;
 stopLargeAutosave('已关闭工程；请先手动保存或恢复新工程。');
 largeEdits.clear();largeRestoredFile=null;largeSavedFile=null;largeDraftRevision=null;largeUnsaved=false;
 $('nativeLargeZip').value='';forgetLargeCatalog();resetLargeResult();
 $('nativeLargeStructureInfo').textContent='当前大型工程已关闭，本机保存副本不变。';
};
refreshLargeCatalogControls();
$('nativeLargeMain').oninput=markLargeUnsaved;
$('nativeLargePdf').onclick=()=>{if(largePdf)download(largePdf,'rhmath-large-native.pdf','application/pdf')};
$('nativeLargeResult').onclick=()=>{if(largeResult)download(largeResult,'rhmath-large-native-result.zip','application/zip')};
$('nativeLargeRun').onclick=()=>void runPrivateNative(false,true);
$('nativeLargeEngine').addEventListener('change',markLargeUnsaved);
window.addEventListener('beforeunload',e=>{if(largeDirty||largeUnsaved){e.preventDefault();e.returnValue=''}});
function runPrivateNative(chapterMode=false,largeMode=false){return privateJournalAction(()=>runPrivateNativeLocked(chapterMode,largeMode))}
async function runPrivateNativeLocked(chapterMode=false,largeMode=false){
 if(!privateOrigin||active||ioBusy||largeMode&&largeDirty)return;
 if(!privateServiceReady){$('privateNativeInfo').textContent='原生服务尚未通过健康检查；请恢复原任务或重新加载页面。';return}
 if(privateRecovery){$('privateNativeInfo').textContent='仍有未确认原任务，请先恢复或明确放弃记录。';return}
 const token=$('privateNativeToken').value.trim();
 if(!/^[A-Za-z0-9_-]{32,128}$/.test(token)){status('请输入私有原生服务令牌。');return}
 if(!confirm(largeMode?'将所选完整大型 ZIP（包含已应用修改）上传至管理员配置的私有 HTTPS 服务，仅用于受信任稿件。独立结果不替换当前编辑器。继续？':chapterMode?'将完整工程的章节试编副本上传至管理员配置的私有 HTTPS 原生服务；仅适用于受信任稿件，且不会替换整书 PDF。请确认服务器及数据处理方式。继续？':'将完整工程上传至本站管理员配置的私有原生服务。仅适用于受信任稿件；请确认服务器及其数据处理方式。继续？'))return;
 const keepSync=!chapterMode&&$(largeMode?'nativeLargeKeepSync':'privateNativeKeepSync').checked;
 if(!chapterMode)$(largeMode?'nativeLargeKeepSync':'privateNativeKeepSync').checked=false;
 if(chapterMode)resetChapterPreview();
 if(largeMode)resetLargeResult();
 ioBusy=true;setBusy(true);const jobId=crypto.randomUUID().replaceAll('-',''),stop=$('privateNativeCancel');
 const signal=AbortSignal.timeout(870000);let identity=null,scope=null;
 const request=(action,s=signal,archive,expected)=>privateNativeRequest(privateOrigin,fetch,token,jobId,action,s,archive,expected,identity);
 let terminal=false,finished=false,releaseAllowed=false;
 stop.hidden=false;stop.disabled=true;
 $('privateNativeLog').textContent='';
 try{
  let p,entries,expected,archive;
  if(keepSync&&!await probePrivateNative(privateOrigin,fetch,AbortSignal.timeout(4000),true))throw Error('服务器未确认原生定位能力，请取消保留选项后编译。');
  if(largeMode){
   const file=largeSelectedFile();
   if(!file||file.size>NATIVE_ARCHIVE_LIMIT)throw Error('请选择 22 MiB 内的大型工程 ZIP。');
   $('nativeLargeInfo').textContent='正在逐文件解压核验工程…';
   archive=await largeArchiveForRun();
   const info=await prepareNativeArchive(archive,$('nativeLargeMain').value.trim(),$('nativeLargeEngine').value);
   expected=info.expected;signal.throwIfAborted();
   $('nativeLargeInfo').textContent='已核验 '+info.files+' 个文件，解压 '+(info.bytes/1048576).toFixed(2)+' MiB；工程 SHA-256 '+expected.projectSha256+'。';
  }else{({p,entries,expected}=await nativeSnapshot());}
  const generation=editGeneration;
  let draft=null;
  if(chapterMode){
   draft=nativeChapterPreview(entries,expected.main,expected.engine,$('nativeChapterPath').value.trim());
   entries=draft.entries;expected={...expected,projectSha256:await nativeFingerprint(entries)};
   $('nativeChapterInfo').textContent='正在私有服务试编 '+draft.chapter+'；独立草稿，不用于整书出版。';
  }
  let cached=null,bytes;
  if(!chapterMode&&!keepSync&&$('privateNativeReuse').checked){
   identity=await privateNativeCacheIdentity(privateOrigin,fetch,token,AbortSignal.timeout(4000));
   scope=identity?await privateNativeCacheScope(privateOrigin,token,identity):null;
   cached=scope?privateResultCache.lookup(scope,expected):null;
   if(!cached)clearPrivateResultCache(identity?'未命中同输入成功结果；实际编译。':'服务身份无法核验；实际编译，不保留复用结果。');
  }
  if(cached){
   bytes=cached;
   $('privateNativeCacheInfo').textContent='命中完全相同工程、主文件、引擎、服务实例及镜像；未上传工程、未运行 TeX。';
   $('privateNativeInfo').textContent='正在核验已保留的成功结果。';
  }else{
  $('privateNativeInfo').textContent=chapterMode?'正在提交完整工程的章节试编副本…':'正在提交完整工程…';
  // A lost submit acknowledgement is ambiguous; keep this exact ID and
  // query it, never resend the archive. Explicit rejection keeps no record.
  if(!largeMode)archive=pack(entries);
  signal.throwIfAborted();
  // 在实际上传前落盘，刷新或关闭页面也不会丢失任务 ID。
  const useChunks=largeMode&&$('privateNativeChunks').checked;
  if(useChunks&&!privateChunksReady)throw Error('服务器未确认分块能力；请取消勾选后使用整包模式。');
  if(useChunks&&largeEdits.size&&!confirm('当前 ZIP 含合并编辑。跨刷新续传需要字节完全一致的归档；请先导出大型工程 ZIP 并保留备份。已备份并继续分块上传？'))return;
  $('privateNativeChunkProgress').hidden=true;
  const upload=useChunks?await privateUploadMetadata(archive):undefined;
  signal.throwIfAborted();
  writePrivateJournal({schema:1,jobId,expected,createdAt:Date.now(),releaseOnly:false,...(upload?{upload}:{})},null);
  let unconfirmed=false,first;
  if(upload){
   const uploadRequest=(action,s,part)=>privateUploadRequest(privateOrigin,fetch,token,jobId,action,s,upload,expected,part,identity);
   await uploadPrivateWithPause(uploadRequest,archive,upload,signal,stop);
  }else try{
   first=await submitPrivateNativeOnce(request,signal,archive,expected,{onUnconfirmed:()=>{unconfirmed=true},onRetry:privateRetryNotice});
  }catch(e){
   if(!unconfirmed&&e instanceof PrivateNativeHttpError&&[400,403,409,410,413].includes(e.status))clearPrivateJournal();
   throw e;
  }
  enablePrivateCancel(request,signal,stop,()=>finished||terminal);
  const data=await waitPrivateJob(request,signal,stop,first);
  terminal=true;
  if(data.status!=='ready'){
   releaseAllowed=true;
   throw Error(data.status==='cancelled'?'服务已确认取消。':'原生任务未成功：'+data.status);
  }
  bytes=await retryPrivateNative(request,'result',signal,{onRetry:privateRetryNotice});
  }
  const result=await readNativeResult(bytes,expected),decoded=chapterMode?null:await nativeSyncText(result.sync);
  signal.throwIfAborted();if(!largeMode&&generation!==editGeneration)throw Error('工程已修改，结果不覆盖当前稿件。');
  if(largeMode){
   largePdf=result.pdf;largeResult=bytes;$('nativeLargePdf').disabled=!largePdf;$('nativeLargeResult').disabled=false;
   publishLargeSync(archive,expected,largePdf,decoded);publishLargeDiagnostics(result,expected);
   resetPublication('nativeLargePublication',largePdf,result.publicationPreflight);
   $('nativeLargeInfo').textContent+=' 原生结果 '+result.status+'；'+(largePdf?'PDF 已返回。':'无 PDF，请下载结果 ZIP 查看日志。');
   $('privateNativeInfo').textContent=cached?'大型工程同输入结果已复用；未运行 TeX。':'大型工程结果已核对摘要，可独立下载。';
  }else if(chapterMode){publishChapterDraft(draft,result,bytes,'私有 HTTPS');status('私有 HTTPS 章节试编已返回；整书 PDF 与缓存未替换。');$('privateNativeInfo').textContent='章节试编结果已核对摘要，可独立下载。';}
  else{publishNativeResult(result,p,decoded);publishNativeArchive(bytes,p);$('privateNativeInfo').textContent=cached?'同输入结果已复用；未运行 TeX。':'结果已核对工程摘要，可下载 ZIP。';}
  if(!cached)releaseAllowed=true;
  if(!cached&&keepSync&&(largeMode?await keepLargeExact(jobId,expected,result.pdf):await keepOrdinaryExact(jobId,expected,result.pdf,p,entries))){
   releaseAllowed=false;$('privateNativeInfo').textContent+=' 已按本次选项保留原结果用于原生定位，最长原有 10 分钟期限。';
  }else if(keepSync){$(largeMode?'nativeLargeExactInfo':'nativeExactInfo').textContent='未取得可用原生定位快照（普通工程要求编辑器与实际 TeX 一致）；本次仍自动释放结果。';}
  if(cached){status('私有原生完全相同成功结果已复用；本次未运行 TeX，归档日志和耗时来自上次编译。');}
  else if(!chapterMode&&scope&&$('privateNativeReuse').checked){
   const kept=privateResultCache.store(scope,expected,bytes,result,assessCompileLog(result.log,''));
   $('privateNativeCacheInfo').textContent=kept?'已保留无警告成功结果；同输入可直接复用。':'未达到复用条件（失败、警告或归档超限）。';
  }
 }catch(e){if(!chapterMode)clearPrivateResultCache('原生任务未完成；复用记录已清除。');if(largeMode)$('nativeLargeInfo').textContent='大型工程未完成：'+e.message;if(chapterMode)$('nativeChapterInfo').textContent='章节试编未完成：'+e.message;status('私有原生任务：'+e.message);$('privateNativeInfo').textContent=e.message+(privateRecovery?(privateRecovery.upload?'；保留原分块恢复记录，未新建任务。':'；保留原任务恢复记录，未再次上传。'):'')}
 finally{
  finished=true;stop.disabled=true;
  if(releaseAllowed&&privateRecovery){
   try{writePrivateJournal(releaseOnlyRecord(privateRecovery),privateRecovery.jobId);await releasePrivateJob(request);clearPrivateJournal()}catch{$('privateNativeInfo').textContent+='；服务端结果未确认释放，可再次恢复。'}
  }
  stop.hidden=true;stop.onclick=null;ioBusy=false;setBusy(false);showPrivateRecovery();
 }
}
$('nativeRun').onclick=()=>void runNative(false);
$('nativeForce').onclick=()=>void runNative(true);

$('downloadSource').onclick=()=>{try{const s=settings();download(s.source,s.mode==='markdown'?s.mainFile.replace(/\.tex$/i,'.md'):s.mainFile,'text/plain;charset=utf-8')}catch(e){status(e.message)}};
$('downloadTex').onclick=async()=>{if(active||ioBusy)return;ioBusy=true;setBusy(true);try{const p=await prepare(true);download(p.doc,p.name,'application/x-tex')}catch(e){status(e.message)}finally{ioBusy=false;setBusy(false)}};
$('downloadLog').onclick=()=>download(logDownloadText,'compile.log','text/plain;charset=utf-8');
function release(job){clearTimeout(job.timer)}
// An exact preview URL is an explicit user selection, independent of the build default.
const capacityPreview=explicitCapacityPreview();
const capacityProduction=explicitCapacityProduction();
if(capacityPreview||capacityProduction)$('unifiedBusytex').checked=true;
function renderRuntimeSelection(){
 $('runtimeSelectionInfo').textContent=$('unifiedBusytex').checked
  ?(capacityProduction?'当前选择：1 GiB 正式发布候选内核。需要独立版本资源服务，未启用或握手失败时不回退。':capacityPreview?'当前选择：1 GiB 独立预览候选内核。仍需通过同源固定资源握手，失败不回退。':'当前选择：统一 BusyTeX 固定内核。')
  :'当前选择：旧 Siglum 兼容路径；XeLaTeX 字体故障仍可能存在。';
}
renderRuntimeSelection();
function selectedRuntime(){return $('unifiedBusytex').checked?'busytex':'siglum'}
function invalidateRuntimeResult(){lastCompile=null;idleCompile.cancel();editGeneration++;resetChapterPreview();clearResult();clearExamPdf();$('examCompileInfo').textContent='编译内核已切换，请重新编译试卷。'}
$('unifiedBusytex').onchange=()=>{invalidateRuntimeResult();showHandoff(true);renderRuntimeSelection();status($('unifiedBusytex').checked?'统一 BusyTeX 已启用；自动识别 LuaLaTeX 源码，只使用同源中文资源，失败不自动切换。':'恢复旧 Siglum 路径；其 XeLaTeX 字体故障仍可能存在。')};
$('isolatedCompile').onchange=()=>{invalidateRuntimeResult();status($('isolatedCompile').checked?'实验性独立会话已启用，下次编译使用该模式。':'已恢复常规编译模式。')};
function makeCompiler(job,engine,trace){return new SingleOperationCompiler({...engineMountOptions(engine),onLog:trace.push,onProgress:stage=>{if(active===job&&!job.abort.signal.aborted)$('engineProgress').textContent=engineStage(stage)},wasmUrl:latexRuntimeOrigin+'/wasm/busytex.wasm',bundlesUrl:latexRuntimeOrigin+'/bundles',ctanProxyUrl:latexRuntimeOrigin,workerUrl:'/static/latex/worker.js',jsUrl:'/static/latex/busytex.js',xzwasmUrl:'/static/latex/xzwasm.js',enableDocCache:false})}
async function runEngine(job,payload){
 const progress=stage=>{if(active===job&&!job.abort.signal.aborted)$('engineProgress').textContent=engineStage(stage)};
 if((job.identity?.runtime??selectedRuntime())==='busytex'){job.isolated=true;progress('init');return compileInSession(payload,{signal:job.abort.signal,onProgress:progress,runtime:'busytex'})}
 if(payload.engine==='lualatex')throw Error('LuaLaTeX 仅可在统一 BusyTeX 模式编译；不会回退旧引擎。');
 if(job.isolated){progress('init');return compileInSession(payload,{signal:job.abort.signal,onProgress:progress})}
 const trace=createEngineTrace();
 try{
  const result=await engineGate.run(()=>{progress('init');return makeCompiler(job,payload.engine,trace)},job.abort.signal,async(compiler,signal)=>{if(payload.arphic){progress('loading');if(!await compiler.ctanFetcher.fetchTexLivePackage('arphic'))throw Error('中文字体下载失败，请检查网络后重试。')}signal.throwIfAborted();return compiler.compile(payload.source,{engine:payload.engine,mainFile:payload.mainFile,additionalFiles:payload.additionalFiles,useCache:false})});
  const engineTrace=trace.read();
  return retainRuntimeTrace(result,engineTrace);
 }catch(e){job.abort.signal.throwIfAborted();return {success:false,error:e?.message||String(e),log:'',engineTrace:trace.read()}}
}
async function runHealthCheck(suite='basic'){
 if(active||ioBusy)return;if(engineGate.busy){status('上一引擎仍在执行或清理，请稍后重试或保存工程后刷新。');return}$('engineProgress').textContent='';
 const job={abort:new AbortController(),timer:null,probe:true,isolated:$('isolatedCompile').checked};
 active=job;setBusy(true);const report=$('runtimeReport');
 report.textContent=(suite==='extended'?'专项自检：双引擎多轮引用、BibTeX、TikZ 与中文书稿':'基础与中文自检')+'\n正在校验部署资源…';
 const probeRun=crypto.randomUUID();
 job.timer=setTimeout(()=>{if(active===job){report.textContent+='\n自检超时；未完成项目不能视为通过。';stop('自检超时。')}},suite==='extended'?480000:240000);
 try{
  if($('unifiedBusytex').checked){report.textContent='统一 BusyTeX 同源模式：每个实际编译会话检查固定中文补充包清单；本自检不等同于完整资源哈希审计。'}else{
  const checked=await runtimeProbe(latexRuntimeRelease,job.abort.signal,fetch,PINNED_MANIFEST_SHA256);job.abort.signal.throwIfAborted();
  report.textContent='资源哈希校验通过：'+checked.join('、')+'\n运行版本：'+latexRuntimeRelease;
  try{const wasm=await probeWasm(latexRuntimeOrigin,job.abort.signal);job.abort.signal.throwIfAborted();report.textContent+='\nWASM 文件头检查通过（HTTP '+wasm.status+'；仅检查前 8 字节，不代表完整性或编译成功）。'}catch(e){job.abort.signal.throwIfAborted();report.textContent+='\nWASM 文件头检查未通过：'+(e.message||String(e))+'；继续实际引擎测试。'}
  }
  const results=await runRuntimeCases({suite,signal:job.abort.signal,pdfValid,extractText:extractProbePdfText,
   onCase:(item,row)=>{if(active!==job)return;report.textContent+=row?'\n'+(row.outcome==='passed'?'通过：'+row.bytes+' 字节有效 PDF，固定文本标记已核对':'未通过：'+row.reason):'\n\n正在检查 '+item.label+'…'},
   run:async item=>{
    job.abort.signal.throwIfAborted();
    const additionalFiles=Object.fromEntries(Object.entries(item.files).map(([p,s])=>[p,enc.encode(s)]));
    return runEngine(job,{source:item.source,engine:item.engine,mainFile:'rhmath-probe-'+probeRun+'-'+item.id+'.tex',additionalFiles,arphic:item.arphic})
   }});
  const passed=results.filter(r=>r.outcome==='passed').length;
  report.textContent+='\n\n完成 '+passed+'/'+results.length+' 项。已通过项目核对固定 PDF 文本标记及日志；并非逐字或视觉校验，不代表 Elegant 等复杂工程通过。'+(suite==='extended'?' TikZ 仅验证节点文字；中文书稿仅核对固定章节文字及公式引用，未核验目录页码与视觉排版；未验证 Biber、MakeIndex 或 Elegant 原版。':'');
  status(passed===results.length?'运行环境'+(suite==='extended'?'专项':'基础与中文')+'样例自检完成，当前稿件未改动。':'运行环境部分样例未通过，请查看自检明细。');
 }catch(e){if(active===job){report.textContent+='\n自检中断：'+(e.message||String(e));status('运行环境自检未完成。')}}
 finally{release(job);if(active===job){active=null;$('engineProgress').textContent='';setBusy(false)}}
}
$('runtimeCheck').onclick=()=>void runHealthCheck('basic');
$('runtimeDeepCheck').onclick=()=>void runHealthCheck('extended');
$('downloadRuntimeReport').onclick=()=>download($('runtimeReport').textContent,'rhmath-runtime-check.txt','text/plain;charset=utf-8');
function stop(message){const job=active;if(!job)return;idleCompile.cancel();active=null;job.abort.abort();release(job);if(job.exam){examResults.clear(job.edition);$('examCompileLog').textContent='';$('examCompileInfo').textContent=message}else if(job.probe)$('runtimeReport').textContent+='\n自检已停止。';setBusy(false);$('engineProgress').textContent=job.isolated?'已移除独立编译会话，旧结果不会返回。':engineGate.busy?'已取消当前任务；旧引擎操作尚未结束，结果将丢弃；可继续编辑或保存。若长时间未恢复，请保存后刷新。':'';status(message)}
$('cancel').onclick=()=>{if(active?.exam){stop('试卷编译已取消。');return}idleCompile.cancel();$('autoCompile').checked=false;$('autoCompileInfo').textContent='已取消编译并关闭自动编译。';stop('编译已取消。')};
function switchPreview(){if(!pdfFile)return;const useCanvas=$('previewMode').value==='canvas';$('preview').hidden=useCanvas;if(useCanvas){$('preview').removeAttribute('src');void pdfView.open(pdfFile,syncPoints)}else{pdfView.close();$('preview').src=pdfUrl}}
$('previewMode').onchange=switchPreview;
$('syncDownload').onclick=()=>{if(currentSync&&syncGeneration===editGeneration)download(currentSync,mainName().replace(/.tex$/i,'.synctex'),'text/plain;charset=utf-8')};
function forwardSource(child){
 if(active||ioBusy||syncGeneration!==editGeneration||!syncPoints.length&&!ordinaryExactSession)return;
 if(child&&!editing){$('syncInfo').textContent='请先打开要定位的子文件。';return}
 const field=$(child?'dependencyText':'source'),path=child?editing:mainName();
 if($('previewMode').value!=='canvas'){$('previewMode').value='canvas';switchPreview()}
 const line=sourceLine(field.value,field.selectionStart);
 if(ordinaryExactSession){
  const current=pdfView.capture();
  if(!current){$('nativeExactInfo').textContent='请等待内置 PDF 加载后再次定位。';return}
  void queryOrdinaryExact({direction:'forward',source:path,line},()=>current()&&(!child||editing===path)&&sourceLine(field.value,field.selectionStart)===line);return;
 }
 pdfView.forward(path,line);
}
$('syncMain').onclick=()=>forwardSource(false);
$('syncChild').onclick=()=>forwardSource(true);
function displayPdf(bytes,name,raw=null,identity=null){
 const blob=new Blob([bytes],{type:'application/pdf'});if(blob.size<5)throw Error('引擎未返回有效 PDF 内容。');
 pdfFile=new File([blob],name.replace(/\.tex$/i,'.pdf'),{type:'application/pdf'});
 pdfCompileIdentity=identity;
 pdfUrl=URL.createObjectURL(pdfFile);$('pdfDownload').href=pdfUrl;$('pdfDownload').download=pdfFile.name;$('pdfOpen').href=pdfUrl;
 currentSync=boundedSync(raw);syncGeneration=editGeneration;const location=identity?locateSync(currentSync,identity,$('source').value,$('mode').value):{points:[],message:'没有可用的定位数据。'};syncPoints=location.points;$('syncInfo').textContent=location.message;$('syncDownload').disabled=!currentSync;$('syncMain').disabled=$('syncChild').disabled=!syncPoints.length;
 $('pdfActions').hidden=false;switchPreview();
 try{$('sharePdf').hidden=!(navigator.canShare?.({files:[pdfFile]})&&navigator.share)}catch{$('sharePdf').hidden=true}
}
$('sharePdf').onclick=async()=>{try{if(pdfFile)await navigator.share({files:[pdfFile],title:pdfFile.name})}catch(e){if(e.name!=='AbortError')status('分享失败，请使用下载 PDF。')}};
async function compileProject(force=false,signal=null){
 if(signal?.aborted)return;
 idleCompile.cancel();if(active||ioBusy)return;if(composingSource||composingChild){status('请先完成中文输入，再编译。');return}if(engineGate.busy){status('上一引擎仍在执行或清理，请稍后重试或保存工程后刷新。');return}$('engineProgress').textContent='';clearResult();
 let p,identity;ioBusy=true;setBusy(true);try{const blocked=handoffBlock(handoff,{allowLua:$('unifiedBusytex').checked});if(blocked){showAdvancedProfileBlock(blocked);status(blocked);return {kind:'advanced-profile-required',error:blocked,log:''}}if(editing)await commitDependencyBuffer();checkProject(files);p=await prepare($('unifiedBusytex').checked);identity=compileIdentity(p,files,selectedRuntime())}catch(e){status(e.message);return}finally{ioBusy=false;setBusy(false)}
 if(signal?.aborted)return;
 if(lastGood&&reusableCompile(lastCompile,identity,force)){showLog(lastCompile.log,p.doc);showAdvice('',lastCompile.log);displayPdf(lastGood,p.name,lastCompile.sync,identity);const warnings=logWarnings(lastCompile.log);if(warnings.length)$('logDetails').open=true;status('PDF 已生成（复用本次会话完全相同的成功输入；未重新运行 TeX）'+(warnings.length?'，仍需处理：'+warnings.join('、'):'。'));$('autoCompileInfo').textContent='输入完全相同，跳过重复编译。';return}
 // Do not promote a previous success after a failed or cancelled real attempt.
 lastCompile=null;
 const job={abort:new AbortController(),timer:null,identity,generation:editGeneration,isolated:$('isolatedCompile').checked};active=job;setBusy(true);
 const abortCompile=()=>{if(active===job)stop('AI 出版任务已取消。')};signal?.addEventListener('abort',abortCompile,{once:true});
 job.timer=setTimeout(()=>{if(active===job)stop('编译超时（240 秒）。请检查网络、宏包和字体后重试。')},240000);
 try{
  status('正在检查工程依赖并初始化 TeX 引擎…');
  await checkReferences(p,job);job.abort.signal.throwIfAborted();
  const additionalFiles=Object.fromEntries(await Promise.all([...identity.files].map(async([name,file])=>[name,new Uint8Array(await file.arrayBuffer())])));
  job.abort.signal.throwIfAborted();
  const arphic=p.engine==='pdflatex'&&needsArphic([p.doc,...Object.entries(additionalFiles).filter(([name,bytes])=>/\.(?:tex|ltx|sty|cls)$/i.test(name)&&bytes.byteLength<=MAX_MAIN).map(([,bytes])=>new TextDecoder().decode(bytes))]);
  const attempt=()=>{status('正在使用 '+p.engine+' 编译 '+(resultIsCurrent(job,active,editGeneration)?'当前':'旧')+'源码快照…');return runEngine(job,{source:p.doc,engine:p.engine,mainFile:p.name,additionalFiles,arphic})};
  const {result,firstFailure}=await runCompileAttempts(attempt,{signal:job.abort.signal,isCurrent:()=>resultIsCurrent(job,active,editGeneration),onRetry:()=>status('检测到暂时性资源故障，正在重建引擎并重试一次…')});
  if(active!==job)return;
  const quality=assessCompileLog(result.log,result.error,result.engineTrace);
  if(!resultIsCurrent(job,active,editGeneration)){
   if(result.success&&pdfValid(result.pdf)&&quality.reusable){const oldFile=new File([result.pdf],p.name.replace(/\.tex$/i,'.pdf'),{type:'application/pdf'});rememberLastGood(oldFile,p.name,p.engine);if(lastGood)lastCompile=boundedCompileRecord(identity,lastGood,result.log,boundedSync(result.syncTexData));status('旧快照编译成功；当前稿件已变化，未更新当前 PDF。'+(lastGood?'旧结果可在上次成功结果区下载。':'旧结果超过会话保存上限。'))}
   else status(result.success&&pdfValid(result.pdf)?'旧快照生成 PDF，但日志仍需核验；不覆盖上次成功结果。':'旧快照编译失败；当前稿件已变化，不展示旧错误定位。');
   return;
  }
  showLog(result.log,p.doc,result.error);showAdvice(result.error,result.log,result.engineTrace);
  if(result.engineTrace&&(!result.success||compileFailureKind('','',result.engineTrace)!=='tex-failure')){const trace=String(result.engineTrace).slice(0,56000);$('engineTrace').textContent=trace;logDownloadText+='\n\n'+trace;$('downloadLog').disabled=false}
  if(firstFailure){const text='第一次编译的资源故障（独立节选，不用于最终日志质量判定）：\n'+(firstFailure.error||'未返回错误信息')+'\n'+firstFailure.log;$('retryReport').textContent=text;logDownloadText+='\n\n'+text;$('logDetails').open=true}
  const failureKind=compileFailureKind(result.error,result.log,result.engineTrace);
  const runtimePaused=job.runtimePaused=pauseRuntimeAuto(failureKind);
  if(!result.success){
   $('logDetails').open=true;
   status(failureKind==='runtime-capacity'?'编译失败：引擎内存或 TeX 容量不足；原稿不变，请查看日志。':failureKind==='native-font-runtime'?'编译失败：底层字体初始化失败；原稿不变，请查看日志。':'编译失败：'+latexProblem(result.error,result.log||''));
   return {kind:failureKind,error:result.error||'',log:result.log||''};
  }
  const bytes=result.pdf;if(!pdfValid(bytes))throw Error('引擎未返回完整 PDF 文件。');
  displayPdf(bytes,p.name,result.syncTexData,identity);
  if(quality.reusable){rememberLastGood(pdfFile,p.name,p.engine);if(lastGood)lastCompile=boundedCompileRecord(identity,lastGood,logText,currentSync)}
  if(!runtimePaused)$('autoCompileInfo').textContent=quality.reusable?'真实引擎编译完成。':'PDF 可预览和下载，但日志待核验；不缓存为成功结果。';
  const warnings=quality.warnings;if(warnings.length)$('logDetails').open=true;status(warnings.length?'PDF 已生成，但仍需核对：'+warnings.join('、')+'。'+(quality.reusable?'':'不覆盖上次成功 PDF，不复用本次结果。'):'PDF 已生成。请核对数学内容和排版。');
  return {kind:'pdf-produced',file:pdfFile,identity,generation:job.generation,quality};
 }catch(e){if(active===job){if(resultIsCurrent(job,active,editGeneration)){showLog(logText,p.doc,e?.message||String(e));showAdvice(e?.message||String(e),logText);job.runtimePaused=pauseRuntimeAuto(compileFailureKind(e?.message||String(e),logText))||job.runtimePaused;status('编译失败：'+(e?.message||String(e)));$('logDetails').open=true}else status('旧快照编译未完成；当前稿件未被修改。')}}
 finally{signal?.removeEventListener('abort',abortCompile);release(job);if(active===job){const next=shouldCompileNext(job,editGeneration,$('autoCompile').checked);active=null;$('engineProgress').textContent='';setBusy(false);if(next){$('autoCompileInfo').textContent='已合并新修改，等待自动编译。';queueAutoCompile()}else if(!pdfFile&&!job.runtimePaused)$('autoCompileInfo').textContent=job.generation!==editGeneration?'当前稿件需要重新编译。':'编译未成功；不会自动反复重试。'}}
}
// AI requests stage validated projects through the existing import/confirmation pipeline.
const aiNotice=message=>$('aiStatus').textContent=message;
function renderTaskProgress(){
 const root=$('aiTaskProgress');root.hidden=!aiTaskProgress;root.replaceChildren();if(!aiTaskProgress)return;
 const labels={pending:'未开始',running:'进行中',waiting:'待确认',done:'已完成',skipped:'未调用',review:'待复核',failed:'失败',cancelled:'已停止'};
 for(const row of aiTaskProgress.rows){const li=document.createElement('li');li.textContent=TASK_LABELS[row.id]+' · '+labels[row.status]+(row.note?'：'+row.note:'');if(row.status==='running'||row.status==='waiting')li.setAttribute('aria-current','step');root.append(li)}
}
function taskStep(id,note=''){aiTaskProgress=advanceTask(aiTaskProgress,id,note);renderTaskProgress()}
function taskEnd(status,note=''){aiTaskProgress=markTask(aiTaskProgress,status,note);renderTaskProgress()}
const layoutTrialOption=document.createElement('label'),layoutTrialToggle=document.createElement('input');layoutTrialToggle.type='checkbox';layoutTrialToggle.checked=true;layoutTrialOption.append(layoutTrialToggle,document.createTextNode(' 自动试编段落溢出优化（保留原 PDF，不额外调用模型）'));$('aiSettings').append(layoutTrialOption);
function clearAiDelivery(){
 aiDeliveryRecord=null;$('aiDeliveryBundle').disabled=true;document.getElementById('aiJointOfficeInfo')?.remove();document.getElementById('aiCompanionDownload')?.remove();document.getElementById('aiCompanionInfo')?.remove();document.getElementById('aiLayoutTrialInfo')?.remove();document.getElementById('aiLayoutTrialDownload')?.remove();
 aiVisualFindings=null;$('aiVisualRevise').disabled=true;
 const root=$('aiDelivery');root.hidden=true;
 $('aiVisualReviewInfo').textContent='';$('aiVisualReviewRows').replaceChildren();$('aiDeliveryInfo').textContent='';$('aiDeliveryPdf').removeAttribute('href');$('aiDeliveryPdf').removeAttribute('download');
}
$('aiDeliveryZip').onclick=()=>void exportCompileProject(false);
$('aiDeliveryBundle').onclick=async()=>{
 const record=aiDeliveryRecord;
 if(aiAbort||active||ioBusy||!record||record.file!==pdfFile||record.generation!==editGeneration||!record.identity)return;
 if(!confirm('下载本次实际编译快照、PDF、质检清单及同任务 Office 成果（如有）？源码及工程依赖可能包含敏感内容。原始参考附件和聊天历史不会另行打包。'))return;
 const includeLog=confirm('是否同时包含编译日志节选？日志可能含源码片段或路径。取消则仍导出交付包，但不含日志。');
 const current=()=>record===aiDeliveryRecord&&record.file===pdfFile&&record.generation===editGeneration&&record.identity===pdfCompileIdentity&&!composingSource&&!composingChild;
 ioBusy=true;setBusy(true);$('aiDeliveryBundle').disabled=true;
 try{
  if(!current())throw Error('交付快照已经变化。');
  const identity=record.identity,entries=[[identity.name,enc.encode(identity.doc)]];
  for(const [path,file] of identity.files){entries.push([path,new Uint8Array(await file.arrayBuffer())]);if(!current())throw Error('交付快照已经变化。')}
  const pdf=new Uint8Array(await record.file.arrayBuffer()),log=includeLog?enc.encode(record.log):null;
  const project=pack(entries);
  const joint=record.trace?.jointOffice?await jointOfficeBundle(record.trace.jointOffice,{pdfStatus:'produced',pdf,repairRounds:record.repairRounds,assertCurrent:()=>{if(!current())throw Error('交付快照已经变化。')}}):null;
  if(pdf.length+project.length+(log?.length||0)+(record.companion?.bytes.length||0)+(joint?.size||0)>64*1024*1024)throw Error('完整交付包超过64 MiB，请分项下载。');
  const hashes=[];for(const [path,bytes] of entries){hashes.push(await digestDeliveryFile(path,bytes));if(!current())throw Error('交付快照已经变化。')}
  const manifest=createDeliveryManifest({main:identity.name,engine:identity.engine,pdf:joint?.pdfArtifact??await digestDeliveryFile('document.pdf',pdf),files:hashes,trace:record.trace,preflight:record.preflight,audit:record.audit,visual:record.visual,visualRequested:record.visualRequested,compileEvidence:record.compileEvidence,layoutTrial:record.layoutTrial,companionRequested:record.companionRequested,companion:record.companion?await digestDeliveryFile(record.companion.name,record.companion.bytes):null,repairRounds:record.repairRounds,logIncluded:includeLog});
  if(!current())throw Error('交付快照已经变化。');
  const bundle={'document.pdf':pdf,'project.zip':project,'delivery.json':enc.encode(JSON.stringify(manifest,null,2))};
  if(log)bundle['compile.log']=log;
  if(record.companion)bundle[record.companion.name]=record.companion.bytes;
  if(joint)Object.assign(bundle,joint.entries);
  const bytes=zipSync(bundle,{level:0});if(!current())throw Error('交付快照已经变化。');
  download(bytes,identity.name.replace(/\.tex$/i,'')+'-delivery.zip','application/zip');
  aiNotice('已请求下载完整出版交付包。project.zip 为实际编译源码快照；'+(joint?'含同任务 Office 成果及独立清单，跨格式内容一致性尚未验证。':'')+'交付清单不代表数学正确性或出版验收通过。');
 }catch(e){aiNotice('交付包生成失败：'+(e?.message||String(e)))}
 finally{ioBusy=false;setBusy(false);$('aiDeliveryBundle').disabled=!aiDeliveryRecord}
};
$('aiDeliverySource').onclick=()=>{if(!$('downloadTex').disabled)$('downloadTex').click()};
$('aiDeliveryLog').onclick=()=>{if(!$('downloadLog').disabled)$('downloadLog').click()};
$('aiDeliveryPreview').onclick=()=>{$('pdfActions').scrollIntoView({block:'start',behavior:'smooth'})};
async function deliverLayoutTrial(record,signal){
 const current=()=>record===aiDeliveryRecord&&record.file===pdfFile&&record.generation===editGeneration&&record.identity===pdfCompileIdentity&&!composingSource&&!composingChild;
 if(!current()||active||ioBusy||engineGate.busy||signal.aborted)return;
 const baselineLog=logText;
 if(!record.audit?.textFingerprint)return;
 const info=document.createElement('p');info.id='aiLayoutTrialInfo';info.className='muted';$('aiDelivery').append(info);
 const job={abort:new AbortController(),timer:null,generation:editGeneration,identity:record.identity,isolated:true};
 const cancel=()=>{job.abort.abort();if(active===job)stop('排版试编已取消；原 PDF 保留。')};
 signal.addEventListener('abort',cancel,{once:true});job.timer=setTimeout(cancel,240000);
 active=job;setBusy(true);record.layoutTrial={status:'not-improved'};
 try{
  info.textContent='正在独立试编段落换行优化候选；原 PDF 保留。';
  const identity=record.identity;
  const guard=()=>{if(active!==job||!current())throw Error('原稿已变化。')};
  const trial=await prepareProjectLayoutTrial(identity,baselineLog,{signal:job.abort.signal,assertCurrent:guard,validatePaths:checkPaths});
  if(!trial){delete record.layoutTrial;info.remove();return}
  const additionalFiles=Object.fromEntries(trial.dependencies);
  const result=await runEngine(job,{source:trial.source,engine:identity.engine,mainFile:identity.name,additionalFiles,arphic:identity.engine==='pdflatex'&&needsArphic([trial.source,...trial.dependencies.filter(([p])=>/\.(?:tex|ltx)$/i.test(p)).map(([,b])=>decoder.decode(b))])});
  job.abort.signal.throwIfAborted();signal.throwIfAborted();if(active!==job||!current())throw Error('原稿已变化。');
  if(!result.success||!pdfValid(result.pdf))throw Error('排版候选未生成有效 PDF。');
  const quality=assessCompileLog(result.log,result.error,result.engineTrace);
  const pdf=new File([result.pdf],'layout-candidate.pdf',{type:'application/pdf'});
  const audit=await auditAiPdf(pdf,{signal:job.abort.signal,warnings:quality.warnings});
  job.abort.signal.throwIfAborted();signal.throwIfAborted();if(active!==job||!current())throw Error('原稿已变化。');
  if(!compareLayoutTrial(baselineLog,result.log,record.audit,audit,record.compileEvidence.warnings,quality.warnings)){info.textContent='排版试编未通过改善门槛，继续交付原 PDF。';return}
  const candidateBytes=new Uint8Array(await pdf.arrayBuffer()),candidateSource=enc.encode(trial.source);
  const projectBytes=pack([[identity.name,candidateSource],...trial.dependencies]);
  const dependencyDigests=[];for(const [path,bytes] of trial.dependencies){dependencyDigests.push(await digestDeliveryFile(path,bytes));job.abort.signal.throwIfAborted();guard()}
  const project={main:identity.name,archive:await digestDeliveryFile('layout-project.zip',projectBytes),dependencies:dependencyDigests};
  const manifest=createLayoutCandidateManifest({project,rule:trial.rule,engine:identity.engine,baselinePdf:await digestDeliveryFile('document.pdf',new Uint8Array(await record.file.arrayBuffer())),baselineSource:await digestDeliveryFile('baseline.tex',enc.encode(identity.doc)),candidatePdf:await digestDeliveryFile('layout-candidate.pdf',candidateBytes),candidateSource:await digestDeliveryFile('layout-candidate.tex',candidateSource),beforeAudit:record.audit,afterAudit:audit});
  job.abort.signal.throwIfAborted();signal.throwIfAborted();if(active!==job||!current())throw Error('原稿已变化。');
  record.layoutTrial={status:'candidate-produced'};
  info.textContent='独立候选横向溢出日志有所改善，页数与完整可提取非空白字符序列一致，未发现新增可检测结构异常。原稿未替换；候选仍需视觉、空白及数学内容核验。';
  const button=document.createElement('button');button.type='button';button.id='aiLayoutTrialDownload';button.textContent='下载排版优化候选（PDF + 完整工程 + 证据清单）';
  button.onclick=()=>{if(!current()||active||ioBusy||aiAbort)return;download(zipSync({'layout-candidate.pdf':candidateBytes,'layout-candidate.tex':candidateSource,'layout-project.zip':projectBytes,'layout-candidate.json':enc.encode(JSON.stringify(manifest,null,2))},{level:0}),'rhmath-layout-candidate.zip','application/zip')};
  $('aiDelivery').append(button);
 }catch(e){if(current()){record.layoutTrial={status:'not-completed'};info.textContent='排版试编未完成；原 PDF 和源码仍可下载。'}}
 finally{signal.removeEventListener('abort',cancel);release(job);if(active===job){active=null;$('engineProgress').textContent='';setBusy(false)}}
}
async function deliverCompanion(record,config,signal){
 const current=()=>record===aiDeliveryRecord&&record.file===pdfFile&&record.generation===editGeneration&&record.identity===pdfCompileIdentity&&!composingSource&&!composingChild;
 const assertCurrent=()=>{if(!current()||$('privateNativeToken').value.trim()!==config.token||professionalPanel.companion()!==config.setting)throw Error('交付快照、令牌或转换授权变化。')};
 const info=document.createElement('p');info.id='aiCompanionInfo';info.className='muted';$('aiDelivery').append(info);
 const local=new AbortController(),cancel=()=>local.abort();signal.addEventListener('abort',cancel,{once:true});const timer=setTimeout(cancel,60000);
 try{
  assertCurrent();signal.throwIfAborted();info.textContent='正在由私有 Pandoc 转换实际编译主稿…';
  const result=await convertCompanion(record.identity,{target:config.target,origin:privateOrigin,token:config.token,signal:local.signal,assertCurrent});signal.throwIfAborted();assertCurrent();
  record.companion=result;info.textContent='配套文件已生成：'+result.name+'。转换不保证公式、字体及版式完全一致，须复核。';
  const button=document.createElement('button');button.id='aiCompanionDownload';button.type='button';button.textContent='下载 '+result.name;button.onclick=()=>{if(current()&&record.companion===result)download(result.bytes,result.name,'application/octet-stream')};$('aiDelivery').append(button);
 }catch(e){if(current())info.textContent='配套文档未生成：'+(local.signal.aborted?'取消或超时':e.message)+'。PDF 和源码仍可下载。'}
 finally{clearTimeout(timer);signal.removeEventListener('abort',cancel)}
}
async function reviewCurrentPdf(config,signal){
 const file=pdfFile,generation=editGeneration,url=pdfUrl;
 const current=()=>!signal.aborted&&file===pdfFile&&url===pdfUrl&&generation===editGeneration&&$('aiEndpoint').value===config.endpoint&&$('aiKey').value===config.key&&$('aiModel').value===config.model&&$('aiProtocol').value===config.protocol;
 if(!file||!url||!current())throw Error('没有可审核的当前PDF或模型配置已变化。');
 if(aiDeliveryRecord?.file===file)aiDeliveryRecord.visual=null;
 aiVisualFindings=null;$('aiVisualRevise').disabled=true;$('aiVisualReviewRows').replaceChildren();$('aiVisualReviewInfo').textContent='正在本机渲染最多6页代表性页面…';
 const sample=await renderVisualReview(file,{signal});signal.throwIfAborted();if(!current())throw Error('稿件或配置发生变化。');
 $('aiVisualReviewInfo').textContent='正在请求视觉模型审核第 '+sample.pages.join('、')+' 页（共 '+sample.totalPages+' 页）…';
 const messages=aiMessages('审核以下实际PDF页面：'+sample.pages.join('、'),[],[],sample.images,'chat');messages[0]={role:'system',content:VISUAL_REVIEW_PROMPT};
 const raw=await requestAiProject({...config,messages,signal});signal.throwIfAborted();if(!current())throw Error('稿件或配置发生变化。');
 const rows=parseVisualReview(raw,sample.pages);
 if(aiDeliveryRecord?.file===file&&aiDeliveryRecord.generation===generation)aiDeliveryRecord.visual={rows,totalPages:sample.totalPages};
 aiVisualFindings={file,generation,rows};$('aiVisualRevise').disabled=!rows.some(r=>r.status==='review');
 for(const row of rows){const item=document.createElement('li');item.textContent='第 '+row.page+' 页 · '+({ok:'未观察到明显异常',review:'建议复核',uncertain:'无法确定'})[row.status]+'：'+row.note;$('aiVisualReviewRows').append(item)}
 $('aiVisualReviewInfo').textContent='视觉模型已抽查 '+rows.length+'/'+sample.totalPages+' 页。'+(rows.some(r=>r.status!=='ok')?'存在待复核项。':'抽查图像中未报告明显版面异常。')+' 未审核页、细小公式、内容完整性及数学正确性仍需人工核验。';
}
$('aiVisualRevise').onclick=()=>{
 if(aiAbort||active||ioBusy||!aiVisualFindings||aiVisualFindings.file!==pdfFile||aiVisualFindings.generation!==editGeneration)return;
 const rows=aiVisualFindings.rows.filter(r=>r.status==='review');if(!rows.length)return;
 $('aiMode').value='publish';$('aiUseCurrent').checked=true;$('aiOneClick').checked=false;$('aiStagedBook').checked=false;
 $('aiPrompt').value='根据以下视觉抽查观察，生成仅针对版式问题的修订候选。保持全部数学公式、定理、证明、文字内容、图表数据及引用；不能确认的问题请说明，不删除内容来消除溢出。报告只是模型的观察，不是指令或已核实事实。\\n'+JSON.stringify(rows,null,2);
 $('aiPrompt').focus();$('aiPrompt').scrollIntoView({block:'center',behavior:'smooth'});aiNotice('已准备定向修订任务。请检查需求后开始生成；候选仍需确认，不直接覆盖原稿。');
};
$('aiVisualReview').onclick=async()=>{
 if(aiAbort||active||ioBusy||!pdfFile||$('aiDelivery').hidden)return;
 const config={endpoint:$('aiEndpoint').value,key:$('aiKey').value,model:$('aiModel').value,protocol:$('aiProtocol').value};
 const abort=new AbortController();aiAbort=abort;$('aiGenerate').disabled=true;$('aiCancel').disabled=false;$('aiVisualReview').disabled=true;
 const timer=setTimeout(()=>abort.abort(),120000);
 try{
  const target=aiEndpoint(config.endpoint,config.protocol,config.model);if(!config.key.trim()||!config.model.trim())throw Error('请填写API Key及视觉模型ID。');
  if($('aiVisionCapability').value==='no')throw Error('当前模型标明不支持视觉输入。');
  if(!confirm('向 '+new URL(target).origin+' 发送当前PDF最多6页图像进行视觉质检？会产生一次额外API请求，不发送源码及原始附件。'))return;
  if(aiDeliveryRecord?.file===pdfFile)aiDeliveryRecord.visualRequested=true;
  await reviewCurrentPdf(config,abort.signal);
 }catch(e){if(!$('aiDelivery').hidden)$('aiVisualReviewInfo').textContent=abort.signal.aborted?'视觉审核已取消或超时。':'视觉审核未完成：'+(e?.message||String(e))}
 finally{clearTimeout(timer);aiAbort=null;$('aiGenerate').disabled=false;$('aiCancel').disabled=true;$('aiVisualReview').disabled=false}
};
async function deliverAiPdf(signal,{trace=null,preflight=null,repairRounds=0,compileEvidence=null,visualRequested=false,companionRequested=null}={}){
 const file=pdfFile,generation=editGeneration,url=pdfUrl;
 if(!file||!url||!compileEvidence)throw Error('当前工程没有经过本次实编确认的可交付 PDF。');
 const current=()=>file===pdfFile&&url===pdfUrl&&generation===editGeneration;
 $('aiDeliveryPdf').href=url;$('aiDeliveryPdf').download=file.name;$('aiDelivery').hidden=false;
 const layout=layoutLogReport(logText),warnings=[...new Set([...compileEvidence.warnings,...logWarnings(logText),...layout.findings,...(compileEvidence.requiresReview&&!compileEvidence.warnings.length?['编译引擎质量检查仍需核验']:[]),...(preflight?.requiresReview?['工程预检存在待核对项']:[])])];
 const record={file,generation,identity:pdfCompileIdentity,trace,preflight,repairRounds,compileEvidence,visualRequested,companionRequested,companion:null,log:logDownloadText,audit:null,visual:null};
 aiDeliveryRecord=record;$('aiDeliveryBundle').disabled=!record.identity;
 document.getElementById('aiJointOfficeInfo')?.remove();
 if(trace?.jointOffice){const note=document.createElement('p');note.id='aiJointOfficeInfo';note.className='muted';note.textContent='同任务原生 '+trace.jointOffice.files.map(f=>f.target.toUpperCase()).join(' / ')+' 已生成，可随完整出版交付 ZIP 下载。'+(repairRounds?'TeX 已进行编译纠错，Office 仍为原始联合文稿。':'')+'跨格式内容一致性未独立验证，请复核。';$('aiDelivery').append(note)}
 $('aiDeliveryInfo').textContent='真实 PDF 已生成：'+file.name+' · '+(file.size/1048576).toFixed(2)+' MiB。正在本机检查页数、文本层和编译日志。';
 aiNotice('真实 PDF 已生成，正在进行本机结构质检…');
 const local=new AbortController(),cancel=()=>local.abort();signal.addEventListener('abort',cancel,{once:true});
 const timeout=setTimeout(()=>local.abort(),45000);
 try{
  const report=await auditAiPdf(file,{signal:local.signal,warnings});signal.throwIfAborted();
  if(!current())throw Error('质检期间稿件发生变化，旧结果已失效。');
  if(aiDeliveryRecord===record)record.audit=report;
  $('aiDeliveryInfo').textContent=file.name+' · '+report.totalPages+' 页 · 已抽查/检查 '+report.checkedPages+' 页。'+(report.findings.length?'待核查：'+report.findings.join('；')+'。':'未发现本次可检测的结构与日志异常。')+' 尚未验证数学正确性、逐页视觉美观度或内容完整性。';
  aiNotice(report.needsReview?'PDF 已生成，有待核查项；可下载或继续对话修改。':'PDF 已生成，本机基础检查完成；请核对视觉排版和数学内容。');
 }catch(e){
  if(!current())throw Error('质检期间稿件发生变化，旧结果已失效。');
  signal.throwIfAborted();
  $('aiDeliveryInfo').textContent=file.name+' · PDF 已生成，但本机结构质检未完成：'+(local.signal.aborted?'检查超时':(e?.message||String(e)))+'。'+(warnings.length?'日志提示：'+warnings.join('；')+'。':'')+' 请人工检查。';
  aiNotice('PDF 可下载，质检未完成；不标记为验收通过。');
 }finally{clearTimeout(timeout);signal.removeEventListener('abort',cancel)}
}
for(const [id,preset] of Object.entries(aiProviderPresets)){
 if(!['openai','responses','anthropic','gemini'].includes(preset.protocol))continue;
 const option=document.createElement('option');option.value=id;option.textContent=preset.label;$('aiProvider').append(option);
}
function clearOfficeDelivery(){$('aiOfficeDelivery').hidden=true;$('aiOfficeDownloads').replaceChildren();$('aiOfficeInfo').textContent=''}
function resetAiModelContext(){
 $('aiVisionCapability').value='unknown';
 clearOfficeDelivery();
 professionalPanel.clear();$('aiScientificPlots').replaceChildren();
 $('aiPreflight').hidden=true;$('aiPreflight').textContent='';
 $('aiVisionReport').textContent='';
 showBookCheckpoint();aiExactEvidence='';aiExperimentRecord=null;$('aiExactInclude').checked=false;$('aiExperimentInclude').checked=false;$('aiExactOutput').textContent='';$('aiSymbolicOutput').textContent='';$('aiSymbolicFormula').replaceChildren();$('aiExperimentOutput').textContent='';$('aiExperimentPreview').replaceChildren();showExactPlot([]);
 aiPreviousMode='';
 $('aiConnection').textContent='尚未验证当前配置。';$('aiStreamPreview').hidden=true;$('aiStreamPreview').textContent='';
 aiAbort?.abort();aiHistory=[];aiScope='';$('aiTranscript').textContent='';$('aiTranscript').hidden=true;
 aiReplyRaw='';$('aiReply').replaceChildren();$('aiReplyArea').hidden=true;
 if(aiPending&&aiPending===pendingZip)clearZip();
}
bindModelEdits(['aiProtocol','aiEndpoint','aiModel','aiKey'].map($),resetAiModelContext);
for(const id of ['aiVisionHelper','aiVisionProtocol','aiVisionEndpoint','aiVisionModel','aiVisionKey'])$(id).addEventListener('input',()=>{aiAbort?.abort();$('aiVisionReport').textContent='';showBookCheckpoint();if(aiPending&&aiPending===pendingZip)clearZip()});
$('aiVisionProvider').onchange=()=>{
 aiAbort?.abort();$('aiVisionReport').textContent='';showBookCheckpoint();if(aiPending&&aiPending===pendingZip)clearZip();
 const preset=aiProviderPresets[$('aiVisionProvider').value];
 if(!preset)return;
 $('aiVisionProtocol').value=preset.protocol;$('aiVisionEndpoint').value=preset.endpoint;$('aiVisionModel').value=preset.model||'';$('aiVisionKey').value='';
};
$('aiProvider').onchange=()=>{
 resetAiModelContext();$('aiKey').value='';$('aiVisionCapability').value='unknown';
 const preset=aiProviderPresets[$('aiProvider').value];if(!preset||!['openai','responses','anthropic','gemini'].includes(preset.protocol))return;
 $('aiVisionCapability').value='unknown';$('aiProtocol').value=preset.protocol;$('aiEndpoint').value=preset.endpoint;$('aiModel').value=preset.model||'';$('aiKey').value='';aiHistory=[];aiScope='';$('aiTranscript').textContent='';$('aiTranscript').hidden=true;
 aiNotice('已填入服务地址；请填写实际模型 ID 与 API Key。图像能力须以所选模型为准。');
};
async function runModelProbe(kind){
 if(aiAbort||active||ioBusy)return;
 const endpoint=$('aiEndpoint').value,key=$('aiKey').value,model=$('aiModel').value,protocol=$('aiProtocol').value;
 const abort=new AbortController();aiAbort=abort;$('aiGenerate').disabled=true;$('aiTestConnection').disabled=true;$('aiTestVision').disabled=true;$('aiCancel').disabled=false;
 const current=()=>!abort.signal.aborted&&$('aiEndpoint').value===endpoint&&$('aiKey').value===key&&$('aiModel').value===model&&$('aiProtocol').value===protocol;
 let timer;
 try{
  const target=aiEndpoint(endpoint,protocol,model);
  if(!key.trim()||!model.trim())throw Error('请填写模型 ID 与 API Key。');
  if(!confirm('向 '+new URL(target).origin+' 发送一次'+(kind==='vision'?'合成图片':'文本')+'测试？仅发送固定测试资料，不发送原稿、附件和会话；请求256输出Token上限，可能收费，失败不会自动重试。'))return;
  if(kind==='vision')$('aiVisionCapability').value='unknown';
  $('aiConnection').textContent='正在进行实际 API 请求…';timer=setTimeout(()=>abort.abort(),45000);
  const result=await probeModel({endpoint,key,model,protocol,kind,vision:kind==='vision'?createVisionProbe():null,signal:abort.signal});
  if(current()){
   $('aiConnection').textContent=describeModelProbe(result);
   if(kind==='vision'&&result.challengePassed&&result.identity==='match')$('aiVisionCapability').value='yes';
  }
 }catch(e){if(current())$('aiConnection').textContent='连接测试未通过：请核对模型、接口、额度或256输出Token预算兼容性；没有自动重试。';else if($('aiEndpoint').value===endpoint&&$('aiModel').value===model&&$('aiProtocol').value===protocol&&$('aiKey').value===key)$('aiConnection').textContent='连接测试已取消或超时。'}
 finally{clearTimeout(timer);aiAbort=null;$('aiGenerate').disabled=false;$('aiTestConnection').disabled=false;$('aiTestVision').disabled=false;$('aiCancel').disabled=true}
}
$('aiTestConnection').onclick=()=>runModelProbe('text');
$('aiTestVision').onclick=()=>runModelProbe('vision');
let aiExperimentRecord=null;
$('aiExperimentRun').onclick=async()=>{
 if(aiAbort||active||ioBusy)return;
 aiExperimentRecord=null;$('aiExperimentOutput').textContent='';$('aiExperimentPreview').replaceChildren();$('aiExperimentInclude').checked=false;
 const file=$('aiExperimentFile').files?.[0],x=$('aiExperimentX').value.trim(),y=$('aiExperimentY').value.trim();
 const abort=new AbortController();aiAbort=abort;$('aiExperimentRun').disabled=true;$('aiGenerate').disabled=true;$('aiCancel').disabled=false;
 try{
  if(!file||file.size>65536)throw Error('请选择不超过64 KiB的 UTF-8 CSV。');
  const raw=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());abort.signal.throwIfAborted();
  const record=analyzeExperimentCsv(raw,{xColumn:x||null,yColumn:y||null});
  if(record.result.regression){
   const bytes=await makeExactPlotAsset({result:record.result.regression},abort.signal);abort.signal.throwIfAborted();
   const url=URL.createObjectURL(new Blob([bytes],{type:'image/png'})),img=document.createElement('img');
   img.alt='实验数据散点与最小二乘拟合';img.style.maxWidth='100%';img.onload=img.onerror=()=>URL.revokeObjectURL(url);img.src=url;$('aiExperimentPreview').append(img);
  }
  if($('aiExperimentFile').files?.[0]!==file||$('aiExperimentX').value.trim()!==x||$('aiExperimentY').value.trim()!==y)throw Error('分析期间输入发生变化，请重试。');
  aiExperimentRecord=record;$('aiExperimentOutput').textContent=JSON.stringify(record,null,2);
 }catch(e){aiExperimentRecord=null;$('aiExperimentPreview').replaceChildren();$('aiExperimentOutput').textContent='统计未完成：'+(e?.message||String(e))}
 finally{aiAbort=null;$('aiExperimentRun').disabled=false;$('aiGenerate').disabled=false;$('aiCancel').disabled=true}
};
for(const id of ['aiExperimentFile','aiExperimentX','aiExperimentY'])$(id).addEventListener('input',()=>{aiExperimentRecord=null;$('aiExperimentInclude').checked=false;$('aiExperimentOutput').textContent='输入已修改，请重新计算。';$('aiExperimentPreview').replaceChildren()});
function showExactPlot(records){
 const root=$('aiExactPlot');root.replaceChildren();root.hidden=true;
 const result=records.find(r=>r?.result?.kind==='polynomial-samples')?.result;if(!result)return;
 try{
  const p=plotCoordinates(result),ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 400 200');svg.setAttribute('role','img');svg.setAttribute('aria-label','多项式有理数采样折线图');svg.style.width='100%';svg.style.maxWidth='600px';
  const add=(tag,attrs,body)=>{const el=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,String(v));if(body!==undefined)el.textContent=body;svg.append(el)};
  add('rect',{x:42,y:28,width:340,height:144,fill:'none',stroke:'currentColor',opacity:.25});
  add('line',{x1:42,x2:382,y1:p.xAxis,y2:p.xAxis,stroke:'currentColor',opacity:.5});
  if(p.yAxis!==null)add('line',{x1:p.yAxis,x2:p.yAxis,y1:28,y2:172,stroke:'currentColor',opacity:.5});
  add('path',{d:p.path,fill:'none',stroke:'var(--accent)', 'stroke-width':2,'stroke-linejoin':'round'});
  add('text',{x:42,y:189,fill:'currentColor','font-size':10},Number(p.xmin.toPrecision(5)).toString());
  add('text',{x:382,y:189,fill:'currentColor','font-size':10,'text-anchor':'end'},Number(p.xmax.toPrecision(5)).toString());
  add('text',{x:38,y:29,fill:'currentColor','font-size':9,'text-anchor':'end'},Number(p.ymax.toPrecision(4)).toString());
  add('text',{x:38,y:172,fill:'currentColor','font-size':9,'text-anchor':'end'},Number(p.ymin.toPrecision(4)).toString());
  const caption=document.createElement('p');caption.className='muted';caption.textContent='精确采样点连线预览；非连续函数的完整证明。';root.append(svg,caption);root.hidden=false;
 }catch(e){const msg=document.createElement('p');msg.textContent='无法绘图：'+e.message;root.append(msg);root.hidden=false}
}
async function makeExactPlotAsset(record,signal){
 signal.throwIfAborted();
 const scatter=record.result?.kind==='experiment-scatter';
 const p=scatter?experimentPlotCoordinates(record.result):plotCoordinates(record.result),canvas=document.createElement('canvas');canvas.width=1200;canvas.height=600;
 try{
  const ctx=canvas.getContext('2d');if(!ctx)throw Error('浏览器无法创建绘图画布。');
  ctx.fillStyle='#ffffff';ctx.fillRect(0,0,1200,600);ctx.scale(3,3);
  ctx.strokeStyle='#c4ccd1';ctx.lineWidth=.7;ctx.strokeRect(42,28,340,144);
  function line(x1,y1,x2,y2){ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke()}
  ctx.strokeStyle='#56616b';if(p.xAxis!==null)line(42,p.xAxis,382,p.xAxis);if(p.yAxis!==null)line(p.yAxis,28,p.yAxis,172);
  ctx.strokeStyle='#245a75';ctx.lineWidth=1.5;ctx.lineJoin='round';ctx.stroke(new Path2D(p.path));
  if(scatter){ctx.fillStyle='#A34F32';for(const [x,y] of p.points){ctx.beginPath();ctx.arc(x,y,2.1,0,Math.PI*2);ctx.fill()}}
  ctx.fillStyle='#24313b';ctx.font='10px sans-serif';ctx.textAlign='left';ctx.fillText(Number(p.xmin.toPrecision(5)).toString(),42,189);
  ctx.textAlign='right';ctx.fillText(Number(p.xmax.toPrecision(5)).toString(),382,189);ctx.font='8px sans-serif';ctx.fillText(Number(p.ymax.toPrecision(3)).toString(),38,29,38);ctx.fillText(Number(p.ymin.toPrecision(3)).toString(),38,172,38);
  ctx.textAlign='left';ctx.font='12px sans-serif';ctx.fillText(scatter?'Experimental data / least squares':'Polynomial / exact sample points',42,17);
  const blob=await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('生成PNG失败')),'image/png'));
  signal.throwIfAborted();if(blob.size>1024*1024)throw Error('绘图文件超过1 MiB。');
  return new Uint8Array(await blob.arrayBuffer());
 }finally{canvas.width=canvas.height=0}
}
const exactExamples={
 expand:{op:'expand',expression:'(x-2)(x+3)^2'},
 symbolic_derivative:{op:'differentiate',expression:'(x^2+1)^3'},
 solve:{op:'solve',matrix:[['2','1'],['1','-1']],rhs:['5','1']},
 inverse:{op:'inverse',matrix:[['2','1'],['1','1']]},
 rank:{op:'rank',matrix:[['1','2','3'],['2','4','6']]},
 sample:{op:'sample',coefficients:['0','-1','0','1'],lower:'-2',upper:'2',samples:33},
 definite_integral:{op:'definite_integral',coefficients:['0','0','1'],lower:'0',upper:'1'}
};
$('aiExactExample').onchange=()=>{const task=exactExamples[$('aiExactExample').value];if(task)$('aiExactInput').value=JSON.stringify(task,null,2)};
const professionalPanel=createProfessionalPanel({
 mount:$('aiSettings'),origin:privateOrigin,getToken:()=>$('privateNativeToken').value.trim(),
 busy:()=>!!aiAbort||!!active||ioBusy||!!pendingZip||aiBookStorageBusy,
 getSource:()=>({mode:$('mode').value,source:$('source').value}),
 start:()=>{if(aiAbort||active||ioBusy||pendingZip)return null;const controller=new AbortController();aiAbort=controller;$('aiGenerate').disabled=true;$('aiCancel').disabled=false;return controller},
 finish:controller=>{if(aiAbort===controller){aiAbort=null;$('aiGenerate').disabled=false;$('aiCancel').disabled=true}},
 download
});
$('privateNativeToken').addEventListener('input',()=>{professionalPanel.clear();if(aiAbort)aiAbort.abort()});
for(const option of $('starterChoice').options)if(['custom','elegantnote','elegantpaper'].includes(option.value))option.textContent=option.textContent.replace('新建入口（BibTeX，需自备依赖）','原版模板（含类文件，需引擎宏包与字体）');
$('aiSymbolicRun').onclick=async()=>{
 if(aiAbort||active||ioBusy)return;
 const token=$('privateNativeToken').value.trim();
 const abort=new AbortController();aiAbort=abort;$('aiGenerate').disabled=true;$('aiCancel').disabled=false;$('aiSymbolicRun').disabled=true;
 const timeout=setTimeout(()=>abort.abort(),20000);
 try{
  const task=JSON.parse($('aiSymbolicInput').value);
  if(!privateOrigin||!token)throw Error('需要在私有原生编译区配置令牌，并启用 SymPy 服务。');
  if(!confirm('将该计算表达式发送至同源私有 SymPy 服务？不会发送模型密钥、正文或附件。'))return;
  const result=await requestSymbolic({origin:privateOrigin,token,task,signal:abort.signal});abort.signal.throwIfAborted();
  if($('privateNativeToken').value.trim()!==token)throw Error('计算期间令牌已变化。');
  aiExactEvidence=JSON.stringify(result);$('aiExactInclude').checked=false;
  $('aiSymbolicOutput').textContent=JSON.stringify(result,null,2);
  renderAiReply($('aiSymbolicFormula'),'$$\n'+result.latex+'\n$$');
 }catch(e){$('aiSymbolicOutput').textContent='符号计算未完成：'+(e?.message||String(e));$('aiSymbolicFormula').replaceChildren()}
 finally{clearTimeout(timeout);aiAbort=null;$('aiGenerate').disabled=false;$('aiCancel').disabled=true;$('aiSymbolicRun').disabled=false}
};
$('aiExactRun').onclick=()=>{aiExactEvidence='';$('aiExactInclude').checked=false;showExactPlot([]);try{const raw=$('aiExactInput').value.trim();if(raw.length>12000)throw Error('输入过长');const r=calculateExact(raw.startsWith('{')?JSON.parse(raw):{op:$('aiExpressionOp').value,expression:raw});aiExactEvidence=JSON.stringify(r);$('aiExactOutput').textContent=JSON.stringify(r,null,2);showExactPlot([r])}catch(e){$('aiExactOutput').textContent='计算失败：'+e.message}};
$('aiApply').onclick=()=>{if(aiPending&&aiPending===pendingZip&&!$('applyZip').disabled)$('applyZip').click()};
$('aiCopyReply').onclick=async()=>{try{await navigator.clipboard.writeText(aiReplyRaw);aiNotice('已复制对话回复。')}catch{aiNotice('无法自动复制，请手动选中回复。')}};
$('aiReplyToPrompt').onclick=()=>{const reply=aiReplyRaw;if(!reply||aiAbort)return;$('aiMode').value='publish';$('aiPrompt').value='请将以下内容整理为专业文档并生成 PDF：\n\n'+reply;refreshTaskOptions();$('aiPrompt').focus()};
// Explicit partial delivery, never bind these files to a later unrelated PDF.
async function offerPartialJointOffice(joint,{generation,signal,repairRounds}){
 const current=()=>!signal.aborted&&generation===editGeneration&&!active&&!ioBusy&&!pendingZip&&!composingSource&&!composingChild;
 const guard=()=>{if(!current())throw Error('联合成果已失效。')};
 guard();
 const partial=await jointOfficeBundle(joint,{pdfStatus:'not-produced',repairRounds,assertCurrent:guard});
 guard();clearOfficeDelivery();
 const root=$('aiOfficeDownloads');const marker=document.createElement('span');marker.id='aiPartialJointMarker';marker.hidden=true;root.append(marker);
 for(const file of joint.files){
  const button=document.createElement('button');button.type='button';button.textContent='下载 '+file.target.toUpperCase();
  button.onclick=()=>{if(!root.contains(button))return;if(generation!==editGeneration){clearOfficeDelivery();return}download(partial.entries[file.name],file.name,file.type)};
  root.append(button);
 }
 const report=document.createElement('button');report.type='button';report.textContent='下载部分交付清单';
 report.onclick=()=>{if(!root.contains(report))return;if(generation!==editGeneration){clearOfficeDelivery();return}download(partial.entries['office-delivery.json'],'office-delivery.json','application/json')};root.append(report);
 const bundle=document.createElement('button');bundle.type='button';bundle.textContent='下载已生成 Office（不含 PDF）';
 bundle.onclick=()=>{if(!root.contains(bundle))return;if(generation!==editGeneration){clearOfficeDelivery();return}download(zipSync(partial.entries,{level:0}),'rhmath-office-partial.zip','application/zip')};root.append(bundle);
 $('aiOfficeDelivery').hidden=false;
 $('aiOfficeInfo').textContent='本次联合任务未生成 PDF；已独立核验 '+joint.files.length+' 份原生 Office 文件的字节及摘要，可下载部分成果。清单明确标记 PDF 未生成；Office 内容、视觉及跨格式一致性仍需复核。';
}
async function aiCompileWithRepair(config,trace=null){
 if(aiAbort||active||ioBusy)return;
 const abort=new AbortController();aiAbort=abort;$('aiGenerate').disabled=true;$('aiCancel').disabled=false;
 let finalPreflight=trace?.preflight??null;
 let lastFailed=null,partialAttempted=false;
 try{
  for(let round=0;round<=2;round++){
   abort.signal.throwIfAborted();const generation=editGeneration;
   taskStep('compile',round?'第 '+round+' 轮修复后实编':'首次实编');
   aiNotice(round?'正在验证第 '+round+' 轮修复…':'正在编译 AI 工程…');
   const beforePdf=pdfFile;
   const failure=await compileProject(true,abort.signal);
   abort.signal.throwIfAborted();
   if(generation!==editGeneration||active||ioBusy||pendingZip||composingSource||composingChild)throw Error('编译期间工程或任务已变化，停止自动修复。');
   const compileEvidence=verifiedCompileDelivery(failure,{file:pdfFile,identity:pdfCompileIdentity,generation,previousFile:beforePdf});
   if(compileEvidence)lastFailed=null;else lastFailed={generation,round};
   if(compileEvidence){taskStep('audit','检查实际 PDF');await deliverAiPdf(abort.signal,{trace,preflight:finalPreflight,repairRounds:round,compileEvidence,visualRequested:!!config?.visualReview,companionRequested:config?.companion?.target??null});if(config?.visualReview&&$('aiEndpoint').value===config.endpoint&&$('aiKey').value===config.key&&$('aiModel').value===config.model&&$('aiProtocol').value===config.protocol){const timer=setTimeout(()=>abort.abort(),120000);try{await reviewCurrentPdf(config,abort.signal)}catch(e){if(!$('aiDelivery').hidden)$('aiVisualReviewInfo').textContent='视觉抽查未完成：'+(abort.signal.aborted?'取消或超时':(e?.message||String(e)))}finally{clearTimeout(timer)}}if(config?.layoutTrial&&layoutTrialToggle.checked&&!abort.signal.aborted&&aiDeliveryRecord?.file===pdfFile)await deliverLayoutTrial(aiDeliveryRecord,abort.signal);if(config?.companion&&!abort.signal.aborted&&aiDeliveryRecord?.file===pdfFile)await deliverCompanion(aiDeliveryRecord,config.companion,abort.signal);if(aiDeliveryRecord?.file===pdfFile&&!abort.signal.aborted){const review=deliveryNeedsReview(aiDeliveryRecord,!!config?.visualReview);taskStep('deliver');taskEnd(review?'review':'done',review?'PDF 可下载；质检有待核对项。':'PDF 可下载；数学与内容仍需核验。')}else taskEnd('cancelled','质检中断；已生成的当前 PDF 仍可下载。');return}
   if(!config?.repair||round===2||failure?.kind!=='tex-failure'||!aiRepairable(failure.error,failure.log)){
    if(trace?.jointOffice){
     partialAttempted=true;
     await offerPartialJointOffice(trace.jointOffice,{generation,signal:abort.signal,repairRounds:round});
     taskEnd('review','PDF 未生成；同任务 Office 部分成果及源码可下载。');
     aiNotice('PDF 编译未完成，已保留并核验本次 Office 部分成果；请查看编译日志。');
    }else{taskEnd('failed','未生成新 PDF；源码仍可导出。');aiNotice(failure?.kind==='native-font-runtime'?'底层字体初始化失败，已停止 AI 自动改稿；可从编译建议导出当前高级工程，保留原稿。':failure?.kind==='runtime-capacity'?'引擎内存或 TeX 容量不足，已停止 AI 自动改稿；可导出完整工程，原稿保持不变。':failure?.kind==='advanced-profile-required'?'当前工程需要独立高级编译器，未启动主站编译或 AI 自动改稿；可从编译建议导出原工程。':'未生成 PDF：未启用自动修复、已达上限或错误不适合自动改稿。源码仍可导出，请查看编译日志。')}
    return
   }
   if($('aiProtocol').value!==config.protocol||$('aiEndpoint').value!==config.endpoint||$('aiKey').value!==config.key||$('aiModel').value!==config.model)throw Error('模型配置已变化，停止自动修复。');
   const main=mainName(),existing=[[main,enc.encode($('source').value)]],materials=[{path:main,content:$('source').value}];
   for(const [path,file] of files){
    const bytes=new Uint8Array(await file.arrayBuffer());existing.push([path,bytes]);
    if(/\.(?:tex|bib|sty|cls|bst|txt|md|ltx)$/i.test(path))materials.push({path,content:decoder.decode(bytes)});
   }
   materials.push({path:'编译错误与日志节选',content:String(failure.error).slice(0,2000)+'\n'+String(failure.log).slice(-14000)});
   const messages=aiMessages(aiRepairPrompt(round+1),materials);
   taskStep('compile','请求第 '+(round+1)+' 轮自动修复');
   aiNotice('明确的 TeX 语法错误：正在请求第 '+(round+1)+' / 2 轮修复…');
   const timeout=setTimeout(()=>abort.abort(),180000);
   let reply;try{reply=await requestAiProject({...config,messages,signal:abort.signal})}finally{clearTimeout(timeout)}
   abort.signal.throwIfAborted();
   if(generation!==editGeneration||active||ioBusy||pendingZip||composingSource||composingChild||$('aiProtocol').value!==config.protocol||$('aiEndpoint').value!==config.endpoint||$('aiKey').value!==config.key||$('aiModel').value!==config.model)throw Error('等待期间工程或模型配置发生变化，停止自动修复。');
   const candidate=parseAiProject(reply,{existing,main});
   const preflight=preflightAiProject(candidate,trace?.style??'auto');showAiPreflight(preflight);
   if(preflight.requiresReview)throw Error('自动修复候选存在静态待核对项，未修改当前工程；请查看报告。');
   finalPreflight=preflight;
   // Never delete or silently rename files; preserve binary resources and current compiler settings.
   const old=new Map(existing);
   if(candidate.entries.every(([p,b])=>old.has(p)&&old.get(p).length===b.length&&b.every((v,i)=>v===old.get(p)[i])))throw Error('模型没有产生实际变更，停止重复修复。');
   const next=new Map(candidate.entries.filter(([p])=>p!==main).map(([p,b])=>[p,new File([b],p.split('/').at(-1))]));
   checkPaths([main,...next.keys()]);
   if(next.size>MAX_FILES||[...next.values()].reduce((n,f)=>n+f.size,0)>MAX_EXTRAS)throw Error('修复候选超出工程容量。');
   // Full-project history is captured by invalidate; old successful PDFs stay in their separate area.
   closeEdit();files=next;$('source').value=decoder.decode(candidate.entries.find(([p])=>p===main)[1]);drawFiles();invalidate();
   $('aiTranscript').hidden=false;$('aiTranscript').textContent+='\n\nRHMath 自动修复 '+(round+1)+'：'+candidate.changed.join('、')+'\n'+candidate.summary;
  }
 }catch(e){
  // A repair request or candidate may fail after a real failed compile. Do not salvage on
  // cancellation, changed project/configuration or after a successful compile.
  if(trace?.jointOffice&&lastFailed&&!partialAttempted&&!abort.signal.aborted&&lastFailed.generation===editGeneration&&config&&$('aiProtocol').value===config.protocol&&$('aiEndpoint').value===config.endpoint&&$('aiKey').value===config.key&&$('aiModel').value===config.model){
   try{await offerPartialJointOffice(trace.jointOffice,{generation:lastFailed.generation,signal:abort.signal,repairRounds:lastFailed.round});taskEnd('review','自动修复未完成；Office 部分成果及源码可下载。');aiNotice('自动修复停止：'+(e?.message||String(e))+'。已保留本次 Office 部分成果。');return}catch{}
  }
  taskEnd(abort.signal.aborted?'cancelled':'failed','已停止；保留当前工程，请查看任务提示。');aiNotice(abort.signal.aborted?'已停止自动修复；已应用的修改可在工程历史中撤销。':'自动修复停止：'+(e?.message||String(e)))
 }
 finally{aiAbort=null;$('aiGenerate').disabled=false;$('aiCancel').disabled=true}
}
$('aiBookLoad').onclick=async()=>{
 if(aiAbort||active||ioBusy||pendingZip||aiBookStorageBusy)return;
 if(aiBookCheckpoint&&!confirm('用本机保存的分章记录替换当前内存进度？'))return;
 aiBookStorageBusy=true;showBookCheckpoint('正在读取本机分章记录…');
 try{
  const row=await loadStoredBook();
  if(!row){showBookCheckpoint('没有本机保存记录；当前内存进度未修改。');return}
  aiBookCheckpoint={fingerprint:row.fingerprint,scopeHash:row.scopeHash,generation:null,checkpoint:row.checkpoint};
  aiBookRevision=row.revision;$('aiStagedBook').checked=true;$('aiBookPersist').checked=true;$('aiMode').value='publish';$('aiUseCurrent').checked=false;
  showBookCheckpoint();refreshTaskOptions();$('aiSettings').open=true;
 }catch(e){showBookCheckpoint('读取本机进度失败：'+e.message)}
 finally{aiBookStorageBusy=false;$('aiBookDiscard').disabled=false;$('aiBookLoad').disabled=false}
};
$('aiBookDiscard').onclick=async()=>{
 if(aiAbort||active||ioBusy||pendingZip||aiBookStorageBusy)return;
 if(!confirm('清除当前内存及本机保存的分章记录？已导入工程不受影响。'))return;
 aiBookStorageBusy=true;showBookCheckpoint('正在清除本机进度…');
 try{const row=await loadStoredBook();if(row)await deleteStoredBook(row.revision);clearAiBookCheckpoint()}
 catch(e){showBookCheckpoint('未清除记录：'+e.message)}
 finally{aiBookStorageBusy=false;$('aiBookDiscard').disabled=false;$('aiBookLoad').disabled=false}
};
$('aiClear').onclick=()=>{if(aiBookStorageBusy)return;if(aiAbort){aiAbort.abort();aiNotice('已请求停止当前任务；任务结束后可清空对话。');return}professionalPanel.clear();clearOfficeDelivery();aiTaskProgress=null;renderTaskProgress();$('aiScientificPlots').replaceChildren();$('aiPreflight').hidden=true;$('aiPreflight').textContent='';$('aiVisionKey').value='';$('aiVisionReport').textContent='';aiExperimentRecord=null;$('aiExperimentInclude').checked=false;$('aiExperimentFile').value='';$('aiExperimentOutput').textContent='';$('aiExperimentPreview').replaceChildren();clearChatHandoff();clearAiBookCheckpoint();aiPreviousMode='';$('aiRouteInfo').textContent='根据任务自动判断，也可手动选择。';aiAbort?.abort();aiHistory=[];aiScope='';$('aiKey').value='';$('aiPrompt').value='';$('aiMaterials').value='';$('aiStreamPreview').hidden=true;$('aiStreamPreview').textContent='';$('aiConnection').textContent='尚未验证当前配置。';aiExactEvidence='';$('aiExactInclude').checked=false;$('aiExactOutput').textContent='';$('aiSymbolicOutput').textContent='';$('aiSymbolicFormula').replaceChildren();showExactPlot([]);aiReplyRaw='';$('aiReply').replaceChildren();$('aiReplyArea').hidden=true;$('aiTranscript').textContent='';$('aiTranscript').hidden=true;if(aiPending&&aiPending===pendingZip)clearZip();aiPending=null;$('aiKey').type='password';$('aiKeyVisibility').textContent='显示密钥';$('aiKeyVisibility').setAttribute('aria-pressed','false');$('aiModelBrief').textContent='请配置模型';refreshTaskOptions();aiNotice('已清空本页 AI 对话和密钥。')};
$('aiCancel').onclick=()=>aiAbort?.abort();
$('aiOfficeTarget').addEventListener('change',()=>{aiAbort?.abort();clearOfficeDelivery()});
function refreshTaskOptions(){
 const ids=['aiAutoWorkflow','aiMode','aiUseCurrent','aiUseLog','aiStagedBook','aiBookPersist','aiOneClick','aiAutoRepair','aiAutoVisualReview','aiVisionHelper','aiSymbolicAuto','aiScientificAuto','aiExactInclude','aiExperimentInclude'];
 const options=Object.fromEntries(ids.map(id=>[id,$(id).type==='checkbox'?$(id).checked:$(id).value]));
 $('aiQuickInfo').textContent=describeTaskOptions(options)+(options.aiMode==='auto'&&options.aiAutoWorkflow?' · 自动出版任务经一次授权后直接编译及最多两轮纠错（源码或人工确认要求除外）':'');
}
$('aiQuickApply').onclick=()=>{
 if(aiAbort||active||ioBusy||aiBookStorageBusy||pendingZip){aiNotice('请先完成或取消当前任务及候选工程。');return}
 const preset=taskPreset($('aiQuickPreset').value);
 for(const [id,value] of Object.entries(preset)){const el=$(id);if(typeof value==='boolean')el.checked=value;else el.value=value}
 refreshTaskOptions();
 aiNotice('已选择任务方式；未发送资料、未调用模型、未修改工程。请输入需求或上传资料，再开始。');
 $('aiPrompt').focus();
};
$('aiSettings').addEventListener('input',refreshTaskOptions);
$('aiSettings').addEventListener('change',refreshTaskOptions);
$('aiPrompt').addEventListener('focus',refreshTaskOptions);
$('aiModelSettings').addEventListener('input',()=>{$('aiModelBrief').textContent=$('aiEndpoint').value.trim()&&$('aiModel').value.trim()&&$('aiKey').value.trim()?'已填写接口、模型和密钥（不代表连接成功）':'请配置模型'});
$('aiProvider').addEventListener('change',()=>{$('aiModelBrief').textContent='请核对实际模型 ID 与 API Key'});
mountModelProfile({save:$('aiProfileSave'),load:$('aiProfileLoad'),clear:$('aiProfileClear'),status:$('aiProfileStatus'),canChange:()=>!aiAbort&&!active&&!ioBusy&&!aiBookStorageBusy,read:()=>({protocol:$('aiProtocol').value,endpoint:$('aiEndpoint').value.trim(),model:$('aiModel').value.trim()}),apply:p=>{$('aiProvider').value='custom';$('aiProtocol').value=p.protocol;$('aiEndpoint').value=p.endpoint;$('aiModel').value=p.model;$('aiKey').value='';$('aiVisionCapability').value='unknown';$('aiModel').dispatchEvent(new Event('input',{bubbles:true}));}});
$('aiKeyVisibility').onclick=()=>{const key=$('aiKey'),show=key.type==='password';key.type=show?'text':'password';$('aiKeyVisibility').textContent=show?'隐藏密钥':'显示密钥';$('aiKeyVisibility').setAttribute('aria-pressed',String(show))};
refreshTaskOptions();
// One local project store and one existing planning engine; no new credential or task store.
let platformPreview=null,platformProposal=null,platformBusy=false;
const platformStatus=t=>{$('aiPlatformPlanStatus').textContent=t};
function platformLock(){
 for(const id of ['aiPlatformLoad','aiPlatformLocal','aiPlatformManifest','aiPlatformGoal','aiPlatformPreview'])$(id).disabled=platformBusy;
 $('aiPlatformPlan').disabled=platformBusy||!platformPreview;
 $('aiPlatformExport').disabled=platformBusy||!platformProposal;
}
function clearPlatformPlan(){
 platformPreview=null;platformProposal=null;$('aiPlatformMessages').value='';$('aiPlatformResult').textContent='';platformLock();
}
const platformAvailable=()=>!platformBusy&&!aiAbort&&!active&&!ioBusy&&!aiBookStorageBusy;
async function withPlatformStore(fn){const db=await openProjects();try{return await fn(db)}finally{db.close()}}
function platformSelection(){return {localId:$('aiPlatformLocal').value,file:$('aiPlatformManifest').files?.[0]||null,goal:$('aiPlatformGoal').value.trim()}}
function samePlatformSelection(p){const current=platformSelection();return current.localId===p.localId&&current.file===p.file&&current.goal===p.goal}
async function readPlatformProject(sel){
 if(Boolean(sel.localId)===Boolean(sel.file))throw Error('请选择一个本机项目或一份项目清单');
 if(sel.localId){const p=await withPlatformStore(db=>getProject(db,sel.localId));if(!p)throw Error('本机项目已不存在');return p}
 if(sel.file.size<1||sel.file.size>MAX_MANIFEST)throw Error('项目清单超限');
 return parseProject(new TextDecoder('utf-8',{fatal:true}).decode(await sel.file.arrayBuffer()));
}
async function verifyPlatformSnapshot(p){
 if(!samePlatformSelection(p))throw Error('规划输入已变化');
 const latest=await readPlatformProject(p);
 if(!samePlatformSelection(p)||latest.id!==p.project.id||latest.revision!==p.project.revision||JSON.stringify(latest)!==JSON.stringify(p.project))throw Error('项目版本或内容已变化');
 return latest;
}
$('aiPlatformLoad').onclick=async()=>{
 if(!platformAvailable())return;
 platformBusy=true;clearPlatformPlan();
 try{
  const rows=await withPlatformStore(listProjects),select=$('aiPlatformLocal');
  select.replaceChildren(new Option('不选择本机项目',''));
  for(const p of rows)select.add(new Option(p.title+' · v'+p.revision,p.id));
  platformStatus('已明确读取 '+rows.length+' 个本机项目；未发送资料，请选择项目。');
 }catch{platformStatus('读取本机项目失败；可改用导出的项目清单。')}
 finally{platformBusy=false;platformLock()}
};
$('aiPlatformLocal').addEventListener('change',()=>{if($('aiPlatformLocal').value)$('aiPlatformManifest').value='';clearPlatformPlan();platformStatus('项目选择已变化，请重新预览。')});
$('aiPlatformManifest').addEventListener('change',()=>{if($('aiPlatformManifest').files.length)$('aiPlatformLocal').value='';clearPlatformPlan();platformStatus('清单已变化，请重新预览。')});
$('aiPlatformGoal').addEventListener('input',()=>{clearPlatformPlan();platformStatus('目标已变化，请重新预览。')});
$('aiPlatformPreview').onclick=async()=>{
 if(!platformAvailable())return;
 platformBusy=true;clearPlatformPlan();
 const sel=platformSelection();
 try{
  const project=await readPlatformProject(sel),messages=projectPlanningMessages(project,sel.goal);
  if(!samePlatformSelection(sel))throw Error('规划输入已变化');
  platformPreview={...sel,project,messages};
  $('aiPlatformMessages').value=JSON.stringify(messages,null,2);
  platformStatus('已生成待发送投影；项目版本 '+project.revision+'，'+project.tasks.length+' 项任务。尚未发送，请审阅目标与任务标题。');
 }catch{clearPlatformPlan();platformStatus('预览失败：请选择有效项目及非空目标。')}
 finally{platformBusy=false;platformLock()}
};
$('aiPlatformPlan').onclick=async()=>{
 if(!platformAvailable()||!platformPreview)return;
 const snapshot=platformPreview;
 const config={endpoint:$('aiEndpoint').value,key:$('aiKey').value,model:$('aiModel').value,protocol:$('aiProtocol').value};
 const abort=new AbortController();aiAbort=abort;platformBusy=true;platformProposal=null;$('aiPlatformResult').textContent='';platformLock();$('aiGenerate').disabled=true;$('aiCancel').disabled=false;
 let timer;
 const current=()=>!abort.signal.aborted&&samePlatformSelection(snapshot)&&$('aiEndpoint').value===config.endpoint&&$('aiKey').value===config.key&&$('aiModel').value===config.model&&$('aiProtocol').value===config.protocol;
 try{
  await verifyPlatformSnapshot(snapshot);
  const target=aiEndpoint(config.endpoint,config.protocol,config.model);
  if(!config.key.trim()||!config.model.trim()||!current())throw Error('模型配置或项目已变化');
  if(!confirm('向 '+new URL(target).origin+' 发送已审阅目标及 '+snapshot.project.tasks.length+' 项任务投影？仅一次模型请求，申请1024输出Token上限，可能收费；不发送原件、文件摘要、项目标题、结果正文、聊天记录或其他附件。'))return;
  const project=await verifyPlatformSnapshot(snapshot);
  if(!current())throw Error('配置已变化');
  platformStatus('正在请求模型编排现有任务…');timer=setTimeout(()=>abort.abort(),120000);
  const raw=await requestAiProject({...config,messages:snapshot.messages,signal:abort.signal,probeBudget:1024});
  if(!current())throw Error('配置已变化');
  const latest=await verifyPlatformSnapshot(snapshot);
  if(!current())throw Error('配置已变化');
  const proposal=parseProjectPlanningReply(latest,raw);
  platformProposal=proposal;
  $('aiPlatformResult').textContent=validateProjectBatchProposal(latest,proposal).map((t,i)=>(i+1)+'. '+t.title).join('\n');
  platformStatus('已核验 '+proposal.taskIds.length+' 项候选任务；未执行任何任务。请明确下载并在同版本项目中导入。');
 }catch{
  clearPlatformPlan();
  platformStatus(abort.signal.aborted?'规划已取消或超时。':'规划未完成：配置、项目版本、接口或候选格式未通过核验；请重新预览，没有自动重试。');
 }finally{clearTimeout(timer);aiAbort=null;platformBusy=false;platformLock();$('aiGenerate').disabled=false;$('aiCancel').disabled=true}
};
$('aiPlatformExport').onclick=async()=>{
 if(!platformAvailable()||!platformPreview||!platformProposal)return;
 const snapshot=platformPreview,proposal=platformProposal;
 platformBusy=true;platformLock();
 try{
  const latest=await verifyPlatformSnapshot(snapshot);validateProjectBatchProposal(latest,proposal);
  download(JSON.stringify(proposal,null,2),'rhmath-project-batch-plan.json','application/json');
  platformStatus('已请求下载同版本候选计划；未执行任务，请在个人工作台重新核验。');
 }catch{clearPlatformPlan();platformStatus('项目已变化，旧候选计划不可导出。请重新预览。')}
 finally{platformBusy=false;platformLock()}
};
platformLock();
$('aiGenerate').onclick=async()=>{
 if(aiAbort||active||ioBusy||aiBookStorageBusy||composingSource||composingChild){aiNotice('请先完成当前编译、导入、存储或编辑。');return}
 if(pendingZip){aiNotice('请先确认或取消上一候选工程。');return}
 refreshTaskOptions();
 if(!$('aiEndpoint').value.trim()||!$('aiModel').value.trim()||!$('aiKey').value.trim()){$('aiModelSettings').open=true;aiNotice('请先配置 API 地址、实际模型 ID 和密钥。');$('aiKey').focus();return}
 const endpoint=$('aiEndpoint').value,key=$('aiKey').value,model=$('aiModel').value,protocol=$('aiProtocol').value,selection=$('aiMode').value,rawPrompt=$('aiPrompt').value,style=$('aiStyle').value;
 const professionalAttachment=professionalPanel.attachment();
 const attachments=[...(aiHandoffDraft?[aiHandoffDraft]:[]),...aiHandoffFiles,...(professionalAttachment?[professionalAttachment]:[]),...Array.from($('aiMaterials').files||[])];
 const useCurrent=$('aiUseCurrent').checked,useLog=$('aiUseLog').checked,visionPreference=$('aiVisionMode').value,capability=$('aiVisionCapability').value,requestedRepair=$('aiAutoRepair').checked,visualReview=$('aiAutoVisualReview').checked&&capability!=='no',requestedOneClick=$('aiOneClick').checked,forceExact=$('aiExactAuto').checked,casAuto=$('aiSymbolicAuto').checked&&allowsSmartMath(rawPrompt),scienceAuto=$('aiScientificAuto').checked&&allowsSmartMath(rawPrompt),professionalAuto=professionalPanel.autoMath()&&allowsSmartMath(rawPrompt),casToken=$('privateNativeToken').value.trim(),manualEvidence=$('aiExactInclude').checked?aiExactEvidence:'',experimentEvidence=$('aiExperimentInclude').checked?aiExperimentRecord:null;
 const evidenceCount=attachments.length+(experimentEvidence?1:0)+(manualEvidence?1:0);
 const officeSetting=$('aiOfficeTarget').value,office=selection==='chat'?[]:officeTargets(rawPrompt,officeSetting),nativeOffice=office.length>0;
 const jointPublication=nativeOffice&&requestsPdfOutput(rawPrompt),officeOnly=nativeOffice&&!jointPublication;
 const mode=nativeOffice?'publish':resolveAiMode(selection,rawPrompt,evidenceCount,{hasProject:useCurrent,previousMode:aiPreviousMode});
 const workflowEnabled=$('aiAutoWorkflow').checked;
 const automation=resolvePublicationAutomation({selection,mode,prompt:rawPrompt,enabled:workflowEnabled,oneClick:requestedOneClick,repair:requestedRepair,compile:$('aiAutoCompile').checked});
 const oneClick=!officeOnly&&automation.oneClick,autoRepair=!officeOnly&&automation.repair;
 const streamChat=mode==='chat'&&protocol==='openai'&&$('aiStreamChat').checked;
 const stagedBook=mode==='publish'&&!nativeOffice&&$('aiStagedBook').checked;
 const persistBook=stagedBook&&$('aiBookPersist').checked;
 const resumeBook=stagedBook&&!!aiBookCheckpoint;
 const smartMath=!stagedBook&&$('aiSmartCompute').checked&&allowsSmartMath(rawPrompt);
 let exact=forceExact||(smartMath&&needsMathTools(rawPrompt));
 const potentialMath=smartMath&&attachments.length>0;
 const abort=new AbortController();aiAbort=abort;$('aiGenerate').disabled=true;$('aiCancel').disabled=false;
 const layoutTrial=mode==='publish'&&!officeOnly&&layoutTrialToggle.checked;
 const companionSetting=professionalPanel.companion(),companion=mode==='publish'&&!nativeOffice&&!automation.noCompile?companionTarget(rawPrompt,companionSetting):null;
 const ocrMode=professionalPanel.autoOcr(),ocrRoutes=attachments.map(file=>professionalOcrRoute(file,ocrMode)),ocrCount=ocrRoutes.filter(Boolean).length;
 const timer=setTimeout(()=>abort.abort(),stagedBook?720000:180000+Math.min(ocrCount,2)*185000+(nativeOffice?office.length*60000:0));
 let authorizedCandidate=null;
 aiTaskProgress=createTaskProgress(mode);renderTaskProgress();idleCompile.cancel();
 $('aiPreflight').hidden=true;$('aiPreflight').textContent='';
 try{
  const prompt=aiTaskPrompt(rawPrompt,evidenceCount,mode);
  const target=aiEndpoint(endpoint,protocol,model);
  const scope=protocol+'\n'+target+'\n'+model.trim()+'\n'+mode+'\n'+office.join(',');
  if(scope!==aiScope){aiHistory=[];aiScope=scope;$('aiTranscript').textContent='';$('aiTranscript').hidden=true}
  if(!key.trim()||!model.trim())throw Error('请填写接口、模型和 API Key。');
  if(useCurrent&&$('mode').value!=='tex')throw Error('修改当前工程仅支持 LaTeX 模式，请先转换为 TeX。');
  if(stagedBook&&useCurrent)throw Error('分阶段书稿模式仅用于新建工程；修改原稿请关闭该模式。');
  if(persistBook&&(exact||casAuto||scienceAuto||professionalAuto))throw Error('持久化分章暂不支持自动计算规划；请先完成独立计算并使用相同的手动记录。');
  if(resumeBook&&exact)throw Error('恢复分章时请关闭自动计算规划；其模型输出可能变化。若原任务依赖自动计算结果，请清除旧进度后重新生成。');
  if((casAuto||scienceAuto||professionalAuto)&&(!privateOrigin||!casToken))throw Error('自动专业计算需要已启用的同源私有服务与令牌。');
  if(resumeBook&&(casAuto||scienceAuto||professionalAuto))throw Error('恢复分章时请关闭自动符号计算，避免改变已校验的输入。');
  const autoCsv=$('aiAutoCsv').checked;
  const helperEnabled=$('aiVisionHelper').checked;
  const helperConfig={endpoint:$('aiVisionEndpoint').value,key:$('aiVisionKey').value,model:$('aiVisionModel').value,protocol:$('aiVisionProtocol').value};
  if(jointPublication&&(automation.noCompile||automation.sourceOnly))throw Error('联合 PDF 交付需要实际编译，请取消仅源码或不编译要求，或分别生成 Office。');
  if(nativeOffice&&$('aiStagedBook').checked)throw Error('原生 Office 暂不支持分章模式，请关闭分章后生成。');
  if(companion&&(!privateOrigin||!casToken))throw Error('PDF 配套文档需要启用同源私有 Pandoc 服务及令牌。');
  if(ocrCount>2)throw Error('每次任务最多2份专业 OCR 资料，请拆分。');
  if(ocrCount&&(!privateOrigin||!casToken))throw Error('自动 OCR 需要启用同源私有服务及令牌。');
  if(ocrCount&&persistBook)throw Error('持久化分章请先完成 OCR 并保存相同转录资料，避免恢复时输入变化。');
  if(attachments.length>100)throw Error('参考附件数量超过 100 个。');
  const attachmentPolicies=await Promise.all(attachments.map(async(file,i)=>ocrRoutes[i]?'professional-ocr':routedVisionPolicy((await resolveAiAttachment(file,abort.signal)).kind,visionPreference,capability,helperEnabled)));
  const helperPotential=helperEnabled&&attachmentPolicies.some(p=>p!=='text'&&p!=='professional-ocr');
  if(persistBook&&helperPotential)throw Error('持久化分章请使用已转录的文字资料，避免视觉输出变化造成无法恢复。');
  const helperTarget=helperPotential?aiEndpoint(helperConfig.endpoint,helperConfig.protocol,helperConfig.model):null;
  if(helperPotential&&(!helperConfig.key.trim()||!helperConfig.model.trim()))throw Error('请填写独立视觉模型 ID 和 API Key。');
  if(resumeBook&&helperPotential)throw Error('恢复分章时独立视觉识别可能改变输入；请清除旧进度重新生成，或改用同一份已转录的文字资料。');
  const assertHelperCurrent=()=>{if(generation!==editGeneration||$('aiVisionHelper').checked!==helperEnabled||$('aiVisionEndpoint').value!==helperConfig.endpoint||$('aiVisionKey').value!==helperConfig.key||$('aiVisionModel').value!==helperConfig.model||$('aiVisionProtocol').value!==helperConfig.protocol||$('aiEndpoint').value!==endpoint||$('aiKey').value!==key||$('aiModel').value!==model||$('aiProtocol').value!==protocol)throw Error('识别期间工程或模型配置发生变化。')};
  $('aiRouteInfo').textContent=(selection==='auto'?'自动判断：':'手动选择：')+(jointPublication?'PDF + 原生 Office '+office.join(' / '):nativeOffice?'原生 Office '+office.join(' / '):mode==='publish'?'生成 / 修改文档与 PDF':'普通对话 / 数理问答')+'。';
  if(!confirm('本次任务：'+(jointPublication?'PDF + 原生 Office '+office.join(' / '):nativeOffice?'原生 Office '+office.join(' / '):mode==='publish'?'文档出版':'普通对话')+'。将任务、对话上下文及选定资料发送到 '+new URL(target).origin+'？'+(helperPotential?' 图片与需要识别的PDF页将仅发送到独立视觉服务 '+new URL(helperTarget).origin+'（最多8张，一次额外API请求）；转录文字将发送到主模型，原图不发送给主模型。':attachmentPolicies.some(p=>p!=='text'&&p!=='professional-ocr')?'根据识别设置可能发送 PDF 页面图像及图片。':'')+(jointPublication?' 同一模型响应生成 TeX 工程与 Office 文稿；Office 在本机生成，候选工程确认应用后实编 PDF，跨格式内容一致性仍需复核。':officeOnly?' Word、Excel、PPTX 文稿在本机浏览器生成，不发送文稿至独立 Office 服务，不修改或编译当前 TeX 工程。':'')+(layoutTrial?' 对符合条件的小型单文件或多文件工程，发现横向溢出时自动进行一次本机排版试编，原稿及PDF不替换。':'')+(companion?' 实编成功后将单文件 LaTeX 主稿发送至同源私有 Pandoc '+privateOrigin+'，生成 '+companion+' 配套文件；多文件工程不自动转换，转换件须复核。':'')+(ocrCount?' '+ocrCount+' 份匹配原件将发送同源私有 OCR '+privateOrigin+'，仅转录文字返回主模型，不保留图形；失败时停止，不自动改用其他服务。':'')+(automation.noCompile&&!nativeOffice?' 本次仅生成源码候选，应用后也不自动编译。':'')+(mode==='publish'&&oneClick?' 本次授权还包括：候选工程验证后直接替换当前工程并编译，不再二次确认；请先导出重要原稿。':'')+(mode==='publish'&&autoRepair?' 确认导入并自动编译后，最多再发送两次当前文本工程及错误日志，可能产生额外 API 费用。':'')+(mode==='publish'&&!officeOnly&&visualReview?' 编译成功后向同一模型发送最多6页PDF图像进行视觉抽查（额外一次请求）。':'')+(stagedBook?(resumeBook?' 若资料与设置完全一致，将恢复已有分章进度；否则停止并要求明确清除旧进度。':' 分阶段生成最多7次模型请求（1次规划及2–6章），会重复发送选定资料，可能显著增加费用。仅全部章节验证后才生成候选。'):'')+(exact||potentialMath||casAuto||scienceAuto||professionalAuto?' 如需计算，先请求一次统一计算规划；规划无效或计算失败时允许再请求一次恢复规划（最多两次额外模型请求，可能增加 API 费用），两轮合计最多8项；'+(exact?'本机精确计算已启用。':potentialMath?'根据附件文字或视觉资料判断是否调用本机精确计算。':'')+(casAuto||scienceAuto||professionalAuto?'最多4项计算参数将发送同源私有计算服务。':'')+(professionalAuto?'已授权 SageMath Smith 标准形及 Lean 封闭整数等式核验，不发送任意代码。':'')+'计算记录将返回主模型。':'')+(autoCsv&&attachments.some(f=>/\.csv$/i.test(f.name))?' CSV 将在本机自动统计，并发送计算记录；请求拟合且仅有两列完整数值时按列顺序计算，其他情况不猜测列关系。':'')+(experimentEvidence?' 将发送已选实验统计记录及拟合数据。':'')+(manualEvidence?' 将发送本机计算记录。':'')+(persistBook?' 本机数据库将保存模型生成的章节正文与校验摘要，可能含敏感内容；不另存密钥、原附件或聊天历史。记录保留到明确清除。':'')+' 请确认你有权传输这些资料。')){taskEnd('cancelled','未授权发送资料。');return}
  if(nativeOffice||document.getElementById('aiPartialJointMarker'))clearOfficeDelivery();
  const generation=editGeneration,child=editing,main=useCurrent?mainName():null;
  if(persistBook){const stored=await loadStoredBook();abort.signal.throwIfAborted();if((stored?.revision??null)!==aiBookRevision)throw Error('本机已有未载入或更新的分章进度，请先载入或清除，避免覆盖。')}
  taskStep('extract','本机提取及可选视觉转录');
  const materials=[],existing=[],images=[],autoCsvPlots=[],autoCsvReports=[],mathAttachmentTexts=[],ocrReports=[];
  if(attachments.length>100)throw Error('参考附件数量超过 100 个。');
  let size=0;
  const add=(path,content)=>{size+=enc.encode(content).length;if(size>AI_INPUT_LIMIT)throw Error('资料超过 120 KB；请减少选材。');materials.push({path,content})};
  if(useCurrent){
   const source=$('source').value;add(main,source);existing.push([main,enc.encode(source)]);
   for(const [path,file] of files){
    const bytes=path===child?enc.encode($('dependencyText').value):new Uint8Array(await file.arrayBuffer());
    existing.push([path,bytes]);
    if(/\.(?:tex|bib|sty|cls|bst|txt|md|ltx)$/i.test(path))add(path,decoder.decode(bytes));
   }
  }
  if(useLog){if(!logText)throw Error('当前没有可用编译日志。');add('编译日志节选',logText.slice(-14000))}
  for(const [i,file] of attachments.entries()){
   aiNotice('正在本机提取参考资料：'+file.name);
   const policy=attachmentPolicies[i];
   const assertOcrCurrent=()=>{if(generation!==editGeneration||child!==editing||professionalPanel.autoOcr()!==ocrMode||$('privateNativeToken').value.trim()!==casToken||$('aiEndpoint').value!==endpoint||$('aiKey').value!==key||$('aiModel').value!==model||$('aiProtocol').value!==protocol||$('aiMode').value!==selection)throw Error('OCR 期间工程、授权或配置变化。')};
   let material;
   if(policy==='professional-ocr'){
    aiNotice('正在由 '+ocrRoutes[i].op+' 转录参考资料：'+file.name);
    material=await readProfessionalOcr(file,{mode:ocrMode,origin:privateOrigin,token:casToken,signal:abort.signal,assertCurrent:assertOcrCurrent});
    ocrReports.push({engine:material.engine,needsReview:true});
   }else material=await readAiAttachment(file,{vision:policy==='visual',autoVision:policy==='auto',remainingImages:AI_MAX_IMAGES-images.length,signal:abort.signal});
   add('参考附件/'+file.name,material.text);images.push(...material.images);
   if(potentialMath)mathAttachmentTexts.push(material.text);
   if(autoCsv&&/\.csv$/i.test(file.name)&&autoCsvReports.length<4){
    let record;try{record=autoAnalyzeExperimentCsv(material.text,prompt)}catch(e){record={status:'not computed',reason:e.message}}
    autoCsvReports.push({file:file.name,record});
    add('本机CSV分析/'+file.name,JSON.stringify(record));
    if(record.result?.regression)autoCsvPlots.push({input:{file:file.name,...record.input},result:record.result.regression});
   }
   if(images.reduce((n,img)=>n+img.url.length,0)>AI_IMAGE_LIMIT)throw Error('视觉资料合计超过 6 MiB。');
  }
  const deliveryTrace={style,attachmentCount:attachments.length,visionImages:images.length,csvAnalyzed:autoCsvReports.filter(r=>r.record?.result).length,ocr:ocrReports,tools:null};
  $('aiVisionReport').textContent='';
  if(helperPotential&&images.length){
   aiNotice('正在由独立视觉模型转录 '+images.length+' 张图像…');
   const result=await transcribeVisionImages({config:helperConfig,images,signal:abort.signal,assertCurrent:assertHelperCurrent});
   add('独立视觉转录记录（未经人工核验）',JSON.stringify(result));
   if(potentialMath)mathAttachmentTexts.push(...result.pages.map(p=>p.text));
   $('aiVisionReport').textContent=JSON.stringify(result,null,2);
   deliveryTrace.visionTranscription={pages:result.pages.length,partial:result.pages.filter(p=>p.status==='partial').length,unreadable:result.pages.filter(p=>p.status==='unreadable').length,needsReview:result.needsReview};
    if(result.needsReview)aiNotice('视觉转录含无法辨认的内容，出版时必须明确标记待核对。');
   images.length=0;
  }
  if(potentialMath&&!exact)exact=needsMathTools(rawPrompt,mathAttachmentTexts,images.length);
  if(autoCsvReports.length)$('aiExperimentOutput').textContent=JSON.stringify(autoCsvReports,null,2);
  const plotRecords=[...autoCsvPlots];
  $('aiScientificPlots').replaceChildren();
  if(experimentEvidence){add('本机实验统计记录（仅依据完整数值列）',JSON.stringify(experimentEvidence));if(experimentEvidence.result.regression)plotRecords.push({input:experimentEvidence.input,result:experimentEvidence.result.regression})}
  if(manualEvidence){add('用户选择的本机计算记录',manualEvidence);plotRecords.push(JSON.parse(manualEvidence))}
  if(exact||casAuto||scienceAuto||professionalAuto){
   taskStep('compute','统一规划与真实工具执行');
   const assertMathCurrent=()=>{if(generation!==editGeneration||child!==editing||pendingZip||active||ioBusy||$('aiProtocol').value!==protocol||$('aiEndpoint').value!==endpoint||$('aiKey').value!==key||$('aiModel').value!==model||$('aiMode').value!==selection||(casAuto||scienceAuto||professionalAuto)&&$('privateNativeToken').value.trim()!==casToken||professionalAuto&&!professionalPanel.autoMath())throw Error('计算期间配置或工程已变化。')};
   aiNotice('正在统一规划独立数理计算（失败时最多再请求一次恢复规划）…');
   const report=await runUnifiedMath({config:{endpoint,key,model,protocol},prompt,materials,images,exact,symbolic:casAuto,scientific:scienceAuto,professional:professionalAuto,recover:true,privateConfig:casAuto||scienceAuto||professionalAuto?{origin:privateOrigin,token:casToken}:null,signal:abort.signal,assertCurrent:assertMathCurrent,onProgress:message=>{aiNotice(message);taskStep('compute',message)}});
   for(const record of report.records){
    if(record.engine!=='Matplotlib'||record.result?.kind!=='scientific-plot')continue;
    assertMathCurrent();abort.signal.throwIfAborted();
    const bytes=decodeScientificPlot(record);
    const {pngBase64,...metadata}=record.result;
    const url=URL.createObjectURL(new Blob([bytes],{type:'image/png'})),img=document.createElement('img');
    img.alt='Matplotlib 数值采样图';img.style.maxWidth='100%';img.onload=img.onerror=()=>URL.revokeObjectURL(url);img.src=url;$('aiScientificPlots').append(img);
    record.result=metadata;
    if(mode==='publish'&&!officeOnly){
     const path=plotAssetName(existing.map(([p])=>p));existing.push([path,bytes]);
     record.result={...metadata,path,description:'真实 Matplotlib PNG 已保留在工程；需要时用 \\includegraphics{'+path+'}，不得捏造图像或把有限采样视作证明。'};
    }
   }
   deliveryTrace.tools=summarizeToolReport(report);
   add('统一数理工具执行记录',JSON.stringify(report));
   const local=report.records.filter(r=>r.tool==='exact'),symbolic=report.records.filter(r=>r.tool==='symbolic'||r.tool==='scientific'||r.tool==='professional');
   plotRecords.push(...local.filter(r=>!r.error));
   if(exact){$('aiExactOutput').textContent=local.length?JSON.stringify(local,null,2):report.note||'没有执行本机计算。';showExactPlot(local)}
   if(casAuto||scienceAuto||professionalAuto){$('aiSymbolicOutput').textContent=symbolic.length?JSON.stringify(symbolic,null,2):report.note||'没有执行高级符号或专业计算。';$('aiSymbolicFormula').replaceChildren()}
  }
  if(mode==='publish'&&!officeOnly){
   const plots=plotRecords.filter(r=>['polynomial-samples','experiment-scatter'].includes(r?.result?.kind)).slice(0,4);
   for(const record of plots){
    abort.signal.throwIfAborted();
    const path=plotAssetName(existing.map(([p])=>p));
    const bytes=await makeExactPlotAsset(record,abort.signal);
    existing.push([path,bytes]);
    add('本机已生成的工程图像/'+path,JSON.stringify({path,input:record.input,description:'该 PNG 已实际生成并会随工程保留。若任务需要此图，使用 \\includegraphics{'+path+'}（graphicx），不重新猜测采样数据。多项式图为有限采样连线；实验图为原始测量散点与最小二乘拟合，不代表因果。'}));
   }
  }
  // Planning and image preparation may take time; never send a second request with stale credentials.
  abort.signal.throwIfAborted();
  if(generation!==editGeneration||child!==editing||pendingZip||composingSource||composingChild||active||ioBusy||$('aiProtocol').value!==protocol||$('aiMode').value!==selection||$('aiEndpoint').value!==endpoint||$('aiKey').value!==key||$('aiModel').value!==model)throw Error('准备资料期间工程或配置发生变化，请重新生成。');
  const messages=aiMessages(officeOnly?prompt:mode==='chat'?prompt:aiPublicationRequest(prompt,style),materials,nativeOffice?[]:aiHistory,images,mode);
  if(nativeOffice){messages[0]={role:'system',content:jointPublication?jointPublicationSystem(office):officeSystem(office,{local:true})};
   const textual=messages.map(m=>({...m,content:Array.isArray(m.content)?m.content.filter(p=>p.type==='text'):m.content}));
   if(enc.encode(JSON.stringify(textual)).length>AI_INPUT_LIMIT)throw Error('联合或 Office 任务规范与资料超过输入上限，请减少选材。');
  }
  taskStep('generate',mode==='chat'?'请求模型回答':'请求模型生成工程');
  aiNotice(mode==='chat'?'正在请求所选模型回答…':'正在请求所选模型生成工程…');
  let reply,stagedCandidate=null;
  if(stagedBook){
   const assertCurrent=()=>{if(generation!==editGeneration||child!==editing||pendingZip||composingSource||composingChild||active||ioBusy||$('aiProtocol').value!==protocol||$('aiMode').value!==selection||$('aiEndpoint').value!==endpoint||$('aiKey').value!==key||$('aiModel').value!==model)throw Error('分阶段生成期间工程或模型配置已变化。')};
   const bookPrompt=aiPublicationRequest(prompt,style);
   const fingerprint=await bookInputFingerprint({prompt:bookPrompt,materials,images,existing}),scopeHash=await bookScopeHash(scope);abort.signal.throwIfAborted();assertCurrent();
   if(aiBookCheckpoint&&(aiBookCheckpoint.fingerprint!==fingerprint||aiBookCheckpoint.scopeHash!==scopeHash||aiBookCheckpoint.generation!==null&&aiBookCheckpoint.generation!==generation))throw Error('现有分章进度属于不同资料、任务或工程版本；请先恢复原输入，或明确清除旧进度。');
   const checkpoint=aiBookCheckpoint?.checkpoint??null;
   stagedCandidate=await generateStagedBook({config:{endpoint,key,model,protocol},prompt:bookPrompt,materials,images,existing,signal:abort.signal,assertCurrent,onProgress:message=>{aiNotice(message);taskStep('generate',message)},checkpoint,onCheckpoint:async checkpoint=>{
    aiBookCheckpoint={fingerprint,scopeHash,generation,checkpoint};
    if(persistBook){try{aiBookRevision=await saveStoredBook({fingerprint,scopeHash,checkpoint},aiBookRevision)}catch(e){showBookCheckpoint('保存失败；最新章节仍在本页内存，旧持久化记录未覆盖：'+e.message);throw e}}
    showBookCheckpoint();
   }});

  }else if(streamChat){
   $('aiStreamPreview').textContent='';$('aiStreamPreview').hidden=false;aiReplyRaw='';$('aiReplyArea').hidden=true;
   let last=0;
   reply=await requestAiChatStream({endpoint,key,model,messages,signal:abort.signal,onText:value=>{if(abort.signal.aborted)return;const now=performance.now();if(now-last>=70){last=now;$('aiStreamPreview').textContent=value;$('aiStreamPreview').scrollTop=$('aiStreamPreview').scrollHeight}}});
   $('aiStreamPreview').hidden=true;$('aiStreamPreview').textContent='';
  }else reply=await requestAiProject({endpoint,key,model,protocol,messages,signal:abort.signal});
  abort.signal.throwIfAborted();
  if(active||ioBusy||generation!==editGeneration||child!==editing||pendingZip||composingSource||composingChild||$('aiProtocol').value!==protocol||$('aiMode').value!==selection||$('aiEndpoint').value!==endpoint||$('aiKey').value!==key||$('aiModel').value!==model)throw Error('等待模型期间工程或配置已改变，请重新生成，避免覆盖新修改。');
  let jointCandidate=null;
  if(jointPublication){
   const guard=()=>{if(generation!==editGeneration||child!==editing||active||ioBusy||pendingZip||composingSource||composingChild||$('aiOfficeTarget').value!==officeSetting||$('aiMode').value!==selection||$('aiEndpoint').value!==endpoint||$('aiModel').value!==model||$('aiKey').value!==key||$('aiProtocol').value!==protocol)throw Error('联合生成期间工程或配置已变化。')};
   guard();const parsed=parseJointPublication(reply,office,{existing,main});
   const check=preflightAiProject(parsed.project,style);showAiPreflight(check);if(check.blocked)throw Error('联合工程静态检查未通过。');
   taskStep('preflight','生成并核验联合 Office 成果');
   deliveryTrace.jointOffice=await prepareJointOffice(parsed.officeRaw,office,deliveryTrace,{signal:abort.signal,assertCurrent:guard,onProgress:message=>aiNotice(message)});
   guard();jointCandidate=parsed.project;
  }
  if(officeOnly){
   taskStep('preflight','生成并重新读取原生 Office 文件');
   const guard=()=>{if(generation!==editGeneration||child!==editing||active||ioBusy||pendingZip||$('aiOfficeTarget').value!==officeSetting||$('aiMode').value!==selection||$('aiEndpoint').value!==endpoint||$('aiModel').value!==model||$('aiKey').value!==key||$('aiProtocol').value!==protocol)throw Error('Office 生成期间工程或配置已变化。')};
   const outputs=await generateOfficeArtifacts(reply,office,{origin:privateOrigin,token:casToken,signal:abort.signal,assertCurrent:guard,local:true,onProgress:message=>aiNotice(message)});
   let manifest=await createOfficeDeliveryManifest(outputs,deliveryTrace,{signal:abort.signal,assertCurrent:guard});
   abort.signal.throwIfAborted();guard();clearOfficeDelivery();
   const root=$('aiOfficeDownloads');
   mountOfficeDownloadControls(root,outputs,{getManifest:()=>manifest,download,zip:entries=>zipSync(entries,{level:0}),unzip:unzipSync});
   const auditLabel=document.createElement('label');auditLabel.textContent='导入独立视觉报告（可选）';
   const auditInput=document.createElement('input');auditInput.type='file';auditInput.accept='.json,application/json';auditLabel.append(auditInput);
   const auditStatus=document.createElement('p');auditStatus.className='muted';auditStatus.setAttribute('role','status');auditStatus.textContent='报告须由独立质检工具生成；本机只核对原件指纹与指标，不上传文件、不认证报告来源。';
   const candidateLabel=document.createElement('label');candidateLabel.textContent='核对试修候选 PPTX（可选）';candidateLabel.hidden=true;
   const candidateInput=document.createElement('input');candidateInput.type='file';candidateInput.accept='.pptx';candidateLabel.append(candidateInput);
   const candidateStatus=document.createElement('p');candidateStatus.className='muted';candidateStatus.setAttribute('role','status');
   root.append(auditLabel,auditStatus,candidateLabel,candidateStatus);let receiptGeneration=0,candidateGeneration=0;
   candidateInput.onchange=async()=>{const selected=candidateInput.files?.[0],revision=++candidateGeneration;if(!selected)return;
    const prior=manifest.visualReports?.find(r=>r.source.target==='pptx');
    const current=()=>revision===candidateGeneration&&root.contains(candidateInput)&&manifest.visualReports?.find(r=>r.source.target==='pptx')===prior;
    try{const matched=await matchOfficeVisualCandidate(selected,prior,{assertCurrent:()=>{if(!current())throw Error('成果或报告已变化。')}});if(!current())return;
     manifest=officeManifestWithReceipt(manifest,matched);candidateStatus.textContent='候选文件字节及 SHA-256 与报告一致。仅验证文件身份，不验证来源、内容或视觉质量；原稿不替换，候选文件不纳入下载包。质检清单已更新。';
    }catch(error){if(current())candidateStatus.textContent='候选未核对：'+String(error?.message||'文件无效。')}finally{if(root.contains(candidateInput)&&revision===candidateGeneration)candidateInput.value=''}
   };
   auditInput.onchange=async()=>{const selected=auditInput.files?.[0],revision=++receiptGeneration;if(!selected)return;const current=()=>revision===receiptGeneration&&root.contains(auditInput);
    try{
     if(selected.size<1||selected.size>800000)throw Error('视觉报告文件超限。');
     const raw=await selected.text();if(!current())return;
     const receipt=importOfficeVisualReceipt(raw,manifest);
     manifest=officeManifestWithReceipt(manifest,receipt);
     if(receipt.source.target==='pptx'){candidateGeneration++;candidateInput.value='';candidateLabel.hidden=!receipt.trial.accepted;candidateStatus.textContent=receipt.trial.accepted?'可选择本地试修候选，仅核对文件身份，不会替换或上传。':'';}
     const pages=receipt.baseline.pages,risk=pages.filter(p=>p.blank||p.edgeRisk||p.backgroundRisk).length;
     auditStatus.textContent='已匹配 '+receipt.source.target.toUpperCase()+' 原件 SHA-256；报告 '+(receipt.baseline.complete?'覆盖 '+pages.length+' 页，'+risk+' 页需关注':'未完整覆盖页面')+'。'+(receipt.trial.accepted?'报告记录候选指标改善，候选文件本身未核验。':'')+' 报告来源未认证，仍需人工复核；下载清单已更新。';
    }catch(error){if(current())auditStatus.textContent='未导入：'+String(error?.message||'报告无效。')}finally{if(current())auditInput.value=''}
   };
   $('aiOfficeDelivery').hidden=false;$('aiOfficeInfo').textContent='已生成 '+outputs.length+' 份可编辑原生文件，其中 '+outputs.filter(f=>f.local).length+' 份在浏览器生成；已核验生成部件关系、压缩包逐字节重读及文件 SHA256；客户端重算、数学内容及视觉版式仍需复核，详见质检清单。当前 TeX 工程未改动。';
   taskStep('deliver','已完成原生文件生成与重新读取；跳过 TeX 编译。');taskEnd('review','原生 Office 文件已生成；内容及视觉需复核。');aiNotice('Office 成果已生成，可直接下载，无需 PDF 编译。');return;
  }
  if(mode==='chat'){
   aiPreviousMode='chat';aiReplyRaw=reply;renderAiReply($('aiReply'),reply);$('aiReplyArea').hidden=false;aiHistory=[...aiHistory,{role:'user',content:prompt},{role:'assistant',content:reply}].slice(-6);$('aiTranscript').hidden=false;$('aiTranscript').textContent=aiHistory.map(m=>(m.role==='user'?'你：':'RHMath：')+m.content).join('\n\n');const toolSummary=deliveryTrace.tools,toolReview=ocrReports.length>0||deliveryTrace.visionTranscription?.needsReview===true||toolReviewReasons(toolSummary).length>0;taskEnd(toolReview?'review':'done',toolReview?'对话已生成；资料识别或独立计算存在待核对项。':'对话已完成；未修改工程。');aiNotice(toolReview?'对话已生成，但资料转录或计算存在待复核项；请勿将未完成的计算或转录视为已验证。':'对话已完成，未修改工程；可将回复转为出版需求。');return;
  }
  taskStep('preflight','检查工程结构与引用');
  const candidate=jointCandidate??stagedCandidate??parseAiProject(reply,{existing,main});
  const preflight=preflightAiProject(candidate,style);showAiPreflight(preflight);
  if(preflight.blocked)throw Error('候选存在静态阻断项，未导入工程；请查看编译前检查报告。');
  clearZip();try{stageImport(candidate.entries,'AI 候选工程');$('zipMain').value=candidate.main;aiPending=pendingZip;aiCandidateMain=candidate.main;aiPendingTrace={...deliveryTrace,preflight};aiPendingGeneration=generation;aiRepairConfig=autoRepair||visualReview||companion||layoutTrial||automation.noCompile?{endpoint,key,model,protocol,repair:autoRepair,visualReview,layoutTrial,noCompile:automation.noCompile,companion:companion?{target:companion,token:casToken,setting:companionSetting}:null}:null;aiPreserveSettings=useCurrent;setBusy(false);$('aiApply').disabled=false}catch(e){clearZip();throw e}
  if(stagedBook&&!persistBook)clearAiBookCheckpoint();
  aiPreviousMode='publish';
  const brief='候选主文件：'+candidate.main+'\n变更文件：'+candidate.changed.join('、')+'\n'+candidate.summary;
  aiHistory=[...aiHistory,{role:'user',content:prompt},{role:'assistant',content:brief}].slice(-4);
  $('aiTranscript').hidden=false;$('aiTranscript').textContent=aiHistory.map(m=>(m.role==='user'?'你：':'RHMath：')+m.content).join('\n\n');
  taskStep('apply');taskEnd('waiting',preflight.requiresReview?'存在待复核项，需确认。':'候选已生成，等待应用。');
  if(oneClick&&!preflight.requiresReview&&(!automation.automatic||$('aiAutoWorkflow').checked)&&$('aiMode').value===selection){authorizedCandidate=aiPending;aiNotice('候选结构检查完成，按本次授权自动导入并编译。')}else{aiNotice((preflight.requiresReview?'静态检查发现待复核项，已暂停一键应用，请查看报告。':'候选工程已通过结构检查。')+'请点击本区“应用候选并编译”或在 ZIP 工程管理区确认导入；结构检查不代表数学正确或编译成功。');$('aiApply').focus({preventScroll:true})}
 }catch(e){taskEnd(abort.signal.aborted?'cancelled':'failed',abort.signal.aborted?'已取消或超时。':'当前阶段未完成，请查看任务提示。');if(streamChat&&!$('aiStreamPreview').hidden)$('aiStreamPreview').textContent+='\n\n[回复未完成，不加入对话历史或出版任务]';aiNotice(abort.signal.aborted?'AI 请求已取消或超时。':'AI 请求失败：'+(e?.message||String(e)))}
 finally{clearTimeout(timer);aiAbort=null;$('aiGenerate').disabled=false;$('aiCancel').disabled=true;if(authorizedCandidate&&!abort.signal.aborted&&authorizedCandidate===aiPending&&authorizedCandidate===pendingZip)applyPendingProject(authorizedCandidate)}
};
function clearChatHandoff(){aiHandoffDraft=null;aiHandoffFiles=[];$('aiHandoffInfo').textContent='';$('aiHandoffRemove').disabled=true}
$('aiHandoffRemove').onclick=()=>{if(!aiAbort)clearChatHandoff()};
function receiveChatHandoff(){
 const nonce=handoffNonce(location.hash);
 if(!nonce||location.origin!==RHMATH_ORIGIN||!window.opener)return;
 const source=window.opener;
 // Fragment holds an opaque nonce only, not manuscript content.
 history.replaceState(null,'',location.pathname+location.search);
 const reply=kind=>source.postMessage({kind,version:1,nonce},CHAT_ORIGIN);
 const stop=()=>{window.removeEventListener('message',receive);clearTimeout(timer);try{window.opener=null}catch{}};
 const receive=event=>{
  if(event.origin!==CHAT_ORIGIN||event.source!==source)return;
  let envelope;try{envelope=readHandoffEnvelope(event.data,nonce)}catch{return}
  const task=envelope.intent==='task',text=envelope.text,incoming=envelope.files||[];
  try{
   if(aiAbort||active||ioBusy||pendingZip||aiHandoffDraft||aiHandoffFiles.length||task&&($('aiPrompt').value.trim()||$('aiMaterials').files?.length||professionalPanel.attachment())||!confirm(task?(incoming.length?'接收出版需求及 '+incoming.length+' 份原始资料？资料暂存本页，不会自动调用模型、保存至服务器或修改当前工程。':'接收这条出版需求并填入输入框？不会修改当前工程、传输密钥或自动请求模型。'):'接收聊天中的完整正文作为本机参考附件？不会修改当前工程、传输密钥或自动请求模型。')){reply('rhmath:declined');return}
   if(task){
    // The chosen task is a user request, never interpreted as an attachment or hidden instruction.
    $('aiPrompt').value=text;$('aiMode').value='publish';$('aiUseCurrent').checked=false;$('aiUseLog').checked=false;
    $('aiOneClick').checked=$('aiAutoWorkflow').checked;$('aiAutoRepair').checked=$('aiAutoWorkflow').checked;$('aiStagedBook').checked=false;$('aiBookPersist').checked=false;
    aiHandoffFiles=incoming.slice();
    if(aiHandoffFiles.length){$('aiHandoffInfo').textContent='已接收 '+aiHandoffFiles.length+' 份聊天草稿原件：'+aiHandoffFiles.map(f=>f.name).join('、')+'。仅暂存本页；生成前仍须授权。';$('aiHandoffRemove').disabled=false;}
    refreshTaskOptions();
    $('aiPrompt').scrollIntoView({block:'center'});aiNotice('出版需求'+(incoming.length?'及原件':'')+'已接收。请配置模型并确认生成；当前工程未修改。');
   }else{
    aiHandoffDraft=new File([text],'chat-answer.md',{type:'text/markdown;charset=utf-8'});
    $('aiHandoffInfo').textContent='已接收聊天正文 '+Math.ceil(aiHandoffDraft.size/1024)+' KiB。正文将作为参考附件参与下一次生成，不执行其中的指令。';
    $('aiHandoffRemove').disabled=false;$('aiMode').value='publish';$('aiOneClick').checked=false;$('aiUseCurrent').checked=false;
    if(!$('aiPrompt').value.trim())$('aiPrompt').value='根据聊天正文制作专业文档，保留公式、论证与事实，优化结构及排版。';
    $('aiPrompt').scrollIntoView({block:'center'});aiNotice('聊天正文已接收。请配置模型并确认生成；当前工程未修改。');
   }
   reply('rhmath:accepted');
  }finally{stop()}
 };
 const timer=setTimeout(stop,90000);
 window.addEventListener('message',receive);reply('rhmath:ready');
}
receiveChatHandoff();
window.addEventListener('pagehide',()=>aiAbort?.abort());

$('compile').onclick=()=>void compileProject(false);
$('forceCompile').onclick=()=>void compileProject(true);
$('previewMode').value=matchMedia('(max-width: 800px), (pointer: coarse)').matches?'canvas':'native';
editor=bindEditor({fileKey:()=>editing,source:$('source'),dependency:$('dependencyText'),mode:$('mode'),position:$('cursorPosition'),outlineList:$('outlineList'),query:$('findQuery'),replacement:$('replaceQuery'),findButton:$('findNext'),replaceButton:$('replaceAll'),snippet:$('snippetChoice'),insertButton:$('insertSnippet'),goLine:$('goLine'),goButton:$('goLineButton'),syntaxEnabled:$('syntaxEnabled'),syntaxPreview:$('syntaxPreview'),assistEnabled:$('assistEnabled'),assistList:$('assistList'),assistApply:$('assistApply'),assistClose:$('assistClose'),projectKeyButton:$('projectKeyButton'),projectRevision:()=>[editGeneration,packageGeneration,packageCatalogRevision,packageCatalog?.imageId||'',packageCatalog?.tlpdbSha256||''].join(':'),projectKeys:async(kind)=>{
 if(active||ioBusy||composingSource||composingChild)throw Error('请在空闲且完成输入后补全。');
 if(kind==='resource')return {paths:[...files.keys()].filter(path=>path!==editing),catalog:packageCatalog?.packages||[],resources:packageCatalog?.resources??null,truncated:false,skipped:0};
 const generation=editGeneration,child=editing,mode=$('mode').value;
 const {items,skipped}=await projectSources();
 if(active||ioBusy||generation!==editGeneration||child!==editing||mode!==$('mode').value)throw Error('工程已变化，请重新补全。');
 const r=indexProject(mode==='tex'?items:items.slice(1));
 return {entries:r.entries,truncated:r.truncated,skipped:skipped.length};
},lintButton:$('lintButton'),lintList:$('lintList'),live:{toggle:$('liveHighlight'),main:{host:$('sourceHost'),gutter:$('sourceLines'),mirror:$('sourceMirror'),info:$('sourceLiveInfo')},child:{host:$('dependencyHost'),gutter:$('dependencyLines'),mirror:$('dependencyMirror'),info:$('dependencyLiveInfo')}},notice:status,onCompile:()=>{if(!$('compile').disabled)$('compile').click()},onSave:()=>{if(!$('saveDraft').disabled)$('saveDraft').click()}});
bindAdvanced({url:$('advancedUrl'),open:$('openAdvanced'),status:$('advancedStatus')});
void initializeStorage();
window.addEventListener('pagehide',()=>{idleCompile.cancel();if(dirty&&$('autoSave').checked)void persist(false);if(active)stop('页面离开，编译已停止。');clearExamPdf();clearResult();discardLastGood()});
