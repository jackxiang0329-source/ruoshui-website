// 统一主站与独立工作台的编译请求；不接收外部地址、任意引擎或 shell 参数。
import {compileSnapshot,scanProjectProfile,validate,pdfOK} from './policy.mjs';
import {boundedLog,resultQualityWarnings,failureSummary,passReport,compileOptions} from './busytex-contract.mjs';
import {decodeSync} from './synctex.mjs';
export const UNIFIED_PROTOCOL='rhmath-busytex-session-v1';
export {RELEASE as UNIFIED_RUNTIME} from './unified-runtime-pins.mjs';
import {RELEASE as UNIFIED_RUNTIME,CAPACITY_PREVIEW_RELEASE,CAPACITY_PRODUCTION_RELEASE} from './unified-runtime-pins.mjs';
export const UNIFIED_BRIDGE='/texlyre/rhmath-bridge/bridge.html';
export function unifiedSnapshot(payload){
 if(!payload||typeof payload.source!=='string'||!['pdflatex','xelatex','lualatex'].includes(payload.engine)||typeof payload.mainFile!=='string'||typeof payload.arphic!=='boolean'||!payload.additionalFiles||typeof payload.additionalFiles!=='object'||Array.isArray(payload.additionalFiles))throw Error('统一引擎请求无效');
 if(payload.arphic)throw Error('当前统一资源包未验收 pdfLaTeX Arphic 中文字体；请明确选择 XeLaTeX 或使用独立高级工作台，不自动改变引擎。');
 const rows=Object.entries(payload.additionalFiles).map(([path,content])=>({path,content}));
 rows.push({path:payload.mainFile,content:new TextEncoder().encode(payload.source)});
 validate(rows,payload.mainFile);
 const files=new Map(rows.map(({path,content})=>[path,content]));
 const scan=scanProjectProfile(files,payload.mainFile);
 const p=scan.suggestion;
 if(p.conflict)throw Error('工程文献后端存在冲突，请在高级工作台明确配置。');
 // 保留明确选择的引擎及原稿，不以扫描结果覆盖引擎。
 const engine={pdflatex:'pdf',xelatex:'xe',lualatex:'lua'}[payload.engine];
 return compileSnapshot(files,payload.mainFile,{engine,collection:'extra',biber:p.biber,bibtex:p.bibtex,index:p.index,remotePackages:false,scope:'project'},0);
}
export function unifiedOptions(snapshot,origin){return compileOptions(snapshot,origin)}
export async function unifiedResult(result,runtime=UNIFIED_RUNTIME){
 if(![UNIFIED_RUNTIME,CAPACITY_PREVIEW_RELEASE,CAPACITY_PRODUCTION_RELEASE].includes(runtime))throw Error('无效统一内核版本');
 const trace=boundedLog([passReport(result?.logs).text,failureSummary(result)].filter(Boolean).join('\n'),56000).text;
 const log=boundedLog(result?.log).text;
 if(!pdfOK(result))return {runtime,success:false,error:boundedLog(result?.error||'BusyTeX 未返回完整成功 PDF',12000).text,log,engineTrace:trace};
 const warnings=resultQualityWarnings(result);
 // 不把有警告的 PDF 包装成无警告成功；保留完整日志，供主站严格判断。
 const error=warnings.length?'统一引擎日志待核验：'+warnings.map(w=>w.message).join('；').slice(0,8000):'';
 let syncTexData=null;
 try{const raw=result.synctex instanceof ArrayBuffer?new Uint8Array(result.synctex):result.synctex;if(raw instanceof Uint8Array&&raw.length)syncTexData=await decodeSync(raw)}catch{}
 return {runtime,success:true,pdf:new Uint8Array(result.pdf),log,error,engineTrace:trace,syncTexData};
}
