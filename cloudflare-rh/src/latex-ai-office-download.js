import {digestDeliveryFile} from './latex-ai-delivery.js';
// Bind the exact download bytes to one current manifest, including any imported receipts.
export async function prepareOfficeDownload(files,manifest,{target=null,digest,assertCurrent=()=>{}}={}){
 assertCurrent();
 if(!Array.isArray(files)||files.length<1||files.length>3||manifest?.schema!=='rhmath-office-delivery-v1'||!Array.isArray(manifest.artifacts)||manifest.artifacts.length!==files.length)throw Error('Office 下载清单无效。');
 const report=JSON.stringify(manifest,null,2)+'\n',snapshot=JSON.parse(report),seen=new Set(),entries={};
 const original=Array.from(files,f=>({file:f,target:f?.target,name:f?.name,bytes:f?.bytes}));
 const assertFiles=()=>{if(files.length!==original.length||original.some(({file,target,name,bytes},i)=>files[i]!==file||file?.target!==target||file?.name!==name||file?.bytes!==bytes))throw Error('Office 下载文件身份已变化。')};
 for(const f of original){
  if(!['docx','xlsx','pptx'].includes(f?.target)||seen.has(f.target)||f.name!=='document.'+f.target||!(f.bytes instanceof Uint8Array)||f.bytes.length<4||f.bytes.length>8*1024*1024||![80,75,3,4].every((v,i)=>f.bytes[i]===v))throw Error('Office 下载文件身份无效。');
  const matches=snapshot.artifacts.filter(a=>a?.target===f.target),a=matches[0];
  if(matches.length!==1||a.path!==f.name||a.bytes!==f.bytes.length||typeof a.sha256!=='string'||!/^[a-f0-9]{64}$/.test(a.sha256))throw Error('Office 下载清单与文件不匹配。');
  seen.add(f.target);
  if(target!==null&&target!==f.target)continue;
  const bytes=new Uint8Array(f.bytes),actual=await digestDeliveryFile(f.name,bytes,digest);assertCurrent();assertFiles();
  if(actual.sha256!==a.sha256||actual.bytes!==a.bytes)throw Error('Office 下载文件摘要已变化。');
  entries[f.name]=bytes;
 }
 if(target!==null&&!seen.has(target))throw Error('Office 下载格式不存在。');
 if(JSON.stringify(manifest,null,2)+'\n'!==report)throw Error('Office 下载期间交付清单已变化。');
 assertCurrent();assertFiles();
 if(target===null)entries['office-delivery.json']=new TextEncoder().encode(report);
 return entries;
}
