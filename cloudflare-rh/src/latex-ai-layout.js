// Conservative publication checks: no macro expansion or proof of visual quality.
export function publicationLayoutGuide(style){
 return style==='slides'?'按主题拆分幻灯片，长推导分步分帧；不以极小字号替代拆页。':'长公式使用 align/aligned/split 合理断行并对齐；表格按实际列宽换行，图像按可用宽度缩放。正文及页边距应清晰易读，不通过删除内容、全局极小字号或压制溢出警告掩盖问题。不得捏造分值、数据、文献。';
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
export function paragraphLayoutTrial(identity,log){
 if(!identity||!(identity.files instanceof Map)||identity.files.size||typeof identity.doc!=='string'||!['xelatex','pdflatex'].includes(identity.engine))return null;
 const report=layoutLogReport(log);
 if(report.limited||!report.groups.h.count)return null;
 const source=identity.doc;
 if(source.length>500000||/\\(?:emergencystretch|sloppy|fussy|input|include|subfile|directlua|catcode|endlinechar)\b/.test(source))return null;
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
