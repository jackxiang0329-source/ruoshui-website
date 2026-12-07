// 按需复用现有本机 OOXML 生成器。
export {generateLocalOffice} from './latex-ai-office-local.js';

// 复用主站 ZIP 边界及高级工作台的可移植配置；不编译、不联网。
import {pack,unpack,MAX_MAIN,MAX_ARCHIVE} from './latex-project.js';
import {addProfile,readProfile} from '../latex-workbench/quick/project-profile.mjs';
export async function generateResearchTexProject(report){
 if(typeof report?.tex!=='string'||!report.tex.startsWith('% !TeX program = xelatex\n% RHMath deterministic report; Unicode result data is JSON-escaped.\n\\documentclass[UTF8,fontset=fandol,a4paper,11pt]{ctexart}\n')||!/^([a-f0-9]{64})$/.test(report.referenceSha256))throw Error('科研 LaTeX 报告格式无效');
 const source=new TextEncoder().encode(report.tex);
 if(source.byteLength>MAX_MAIN)throw Error('科研 LaTeX 主文件超限');
 const settings={main:'main.tex',mode:'tex',engine:'xelatex',template:'paper',advanced:{collection:'extra',biber:false,bibtex:false,index:false,scope:'project'}};
 const rows=addProfile([['main.tex',source]],settings),bytes=pack(rows);
 const decoded=readProfile(await unpack(bytes));
 if(decoded.entries.length!==1||decoded.entries[0][0]!=='main.tex'||decoded.entries[0][1].byteLength!==source.byteLength||source.some((v,i)=>v!==decoded.entries[0][1][i])||JSON.stringify(decoded.profile)!==JSON.stringify({format:'rhmath-latex-project',version:1,...settings}))throw Error('科研 LaTeX 工程重读不一致');
 return {bytes,referenceSha256:report.referenceSha256};
}

// Unified delivery: every format derives from exactly the same verified reference.
// The caller must first authenticate the result bundle against the current local receipts.
import {verifyProjectPublicationReference,parseProjectPublicationReference,formatProjectPublicationReport,formatProjectPublicationTex,formatProjectPublicationOffice} from '../public/research-project-core.mjs';
import {generateLocalOffice} from './latex-ai-office-local.js';
const deliveryScope='仅排版同一参考TXT；PPTX仅含来源索引。未编译PDF、未验证客户端显示、未重新计算、未独立认证来源或数学正确性。摘要不是签名。';
const encode=new TextEncoder();
const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
export async function generateResearchPublicationBundle(referenceRaw){
 const ref=parseProjectPublicationReference(referenceRaw),reference=encode.encode(referenceRaw),referenceSha256=await digest(reference);
 const entries=[['reference.txt',reference]];
 const html=await formatProjectPublicationReport(referenceRaw),tex=await formatProjectPublicationTex(referenceRaw);
 const project=await generateResearchTexProject(tex);
 if([html,tex,project].some(r=>r.referenceSha256!==referenceSha256))throw Error('科研交付来源摘要不一致');
 entries.push(['report.html',encode.encode(html.html)],['report.tex',encode.encode(tex.tex)],['latex-project.zip',project.bytes]);
 for(const target of ['docx','xlsx','pptx']){
  const report=await formatProjectPublicationOffice(referenceRaw,target);
  if(report.referenceSha256!==referenceSha256)throw Error('Office 来源摘要不一致');
  const result=generateLocalOffice(target,report.spec);
  if(result.evidence?.roundTrip!==true)throw Error('Office 包重读未通过：'+target);
  entries.push([target==='pptx'?'source-index.pptx':'report.'+target,result.bytes]);
 }
 const files=await Promise.all(entries.map(async ([name,bytes])=>({name,bytes:bytes.byteLength,sha256:await digest(bytes)})));
 const manifest={schema:'rhmath-research-publication-bundle/1',projectId:ref.projectId,projectRevision:ref.projectRevision,referenceSha256,selectedTasks:ref.records.map(r=>r.taskId),files,scope:deliveryScope};
 entries.push(['delivery.json',encode.encode(JSON.stringify(manifest,null,2)+'\n')]);
 const bytes=pack(entries),decoded=await unpack(bytes),map=new Map(decoded);
 if(decoded.length!==entries.length)throw Error('科研交付包文件数量不一致');
 for(const [name,original] of entries){
  const actual=map.get(name);
  if(!actual||actual.byteLength!==original.byteLength||await digest(actual)!==await digest(original))throw Error('科研交付包重读不一致：'+name);
 }
 return {bytes,manifest};
}

const deliveryNames=['reference.txt','report.html','report.tex','latex-project.zip','report.docx','report.xlsx','source-index.pptx'];
const sameBytes=(a,b)=>a instanceof Uint8Array&&b instanceof Uint8Array&&a.length===b.length&&a.every((v,i)=>v===b[i]);
const exactKeys=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const deliveryNeed=(condition,message)=>{if(!condition)throw Error(message)};
export async function verifyResearchPublicationBundle(project,originalBundle,deliveryFile){
 deliveryNeed(deliveryFile&&Number.isSafeInteger(deliveryFile.size)&&deliveryFile.size>0&&deliveryFile.size<=MAX_ARCHIVE&&typeof deliveryFile.arrayBuffer==='function','请选择有效的22 MiB以内科研出版ZIP');
 const bytes=new Uint8Array(await deliveryFile.arrayBuffer());
 deliveryNeed(bytes.length===deliveryFile.size,'科研出版包读取长度不一致');
 const rows=await unpack(bytes),map=new Map(rows);
 deliveryNeed(rows.length===8&&[...deliveryNames,'delivery.json'].every(n=>map.has(n)),'科研出版包成员不符合固定格式');
 const decoder=new TextDecoder('utf-8',{fatal:true});
 deliveryNeed(map.get('delivery.json').length<=16384,'科研出版摘要清单超限');
 const m=JSON.parse(decoder.decode(map.get('delivery.json')));
 deliveryNeed(exactKeys(m,['schema','projectId','projectRevision','referenceSha256','selectedTasks','files','scope'])&&m.schema==='rhmath-research-publication-bundle/1'&&m.scope===deliveryScope,'科研出版摘要清单无效');
 deliveryNeed(Array.isArray(m.files)&&m.files.length===7,'科研出版文件清单无效');
 for(const [i,name] of deliveryNames.entries()){
  const row=m.files[i],file=map.get(name);
  deliveryNeed(exactKeys(row,['name','bytes','sha256'])&&row.name===name&&row.bytes===file.length&&row.sha256===await digest(file),'科研出版文件摘要不一致：'+name);
 }
 const reference=map.get('reference.txt');
 deliveryNeed(reference.length<=80*1024,'出版参考TXT超限');
 const raw=decoder.decode(reference),ref=parseProjectPublicationReference(raw);
 deliveryNeed(m.projectId===ref.projectId&&m.projectRevision===ref.projectRevision&&m.referenceSha256===await digest(reference)&&JSON.stringify(m.selectedTasks)===JSON.stringify(ref.records.map(r=>r.taskId)),'科研出版清单来源不一致');
 const verified=await verifyProjectPublicationReference(project,originalBundle,{size:reference.length,arrayBuffer:async()=>reference.slice().buffer});
 deliveryNeed(verified.referenceSha256===m.referenceSha256,'出版参考摘要不一致');
 const html=await formatProjectPublicationReport(raw),tex=await formatProjectPublicationTex(raw);
 deliveryNeed(sameBytes(map.get('report.html'),encode.encode(html.html))&&sameBytes(map.get('report.tex'),encode.encode(tex.tex)),'科研报告 HTML 或 TeX 与当前格式化结果不一致');
 const expected=readProfile(await unpack((await generateResearchTexProject(tex)).bytes)),actual=readProfile(await unpack(map.get('latex-project.zip')));
 deliveryNeed(actual.entries.length===1&&actual.entries[0][0]==='main.tex'&&sameBytes(actual.entries[0][1],map.get('report.tex'))&&JSON.stringify(actual.profile)===JSON.stringify(expected.profile),'科研出版内层工程源码或配置不一致');
 // Office containers may carry nondeterministic ZIP timestamps; compare every
 // uncompressed member byte against the current deterministic generator instead.
 for(const [target,name] of [['docx','report.docx'],['xlsx','report.xlsx'],['pptx','source-index.pptx']]){
  const report=await formatProjectPublicationOffice(raw,target),generated=generateLocalOffice(target,report.spec);
  deliveryNeed(generated.evidence?.roundTrip===true,'Office 参考包重读失败');
  const expectedParts=await unpack(generated.bytes),actualParts=await unpack(map.get(name)),parts=new Map(actualParts);
  deliveryNeed(actualParts.length===expectedParts.length&&expectedParts.every(([p,v])=>sameBytes(parts.get(p),v)),'科研出版 Office 内容与当前生成器不一致：'+name);
 }
 return {...verified,files:7,scope:'七项文件摘要及当前生成器内容核对通过；参考TXT与当前回执及原始成果包一致。非签名、非客户端显示验收、非数学正确性证明；旧版格式化器生成的文件可能需要重新导出。'};
}
