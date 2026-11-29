// A complete TeX document belongs to its author. Never inject CJK environments or change
// its preamble merely because it contains Chinese. This is lexical guidance, not a TeX parser.
export function visibleTex(source){
 let opaque='',out=[];
 for(const row of String(source).split(/\r?\n/)){
  if(opaque){if(row.trim()==='\\end{'+opaque+'}')opaque='';continue}
  let line='';
  for(let i=0;i<row.length;i++){
   const c=row[i];if(c==='%')break;
   if(c==='\\'){
    const v=row.slice(i).match(/^\\verb\*?([^A-Za-z\s])/);
    if(v){const end=row.indexOf(v[1],i+v[0].length);if(end<0)break;i=end;line+=' ';continue}
    line+=c;if(i+1<row.length)line+=row[++i];continue;
   }
   line+=c;
  }
  const env=line.match(/\\begin\s*\{(verbatim\*?|Verbatim|lstlisting|minted)\}/);
  if(env){out.push(line.slice(0,env.index));if(!line.includes('\\end{'+env[1]+'}'))opaque=env[1];continue}
  out.push(line);
 }
 return out.join('\n');
}
export function declaredEngine(source){
 const lines=String(source).replace(/^\uFEFF/,'').split(/\r?\n/).slice(0,40);
 for(const row of lines){
  if(row.trim()&&!row.trimStart().startsWith('%'))break;
  const m=row.match(/^\s*%\s*!\s*tex\s+program\s*=\s*(pdf|xe|lua)latex\b/i);
  if(m)return m[1].toLowerCase()+'latex';
 }
 return null;
}
export function documentInfo(source){
 const visible=visibleTex(source);
 const className=visible.match(/\\documentclass\s*(?:\[[^\]]*\]\s*)?\{([^{}]+)\}/)?.[1]?.trim()||null;
 const full=!!className||/\\(?:documentclass\b|begin\s*\{document\})/.test(visible);
 const preamble=visible.split(/\\begin\s*\{document\}/,1)[0];
 const unicode=!!className&&/^(?:elegant(?:book|note|paper)|ctex(?:art|book|rep))$/i.test(className)||/\\(?:usepackage|RequirePackage)\s*(?:\[[^\]]*\]\s*)?\{[^{}]*(?:\bfontspec\b|\bxeCJK\b|\bctex\b|\bluatexja\b)[^{}]*\}|\\(?:setmainfont|setCJKmainfont)\b/.test(preamble);
 const cjk=/\\(?:usepackage|RequirePackage)\s*(?:\[[^\]]*\]\s*)?\{[^{}]*\bCJKutf8\b[^{}]*\}|\\begin\s*\{CJK\*?\}/.test(visible);
 const han=/\p{Script=Han}/u.test(visible);
 const lua=/\\(?:directlua|luadirect)\b|\\(?:usepackage|RequirePackage)\s*(?:\[[^\]]*\]\s*)?\{[^{}]*\bluatexja\b[^{}]*\}/.test(visible);
 return {full,className,unicode,cjk,han,lua,declared:declaredEngine(source)};
}
export function planTeX({source,mode,engine,template},convert,wrap,fallback,{allowLua=false}={}){
 const info=documentInfo(source);
 const exact=mode==='tex'&&info.full;
 const doc=mode==='markdown'?convert(source,template):exact?source:wrap(source);
 const effective=exact?info:documentInfo(doc);
 const suggested=effective.declared||(effective.lua?'lualatex':effective.unicode?'xelatex':effective.cjk?'pdflatex':fallback(doc));
 const selected=engine==='auto'?suggested:engine;
 if(!allowLua&&(effective.declared==='lualatex'||selected==='lualatex'))throw Error('此稿件需要 LuaLaTeX；请导出可编译 TeX 工程，使用独立高级编译器。');
 const warnings=[];
 if(exact&&effective.han&&!effective.unicode&&!effective.cjk&&/^(?:article|book|report)$/i.test(effective.className||''))warnings.push('完整中文原稿未自动注入字体宏包；请自行配置 ctex/xeCJK 或 CJKutf8 及中文字体。');
 if(exact&&effective.declared&&selected!==effective.declared)warnings.push('手动引擎与源码声明不一致：'+effective.declared+'。');
 if(exact&&effective.unicode&&selected==='pdflatex')warnings.push('检测到 Unicode 宏包或中文类；请核对 pdfLaTeX 兼容性，通常建议 XeLaTeX。');
 return {doc,engine:selected,exact,warnings};
}
