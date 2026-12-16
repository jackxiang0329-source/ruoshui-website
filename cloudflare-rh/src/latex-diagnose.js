import {activeTex} from './latex-source-plan.js';
import {logExcerpt,LOG_LIMIT} from './latex-log.js';
import {missingResources,missingFonts,nativeFontRuntimeFailure,runtimeCapacityFailure,runtimeCapacityEvidence} from '../latex-workbench/quick/busytex-contract.mjs';
// Advisory diagnostics, not automatic source edits or guarantees of successful compilation.
const rules=[
 ['elegant-font',/font[^\n]{0,150}(?:texgyretermes|texgyreheros|TeXGyreTermesX)[^\n]{0,150}(?:cannot be found|not found|not loadable)/i,()=> '原版 Elegant 类需要完整 TeX Gyre Termes/Heros 或 TeXGyreTermesX 字体族（含 Regular/Bold/Italic/BoldItalic）。请检查当前引擎字体集合；原生 Debian/Ubuntu 可检查 fonts-texgyre 与 newtx。不要用其他字体文件冒充原字体，也不要修改原版类来掩盖依赖缺失。'],
 ['font',/fontspec error|font[^\n]{0,150}(?:cannot be found|not found|not loadable)|Missing character:/i,()=> '检查中文字体、字体文件及字体名称；Unicode 文稿通常使用 XeLaTeX，不能仅凭 PDF 已生成判断中文是否完整。'],
 ['engine',/requires (?:either )?xetex|XeTeX is required|cannot-use-pdftex|requires xetex or luatex|fontspec requires either XeTeX or LuaTeX/i,()=> '当前文档需要 Unicode TeX 引擎。尝试明确选择 XeLaTeX，并检查字体依赖。'],
 ['lua',/requires (?:only )?luatex|LuaTeX is required|Undefined control sequence[\s\S]{0,180}\\directlua/i,()=> '此文档需要 LuaLaTeX。若主站统一编译内核可用，请明确选择 LuaLaTeX；也可导出完整 TeX 工程 ZIP 到已可用的独立高级编译器。不要擅自改为其他引擎。'],
 ['undefined',/Undefined control sequence/i,()=> '检查日志首处未定义命令、拼写、宏包及自定义命令声明，不要直接删除数学命令。'],
 ['environment',/\\begin\{[^{}\n]+\} on input line[^\n]*ended by \\end|Environment [^\n]+ undefined|\\end occurred inside a group/i,()=> '检查 begin/end 环境名称、嵌套顺序及宏包是否声明该环境。'],
 ['group',/Runaway argument|File ended while scanning|Extra \}, or forgotten|Missing \} inserted|Too many \}['’]?s/i,()=> '检查花括号配对、命令参数及上一行，错误位置可能晚于实际缺失位置。'],
 ['math',/Missing \$ inserted|Bad math environment delimiter|Display math should end with \$\$/i,()=> '检查数学定界符与公式环境，不要在 equation/align 等数学环境中重复嵌套美元符号。'],
 ['biber',/requires Biber|Please \(re\)run Biber|Please rerun Biber|Biber[^\n]*not bundled/i,()=> '主站引擎不内置 Biber。使用高级编译器，或提供与当前源码匹配的预生成 .bbl；不要擅自替换文献后端。'],
 ['bib',/Please \(re\)run Biber|Please rerun Biber|BibTeX (?:failed|did not produce)|undefined citations|Citation[^\n]*undefined/i,()=> '检查 .bib 文件、引用键、样式和后端；主站上游自动执行传统 BibTeX，实际结果以最终日志及 PDF 为准。Biber 需独立高级编译器。'],
 ['refs',/undefined references|Reference[^\n]*undefined|Rerun to get cross-references right|Label\(s\) may have changed/i,()=> '检查标签名称与重复标签，目录及交叉引用可能需要多轮编译。'],
 ['overflow',/Overfull \\[hv]box/i,()=> '检查长公式、宽表格或不可断行文字；调整排版而非缩小所有正文。'],
 ['resource',/failed to fetch|network error|failed to (?:load|download|decompress)|WebAssembly\.(?:CompileError|LinkError)|worker (?:init|error)|未能下载/i,()=> '先运行“在线编译环境自检”，排除网络、部署资源和 WebAssembly 初始化问题；不要反复改动原稿。'],
 ['capacity',/TeX capacity exceeded|out of memory|memory access out of bounds|allocation failed/i,()=> '浏览器内存或 TeX 容量不足；按章节分拆或转入独立高级编译器/原生 TeX Live。']
];
export {nativeFontRuntimeFailure} from '../latex-workbench/quick/busytex-contract.mjs';
// Preserve the distinction even when the SDK only exposes its native failure
// in the separate engine trace. AI repair must not rewrite source for it.
export function compileFailureKind(error,log,engineTrace=''){
 // Match the retained quality-audit budget, not the shorter display excerpt.
 const evidence=[logExcerpt(error,12000).text,logExcerpt(log,LOG_LIMIT).text,logExcerpt(engineTrace,56000).text];
 // Separate upstream channels: a truncated suffix and unrelated next channel
 // must never combine into a fabricated diagnostic.
 return evidence.some(nativeFontRuntimeFailure)?'native-font-runtime':evidence.some(runtimeCapacityFailure)?'runtime-capacity':'tex-failure';
}
// An SDK success flag must not discard a hard diagnostic confined to its callback.
export function retainRuntimeTrace(result,engineTrace){
 return result.success&&compileFailureKind('','',engineTrace)==='tex-failure'?result:{...result,engineTrace};
}
export function compileAdvice(error,log,engineTrace=''){
 const input=logExcerpt(error,12000).text+'\n'+logExcerpt(log,400000).text,out=[];
 const resources=missingResources(input),fonts=missingFonts(input);
 const kind=compileFailureKind(error,log,engineTrace);
 if(kind==='runtime-capacity')out.push({code:'capacity',text:'浏览器内存或 TeX 容量不足；请保留原稿，按章节分拆或使用已授权且可用的原生引擎，不自动改稿或重试。'+runtimeCapacityEvidence(logExcerpt(error,12000).text,logExcerpt(log,400000).text,logExcerpt(engineTrace,56000).text)});
 if(kind==='native-font-runtime'){
  out.push({code:'native-font-runtime',text:'引擎报告底层字体初始化失败；不是普通缺字、找不到字体或源文件语法错误。已挂载字体仍可能出现该故障，上游相关路径涉及 ICU 转换器、Fontconfig 或 FreeType；仅凭此日志不能认定具体库或数据损坏。保留原稿和引擎日志，导出完整 TeX 工程 ZIP，或在已授权且实际可用的私有原生服务/独立高级编译器中按原稿选择 XeLaTeX 或 LuaLaTeX。不要擅自改为 pdfLaTeX；主站修复仍需实编验证。'});
 }
 if(resources.length){
  const names=resources.slice(0,12).join('、')+(resources.length>12?' 等 '+resources.length+' 项':'');
  out.push({code:'missing',text:'缺少文件：'+names+'。核对相对路径、大小写、工程附件及宏包；.bib/.bst 请核对文献后端，Elegant 类文件请导入原版及依赖。'});
 }
 if(fonts.length){
  const names=fonts.slice(0,12).join('、')+(fonts.length>12?' 等 '+fonts.length+' 项':'');
  out.push({code:'missing-font',text:'找不到字体：'+names+'。浏览器不自动使用操作系统字体，请核对当前引擎可访问的字体资源。'});
  if(fonts.some(name=>/texgyretermes|texgyreheros|TeXGyreTermesX/i.test(name)))out.push({code:'elegant-font',text:'请核对原版 Elegant 所需的完整 TeX Gyre 字体族，不以替代字体冒充原版。'});
 }
 for(const [code,re,describe] of rules){if(out.some(x=>x.code===code))continue;const m=re.exec(input);if(m)out.push({code,text:describe(m)})}
 return out.slice(0,8);
}
export function needsArphic(sources){
 return sources.some(source=>/\\begin\s*\{CJK\*?\}\s*\{UTF8\}\s*\{(?:gbsn|gkai|bsmi|bkai)\}/ .test(activeTex(source)));
}
export {previewPage as validPage} from '../latex-workbench/quick/busytex-contract.mjs';

// Retry only a known transport/initialization failure, never a known TeX or capacity error.
export function retryableResourceFailure(result){
 if(!result||result.success)return false;
 const error=logExcerpt(result.error,12000).text,log=logExcerpt(result.log,400000).text,input=error+'\n'+log;
 if(compileFailureKind(result.error,result.log,result.engineTrace)!=='tex-failure')return false;
 // A missing middle section cannot establish that retrying is safe.
 if(logExcerpt(result.log,LOG_LIMIT).truncated||String(result.log||'').includes('[RHMath：中间日志已省略]'))return false;
 if(missingResources(input).length||missingFonts(input).length||
 /Undefined control sequence|LaTeX Error:|(?:Package|Class) [^\r\n]+ Error:|Emergency stop|Runaway argument|Missing character:|TeX capacity exceeded|out of memory|memory access out of bounds|allocation failed|fontspec Error|requires (?:either |only )?(?:xe|lua)tex/i.test(input))return false;
 const transport=/failed to fetch|fetch failed|network error|network request failed|failed to (?:load|download|decompress)|WebAssembly\.(?:CompileError|LinkError)|worker (?:init|error)|未能下载|中文字体下载失败|HTTP\s+(?:408|429|50[0234])\b/i;
 // Explicit error timeouts can be retryable only when related to loading resources.
 return transport.test(error)||transport.test(log)||/(?:fetch|download|network|worker init|资源加载|下载)[^\r\n]{0,100}(?:timeout|timed?\s*out|超时)/i.test(error);
}
export async function runCompileAttempts(attempt,{signal,isCurrent,onRetry=()=>{}}){
 let firstFailure=null;
 for(let i=0;i<2;i++){
  signal.throwIfAborted();
  let result;
  try{result=await attempt()}catch(e){signal.throwIfAborted();result={success:false,error:e?.message||String(e),log:''}}
  signal.throwIfAborted();
  if(i===1||!isCurrent()||!retryableResourceFailure(result))return {result,firstFailure};
  firstFailure={error:logExcerpt(result.error,2000).text,log:logExcerpt(result.log,8000).text};
  onRetry(); // An obsolete or cancelled job must not start a second engine.
  signal.throwIfAborted();
  if(!isCurrent())return {result,firstFailure:null};
 }
}
