// Keep actual engine errors separate from TeX output; never fabricate file:line records.
// Bound both display and retained/downloadable logs. Cut at line boundaries where possible.
export const LOG_LIMIT=4*1024*1024,DISPLAY_LIMIT=160000;
export function logExcerpt(value,limit=400000){
 const raw=String(value||'');
 if(raw.length<=limit)return {text:raw,truncated:false};
 const half=Math.floor(limit/2),head=raw.slice(0,half),tail=raw.slice(-half);
 const end=Math.max(head.lastIndexOf('\n'),head.lastIndexOf('\r')),start=tail.search(/[\r\n]/);
 // Drop partial boundary lines. A single giant line has no reliable diagnostic boundary.
 return {text:(end<0?'':head.slice(0,end))+'\n[RHMath：中间日志已省略]\n'+(start<0?'':tail.slice(start+1)),truncated:true};
}
export function engineReport(error,log){
 const message=logExcerpt(error,12000),retained=logExcerpt(log,LOG_LIMIT),preview=logExcerpt(retained.text,DISPLAY_LIMIT);
 const prefix=message.text?'[引擎返回错误]\n'+message.text+'\n\n[TeX 日志]\n':'';
 return {log:retained.text,error:message.text,download:prefix+retained.text,preview:prefix+(preview.text||'引擎未返回日志。'),truncated:retained.truncated||message.truncated,previewTruncated:preview.truncated};
}
// Only explicit project-relative file:line diagnostics are navigable.
// TeX's parenthesis stack and unqualified l.N records cannot reliably identify a file.
export function parseDiagnostics(log,paths){
 const known=new Set(paths),located=[],unlocated=[],seen=new Set();
 const {text,truncated}=logExcerpt(log);
 function append(list,item){
  const key=JSON.stringify(item);if(seen.has(key)||list.length>=40)return;
  seen.add(key);list.push(item);
 }
 const severity=message=>/^(?:LaTeX(?: Font)? Warning:|Package .* Warning:|Class .* Warning:|Overfull|Underfull|Missing character:)/i.test(message)?'warning':'error';
 let pending=null;
 for(const row of text.split(/\r\n|\r|\n/)){
  const explicit=row.match(/^\s*(?:"([^"]+\.(?:tex|ltx|sty|cls|bib|bst|tikz|cfg|def|fd))"|([^:\r\n]+\.(?:tex|ltx|sty|cls|bib|bst|tikz|cfg|def|fd))):(\d+):\s*(.+)$/i);
  if(explicit){
   const path=(explicit[1]||explicit[2]).replace(/^\.\//,'').normalize('NFC'),line=Number(explicit[3]),message=explicit[4].trim().slice(0,260),kind=severity(message);
   if(known.has(path)&&Number.isSafeInteger(line)&&line>=1&&line<=1000000)append(located,{path,line,message,kind});
   else append(unlocated,{message,kind});
   pending=null;continue;
  }
  if(row==='[RHMath：中间日志已省略]'){if(pending)append(unlocated,pending);pending=null;continue}
  if(/^\s*!/.test(row)){
   if(pending)append(unlocated,pending);
   pending={message:row.replace(/^\s*!\s*/,'').trim().slice(0,260),kind:'error'};continue;
  }
  if(/^\s*l\.\d+\b/.test(row)){
   if(pending){append(unlocated,pending);pending=null}
   continue;
  }
  if(/^\s*(?:LaTeX(?: Font)? Warning:|Package .* Warning:|Class .* Warning:|Missing character:|Overfull \\[hv]box|Underfull \\[hv]box)/i.test(row))append(unlocated,{message:row.trim().slice(0,260),kind:'warning'});
 }
 if(pending)append(unlocated,pending);
 return {located,unlocated,truncated};
}
