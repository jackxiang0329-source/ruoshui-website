// 按需复用现有本机 OOXML 生成器。
export {generateLocalOffice} from './latex-ai-office-local.js';

// 复用主站 ZIP 边界及高级工作台的可移植配置；不编译、不联网。
import {pack,unpack,MAX_MAIN} from './latex-project.js';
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
import {parseProjectPublicationReference,formatProjectPublicationReport,formatProjectPublicationTex,formatProjectPublicationOffice} from '../public/research-project-core.mjs';
import {generateLocalOffice} from './latex-ai-office-local.js';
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
 const manifest={schema:'rhmath-research-publication-bundle/1',projectId:ref.projectId,projectRevision:ref.projectRevision,referenceSha256,selectedTasks:ref.records.map(r=>r.taskId),files,scope:'仅排版同一参考TXT；PPTX仅含来源索引。未编译PDF、未验证客户端显示、未重新计算、未独立认证来源或数学正确性。摘要不是签名。'};
 entries.push(['delivery.json',encode.encode(JSON.stringify(manifest,null,2)+'\n')]);
 const bytes=pack(entries),decoded=await unpack(bytes),map=new Map(decoded);
 if(decoded.length!==entries.length)throw Error('科研交付包文件数量不一致');
 for(const [name,original] of entries){
  const actual=map.get(name);
  if(!actual||actual.byteLength!==original.byteLength||await digest(actual)!==await digest(original))throw Error('科研交付包重读不一致：'+name);
 }
 return {bytes,manifest};
}
