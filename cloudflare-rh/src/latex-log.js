// Only explicit project-relative file:line diagnostics are navigable.
// TeX's parenthesis stack and unqualified l.N records cannot reliably identify a file.
export function parseDiagnostics(log,paths){
 const known=new Set(paths),located=[],unlocated=[],seen=new Set();
 const raw=String(log||''),limit=400000,truncated=raw.length>limit;
 const text=truncated?raw.slice(0,200000)+'\n'+raw.slice(-200000):raw;
 function append(list,item){
  const key=JSON.stringify(item);if(seen.has(key)||list.length>=40)return;
  seen.add(key);list.push(item);
 }
 const severity=message=>/warning|overfull|underfull|missing character/i.test(message)?'warning':'error';
 let pending=null;
 for(const row of text.split(/\r?\n/)){
  const explicit=row.match(/^\s*(?:"([^"]+\.(?:tex|ltx|sty|cls|bib|bst|tikz|cfg|def|fd))"|([^:\r\n]+\.(?:tex|ltx|sty|cls|bib|bst|tikz|cfg|def|fd))):(\d+):\s*(.+)$/i);
  if(explicit){
   const path=(explicit[1]||explicit[2]).replace(/^\.\//,'').normalize('NFC'),line=Number(explicit[3]),message=explicit[4].trim().slice(0,260),kind=severity(message);
   if(known.has(path)&&Number.isSafeInteger(line)&&line>=1&&line<=1000000)append(located,{path,line,message,kind});
   else append(unlocated,{message,kind});
   pending=null;continue;
  }
  if(/^\s*!/.test(row)){
   if(pending)append(unlocated,pending);
   pending={message:row.replace(/^\s*!\s*/,'').trim().slice(0,260),kind:'error'};continue;
  }
  if(/^\s*l\.\d+\b/.test(row)){
   if(pending){append(unlocated,pending);pending=null}
   continue;
  }
  if(/^\s*(?:LaTeX(?: Font)? Warning:|Package .* Warning:|Missing character:|Overfull \\[hv]box|Underfull \\[hv]box)/i.test(row))append(unlocated,{message:row.trim().slice(0,260),kind:'warning'});
 }
 if(pending)append(unlocated,pending);
 return {located,unlocated,truncated};
}
