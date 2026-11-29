// Bounded, local project search and a conservative index of literal TeX/BibTeX keys.
// This is not a TeX interpreter: files may be unused, generated labels and custom macros are not resolved.
const LIMIT=200,KEY_LIMIT=4000;
function rowPreview(row,at){const start=Math.max(0,at-45);return (start?'…':'')+row.slice(start,start+160)+(row.length>start+160?'…':'')}
export function searchProject(sources,query){
 query=String(query);
 if(!query||query.length>240||/[\r\n]/.test(query))throw Error('请输入 1—240 个单行字符。');
 const results=[];let truncated=false;
 outer:for(const [path,text] of sources){
  const rows=String(text).split('\n');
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
 const text=String(source);let i=0,line=1,opaque='';
 const opaqueNames=new Set(['verbatim','verbatim*','Verbatim','lstlisting','minted']);
 while(i<text.length){
  if(text[i]==='\n'){line++;i++;continue}
  if(opaque){const end='\\end{'+opaque+'}';if(text.startsWith(end,i)){opaque='';i+=end.length}else i++;continue}
  if(text[i]==='%'){while(i<text.length&&text[i]!=='\n')i++;continue}
  if(text[i]!=='\\'){i++;continue}
  const rest=text.slice(i,i+400);
  const begin=rest.match(/^\\begin\s*\{(verbatim\*?|Verbatim|lstlisting|minted)\}/);
  if(begin&&opaqueNames.has(begin[1])){opaque=begin[1];line+=(begin[0].match(/\n/g)||[]).length;i+=begin[0].length;continue}
  const verb=rest.match(/^\\verb\*?([^a-zA-Z\s])/);
  if(verb){const end=text.indexOf(verb[1],i+verb[0].length),nl=text.indexOf('\n',i);i=end>=0&&(nl<0||end<nl)?end+1:nl>=0?nl:text.length;continue}
  const m=rest.match(/^\\(label|eqref|ref|pageref|autoref|cref|Cref|cite|citep|citet|parencite|textcite|autocite|nocite|bibitem)(?![A-Za-z@])\*?[ \t]*(?:\[[^\]\r\n]*\][ \t]*){0,2}\{([^{}\r\n\\%#]{1,240})\}/);
  if(m){yield {command:m[1],value:m[2],line};i+=m[0].length;continue}
  if(/[a-zA-Z@]/.test(text[i+1]||'')){i+=2;while(/[a-zA-Z@]/.test(text[i]||''))i++}else i+=Math.min(2,text.length-i);
 }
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
   for(const [i,row] of String(raw).split('\n').entries()){
    const m=row.match(/^\s*@([a-zA-Z]+)\s*[{(]\s*([^,\s{}()]+)\s*,/);
    if(m&&!/^(comment|string|preamble)$/i.test(m[1]))add('bib',m[2],path,i+1);
    if(truncated)break outer;
   }
  }else if(/\.(tex|ltx|sty|cls)$/i.test(path)){
   for(const x of texCommands(raw)){
    const kind=x.command==='label'?'label':x.command==='bibitem'?'bib':/^(?:cite|citep|citet|parencite|textcite|autocite|nocite)$/.test(x.command)?'citation':'reference';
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
