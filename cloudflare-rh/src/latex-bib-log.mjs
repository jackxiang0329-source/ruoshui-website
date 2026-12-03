// Evidence from the supplied log only, not an assertion that a backend ran.
// Do not infer a source path from a TeX line number or Biber section number.
export function bibliographyLogReport(log){
 const raw=String(log||''),limit=4*1024*1024;
 const incomplete=raw.length>limit||raw.includes('[RHMath：中间日志已省略]');
 const text=raw.length>limit?raw.slice(0,limit/2).replace(/[^\r\n]*$/,'')+'\n'+raw.slice(-limit/2).replace(/^[^\r\n]*/,''):raw;
 const counts={missing:0,duplicate:0,backendError:0,backendWarning:0,rerun:0},rows=[],keys=new Set(),seen=new Set(),tools=new Set();
 let omitted=0,keyOverflow=false,longLine=false;
 function add(kind,tool,message,key=null){
  if(key&&!/^[^\s{}(),%#"\\\x00-\x1f\x7f]{1,240}$/.test(key))key=null;
  const signature=kind+'\0'+tool+'\0'+message;
  if(seen.has(signature))return;
  if(seen.size>=2000){omitted++;return}
  seen.add(signature);counts[kind]++;
  if(key){if(keys.size<200||keys.has(key))keys.add(key);else keyOverflow=true}
  if(rows.length<100)rows.push({kind,tool,key,message:message.slice(0,350)});
 }
 for(const line of text.split(/\r\n|\r|\n/)){
  const row=line.trim();
  if(row.length>12000){longLine=true;continue}
  if(!row)continue;
  if(/^(?:This is Biber\b|(?:\[\d+\]\s+\S+:\d+>\s*)?INFO - This is Biber\b)/i.test(row))tools.add('Biber');
  if(/^This is BibTeX\b/i.test(row))tools.add('BibTeX');
  let m=row.match(/^LaTeX Warning: Citation ['\x60]([^'\x60]+)['\x60].*\bundefined\b/i);
  if(m){add('missing','LaTeX',row,m[1]);continue}
  m=row.match(/^(?:\[\d+\]\s+\S+:\d+>\s*)?WARN - I didn't find a database entry for ['"]([^'"]+)['"]/i);
  if(m){tools.add('Biber');add('missing','Biber',row,m[1]);continue}
  m=row.match(/^Warning--I didn't find a database entry for ["']([^"']+)["']/i);
  if(m){tools.add('BibTeX');add('missing','BibTeX',row,m[1]);continue}
  m=row.match(/^(?:\[\d+\]\s+\S+:\d+>\s*)?WARN - Duplicate entry key: ['"]([^'"]+)['"]/i);
  if(m){tools.add('Biber');add('duplicate','Biber',row,m[1]);continue}
  if(/^Repeated entry---line\b/i.test(row)){tools.add('BibTeX');add('duplicate','BibTeX',row);continue}
  if(/^(?:\[\d+\]\s+\S+:\d+>\s*)?ERROR - /i.test(row)){tools.add('Biber');add('backendError','Biber',row);continue}
  if(/^(?:I couldn't open (?:database|style|auxiliary) file|I found no (?:\\citation|\\bibdata|\\bibstyle) command|I was expecting a .+---line|Illegal end of database file|There (?:was|were) \d+ error message)/i.test(row)){tools.add('BibTeX');add('backendError','BibTeX',row);continue}
  if(/^(?:Biber|BibTeX) (?:failed|did not produce)/i.test(row)){add('backendError','文献工具',row);continue}
  if(/^(?:\[\d+\]\s+\S+:\d+>\s*)?WARN - /i.test(row)){tools.add('Biber');add('backendWarning','Biber',row);continue}
  if(/^Warning--/i.test(row)){tools.add('BibTeX');add('backendWarning','BibTeX',row);continue}
  if(/^Package biblatex Warning: The following entry could not be found/i.test(row)){add('missing','biblatex',row);continue}
  if(/^(?:Package biblatex Warning:\s*)?Please (?:\(re\)run|rerun|run) (?:Biber|BibTeX)\b|^No file [^\r\n]+\.bbl\./i.test(row)){add('rerun','LaTeX',row);continue}
 }
 const evidenceLimited=incomplete||longLine||omitted>0||keyOverflow||seen.size>rows.length;
 return {counts,rows,keys:[...keys],tools:[...tools],evidenceLimited,requiresReview:Object.values(counts).some(Boolean)||incomplete||longLine||omitted>0};
}
