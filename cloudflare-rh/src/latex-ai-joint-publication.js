// Joint publication is one bounded model response, not unrelated saved outputs.
import {AI_SYSTEM,AI_OUTPUT_LIMIT,parseAiProject} from './latex-ai-project.js';
import {officeSystem,parseOfficeSpec,generateOfficeArtifacts} from './latex-ai-office-generate.js';
import {createOfficeDeliveryManifest,digestDeliveryFile} from './latex-ai-delivery.js';
export function jointPublicationSystem(targets){
 return '本任务同时交付真实 LaTeX/PDF 工程与可编辑 Office 文件。只返回一个 JSON 对象，根键严格为 project、office。project 值遵循下列工程规范，office 值遵循下列 Office 规范。两部分来自同一请求及资料，事实、数据、数学结论必须一致；可按各格式用途调整呈现。不得伪造计算、文献或省略有效数学内容。各自的 JSON 要求只适用于对应子对象。\n【project】\n'+AI_SYSTEM+'\n【office】\n'+officeSystem(targets,{local:true});
}
export function parseJointPublication(raw,targets,projectOptions={}){
 if(typeof raw!=='string'||new TextEncoder().encode(raw).length>AI_OUTPUT_LIMIT)throw Error('联合出版模型输出超限。');
 let value;try{value=JSON.parse(raw.trim().replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/i,'$1'))}catch{throw Error('联合出版未返回完整 JSON。')}
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==2||!Object.hasOwn(value,'project')||!Object.hasOwn(value,'office'))throw Error('联合出版必须同时返回 project 与 office。');
 const projectRaw=JSON.stringify(value.project),officeRaw=JSON.stringify(value.office);
 const project=parseAiProject(projectRaw,projectOptions);
 parseOfficeSpec(officeRaw,targets);
 return {project,officeRaw};
}
export async function prepareJointOffice(officeRaw,targets,trace,{signal,assertCurrent=()=>{},generate=generateOfficeArtifacts,manifest=createOfficeDeliveryManifest,onProgress=()=>{}}={}){
 signal?.throwIfAborted();assertCurrent();
 const files=await generate(officeRaw,targets,{local:true,signal,assertCurrent,onProgress});
 const evidence=await manifest(files,trace,{signal,assertCurrent});
 signal?.throwIfAborted();assertCurrent();
 if(files.length!==targets.length||files.some((f,i)=>f.target!==targets[i]))throw Error('联合成果缺少请求的 Office 格式。');
 return {files,manifest:evidence};
}
// The caller provides a task-bound snapshot, never a global or unrelated Office cache.
// Partial delivery explicitly records that no PDF was produced.
export async function jointOfficeBundle(joint,{repairRounds=0,pdfStatus='produced',digest,assertCurrent=()=>{}}={}){
 assertCurrent();
 if(!['produced','not-produced'].includes(pdfStatus))throw Error('联合出版 PDF 状态无效。');
 if(!joint||!Array.isArray(joint.files)||joint.files.length<1||joint.files.length>3||joint.manifest?.schema!=='rhmath-office-delivery-v1'||!Array.isArray(joint.manifest.artifacts)||joint.manifest.artifacts.length!==joint.files.length)throw Error('联合成果交付记录无效。');
 const seen=new Set(),entries={};let size=0;
 for(const f of joint.files){
  if(!['docx','xlsx','pptx'].includes(f?.target)||seen.has(f.target)||f.name!=='document.'+f.target||!(f.bytes instanceof Uint8Array)||f.bytes.length<4||f.bytes.length>8*1024*1024||!joint.manifest.artifacts.some(a=>a.target===f.target&&a.path===f.name&&a.bytes===f.bytes.length&&/^[a-f0-9]{64}$/.test(a.sha256)))throw Error('联合 Office 成果身份无效。');
  // Copy the exact bytes that will be packed, then verify them against the original receipt.
  const bytes=f.bytes.slice(),artifact=joint.manifest.artifacts.find(a=>a.target===f.target);
  const actual=await digestDeliveryFile(f.name,bytes,digest);assertCurrent();
  if(actual.sha256!==artifact.sha256||actual.bytes!==artifact.bytes)throw Error('联合 Office 成果摘要已变化。');
  seen.add(f.target);entries[f.name]=bytes;size+=bytes.length;
 }
 const report={...joint.manifest,jointPublication:{sameModelResponse:true,pdfStatus,partial:pdfStatus==='not-produced',texRepairRounds:Number.isSafeInteger(repairRounds)&&repairRounds>=0&&repairRounds<=2?repairRounds:0,crossFormatConsistency:'not-verified',requiresReview:true}};
 entries['office-delivery.json']=new TextEncoder().encode(JSON.stringify(report,null,2)+'\n');size+=entries['office-delivery.json'].length;
 assertCurrent();return {entries,size};
}
