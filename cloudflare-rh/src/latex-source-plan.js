// A complete TeX document belongs to its author. Never inject CJK environments or change
// its preamble merely because it contains Chinese. This is lexical guidance, not a TeX parser.
import {activeTex,declaredEngine,literalReferences,sourceReferenceCandidates} from '../latex-workbench/quick/project-search.mjs';
export {visibleTex,declaredEngine,activeTex,literalReferences} from '../latex-workbench/quick/project-search.mjs';
// A doubled backslash is a control symbol, not the start of a second command.
export function documentInfo(source){
 const visible=activeTex(source);
 const className=visible.match(/\\documentclass\s*(?:\[[^\]]*\]\s*)?\{([^{}]+)\}/)?.[1]?.trim()||null;
 const full=!!className||/\\(?:documentclass\b|begin\s*\{document\})/.test(visible);
 const preamble=visible.split(/\\begin\s*\{document\}/,1)[0];
 const unicode=!!className&&/^(?:elegant(?:book|note|paper)|ctex(?:art|book|rep))$/i.test(className)||/\\(?:usepackage|RequirePackage|RequirePackageWithOptions)\s*(?:\[[^\]]*\]\s*)?\{[^{}]*(?:\bfontspec\b|\bxeCJK\b|\bctex\b|\bluatexja\b)[^{}]*\}|\\(?:setmainfont|setCJKmainfont)\b/.test(preamble);
 const cjk=/\\(?:usepackage|RequirePackage|RequirePackageWithOptions)\s*(?:\[[^\]]*\]\s*)?\{[^{}]*\bCJKutf8\b[^{}]*\}|\\begin\s*\{CJK\*?\}/.test(visible);
 const han=/\p{Script=Han}/u.test(visible);
 const lua=/\\(?:directlua|luadirect)\b|\\(?:usepackage|RequirePackage|RequirePackageWithOptions)\s*(?:\[[^\]]*\]\s*)?\{[^{}]*\bluatexja\b[^{}]*\}/.test(visible);
 return {full,className,unicode,cjk,han,lua,declared:declaredEngine(source)};
}
export function planTeX({source,mode,engine,template},convert,wrap,fallback,{allowLua=false,linked=[]}={}){
 const info=documentInfo(source);
 const exact=mode==='tex'&&info.full;
 const doc=mode==='markdown'?convert(source,template):exact?source:wrap(source);
 const ownInfo=exact?info:documentInfo(doc);
 const effective={...ownInfo};for(const item of linked){for(const key of ['unicode','cjk','han','lua'])effective[key]||=item.info[key]}
 const linkedHints=linked.filter(item=>item.info.unicode||item.info.lua||item.info.cjk||item.info.han).map(item=>item.path);
 const suggested=effective.declared||(effective.lua?'lualatex':effective.unicode?'xelatex':effective.cjk?'pdflatex':effective.han?'xelatex':fallback(activeTex(doc)));
 const selected=engine==='auto'?suggested:engine;
 if(!allowLua&&(effective.declared==='lualatex'||selected==='lualatex'))throw Error('此稿件需要 LuaLaTeX；请导出可编译 TeX 工程，使用独立高级编译器。');
 const warnings=[];
 if(linkedHints.length)warnings.push('已考虑明确引用的子文件或本地宏包中的引擎线索：'+linkedHints.slice(0,8).join('、')+'。静态判断不解析宏展开。');
 if(effective.lua&&selected!=='lualatex')warnings.push('检测到 LuaTeX 专用命令或宏包；当前显式引擎可能不兼容。');
 if(effective.cjk&&effective.unicode)warnings.push('同时检测到 CJK 与 Unicode 字体配置；请核对条件分支及引擎。');
 if(exact&&effective.han&&!effective.unicode&&!effective.cjk&&/^(?:article|book|report)$/i.test(effective.className||''))warnings.push('完整中文原稿未自动注入字体宏包；请自行配置 ctex/xeCJK 或 CJKutf8 及中文字体。');
 if(exact&&effective.declared&&selected!==effective.declared)warnings.push('手动引擎与源码声明不一致：'+effective.declared+'。');
 if(exact&&effective.unicode&&selected==='pdflatex')warnings.push('检测到 Unicode 宏包或中文类；请核对 pdfLaTeX 兼容性，通常建议 XeLaTeX。');
 return {doc,engine:selected,exact,warnings};
}

// Shared literal references from already filtered active TeX. No macro expansion,
// conditional execution, search paths or implicit image extension selection.
// Only follow explicit root-relative references; ignore unreferenced alternative chapters,
// external packages, dynamic names and magic comments in child files.
export async function linkedEngineInfo(main,source,files,{limit=100,maxBytes=1024*1024,maxTotalBytes=8*1024*1024,signal}={}){
 const seen=new Set([main]),queue=[[main,source]],linked=[],skipped=[];
 let remaining=maxTotalBytes;
 while(queue.length){
  signal?.throwIfAborted();
  const [,body]=queue.shift();
  for(const {command,name} of literalReferences(activeTex(body))){
   const candidates=sourceReferenceCandidates(command,name);if(!candidates.length)continue;
   const path=candidates.find(x=>files.has(x));if(!path||seen.has(path))continue;
   if(seen.size>=limit+1)throw Error('静态工程依赖扫描超过上限');
   seen.add(path);const blob=files.get(path);
   if(blob.size>maxBytes||blob.size>remaining){skipped.push(path);continue}
   remaining-=blob.size;
   try{
    const bytes=await blob.arrayBuffer();signal?.throwIfAborted();
    if(bytes.byteLength!==blob.size)throw Error('文件大小不一致');
    const text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
    linked.push({path,info:documentInfo(text)});queue.push([path,text]);
   }catch(e){signal?.throwIfAborted();skipped.push(path)}
  }
 }
 return {linked,skipped};
}
