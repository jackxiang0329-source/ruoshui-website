// Conservative local preflight. Static findings are not a TeX sandbox or compilation proof.
import {activeTex,literalReferences,sourceReferenceCandidates} from '../latex-workbench/quick/project-search.mjs';
import {literalLayoutFindings} from './latex-ai-layout.js';
const texPath=/\.(?:tex|ltx|sty|cls|bst)$/i;
const localCommands=new Set(['input','include','subfile','includegraphics','bibliography','addbibresource']);
const suffixes=['.pdf','.png','.jpg','.jpeg','.eps','.svg'];
const maxFindings=100;
export function auditAiSources(sources,paths,main,style='auto'){
 const files=new Set(paths),folded=new Map(paths.map(p=>[p.toLowerCase(),p])),findings=[],graph=new Map(),dedup=new Set(),labels=new Map(),refs=[];
 let truncated=false,blocked=false,review=false;
 function add(level,code,path,message){
  if(level==='block')blocked=true;else review=true;
  const key=JSON.stringify([level,code,path,message]);if(dedup.has(key))return;dedup.add(key);
  if(findings.length>=maxFindings){truncated=true;return}findings.push({level,code,path,message});
 }
 function candidates(command,name){
  if(command==='includegraphics')return /\.[^/.]+$/.test(name)?[name]:[name,...suffixes.map(s=>name+s)];
  if(command==='bibliography'||command==='addbibresource')return /\.bib$/i.test(name)?[name]:[name,name+'.bib'];
  return sourceReferenceCandidates(command,name);
 }
 for(const [path,source] of sources){
  const visible=activeTex(source),edges=new Set();graph.set(path,edges);
  if(path===main||/\.(?:tex|ltx)$/i.test(path))for(const f of literalLayoutFindings(visible,style))add('review',f.code,path,f.message);
  if(/\\(?:immediate\s*)?\\?write\s*18\b|\\(?:ShellEscape|shellescape|directlua|latelua|luaexec)(?![A-Za-z@])/.test(visible))add('block','external-execution',path,'发现显式外部执行或 Lua 执行命令；AI 候选不接受此类命令。');
  if(/\\(?:usepackage|RequirePackage)\s*(?:\[[^\]]*\]\s*)?\{[^{}]*\bminted\b[^{}]*\}|\\includesvg\b/.test(visible))add('review','external-package',path,'可能依赖外部程序或特殊编译环境，请人工核对。');
  for(const m of visible.matchAll(/\\(input|include|subfile|includegraphics|bibliography|addbibresource)\*?\s*(?:\[[^\]]*\]\s*)?\{([^{}]+)\}/g)){
   const name=m[2].trim();
   if(/^(?:\/|[A-Za-z]:|~)|(?:^|\/)\.\.(?:\/|$)|\|\s*\S/.test(name))add('block','external-path',path,'发现显式工程外路径或管道输入：'+name.slice(0,160));
  }
  if(/\\input\s*\|/.test(visible))add('block','external-path',path,'发现管道输入命令。');
  for(const {command,name} of literalReferences(visible)){
   const checks=candidates(command,name),hit=checks.find(p=>files.has(p));
   if(hit){if(['input','include','subfile'].includes(command)&&sources.has(hit))edges.add(hit);continue}
   const mismatch=checks.find(p=>folded.has(p.toLowerCase()));
   if(mismatch){add('review','case-mismatch',path,'引用 '+name+' 与工程文件 '+folded.get(mismatch.toLowerCase())+' 大小写不一致。');continue}
   if(localCommands.has(command)||name.includes('/'))add('review','unresolved-file',path,'未在工程根目录找到 '+command+' 引用 '+name+'；可能为系统资源、动态路径或缺失文件。');
  }
  for(const m of visible.matchAll(/\\label\s*\{([^{}\\#]+)\}/g)){
   const name=m[1];if(labels.has(name))add('review','duplicate-label',path,'重复标签：'+name.slice(0,160));else labels.set(name,path);
  }
  for(const m of visible.matchAll(/\\(?:ref|eqref|pageref|autoref|cref|Cref)\*?\s*\{([^{}\\#]+)\}/g))for(const name of m[1].split(',').map(s=>s.trim()))if(name)refs.push([path,name]);
 }
 for(const [path,name] of refs)if(!labels.has(name))add('review','unresolved-label',path,'未找到字面标签：'+name.slice(0,160)+'；宏生成或外部标签需实编确认。');
 const visiting=new Set(),visited=new Set();
 function visit(path){
  if(visiting.has(path)){add('review','input-cycle',path,'检测到字面文件循环引用；条件分支需人工核验。');return}
  if(visited.has(path))return;
  visiting.add(path);for(const p of graph.get(path)||[])visit(p);visiting.delete(path);visited.add(path);
 }
 if(sources.has(main))visit(main);
 for(const path of sources.keys())if(!visited.has(path))visit(path);
 if(!sources.has(main))add('block','missing-main',main,'无法读取候选主文件。');
 return {scannedFiles:sources.size,findings,truncated,blocked,requiresReview:blocked||review||truncated,scope:'仅检查字面 TeX 引用与已知命令；不展开宏，不保证沙箱安全、编译成功或数学正确。'};
}
export function preflightAiProject(candidate,style='auto'){
 const sources=new Map(),decoder=new TextDecoder('utf-8',{fatal:true}),paths=candidate.entries.map(([p])=>p);
 for(const [p,bytes] of candidate.entries)if(texPath.test(p)){
  try{sources.set(p,decoder.decode(bytes))}catch{throw Error('无法读取候选 TeX 文件：'+p)}
 }
 return auditAiSources(sources,paths,candidate.main,style);
}
