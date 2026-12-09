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

// Reopen only the bounded ZIP just generated locally, not arbitrary uploaded archives.
// Compare exact bytes and the complete entry set, including the delivery manifest.
export function verifyOfficeBundleEntries(expected,actual){
 if(!expected||!actual||typeof actual!=='object'||Array.isArray(actual))throw Error('Office ZIP 重读无效。');
 const names=Object.keys(expected),found=Object.keys(actual);
 if(names.length<2||names.length>4||found.length!==names.length||!names.includes('office-delivery.json')||names.some(name=>!Object.hasOwn(actual,name)))throw Error('Office ZIP 重读条目不一致。');
 for(const name of names){
  const a=expected[name],b=actual[name];
  if(!['document.docx','document.xlsx','document.pptx','office-delivery.json'].includes(name)||!(a instanceof Uint8Array)||!(b instanceof Uint8Array)||a.length!==b.length||a.some((v,i)=>v!==b[i]))throw Error('Office ZIP 重读字节不一致：'+name);
 }
 return true;
}

// Shared browser controls; keep the manifest lookup live and the download identity fixed.
export function mountOfficeDownloadControls(root,files,{getManifest,download,zip,unzip}){
 const status=document.createElement('p');status.className='muted';status.setAttribute('role','status');
 let generation=0;
 const add=(label,target,kind,name,type)=>{
  const button=document.createElement('button');button.type='button';button.textContent=label;root.append(button);
  button.onclick=async()=>{
   if(button.disabled||!root.isConnected||!root.contains(button))return;
   const revision=++generation,snapshot=getManifest();
   const mounted=()=>root.isConnected&&root.contains(button);
   const current=()=>revision===generation&&mounted()&&getManifest()===snapshot;
   const assertCurrent=()=>{if(!current())throw Error('成果或质检清单已变化，请重新下载。')};
   button.disabled=true;status.textContent='正在核对下载文件摘要…';
   try{
    const entries=await prepareOfficeDownload(files,snapshot,{target,assertCurrent});
    assertCurrent();
    const bytes=kind==='bundle'?zip(Object.fromEntries(Object.entries(entries).map(([key,value])=>[key,new Uint8Array(value)]))):entries[name];
    assertCurrent();
    if(kind==='bundle'){
     if(!(bytes instanceof Uint8Array)||bytes.length<4||bytes.length>25*1024*1024||![80,75,3,4].every((v,i)=>bytes[i]===v)||typeof unzip!=='function')throw Error('Office ZIP 封装无效或超限。');
     verifyOfficeBundleEntries(entries,unzip(bytes));
     assertCurrent();
    }
    download(bytes,name,type);
    status.textContent='已核对本次下载文件及交付摘要，并请求下载。';
   }catch(error){if(revision===generation&&mounted())status.textContent='未下载：'+String(error?.message||'文件核验失败。')}
   finally{if(mounted())button.disabled=false}
  };
 };
 for(const f of files)add('下载 '+f.target.toUpperCase(),f.target,'file',f.name,f.type);
 add('下载交付质检清单',null,'report','office-delivery.json','application/json');
 add('下载 Office 成果及质检清单 ZIP',null,'bundle','rhmath-office.zip','application/zip');
 root.append(status);
}
