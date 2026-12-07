import {summarizeVisualEvidence} from './latex-ai-visual-coverage.js';
import {toolReviewReasons} from './latex-ai-tool-review.js';
// Delivery metadata is an allowlist, not a dump of runtime settings or model requests.
export function summarizeToolReport(report){
 const counts={exact:0,symbolic:0,scientific:0,failed:0,unresolved:0};
 if(['completed','empty','invalid','not requested'].includes(report?.planning))counts.planning=report.planning;
 if(Number.isSafeInteger(report?.attempts)&&report.attempts>=1&&report.attempts<=2)counts.attempts=report.attempts;
 if(['not-needed','request-failed','invalid','executed','no-new-task'].includes(report?.recovery))counts.recovery=report.recovery;
 for(const r of report?.records||[]){
  if(['exact','symbolic','scientific'].includes(r.tool))counts[r.tool]++;
  if(r.tool==='professional')counts.professional=(counts.professional||0)+1;
  if(r.tool==='scientific'&&['consistent','inconsistent','not-checked'].includes(r.verification?.status)){const k=r.verification.status==='consistent'?'numericConsistent':r.verification.status==='inconsistent'?'numericInconsistent':'numericNotChecked';counts[k]=(counts[k]||0)+1;}
  if(r.status==='failed'||r.error)counts.failed++;
  else if(r.status==='unresolved')counts.unresolved++;
 }
 return counts;
}
// A PDF must come from this real compile, not from a retained previous result.
export function verifiedCompileDelivery(outcome,{file,identity,generation,previousFile}){
 if(outcome?.kind!=='pdf-produced'||!file||file===previousFile||outcome.file!==file||!identity||outcome.identity!==identity||outcome.generation!==generation||!Array.isArray(outcome.quality?.warnings))return null;
 return {warnings:[...new Set(outcome.quality.warnings.map(String))],requiresReview:outcome.quality.reusable!==true||outcome.quality.warnings.length>0};
}
// Only bounded counts enter a delivery receipt; model output and identities
// remain outside this metadata. An inconsistent record cannot indicate success.
export function summarizeVisionTranscription(value){
 if(value==null)return {status:'not-recorded',pages:0,complete:0,partial:0,unreadable:0,requiresReview:false,accuracy:'not-verified'};
 const {pages,partial,unreadable,needsReview}=value;
 if(!Number.isSafeInteger(pages)||pages<1||pages>8||!Number.isSafeInteger(partial)||partial<0||!Number.isSafeInteger(unreadable)||unreadable<0||partial+unreadable>pages||unreadable===pages||needsReview!==(partial+unreadable>0))return {status:'invalid-record',pages:0,complete:0,partial:0,unreadable:0,requiresReview:true,accuracy:'not-verified'};
 return {status:needsReview?'partial':'reported-complete',pages,complete:pages-partial-unreadable,partial,unreadable,requiresReview:needsReview,accuracy:'not-verified'};
}
// Review reasons are stable, allowlisted codes shared by the UI and delivery manifest.
function validAudit(audit){
 return !!audit&&Number.isSafeInteger(audit.totalPages)&&audit.totalPages>0&&Number.isSafeInteger(audit.checkedPages)&&audit.checkedPages>0&&audit.checkedPages<=audit.totalPages;
}
function compileReviewStatus(evidence){
 if(evidence==null)return 'not-verified';
 return evidence.requiresReview===false&&Array.isArray(evidence.warnings)&&evidence.warnings.length===0?'checked':'review';
}
function structuralReviewStatus(audit){
 if(!validAudit(audit))return 'not-completed';
 return audit.needsReview===false&&audit.checkedPages===audit.totalPages?'checked':'review';
}
export function deliveryReviewReasons(record,visualRequested=false){
 const reasons=[];
 const evidence=record?.compileEvidence,audit=record?.audit,tools=record?.trace?.tools;
 if(compileReviewStatus(evidence)!=='checked')reasons.push('compile-review');
 if(record?.preflight?.requiresReview||record?.preflight?.truncated)reasons.push('preflight-review');
 if(Array.isArray(record?.trace?.ocr)&&record.trace.ocr.length)reasons.push('ocr-transcription-review');
 if(summarizeVisionTranscription(record?.trace?.visionTranscription).requiresReview)reasons.push('vision-transcription-review');
 if(record?.companionRequested)reasons.push(record.companion?'companion-conversion-review':'companion-not-produced');
 if(record?.trace?.jointOffice)reasons.push('cross-format-consistency-not-verified');
 reasons.push(...toolReviewReasons(tools));
 const structuralStatus=structuralReviewStatus(audit);
 if(structuralStatus==='not-completed')reasons.push('structural-incomplete');
 else if(structuralStatus==='review')reasons.push('structural-review');
 reasons.push(...summarizeVisualEvidence(audit,record?.visual,visualRequested).reasons);
 return reasons;
}
export function deliveryNeedsReview(record,visualRequested=false){
 return deliveryReviewReasons(record,visualRequested).length>0;
}
export function createDeliveryManifest({main,engine,pdf,files,trace={},preflight=null,audit=null,visual=null,visualRequested=false,compileEvidence=null,companionRequested=null,companion=null,layoutTrial=null,repairRounds=0,logIncluded=false}){
 trace=trace??{};
 const integer=n=>Number.isSafeInteger(n)&&n>=0?n:0;
 const hash=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
 const entry=v=>{
  if(!v||typeof v.path!=='string'||!Number.isSafeInteger(v.bytes)||v.bytes<0||!hash(v.sha256))throw Error('交付文件摘要无效。');
  return {path:v.path,bytes:v.bytes,sha256:v.sha256};
 };
 if(typeof main!=='string'||!['xelatex','pdflatex','lualatex'].includes(engine)||!Array.isArray(files)||!files.some(f=>f.path===main))throw Error('编译快照无效。');
 if(pdf?.path!=='document.pdf'||!Number.isSafeInteger(pdf.bytes)||pdf.bytes<1)throw Error('PDF 交付文件身份无效。');
 const structuralStatus=structuralReviewStatus(audit);
 const visualEvidence=summarizeVisualEvidence(audit,visual,visualRequested);
 const formats={docx:'docx',odt:'odt',epub:'epub',html:'html',markdown:'md'};
 if(companionRequested!==null&&!Object.hasOwn(formats,companionRequested))throw Error('配套转换格式无效。');
 if(companion&&(!companionRequested||companion.path!=='document.'+formats[companionRequested]||companion.bytes<1||companion.bytes>8*1024*1024))throw Error('配套文档摘要与请求不一致。');
 return {schema:'rhmath-delivery-v1',main,engine,pdf:entry(pdf),files:files.map(entry),compile:{status:'pdf-produced',repairRounds:integer(repairRounds),logIncluded:!!logIncluded,logReview:compileReviewStatus(compileEvidence),warningCount:Array.isArray(compileEvidence?.warnings)?compileEvidence.warnings.length:0},
  materials:{attachmentCount:integer(trace.attachmentCount),visionImages:integer(trace.visionImages),visionTranscription:summarizeVisionTranscription(trace.visionTranscription),csvAnalyzed:integer(trace.csvAnalyzed),ocr:{mineru:Array.isArray(trace.ocr)?trace.ocr.filter(r=>r?.engine==='MinerU').length:0,paddleocr:Array.isArray(trace.ocr)?trace.ocr.filter(r=>r?.engine==='PaddleOCR').length:0,requiresReview:Array.isArray(trace.ocr)&&trace.ocr.length>0}},
  tools:{exact:integer(trace.tools?.exact),symbolic:integer(trace.tools?.symbolic),scientific:integer(trace.tools?.scientific),professional:integer(trace.tools?.professional),numericConsistency:{consistent:integer(trace.tools?.numericConsistent),inconsistent:integer(trace.tools?.numericInconsistent),notChecked:integer(trace.tools?.numericNotChecked)},failed:integer(trace.tools?.failed),unresolved:integer(trace.tools?.unresolved),planning:['completed','empty','invalid','not requested'].includes(trace.tools?.planning)?trace.tools.planning:'not-recorded',attempts:Math.min(2,integer(trace.tools?.attempts)),recovery:['not-needed','request-failed','invalid','executed','no-new-task'].includes(trace.tools?.recovery)?trace.tools.recovery:'not-recorded'},
  preflight:preflight?{scannedFiles:integer(preflight.scannedFiles),findings:integer(preflight.findings?.length),requiresReview:!!preflight.requiresReview,truncated:!!preflight.truncated}:null,
  structuralAudit:structuralStatus!=='not-completed'?{status:structuralStatus,totalPages:audit.totalPages,checkedPages:audit.checkedPages,findings:integer(audit.findings?.length)}:{status:'not-completed'},
  visualAudit:visualEvidence.manifest,
  layoutTrial:['candidate-produced','not-improved','not-completed'].includes(layoutTrial?.status)?{rule:'paragraph-emergency-stretch',status:layoutTrial.status,applied:false,requiresReview:true}:null,
  companion:companionRequested?{target:companionRequested,status:companion?'produced-review':'not-produced',artifact:companion?entry(companion):null}:null,
  jointOffice:trace.jointOffice?{artifacts:trace.jointOffice.manifest.artifacts.map(f=>({target:f.target,...entry(f)})),sameModelResponse:true,crossFormatConsistency:'not-verified',requiresReview:true}:null,
  review:{reasons:deliveryReviewReasons({compileEvidence,preflight,audit,visual,trace,companionRequested,companion},visualRequested)},
  verification:{mathematicalCorrectness:'not-verified',contentCompleteness:'not-verified',publicationApproval:'not-verified'},
  scope:'PDF produced from the identified compilation snapshot. Structural and sampled visual checks do not establish mathematical correctness or publication approval. No credentials, chat history, raw reference attachments or tool parameters included in this manifest.'};
}
// Separate candidate evidence; do not confuse with the original delivery manifest.
export function createLayoutCandidateManifest({rule,engine,baselinePdf,baselineSource,candidatePdf,candidateSource,beforeAudit,afterAudit,project=null}){
 if(rule!=='paragraph-emergency-stretch'||!['xelatex','pdflatex'].includes(engine))throw Error('排版候选策略无效。');
 const entry=(v,path)=>{
  if(!v||v.path!==path||!Number.isSafeInteger(v.bytes)||v.bytes<1||typeof v.sha256!=='string'||!/^[a-f0-9]{64}$/.test(v.sha256))throw Error('排版候选摘要无效。');
  return {path,bytes:v.bytes,sha256:v.sha256};
 };
 const a=beforeAudit?.textFingerprint,b=afterAudit?.textFingerprint;
 const valid=(v,r)=>v?.algorithm==='sha256-pdf-text-nonwhitespace-v1'&&typeof v.sha256==='string'&&/^[a-f0-9]{64}$/.test(v.sha256)&&Number.isSafeInteger(v.characters)&&v.characters>0&&Number.isSafeInteger(r.totalPages)&&r.totalPages>0&&v.pages===r.totalPages&&r.checkedPages===r.totalPages;
 if(!valid(a,beforeAudit)||!valid(b,afterAudit)||a.sha256!==b.sha256||a.characters!==b.characters||a.pages!==b.pages)throw Error('缺少完整一致的文本层证据。');
 let projectEvidence=null;
 if(project!==null){
  if(typeof project.main!=='string'||!/^[\p{L}\p{N}_-]+\.tex$/u.test(project.main)||!Array.isArray(project.dependencies)||project.dependencies.length>40)throw Error('排版工程证据无效。');
  const seen=new Set([project.main.toLowerCase()]);
  const dependencies=project.dependencies.map(v=>{
   if(typeof v?.path!=='string'||!/^[\p{L}\p{M}\p{N}_./-]+\.(?:tex|ltx|bib|png|jpe?g|pdf)$/iu.test(v.path)||v.path.split('/').some(p=>!p||p==='.'||p==='..')||seen.has(v.path.toLowerCase())||!Number.isSafeInteger(v.bytes)||v.bytes<0||v.bytes>8*1024*1024||typeof v.sha256!=='string'||!/^[a-f0-9]{64}$/.test(v.sha256))throw Error('排版依赖摘要无效。');
   seen.add(v.path.toLowerCase());return {path:v.path,bytes:v.bytes,sha256:v.sha256};
  });
  if(dependencies.reduce((n,v)=>n+v.bytes,0)>12*1024*1024)throw Error('排版工程依赖超限。');
  projectEvidence={main:project.main,archive:entry(project.archive,'layout-project.zip'),dependencies};
 }
 return {schema:'rhmath-layout-candidate-v1',rule,engine,applied:false,baseline:{pdf:entry(baselinePdf,'document.pdf'),source:entry(baselineSource,'baseline.tex')},candidate:{pdf:entry(candidatePdf,'layout-candidate.pdf'),source:entry(candidateSource,'layout-candidate.tex')},...(projectEvidence?{project:projectEvidence}:{}),textComparison:{algorithm:a.algorithm,sha256:a.sha256,characters:a.characters,pages:a.pages},verification:{visualQuality:'not-verified',mathematicalCorrectness:'not-verified',publicationApproval:'not-verified'},scope:'Ordered extractable non-whitespace PDF characters match; this does not establish semantic, formula, image, whitespace or visual equivalence.'};
}
export async function digestDeliveryFile(path,bytes,digest=async b=>new Uint8Array(await crypto.subtle.digest('SHA-256',b))){
 if(!(bytes instanceof Uint8Array))throw Error('交付文件字节无效。');
 // Copy even Node Buffers (whose slice() aliases memory); reject changes during hashing.
 const snapshot=new Uint8Array(bytes);
 const hash=await digest(snapshot);
 if(bytes.byteLength!==snapshot.byteLength||snapshot.some((value,i)=>bytes[i]!==value))throw Error('交付文件字节已变化。');
 if(!(hash instanceof Uint8Array)||hash.length!==32)throw Error('SHA-256 摘要无效。');
 return {path,bytes:snapshot.byteLength,sha256:Array.from(hash,b=>b.toString(16).padStart(2,'0')).join('')};
}


// Browser Office evidence does not certify visual rendering or mathematical correctness.
export async function createOfficeDeliveryManifest(files,trace={},options={}){
 if(!Array.isArray(files)||files.length<1||files.length>3)throw Error('Office 交付数量无效。');
 const seen=new Set(),artifacts=[],guard=()=>{options.signal?.throwIfAborted();options.assertCurrent?.()};
 for(const file of files){
  guard();
  const t=file?.target,e=file?.evidence;
  if(!['docx','xlsx','pptx'].includes(t)||seen.has(t)||file.local!==true||file.name!=='document.'+t||!(file.bytes instanceof Uint8Array)||file.bytes.length<4||file.bytes.length>8*1024*1024||file.bytes[0]!==80||file.bytes[1]!==75||file.bytes[2]!==3||file.bytes[3]!==4||e?.scope!=='generated-parts-relationships'||e.roundTrip!==true||!Number.isSafeInteger(e.parts)||e.parts<3||e.parts>500||!Number.isSafeInteger(e.relationships)||e.relationships<1||e.relationships>3000)throw Error('Office 交付证据不完整。');
  seen.add(t);
  artifacts.push({target:t,...await digestDeliveryFile(file.name,file.bytes,options.digest),package:{parts:e.parts,relationships:e.relationships,roundTrip:true,scope:e.scope}});
 }
 guard();
 const count=n=>Number.isSafeInteger(n)&&n>=0&&n<=10000?n:0,tools=trace.tools||{},ocr=count(Array.isArray(trace.ocr)?trace.ocr.length:0);
 const reasons=['office-render-not-verified','office-content-not-verified'];
 if(seen.has('xlsx'))reasons.push('office-recalculation-not-verified');
 if(ocr)reasons.push('ocr-transcription-review');
 if(summarizeVisionTranscription(trace.visionTranscription).requiresReview)reasons.push('vision-transcription-review');
 reasons.push(...toolReviewReasons(tools));
 return {schema:'rhmath-office-delivery-v1',generation:'browser',artifacts,materials:{attachments:count(trace.attachmentCount),ocr,visionTranscription:summarizeVisionTranscription(trace.visionTranscription)},tools:{failed:count(tools.failed),unresolved:count(tools.unresolved),numericConsistent:count(tools.numericConsistent),numericInconsistent:count(tools.numericInconsistent),numericNotChecked:count(tools.numericNotChecked)},verification:{package:'generated-relationships-and-byte-roundtrip',visual:'not-verified',officeClient:'not-verified',spreadsheetRecalculation:seen.has('xlsx')?'not-verified':'not-applicable',mathematics:'not-verified'},review:{required:true,reasons}};
}
