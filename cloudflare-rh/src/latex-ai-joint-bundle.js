import {digestDeliveryFile} from './latex-ai-delivery.js';
// Only the current task's actual PDF bytes may identify a complete publication.
// The PDF stays in the caller's outer bundle; this function returns its identity.
export async function jointOfficeBundle(joint,{repairRounds=0,pdfStatus,pdf=null,digest,assertCurrent=()=>{}}={}){
 assertCurrent();
 if(!['produced','not-produced'].includes(pdfStatus))throw Error('必须明确联合出版 PDF 状态。');
 let pdfArtifact=null;
 if(pdfStatus==='produced'){
  if(!(pdf instanceof Uint8Array)||pdf.length<6||pdf.length>64*1024*1024||![37,80,68,70,45].every((v,i)=>pdf[i]===v))throw Error('联合出版缺少当前 PDF 字节。');
  pdfArtifact=await digestDeliveryFile('document.pdf',pdf,digest);assertCurrent();
 }else if(pdf!==null)throw Error('部分交付不得包含 PDF 字节。');
 if(!joint||!Array.isArray(joint.files)||joint.files.length<1||joint.files.length>3||joint.manifest?.schema!=='rhmath-office-delivery-v1'||!Array.isArray(joint.manifest.artifacts)||joint.manifest.artifacts.length!==joint.files.length)throw Error('联合成果交付记录无效。');
 const seen=new Set(),entries={};let size=0;
 for(const f of joint.files){
  if(!['docx','xlsx','pptx'].includes(f?.target)||seen.has(f.target)||f.name!=='document.'+f.target||!(f.bytes instanceof Uint8Array)||f.bytes.length<4||f.bytes.length>8*1024*1024)throw Error('联合 Office 成果身份无效。');
  const matches=joint.manifest.artifacts.filter(a=>a?.target===f.target);
  const artifact=matches[0];
  if(matches.length!==1||artifact.path!==f.name||artifact.bytes!==f.bytes.length||!(/^[a-f0-9]{64}$/.test(artifact.sha256||'')))throw Error('联合 Office 成果身份无效。');
  // Use an actual copy even when f.bytes is a Node Buffer.
  const bytes=new Uint8Array(f.bytes);
  const actual=await digestDeliveryFile(f.name,bytes,digest);assertCurrent();
  if(actual.sha256!==artifact.sha256||actual.bytes!==artifact.bytes)throw Error('联合 Office 成果摘要已变化。');
  seen.add(f.target);entries[f.name]=bytes;size+=bytes.length;
 }
 // Recheck the PDF after all asynchronous Office hashing, not merely at entry.
 if(pdfArtifact){
  const actual=await digestDeliveryFile('document.pdf',pdf,digest);assertCurrent();
  if(actual.sha256!==pdfArtifact.sha256||actual.bytes!==pdfArtifact.bytes)throw Error('联合出版 PDF 摘要已变化。');
 }
 const report={...joint.manifest,jointPublication:{sameModelResponse:true,pdfStatus,pdfArtifact,partial:pdfStatus==='not-produced',texRepairRounds:Number.isSafeInteger(repairRounds)&&repairRounds>=0&&repairRounds<=2?repairRounds:0,crossFormatConsistency:'not-verified',requiresReview:true}};
 entries['office-delivery.json']=new TextEncoder().encode(JSON.stringify(report,null,2)+'\n');size+=entries['office-delivery.json'].length;
 assertCurrent();return {entries,size,pdfArtifact};
}
