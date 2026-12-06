import {digestDeliveryFile} from './latex-ai-delivery.js';
import {prepareOfficeDownload} from './latex-ai-office-download.js';
// Only the current task's actual PDF bytes may identify a complete publication.
// The PDF stays in the caller's outer bundle; this function returns its identity.
export async function jointOfficeBundle(joint,{repairRounds=0,pdfStatus,pdf=null,digest,assertCurrent=()=>{}}={}){
 assertCurrent();
 if(!['produced','not-produced'].includes(pdfStatus))throw Error('必须明确联合出版 PDF 状态。');
 if(!joint||!Array.isArray(joint.files)||joint.files.length<1||joint.files.length>3||joint.manifest?.schema!=='rhmath-office-delivery-v1'||!Array.isArray(joint.manifest.artifacts)||joint.manifest.artifacts.length!==joint.files.length)throw Error('联合成果交付记录无效。');
 const {files,manifest}=joint,manifestSnapshot=JSON.stringify(manifest,null,2);
 const originals=Array.from(files,f=>({file:f,target:f?.target,name:f?.name,bytes:f?.bytes}));
 const guard=()=>{
  assertCurrent();
  if(joint.manifest!==manifest||JSON.stringify(manifest,null,2)!==manifestSnapshot)throw Error('联合出版交付清单已变化。');
  if(joint.files!==files||files.length!==originals.length||originals.some(({file,target,name,bytes},i)=>files[i]!==file||file?.target!==target||file?.name!==name||file?.bytes!==bytes))throw Error('联合 Office 成果身份已变化。');
 };
 let pdfArtifact=null;
 if(pdfStatus==='produced'){
  if(!(pdf instanceof Uint8Array)||pdf.length<6||pdf.length>64*1024*1024||![37,80,68,70,45].every((v,i)=>pdf[i]===v))throw Error('联合出版缺少当前 PDF 字节。');
  pdfArtifact=await digestDeliveryFile('document.pdf',pdf,digest);guard();
 }else if(pdf!==null)throw Error('部分交付不得包含 PDF 字节。');
 const entries=await prepareOfficeDownload(files,manifest,{digest,assertCurrent:guard});
 let size=Object.values(entries).reduce((n,b)=>n+b.length,0)-entries['office-delivery.json'].length;
 // Recheck the PDF after all asynchronous Office hashing, not merely at entry.
 if(pdfArtifact){
  const actual=await digestDeliveryFile('document.pdf',pdf,digest);guard();
  if(actual.sha256!==pdfArtifact.sha256||actual.bytes!==pdfArtifact.bytes)throw Error('联合出版 PDF 摘要已变化。');
 }
 const report={...JSON.parse(manifestSnapshot),jointPublication:{sameModelResponse:true,pdfStatus,pdfArtifact,partial:pdfStatus==='not-produced',texRepairRounds:Number.isSafeInteger(repairRounds)&&repairRounds>=0&&repairRounds<=2?repairRounds:0,crossFormatConsistency:'not-verified',requiresReview:true}};
 entries['office-delivery.json']=new TextEncoder().encode(JSON.stringify(report,null,2)+'\n');size+=entries['office-delivery.json'].length;
 guard();return {entries,size,pdfArtifact};
}
