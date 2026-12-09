// Read-only, bounded bibliography inventory. No TeX execution, macro expansion,
// bibliography backend emulation, network, or rewriting of original files.
const MAX_ENTRIES=10000, MAX_CHARS=8*1024*1024, MAX_RESULTS=200;
const validKey=key=>key.length>0&&key.length<=240&&!/[\s,{}()%"\\#\x00-\x1f\x7f]/.test(key);
const compact=s=>s.replace(/\s+/g,' ').trim().slice(0,240);
const fieldsOf=new Set(['title','author','year','journaltitle','journal','publisher','doi']);
function parseFields(text,start,end){
 const fields=Object.create(null),spans=Object.create(null),seen=new Set();let i=start,limited=false,editable=true;
 const ws=()=>{while(i<end&&/\s/.test(text[i]))i++};
 while(i<end){
  ws();if(text[i]===','){i++;continue}if(i>=end)break;
  const name=text.slice(i,i+160).match(/^([A-Za-z][A-Za-z0-9_-]*)\s*=\s*/);
  if(!name){limited=true;break}i+=name[0].length;
  const key=name[1].toLowerCase(),begin=i,op=text[i];let value=null;
  if(seen.has(key))editable=false;seen.add(key);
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
  const finish=i;
  ws();
  // Macro values and concatenations are deliberately not displayed as resolved.
  if(i<end&&text[i]!==','){limited=true;break}
  if(value===null)editable=false;
  if(value!==null&&fieldsOf.has(key)&&!Object.hasOwn(fields,key)){fields[key]=compact(value);spans[key]={start:begin,end:finish,value,op};}
  else if(value===null&&fieldsOf.has(key))limited=true;
  if(i<end)i++;
 }
 return {fields,limited,editable:editable&&!limited,spans};
}
function scanBibliography(sources){
 const entries=[],issues=[];let scanned=0,files=0,truncated=false,unparsed=0;
 const issue=(path,line,reason)=>{unparsed++;if(issues.length<30)issues.push({path,line,reason})};
 outer:for(const [path,raw] of sources){
  if(!/\.bib$/i.test(path))continue;
  const text=String(raw);
  if(scanned+text.length>MAX_CHARS){truncated=true;break}
  scanned+=text.length;files++;
  let i=0,line=1;
  const advance=()=>{const c=text[i++];if(c==='\r'||c==='\n'&&text[i-2]!=='\r')line++};
  while(i<text.length){
   if(text[i]==='%'){while(i<text.length&&text[i]!=='\n'&&text[i]!=='\r')advance();continue}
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
   const {fields,limited,editable,spans}=parseFields(text,comma+1,end);
   const keyStart=start+text.slice(start,comma).search(/\S/);
   entries.push({path,line:atLine,key,type,fields,metadataLimited:limited,editable,spans,keyStart});
  }
 }
 return {files,entries,truncated,unparsed,issues};
}
// Use full literal values, never a truncated metadata preview or an expanded macro.
function literalDoi(row){
 if(!row.editable||!row.spans.doi)return '';
 const value=row.spans.doi.value.trim().replace(/^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)/i,'');
 if(value.length>512||!/^10\.\d{4,9}\/[!-~]+$/.test(value)||/[{}\\%"<>#?]/.test(value))return '';
 return value.toLowerCase();
}
// Conservative bibliographic candidate matching, not a work identity assertion.
function literalMetadataKey(row){
 if(!row.editable)return '';
 const title=row.spans.title?.value,author=row.spans.author?.value,year=row.spans.year?.value.trim();
 if(!title||!author||!/^\d{4}$/.test(year||'')||[title,author].some(s=>s.length>2048||/[{}\\%\x00-\x1f\x7f]/.test(s)))return '';
 const norm=s=>s.normalize('NFC').replace(/\s+/gu,' ').trim().toLowerCase();
 const t=norm(title),a=norm(author);
 if(!t||!a)return '';
 return JSON.stringify([t,a,year]);
}
export function bibliographyLibrary(sources,{query='',duplicatesOnly=false,doiDuplicatesOnly=false,metadataDuplicatesOnly=false}={}){
 if(typeof query!=='string'||query.length>240||/[\x00-\x1f\x7f]/.test(query))throw Error('文献检索词最多 240 个单行字符。');
 const needle=query.trim().toLowerCase(),{files,entries,truncated,unparsed,issues}=scanBibliography(sources);
 const counts=new Map(),doiCounts=new Map(),metadataGroups=new Map();
 for(const row of entries){
  counts.set(row.key,(counts.get(row.key)||0)+1);
  row.normalizedDoi=literalDoi(row);
  if(row.normalizedDoi)doiCounts.set(row.normalizedDoi,(doiCounts.get(row.normalizedDoi)||0)+1);
  row.metadataKey=literalMetadataKey(row);
  if(row.metadataKey){
   let g=metadataGroups.get(row.metadataKey);
   if(!g){g={count:0,dois:new Set()};metadataGroups.set(row.metadataKey,g)}
   g.count++;if(row.normalizedDoi)g.dois.add(row.normalizedDoi);
  }
 }
 const duplicateKeys=[...counts.values()].filter(n=>n>1).length,duplicateDOIs=[...doiCounts.values()].filter(n=>n>1).length;
 const doiCount=row=>doiCounts.get(row.normalizedDoi)||0;
 const metadataCount=row=>metadataGroups.get(row.metadataKey)?.count||0;
 const duplicateMetadata=[...metadataGroups.values()].filter(g=>g.count>1).length;
 const metadataDoiConflicts=[...metadataGroups.values()].filter(g=>g.count>1&&g.dois.size>1).length;
 const matches=entries.filter(row=>(!duplicatesOnly||counts.get(row.key)>1)&&(!doiDuplicatesOnly||doiCount(row)>1)&&(!metadataDuplicatesOnly||metadataCount(row)>1)&&(!needle||[row.key,row.type,...Object.values(row.fields)].some(v=>v.toLowerCase().includes(needle))));
 return {files,entries:entries.length,duplicateKeys,duplicateDOIs,duplicateMetadata,metadataDoiConflicts,matched:matches.length,results:matches.slice(0,MAX_RESULTS).map(({editable,spans,keyStart,metadataKey,...row})=>({...row,duplicateCount:counts.get(row.key),doiDuplicateCount:doiCount(row),metadataDuplicateCount:metadataGroups.get(metadataKey)?.count||0,metadataDoiConflict:(metadataGroups.get(metadataKey)?.dois.size||0)>1})),truncated,resultsTruncated:matches.length>MAX_RESULTS,unparsed,issues};
}

// Existing simple literal fields only. No key rename, field insertion, macro
// rewriting, or normalization of the rest of the original source.
export function planBibFieldEdit(sources,{path,key,line,field,value}){
 if(!fieldsOf.has(field)||typeof key!=='string'||!validKey(key)||typeof path!=='string'||!Number.isSafeInteger(line))throw Error('无效的文献编辑目标。');
 if(typeof value!=='string'||!value.trim()||value.length>240||/[\\{}%"#$&_^\x00-\x1f\x7f~]/.test(value))throw Error('新字段须为 1—240 个普通单行字符，不含 TeX 特殊字符。');
 const scan=scanBibliography(sources);
 if(scan.truncated||scan.unparsed)throw Error('文献扫描不完整，拒绝修改。');
 const hits=scan.entries.filter(row=>row.key===key);
 if(hits.length!==1)throw Error('文献键不存在或重复，拒绝修改。');
 const row=hits[0];
 if(row.path!==path||row.line!==line)throw Error('文献位置已变化，请重新检索。');
 const span=row.spans[field];
 if(!row.editable||!span||/[\\{}%"#$&_^\x00-\x1f\x7f~]/.test(span.value)||span.value.length>240)throw Error('仅支持已有简单字面字段；复杂表达式或重复字段请编辑源码。');
 const matches=sources.filter(([p])=>p===path);
 if(matches.length!==1)throw Error('文献文件身份不明确。');
 const original=String(matches[0][1]);
 let replacement;
 if(span.op==='{')replacement='{'+value+'}';
 else if(span.op==='"')replacement='"'+value+'"';
 else{if(!/^\d+$/.test(value))throw Error('数值字段只接受数字。');replacement=value;}
 const next=original.slice(0,span.start)+replacement+original.slice(span.end);
 return {path,key,field,before:span.value,after:value,source:next,changed:next!==original};
}

// Append only: preserve all existing code units, including BOM and mixed EOL.
// Required fields follow a small classic BibTeX-oriented template set.
const requiredFields={article:['author','title','journal','year'],book:['author','title','publisher','year'],inproceedings:['author','title','booktitle','year'],phdthesis:['author','title','school','year'],misc:['title']};
const appendFields=['author','title','year','journal','booktitle','publisher','school','volume','number','pages','doi'];
export function planBibAppend(sources,{path,key,type,fields}){
 if(typeof path!=='string'||!path||!/\.bib$/i.test(path))throw Error('请选择 .bib 目标文件。');
 if(typeof key!=='string'||!/^[A-Za-z0-9][A-Za-z0-9:._+-]{0,119}$/.test(key))throw Error('新文献键须为 1—120 个安全 ASCII 字符。');
 if(!Object.hasOwn(requiredFields,type)||!fields||typeof fields!=='object'||Array.isArray(fields))throw Error('无效文献类型或字段。');
 const values=Object.create(null);
 for(const [name,raw] of Object.entries(fields)){
  if(!appendFields.includes(name)||typeof raw!=='string')throw Error('不支持的文献字段。');
  const value=raw.trim();if(!value)continue;
  if(value.length>240||/[\\{}%"#$&_^~\x00-\x1f\x7f]/.test(raw))throw Error('字段须为普通单行文字，最多 240 字符，不含 TeX 特殊字符。');
  if(name==='year'&&!/^\d{4}$/.test(value))throw Error('年份须为四位数字。');
  values[name]=value;
 }
 for(const name of requiredFields[type])if(!values[name])throw Error('缺少必填字段：'+name);
 const seen=new Set();
 for(const [name] of sources){if(seen.has(name))throw Error('文献文件身份不明确。');seen.add(name)}
 const scan=scanBibliography(sources);
 if(scan.truncated||scan.unparsed)throw Error('文献扫描不完整，拒绝新增。');
 if(scan.entries.length>=MAX_ENTRIES)throw Error('文献条目已达到上限。');
 if(scan.entries.some(row=>row.key===key))throw Error('文献键已存在，拒绝新增。');
 const original=sources.find(([name])=>name===path);
 const before=original?String(original[1]):'';
 const eol=before.match(/\r\n|\r|\n/)?.[0]||'\n';
 const prefix=before&&before!=='\uFEFF'?eol+eol:'';
 const entry=['@'+type+'{'+key+',',...appendFields.filter(name=>Object.hasOwn(values,name)).map(name=>'  '+name+' = {'+values[name]+'},'),'}'].join(eol)+eol;
 const source=before+prefix+entry;
 const next=sources.filter(([name])=>name!==path).concat([[path,source]]);
 const verify=scanBibliography(next);
 if(verify.truncated||verify.unparsed||verify.entries.length!==scan.entries.length+1||verify.entries.filter(row=>row.path===path&&row.key===key&&row.type===type).length!==1)throw Error('追加后文献校验失败。');
 return {path,key,type,entry,source,created:!original};
}

// Restricted rename: every literal old-key occurrence within scanned text
// must be accounted for. Even comments or unrelated text cause refusal.
const renameKey=/^[A-Za-z0-9][A-Za-z0-9:._+-]{0,119}$/;
const keyChar=c=>!!c&&/[A-Za-z0-9:._+-]/.test(c);
function occurrences(text,key){
 const hits=[],pattern=new RegExp(key.replace(/[.+]/g,'\\$&'),'gi');
 for(const match of text.matchAll(pattern)){
  const i=match.index;
  if(!keyChar(text[i-1])&&!keyChar(text[i+key.length]))hits.push(i);
  if(hits.length>500)throw Error('字面键出现超过 500 处。');
 }
 return hits;
}
function citationOffsets(text,oldKey){
 const offsets=[];
 // Match whole control sequences, escaped symbols, comments and known
 // opaque environments. Never normalize line endings or reconstruct lists.
 const tokens=/\\verb\*?([^A-Za-z\s])|\\begin[ \t]*\{(verbatim\*?|Verbatim|lstlisting|minted)\}|%[^\r\n]*|\\(cite|citep|citet|parencite|textcite|autocite|footcite|citeauthor|citeyear|citeyearpar|nocite)(?![A-Za-z@])(\*?[ \t]*(?:\[[^\[\]{}\\%\r\n]*\][ \t]*){0,2}\{)([^{}\\%#\r\n]{1,240})\}|\\[A-Za-z@]+|\\[^\r\n]/g;
 for(let m;(m=tokens.exec(text));){
  if(m[1]){
   const nl=text.slice(tokens.lastIndex).search(/[\r\n]/),end=text.indexOf(m[1],tokens.lastIndex);
   tokens.lastIndex=end>=0&&(nl<0||end<tokens.lastIndex+nl)?end+1:nl<0?text.length:tokens.lastIndex+nl;
   continue;
  }
  if(m[2]){
   // Only an explicit closing line ends the opaque environment.
   const endPattern=new RegExp('(?:^|\\r\\n|\\r|\\n)[ \\t]*\\\\end\\{'+m[2].replace('*','\\*')+'\\}[ \\t]*(?=\\r|\\n|$)','g');
   endPattern.lastIndex=tokens.lastIndex;
   const end=endPattern.exec(text);tokens.lastIndex=end?endPattern.lastIndex:text.length;continue;
  }
  if(!m[3])continue;
  const list=m[5],base=m.index+1+m[3].length+m[4].length;
  let at=0;const parts=list.split(',');
  if(parts.some(part=>!renameKey.test(part.trim())))continue;
  for(const part of parts){
   if(part.trim()===oldKey)offsets.push(base+at+part.search(/\S/));
   at+=part.length+1;
  }
 }
 return offsets;
}
export function planBibKeyRename(sources,{oldKey,newKey}){
 if(typeof oldKey!=='string'||typeof newKey!=='string'||!renameKey.test(oldKey)||!renameKey.test(newKey)||oldKey.toLowerCase()===newKey.toLowerCase())throw Error('请输入不同的安全 ASCII 文献键（不支持仅改变大小写）。');
 const seen=new Set();let total=0;
 for(const [path,source] of sources){
  if(typeof path!=='string'||typeof source!=='string'||seen.has(path))throw Error('工程文本身份不明确。');
  seen.add(path);total+=source.length;
  if(source.length>1024*1024||total>16*1024*1024)throw Error('工程文本扫描超过容量上限。');
 }
 const scan=scanBibliography(sources);
 if(scan.truncated||scan.unparsed)throw Error('文献扫描不完整，拒绝重命名。');
 const definitions=scan.entries.filter(row=>row.key.toLowerCase()===oldKey.toLowerCase());
 if(definitions.length!==1||definitions[0].key!==oldKey)throw Error('原文献键不存在、大小写不一致或重复。');
 if(scan.entries.some(row=>row.key.toLowerCase()===newKey.toLowerCase()))throw Error('新文献键已存在。');
 const definition=definitions[0],changes=[];let citations=0;
 for(const [path,source] of sources){
  if(occurrences(source,newKey).length)throw Error('新键已有字面内容，拒绝重命名：'+path);
  const allowed=path===definition.path?[definition.keyStart]:/\.(?:tex|ltx)$/i.test(path)?citationOffsets(source,oldKey):[];
  const all=occurrences(source,oldKey);
  if(all.length!==allowed.length||all.some((at,i)=>at!==allowed[i]))throw Error('存在未支持的旧键位置（含注释、字段或复杂命令）：'+path);
  if(!allowed.length)continue;
  let next=source;
  for(const at of allowed.slice().reverse())next=next.slice(0,at)+newKey+next.slice(at+oldKey.length);
  const count=path===definition.path?0:allowed.length;
  citations+=count;if(citations>499)throw Error('引用超过 499 处，拒绝整次重命名。');
  changes.push({path,source:next,citations:count});
 }
 const next=new Map(changes.map(x=>[x.path,x.source]));
 const verify=scanBibliography(sources.map(([path,source])=>[path,next.get(path)??source]));
 if(verify.truncated||verify.unparsed||verify.entries.length!==scan.entries.length||verify.entries.some(row=>row.key===oldKey)||verify.entries.filter(row=>row.key===newKey).length!==1)throw Error('重命名后文献校验失败。');
 return {oldKey,newKey,definitionPath:definition.path,citations,changes};
}

// Read-only cross-file audit of observed literal keys. Unknown or incomplete
// input suppresses absence-based categories; no result authorizes deletion.
export function auditBibliography(sources,inventory,{skipped=0,filter='all'}={}){
 if(!['all','missing','duplicate','unreferenced','resolved'].includes(filter)||!Number.isSafeInteger(skipped)||skipped<0)throw Error('无效文献审计参数。');
 const scan=scanBibliography(sources),groups=new Map();
 const group=key=>{if(!groups.has(key))groups.set(key,{key,definitions:0,citations:0,definition:null,citation:null});return groups.get(key)};
 for(const row of scan.entries){
  const g=group(row.key);g.definitions++;g.definition??={path:row.path,line:row.line,kind:'bib'};
 }
 for(const row of inventory.records){
  const g=group(row.key);
  if(row.kind==='bibitem'){g.definitions++;g.definition??={path:row.path,line:row.line,kind:'bibitem'}}
  else{g.citations++;g.citation??={path:row.path,line:row.line,kind:'citation'}}
 }
 const incomplete=Boolean(skipped||scan.truncated||scan.unparsed||inventory.truncated||inventory.invalid);
 const counts={missing:0,duplicate:0,unreferenced:0,resolved:0,unknown:0};
 const rows=[];
 for(const g of groups.values()){
  const status=g.definitions>1?'duplicate':g.definitions===0?(incomplete?'unknown':'missing'):g.citations>0?'resolved':incomplete||inventory.wildcard?'unknown':'unreferenced';
  counts[status]++;
  if(filter==='all'||filter===status)rows.push({...g,status,location:g.citation&&status==='missing'?g.citation:g.definition??g.citation});
 }
 const rank={duplicate:0,missing:1,unreferenced:2,unknown:3,resolved:4};
 rows.sort((a,b)=>rank[a.status]-rank[b.status]||(a.key<b.key?-1:a.key>b.key?1:0));
 return {counts,keys:groups.size,bibEntries:scan.entries.length,texFiles:inventory.files,bibFiles:scan.files,incomplete,wildcard:inventory.wildcard,unparsed:scan.unparsed,invalid:inventory.invalid,skipped,matched:rows.length,results:rows.slice(0,200),resultsTruncated:rows.length>200};
}
