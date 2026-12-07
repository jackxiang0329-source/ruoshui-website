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
