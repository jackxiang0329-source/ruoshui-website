import {compareOfficeVisualTrial} from './latex-ai-office-visual.js';
// An imported offline report is user-provided evidence, not authenticated attestation.
// Only allowlisted numeric/boolean fields and hashes enter the download manifest.
const hex=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
const number=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
const integer=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
const object=v=>!!v&&typeof v==='object'&&!Array.isArray(v);
function identity(v){
 if(!object(v)||!['docx','xlsx','pptx'].includes(v.target)||!integer(v.bytes,1,8*1024*1024)||!hex(v.sha256))throw Error('视觉报告文件身份无效。');
 return {target:v.target,bytes:v.bytes,sha256:v.sha256};
}
// A receipt must identify exactly one current artifact. Do not carry stale reports
// from another delivery or accept ambiguous duplicate formats.
function boundArtifact(manifest,source){
 if(manifest?.schema!=='rhmath-office-delivery-v1'||!Array.isArray(manifest.artifacts)||manifest.artifacts.length<1||manifest.artifacts.length>3)throw Error('视觉报告交付清单无效。');
 const seen=new Set();let match=null;
 for(const artifact of manifest.artifacts){
  const id=identity(artifact);
  if(seen.has(id.target)||(Object.hasOwn(artifact,'path')&&artifact.path!=='document.'+id.target))throw Error('视觉报告交付文件身份存在歧义。');
  seen.add(id.target);
  if(id.target===source.target&&id.bytes===source.bytes&&id.sha256===source.sha256)match=artifact;
 }
 if(!match)throw Error('视觉报告 SHA-256 与当前成果不匹配，请勿混用其他版本。');
 return match;
}
function audit(v){
 if(!object(v)||typeof v.complete!=='boolean'||!integer(v.totalPages,0,100000)||!Array.isArray(v.pages))throw Error('视觉报告页数无效。');
 if(!v.complete){
  if(v.pages.length!==0)throw Error('不完整视觉报告不应包含未核验页面。');
  return {complete:false,totalPages:v.totalPages,pages:[],textSha256:null};
 }
 if(!integer(v.totalPages,1,60)||v.pages.length!==v.totalPages||v.textSha256!==null&&!hex(v.textSha256))throw Error('视觉报告页面范围无效。');
 const pages=Array.from(v.pages,p=>{
  if(!object(p)||!integer(p.width,64,16000000)||!integer(p.height,64,16000000)||p.width*p.height>16000000||!number(p.coverage,0,1)||!number(p.edgeRatio,0,1)||typeof p.blank!=='boolean'||typeof p.edgeRisk!=='boolean'||typeof p.backgroundRisk!=='boolean')throw Error('视觉报告页面指标无效。');
  if(p.blank!==(p.coverage<.0002)||p.backgroundRisk!==(p.coverage>.80))throw Error('视觉报告页面指标不一致。');
  const pixels=p.width*p.height,ink=p.coverage*pixels,edge=p.edgeRatio*Math.max(1,ink);
  if(Math.abs(ink-Math.round(ink))>1e-5||Math.abs(edge-Math.round(edge))>1e-5||Math.round(edge)>Math.round(ink)||p.edgeRisk!==(Math.round(edge)>=12&&p.edgeRatio>.025))throw Error('视觉报告边缘指标不一致。');
  const b=p.bounds;
  if(ink===0?b!==null:(!object(b)||!integer(b.left,0,p.width-1)||!integer(b.right,b.left,p.width-1)||!integer(b.top,0,p.height-1)||!integer(b.bottom,b.top,p.height-1)))throw Error('视觉报告墨迹范围无效。');
  // Check necessary geometric constraints, not the truth or origin of the report.
  const inkCount=Math.round(ink),edgeCount=Math.round(edge);
  if(inkCount===0){
   if(p.coverage!==0||p.edgeRatio!==0||b!==null)throw Error('零墨迹页面指标不一致。');
  }else{
   const area=(b.right-b.left+1)*(b.bottom-b.top+1);
   if(inkCount>area||(inkCount===1&&area!==1))throw Error('视觉报告墨迹数量超出边界框约束。');
   const fitsMargin=margin=>{
    const insideWidth=Math.max(0,Math.min(b.right,p.width-margin-1)-Math.max(b.left,margin)+1);
    const insideHeight=Math.max(0,Math.min(b.bottom,p.height-margin-1)-Math.max(b.top,margin)+1);
    const inside=insideWidth*insideHeight,edgeArea=area-inside;
    return edgeCount<=edgeArea&&inkCount-edgeCount<=inside&&(edgeArea===0||edgeCount>0);
   };
   const scaledMargin=Math.min(p.width,p.height)*6;
   const margin=Math.max(2,Math.round(scaledMargin/1000));
   // Accept both JS half-up and Python half-even rounding at exact half-pixel ties.
   if(!fitsMargin(margin)&&!(scaledMargin%1000===500&&margin>2&&fitsMargin(margin-1)))throw Error('视觉报告墨迹与边缘区域不一致。');
  }
  return {width:p.width,height:p.height,coverage:p.coverage,edgeRatio:p.edgeRatio,blank:p.blank,edgeRisk:p.edgeRisk,backgroundRisk:p.backgroundRisk,bounds:b===null?null:{left:b.left,top:b.top,right:b.right,bottom:b.bottom}};
 });
 return {complete:true,totalPages:v.totalPages,pages,textSha256:v.textSha256};
}
export function importOfficeVisualReceipt(raw,manifest){
 if(typeof raw!=='string'||raw.length>200000)throw Error('视觉报告超过大小限制。');
 let value;try{value=JSON.parse(raw)}catch{throw Error('视觉报告 JSON 无效。')}
 if(!object(value)||value.schema!=='rhmath-office-visual-v1'||manifest?.schema!=='rhmath-office-delivery-v1'||!Array.isArray(manifest.artifacts))throw Error('视觉报告版本或交付清单无效。');
 return checkedImported(normalizeReceipt(value),manifest);
}
// Rebuild from allowed fields at every evidence boundary.
function normalizeReceipt(value){
 const source=identity(value.source);
 const baseline=audit(value.baseline);
 const trial=value.trial;
 if(!object(trial)||typeof trial.accepted!=='boolean')throw Error('视觉试修报告无效。');
 const reasons=['not-attempted','no-eligible-text-shape','candidate-size-limit','incomplete-or-content-changed','unsupported-raster','new-risk','no-observed-improvement','edge-risk-reduced'];
 if(!reasons.includes(trial.reason))throw Error('视觉试修状态无效。');
 const after=Object.hasOwn(trial,'after')?audit(trial.after):null;
 let candidate=null;
 if(trial.accepted){
  if(source.target!=='pptx'||!after||trial.reason!=='edge-risk-reduced'||!compareOfficeVisualTrial(baseline,after).accepted)throw Error('视觉候选未通过指标复核。');
  candidate=identity(trial.candidateIdentity);
  if(candidate.target!=='pptx'||candidate.sha256===source.sha256)throw Error('视觉候选文件身份无效。');
 }else if(trial.reason==='edge-risk-reduced'||Object.hasOwn(trial,'candidateIdentity'))throw Error('视觉候选状态冲突。');
 return {schema:'rhmath-office-visual-import-v1',trust:'user-supplied-unverified',source,baseline,trial:{accepted:trial.accepted,reason:trial.reason,...(after?{after}:{}),...(candidate?{candidateIdentity:candidate}:{}),candidateFileVerified:false}};
}
// Only an immutable receipt returned by the actual matcher can carry local byte evidence.
// Serialized or cloned receipts must be matched again; never trust a supplied boolean.
const matchedReceipts=new WeakSet();
function freezeEvidence(value){
 if(value&&typeof value==='object'){for(const v of Object.values(value))freezeEvidence(v);Object.freeze(value)}
 return value;
}
function verifiedReceipt(value){
 const result=freezeEvidence({...value,trial:{...value.trial,candidateFileVerified:true,candidateVerification:'byte-identity-only',candidateContent:'not-verified'}});
 matchedReceipts.add(result);return result;
}
function checkedImported(receipt,manifest){
 if(receipt?.schema!=='rhmath-office-visual-import-v1'||receipt.trust!=='user-supplied-unverified')throw Error('视觉报告与当前成果不匹配。');
 const normalized=normalizeReceipt(receipt);
 if(manifest!==undefined)boundArtifact(manifest,normalized.source);
 return matchedReceipts.has(receipt)?verifiedReceipt(normalized):freezeEvidence(normalized);
}
export function officeManifestWithReceipt(manifest,receipt){
 const normalized=checkedImported(receipt,manifest),source=normalized.source;
 const prior=manifest.visualReports??[];
 if(!Array.isArray(prior)||prior.length>3)throw Error('已有视觉报告清单无效。');
 const seen=new Set(),reports=[];
 for(const r of prior){
  const checked=checkedImported(r,manifest),id=checked.source;
  if(seen.has(id.target))throw Error('已有视觉报告格式重复。');
  seen.add(id.target);
  if(id.target!==source.target)reports.push(checked);
 }
 return {...manifest,visualReports:[...reports,normalized],verification:{...manifest.verification,visual:'not-verified'},review:{...manifest.review,required:true}};
}


// Match bytes only. An imported report and its candidate are not authenticated,
// and matching a hash does not validate the Office package or its content.
export async function matchOfficeVisualCandidate(file,receipt,{digest=async b=>new Uint8Array(await crypto.subtle.digest('SHA-256',b)),assertCurrent=()=>{}}={}){
 receipt=checkedImported(receipt);
 const expected=receipt.trial.candidateIdentity;
 if(receipt?.schema!=='rhmath-office-visual-import-v1'||receipt.trust!=='user-supplied-unverified'||receipt.source?.target!=='pptx'||receipt.trial?.accepted!==true||!expected)throw Error('请先导入当前 PPTX 的试修报告。');
 const id=identity(expected);
 if(id.target!=='pptx'||!file||typeof file.name!=='string'||!/\.pptx$/i.test(file.name)||file.size!==id.bytes||typeof file.arrayBuffer!=='function')throw Error('候选文件格式或字节数不匹配。');
 assertCurrent();
 const bytes=new Uint8Array(await file.arrayBuffer());
 assertCurrent();
 if(bytes.length!==id.bytes||bytes.length<4||bytes[0]!==80||bytes[1]!==75||bytes[2]!==3||bytes[3]!==4)throw Error('候选文件字节无效。');
 const hash=await digest(bytes);assertCurrent();
 if(!(hash instanceof Uint8Array)||hash.length!==32||Array.from(hash,v=>v.toString(16).padStart(2,'0')).join('')!==id.sha256)throw Error('候选文件 SHA-256 与报告不匹配。');
 return verifiedReceipt(receipt);
}
