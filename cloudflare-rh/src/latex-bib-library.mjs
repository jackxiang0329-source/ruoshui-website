// Read-only, bounded bibliography inventory. No TeX execution, macro expansion,
// bibliography backend emulation, network, or rewriting of original files.
const MAX_ENTRIES=10000, MAX_CHARS=8*1024*1024, MAX_RESULTS=200;
const validKey=key=>key.length>0&&key.length<=240&&!/[\s,{}()%"\\#\x00-\x1f\x7f]/.test(key);
const compact=s=>s.replace(/\s+/g,' ').trim().slice(0,240);
const fieldsOf=new Set(['title','author','year','journaltitle','journal','publisher','doi']);
function parseFields(text,start,end){
 const fields=Object.create(null);let i=start,limited=false;
 const ws=()=>{while(i<end&&/\s/.test(text[i]))i++};
 while(i<end){
  ws();if(text[i]===','){i++;continue}if(i>=end)break;
  const name=text.slice(i,i+160).match(/^([A-Za-z][A-Za-z0-9_-]*)\s*=\s*/);
  if(!name){limited=true;break}i+=name[0].length;
  const key=name[1].toLowerCase(),begin=i,op=text[i];let value=null;
  if(op==='{'||op==='"'){
   i++;const from=i;let depth=0,closed=false;
   while(i<end){
    const c=text[i];
    if(c==='\\'){i+=Math.min(2,end-i);continue}
    if(c==='{')depth++;
    else if(c==='}'&&depth>0)depth--;
    else if(depth===0&&c===(op==='{'?'}':'"')){value=text.slice(from,i);i++;closed=true;break}
    i++;
   }
   if(!closed){limited=true;break}
  }else{
   while(i<end&&text[i]!==','&&text[i]!=='#'&&!/\s/.test(text[i]))i++;
   const token=text.slice(begin,i);if(/^\d+$/.test(token))value=token;
  }
  ws();
  // Macro values and concatenations are deliberately not displayed as resolved.
  if(i<end&&text[i]!==','){limited=true;break}
  if(value!==null&&fieldsOf.has(key)&&!Object.hasOwn(fields,key))fields[key]=compact(value);
  else if(value===null&&fieldsOf.has(key))limited=true;
  if(i<end)i++;
 }
 return {fields,limited};
}
export function bibliographyLibrary(sources,{query='',duplicatesOnly=false}={}){
 if(typeof query!=='string'||query.length>240||/[\x00-\x1f\x7f]/.test(query))throw Error('文献检索词最多 240 个单行字符。');
 const needle=query.trim().toLowerCase(),entries=[],issues=[];let scanned=0,files=0,truncated=false,unparsed=0;
 const issue=(path,line,reason)=>{unparsed++;if(issues.length<30)issues.push({path,line,reason})};
 outer:for(const [path,raw] of sources){
  if(!/\.bib$/i.test(path))continue;
  const text=String(raw).replace(/\r\n|\r/g,'\n');
  if(scanned+text.length>MAX_CHARS){truncated=true;break}
  scanned+=text.length;files++;
  let i=0,line=1;
  const advance=()=>{if(text[i++]==='\n')line++};
  while(i<text.length){
   if(text[i]==='%'){while(i<text.length&&text[i]!=='\n')advance();continue}
   if(text[i]!=='@'){advance();continue}
   const at=i,atLine=line,head=text.slice(i,i+512).match(/^@([A-Za-z][A-Za-z0-9_-]*)\s*([{(])/);
   if(!head){issue(path,line,'无法识别条目头');break}
   for(let n=0;n<head[0].length;n++)advance();
   const type=head[1].toLowerCase(),op=head[2],start=i;
   let depth=0,quoted=false,closed=false,comma=-1;
   while(i<text.length){
    const c=text[i];
    if(c==='\\'){advance();if(i<text.length)advance();continue}
    if(c==='"'&&depth===0){quoted=!quoted;advance();continue}
    if(c==='{')depth++;
    else if(c==='}'&&depth>0)depth--;
    else if(depth===0&&!quoted&&c===(op==='{'?'}':')')){closed=true;break}
    else if(depth===0&&!quoted&&c===','&&comma<0)comma=i;
    advance();
   }
   if(!closed){issue(path,atLine,'条目未闭合，停止扫描此文件');break}
   const end=i;advance();
   if(['string','preamble','comment'].includes(type))continue;
   const key=comma<0?'':text.slice(start,comma).trim();
   if(!validKey(key)){issue(path,atLine,'无法识别字面文献键');continue}
   if(entries.length>=MAX_ENTRIES){truncated=true;break outer}
   const {fields,limited}=parseFields(text,comma+1,end);
   entries.push({path,line:atLine,key,type,fields,metadataLimited:limited});
  }
 }
 const counts=new Map();for(const row of entries)counts.set(row.key,(counts.get(row.key)||0)+1);
 const duplicateKeys=[...counts.values()].filter(n=>n>1).length;
 const matches=entries.filter(row=>(!duplicatesOnly||counts.get(row.key)>1)&&(!needle||[row.key,row.type,...Object.values(row.fields)].some(v=>v.toLowerCase().includes(needle))));
 return {files,entries:entries.length,duplicateKeys,matched:matches.length,results:matches.slice(0,MAX_RESULTS).map(row=>({...row,duplicateCount:counts.get(row.key)})),truncated,resultsTruncated:matches.length>MAX_RESULTS,unparsed,issues};
}
