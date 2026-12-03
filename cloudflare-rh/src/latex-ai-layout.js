// Conservative publication checks: no macro expansion or proof of visual quality.
export function publicationLayoutGuide(style){
 const common='保留用户指定的文档类型、原有数学条件及结论；修订工程时只调整任务要求的部分。长公式使用 align/aligned/split 或 multline 按等号、加减号及逻辑层级合理断行，保留编号、标签及对应引用；不得把公式作为截图或用全局极小字号、无条件缩放、隐藏溢出警告掩盖问题。表格优先使用 booktabs、tabularx 的可换行列或 longtable 跨页重复表头（仅非浮动场景），确保单位、数值与表头对应；图片按可用宽度等比缩放。不得删减数学内容或捏造分值、数据、文献。';
 const specific={
 slides:'按主题拆分幻灯片，长推导分步分帧；不以极小字号替代拆页。幻灯片内不使用 longtable，按逻辑拆为多帧表格。',
 exam:'正式试卷按题型及题号分组，题干和短选项尽量同页；保留实际分值与作答空间，题目与答案解析分区，避免大段不可分页容器。不得自行添加未获授权的题目、分值或考试时间。',
 book:'教材及长篇书稿使用分章工程、统一计数器、可引用的定理及例题环境、目录与文献。每章起止清晰，长表跨页，避免孤立标题或为控制分页而删除正文。',
 notes:'讲义以可读性为先，保留连续推导、定理和证明、例题及解析的对应关系。'
 };
 return common+(Object.hasOwn(specific,style)?' '+specific[style]:'');
}
export function literalLayoutFindings(source,style='auto'){
 const out=[],add=(code,message)=>out.push({code,message});
 const cls=/\\documentclass\s*(?:\[([^\]]*)\]\s*)?\{([^{}]+)\}/.exec(source);
 const slide=style==='slides'||cls?.[2]==='beamer';
 if(style==='slides'&&cls&&cls[2]!=='beamer')add('slide-class','已选择演示文稿，但字面文档类不是 beamer；请核对兼容类。');
 if(!slide&&cls&&/(?:^|,)\s*(?:[1-9](?:\.\d+)?)pt\s*(?:,|$)/.test(cls[1]||''))add('small-body-font','显式基础字号小于10pt，请核对印刷可读性。');
 if(!slide){
  for(const m of source.matchAll(/\\(?:usepackage\s*\[([^\]]*)\]\s*\{geometry\}|geometry\s*\{([^{}]*)\})/g)){
   const narrow=(m[1]||m[2]||'').split(',').some(opt=>{
    const v=/^\s*(margin|left|right|top|bottom|inner|outer)\s*=\s*(\d+(?:\.\d*)?|\.\d+)\s*(mm|cm|in|pt)\s*$/.exec(opt);
    return v&&Number(v[2])*({mm:1,cm:10,in:25.4,pt:25.4/72.27}[v[3]])<12;
   });
   if(narrow){add('narrow-margin','显式纸面边距小于12mm，需核对目标版式。');break}
  }
 }
 // Literal environment nesting only: advisory findings, not macro expansion.
 const stack=[];let badLongtable=false;
 for(const m of source.matchAll(/\\(begin|end)\s*\{([A-Za-z*]+)\}/g)){
  const [,kind,env]=m;
  if(kind==='begin'){
   if(env==='longtable'&&(slide||stack.some(x=>['table','table*','figure','figure*','minipage','frame','multicols','multicols*'].includes(x))))badLongtable=true;
   stack.push(env);
  }else if(stack.at(-1)===env)stack.pop();
 }
 if(badLongtable)add('longtable-container','longtable 位于不可正常跨页的环境中；请改用可分页正文表格或按逻辑拆表。');
 for(const m of source.matchAll(/\\scalebox\s*\{(\d+(?:\.\d+)?|\.\d+)\}\s*\{\s*(?:\$|\\\[|\\begin\s*\{(?:align\*?|aligned|equation\*?|tabular\*?|tabularx)\})/g)){
  if(Number(m[1])<=0.6){add('content-extreme-scale','公式或表格被显式缩放至原大小的60%或以下，需核对可读性；优先断行或换列。');break}
 }
 return out;
}
export function layoutLogReport(log){
 const raw=String(log||''),limit=4000000,limited=raw.length>limit||raw.includes('[RHMath：中间日志已省略]');
 const text=raw.length>limit?raw.slice(0,limit/2)+'\n'+raw.slice(-limit/2):raw;
 const groups={h:{count:0,maxPt:0,severe:0,rows:[]},v:{count:0,maxPt:0,severe:0,rows:[]}};
 for(const line of text.split(/\r\n|\r|\n/)){
  const m=/Overfull \\([hv])box\s*\((\d+(?:\.\d+)?|\.\d+)pt too (?:wide|high)\)(.*)/i.exec(line);
  if(!m)continue;
  const n=Number(m[2]);if(!Number.isFinite(n))continue;
  const g=groups[m[1].toLowerCase()];g.count++;g.maxPt=Math.max(g.maxPt,n);if(n>=10)g.severe++;
  const loc=/at lines?\s+(\d+)(?:--(\d+))?/.exec(m[3]);
  if(g.rows.length<12)g.rows.push({pt:n,sourceLines:loc?[Number(loc[1]),Number(loc[2]||loc[1])]:null});
 }
 const findings=[];
 for(const [id,g] of Object.entries(groups))if(g.count)findings.push((id==='h'?'横向':'纵向')+'溢出日志 '+g.count+' 次，最大 '+g.maxPt+' pt；其中 ≥10 pt '+g.severe+' 次（可能含多轮重复记录）');
 if(limited)findings.push('溢出分析仅基于保留日志，证据不完整');
 return {groups,findings,limited,scope:'日志记录数不等于独立问题数；行号不等于PDF页码。10pt为人工复核阈值，不是TeX标准。'};
}

// A bounded, deterministic paragraph-linebreaking trial, not a general layout repair.
// Never alter the mathematical body or silently replace the original PDF.
export function paragraphLayoutTrial(identity,log){return paragraphTrial(identity,log,false)}
function paragraphTrial(identity,log,project){
 if(!identity||!(identity.files instanceof Map)||(!project&&identity.files.size)||typeof identity.doc!=='string'||!['xelatex','pdflatex'].includes(identity.engine))return null;
 const report=layoutLogReport(log);
 if(report.limited||!report.groups.h.count)return null;
 const source=identity.doc;
 if(source.length>500000||/\\(?:emergencystretch|sloppy|fussy|directlua|catcode|endlinechar)\b/.test(source)||(!project&&/\\(?:input|include|subfile)\b/.test(source)))return null;
 if(!/^[ \t]*\\documentclass(?:\[[^\]\r\n]*\])?\{(?:article|report|book|ctexart|ctexrep|ctexbook)\}[ \t]*\r?$/m.test(source))return null;
 const starts=[...source.matchAll(/^[ \t]*\\begin\{document\}[ \t]*\r?$/gm)];
 if(starts.length!==1||!source.includes('\\end{document}'))return null;
 const pos=starts[0].index,eol=source.includes('\r\n')?'\r\n':'\n';
 return {source:source.slice(0,pos)+'\\setlength{\\emergencystretch}{2em}'+eol+source.slice(pos),rule:'paragraph-emergency-stretch'};
}
export function compareLayoutTrial(beforeLog,afterLog,beforeAudit,afterAudit,beforeWarnings=[],afterWarnings=[]){
 const a=layoutLogReport(beforeLog),b=layoutLogReport(afterLog);
 if(a.limited||b.limited||!a.groups.h.count||!beforeAudit||!afterAudit)return false;
 const valid=r=>Number.isSafeInteger(r.totalPages)&&r.totalPages>0&&r.checkedPages===r.totalPages;
 if(!valid(beforeAudit)||!valid(afterAudit)||beforeAudit.totalPages!==afterAudit.totalPages)return false;
 const before=beforeAudit.textFingerprint,after=afterAudit.textFingerprint;
 const fingerprintValid=(v,audit)=>v?.algorithm==='sha256-pdf-text-nonwhitespace-v1'&&typeof v.sha256==='string'&&/^[a-f0-9]{64}$/.test(v.sha256)&&Number.isSafeInteger(v.characters)&&v.characters>0&&v.pages===audit.totalPages;
 if(!fingerprintValid(before,beforeAudit)||!fingerprintValid(after,afterAudit)||before.sha256!==after.sha256||before.characters!==after.characters)return false;
 const structural=/^(?:无可提取文本|文本层出现替换字符|页幅与首页不一致)/;
 if(!Array.isArray(beforeAudit.findings)||!Array.isArray(afterAudit.findings)||afterAudit.findings.filter(s=>structural.test(s)).some(s=>!beforeAudit.findings.includes(s)))return false;
 if(!Array.isArray(beforeWarnings)||!Array.isArray(afterWarnings)||afterWarnings.some(w=>!beforeWarnings.includes(w)))return false;
 for(const k of ['h','v'])for(const field of ['count','maxPt','severe'])if(b.groups[k][field]>a.groups[k][field])return false;
 return b.groups.h.count<a.groups.h.count||b.groups.h.maxPt<a.groups.h.maxPt;
}

// Read the original immutable compile snapshot, never the current editor buffer.
// Only small conventional chapter/bibliography/image projects are eligible.
export async function prepareProjectLayoutTrial(identity,log,{signal,assertCurrent=()=>{},validatePaths=()=>{}}={}){
 const guard=()=>{signal?.throwIfAborted();assertCurrent()};
 guard();
 const trial=paragraphTrial(identity,log,true);
 if(!trial||identity.files.size>40||typeof identity.name!=='string'||!/^[\p{L}\p{N}_-]+\.tex$/u.test(identity.name))return null;
 const allowed=/^[\p{L}\p{M}\p{N}_./-]+\.(?:tex|ltx|bib|png|jpe?g|pdf)$/iu;
 const unsafe=/\\(?:emergencystretch|sloppy|fussy|directlua|catcode|endlinechar|write18|ShellEscape|openout|read|inputminted|includesvg)\b/;
 if(unsafe.test(identity.doc))return null;
 let size=0;const dependencies=[];
 const paths=[identity.name,...identity.files.keys()];
 if(paths.some(p=>typeof p!=='string'||!allowed.test(p)||p.split('/').some(s=>!s||s==='.'||s==='..')))return null;
 const seen=new Set();
 for(const path of paths){const key=path.normalize('NFC').toLowerCase();if([...seen].some(p=>p===key||p.startsWith(key+'/')||key.startsWith(p+'/')))return null;seen.add(key)}
 validatePaths(paths);
 for(const [path,file] of identity.files){
  guard();if(!Number.isSafeInteger(file?.size)||file.size<0||file.size>8*1024*1024||size+file.size>12*1024*1024||typeof file.arrayBuffer!=='function')return null;
  size+=file.size;const bytes=new Uint8Array(await file.arrayBuffer());guard();
  if(bytes.length!==file.size)return null;
  if(/\.(?:tex|ltx|bib)$/i.test(path)){
   if(bytes.length>500000)return null;
   let text;try{text=new TextDecoder('utf-8',{fatal:true}).decode(bytes)}catch{return null}
   if(unsafe.test(text))return null;
  }
  dependencies.push([path,bytes]);
 }
 guard();return {...trial,dependencies,main:identity.name};
}
