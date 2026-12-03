import {isOpaqueEnvironment,opaqueEndLine} from '../latex-workbench/quick/project-search.mjs';
// Bounded, local project search and a conservative index of literal TeX/BibTeX keys.
// This is not a TeX interpreter: files may be unused, generated labels and custom macros are not resolved.
const LIMIT=200,KEY_LIMIT=4000;
function rowPreview(row,at){const start=Math.max(0,at-45);return (start?'…':'')+row.slice(start,start+160)+(row.length>start+160?'…':'')}
export function searchProject(sources,query){
 query=String(query);
 if(!query||query.length>240||/[\r\n]/.test(query))throw Error('请输入 1—240 个单行字符。');
 const results=[];let truncated=false;
 outer:for(const [path,text] of sources){
  const rows=String(text).split(/\r\n|\r|\n/);
  for(let i=0;i<rows.length;i++){
   const at=rows[i].indexOf(query);
   if(at<0)continue;
   if(results.length>=LIMIT){truncated=true;break outer}
   results.push({path,line:i+1,preview:rowPreview(rows[i],at)});
  }
 }
 return {results,truncated};
}
// Ignore comments, escaped control symbols, \verb and known verbatim environments.
// Retain line numbers; avoid interpreting braces containing macro expansions as literal keys.
function* texCommands(source){
 const text=String(source).replace(/\r\n|\r/g,'\n');let i=0,line=1,opaque='';
 while(i<text.length){
  if(text[i]==='\n'){line++;i++;continue}
  if(opaque){const end='\\end{'+opaque+'}';if(text.startsWith(end,i)){const start=text.lastIndexOf('\n',i-1)+1,stop=text.indexOf('\n',i);if(opaqueEndLine(text.slice(start,stop<0?text.length:stop),opaque)){opaque='';i+=end.length;continue}}i++;continue}
  if(text[i]==='%'){while(i<text.length&&text[i]!=='\n')i++;continue}
  if(text[i]!=='\\'){i++;continue}
  const rest=text.slice(i,i+400);
  const begin=rest.match(/^\\begin\s*\{([A-Za-z][A-Za-z0-9*@-]*)\}/);
  if(begin&&isOpaqueEnvironment(begin[1])){opaque=begin[1];line+=(begin[0].match(/\n/g)||[]).length;i+=begin[0].length;continue}
  const verb=rest.match(/^\\verb\*?([^a-zA-Z\s])/);
  if(verb){const end=text.indexOf(verb[1],i+verb[0].length),nl=text.indexOf('\n',i);i=end>=0&&(nl<0||end<nl)?end+1:nl>=0?nl:text.length;continue}
  const m=rest.match(/^\\(label|eqref|ref|pageref|autoref|cref|Cref|vref|Vref|nameref|cite|citep|citet|parencite|textcite|autocite|footcite|citeauthor|citeyear|citeyearpar|nocite|bibitem)(?![A-Za-z@])\*?[ \t]*(?:\[[^\]\r\n]*\][ \t]*){0,2}\{([^{}\r\n\\%#]{1,240})\}/);
  if(m){yield {command:m[1],value:m[2],line};i+=m[0].length;continue}
  if(/[a-zA-Z@]/.test(text[i+1]||'')){i+=2;while(/[a-zA-Z@]/.test(text[i]||''))i++}else i+=Math.min(2,text.length-i);
 }
}
// Independent bibliography inventory: label-heavy projects do not consume
// the citation budget. A wildcard is a separate observation, not a key.
export function citationInventory(sources){
 const records=[];let wildcard=false,truncated=false,invalid=0,scanned=0,files=0;
 outer:for(const [path,raw] of sources){
  if(!/\.(?:tex|ltx|sty|cls|tikz|cfg|def|fd)$/i.test(path))continue;
  const text=String(raw);
  if(scanned+text.length>8*1024*1024){truncated=true;break}
  scanned+=text.length;files++;
  for(const item of texCommands(text)){
   const definition=item.command==='bibitem';
   if(!definition&&!/^(?:cite|citep|citet|parencite|textcite|autocite|footcite|citeauthor|citeyear|citeyearpar|nocite)$/.test(item.command))continue;
   for(const rawKey of definition?[item.value]:item.value.split(',')){
    const key=rawKey.trim();
    if(!definition&&item.command==='nocite'&&key==='*'){wildcard=true;continue}
    if(!key||key.length>240||/[\s,{}()%"\\#\x00-\x1f\x7f]/.test(key)||key==='*'){invalid++;continue}
    if(records.length>=10000){truncated=true;break outer}
    records.push({path,line:item.line,key,kind:definition?'bibitem':'citation',command:item.command});
   }
  }
 }
 return {records,wildcard,truncated,invalid,files};
}
export function indexProject(sources){
 const entries=[],labels=new Map(),bib=new Map();let truncated=false;
 function add(kind,key,path,line){
  key=key.trim();if(!key||key.length>240||/[\s{}\\%#]/.test(key))return;
  if(entries.length>=KEY_LIMIT){truncated=true;return}
  const entry={kind,key,path,line};entries.push(entry);
  const definitions=kind==='label'?labels:kind==='bib'?bib:null;
  if(definitions){const existing=definitions.get(key)||[];existing.push(entry);definitions.set(key,existing)}
 }
 outer:for(const [path,raw] of sources){
  if(/\.bib$/i.test(path)){
   for(const [i,row] of String(raw).split(/\r\n|\r|\n/).entries()){
    const m=row.match(/^\s*@([a-zA-Z]+)\s*[{(]\s*([^,\s{}()]+)\s*,/);
    if(m&&!/^(comment|string|preamble)$/i.test(m[1]))add('bib',m[2],path,i+1);
    if(truncated)break outer;
   }
  }else if(/\.(tex|ltx|sty|cls)$/i.test(path)){
   for(const x of texCommands(raw)){
    const kind=x.command==='label'?'label':x.command==='bibitem'?'bib':/^(?:cite|citep|citet|parencite|textcite|autocite|footcite|citeauthor|citeyear|citeyearpar|nocite)$/.test(x.command)?'citation':'reference';
    for(const key of (['citation','reference'].includes(kind)?x.value.split(','):[x.value]))if(!(kind==='citation'&&key.trim()==='*'))add(kind,key,path,x.line);
    if(truncated)break outer;
   }
  }
 }
 const warnings=[];
 if(!truncated)for(const x of entries){
  const definitions=['label','reference'].includes(x.kind)?labels:bib;
  if((x.kind==='reference'||x.kind==='citation')&&!definitions.has(x.key))warnings.push({...x,issue:'未发现字面定义'});
  if((x.kind==='label'||x.kind==='bib')&&definitions.get(x.key).length>1)warnings.push({...x,issue:'可能重复定义'});
 }
 return {entries,warnings: warnings.slice(0,LIMIT),truncated,warningsTruncated:warnings.length>LIMIT};
}

// Exact, case-sensitive key navigation. Definitions precede references, and
// label and bibliography namespaces remain separate even when keys coincide.
export function lookupProjectKey(sources,query){
 const key=String(query).trim();
 if(!key||key.length>240||/[\s{}\\%#,\x00-\x1f\x7f]/.test(key))throw Error('请输入单个完整标签或文献键（不含逗号、空白或 TeX 命令）。');
 const {entries,truncated}=indexProject(sources);
 const groups={label:[],bib:[],reference:[],citation:[]};
 for(const entry of entries)if(entry.key===key)groups[entry.kind].push(entry);
 const counts=Object.fromEntries(Object.entries(groups).map(([kind,rows])=>[kind,rows.length]));
 // Allocate a bounded share to each nonempty kind before filling remaining
 // space. Large reference lists must not hide bibliography definitions.
 const kinds=['label','bib','reference','citation'];
 const initial=Math.floor(LIMIT/kinds.length),selected=Object.fromEntries(kinds.map(k=>[k,groups[k].slice(0,initial)]));
 let remaining=LIMIT-kinds.reduce((n,k)=>n+selected[k].length,0);
 for(const k of kinds){const extra=groups[k].slice(initial,initial+remaining);selected[k].push(...extra);remaining-=extra.length}
 const results=kinds.flatMap(k=>selected[k]);
 return {key,results,counts,indexTruncated:truncated,resultsTruncated:kinds.some(k=>selected[k].length<counts[k])};
}

// Plan a complete literal replacement without mutating any input. Retain original BOM and line endings.
export async function planLiteralReplacement(main,source,files,isText,query,replacement,makeFile=(bytes,name)=>new File([bytes],name,{type:'text/plain'})){
 if(typeof query!=='string'||!query||query.length>240||/[\x00-\x1f\x7f]/.test(query))throw Error('查找内容须为 1—240 个不含控制字符的单行字符');
 if(typeof replacement!=='string'||replacement.length>240||/[\x00-\x1f\x7f]/.test(replacement))throw Error('替换内容最多 240 字符，不含控制字符');
 const encoder=new TextEncoder(),decoder=new TextDecoder('utf-8',{fatal:true}),limit=1024*1024;
 const next=new Map(files),changedPaths=[];let total=0,count=0,newSource=source;
 function transform(path,text,size,bom=false){
  total+=size;
  if(size>limit||total>16*limit)throw Error('文本扫描超过单文件 1 MiB 或累计 16 MiB：'+path);
  let at=0,hits=0;
  while((at=text.indexOf(query,at))!==-1){hits++;at+=query.length;if(count+hits>500)throw Error('匹配超过 500 处，整次替换已拒绝')}
  if(!hits||query===replacement)return null;
  const result=text.split(query).join(replacement),bytes=encoder.encode((bom?'\uFEFF':'')+result);
  if(bytes.byteLength>limit)throw Error('替换后文件超过 1 MiB：'+path);
  count+=hits;changedPaths.push(path);return {result,bytes};
 }
 const mainResult=transform(main,source,encoder.encode(source).byteLength);
 if(mainResult)newSource=mainResult.result;
 for(const [path,file] of files){
  if(!isText(path))continue;
  if(file.size>limit||total+file.size>16*limit)throw Error('存在未完整扫描的文本文件：'+path);
  const bytes=new Uint8Array(await file.arrayBuffer());
  let text;try{text=decoder.decode(bytes)}catch{throw Error('非 UTF-8 文本，整次替换已拒绝：'+path)}
  const bom=bytes.length>=3&&bytes[0]===239&&bytes[1]===187&&bytes[2]===191;
  const item=transform(path,text,bytes.length,bom);
  if(item)next.set(path,makeFile(item.bytes,path.split('/').at(-1)));
 }
 return {source:newSource,files:next,count,changedPaths};
}
export function canUndoProjectReplacement(record,generation,editing){
 return !!record&&record.generation===generation&&record.editing===editing;
}
