import {isOpaqueEnvironment,opaqueEndLine} from '../latex-workbench/quick/project-search.mjs';
// Conservative, local-only TeX lexical assistance. Not a TeX interpreter.
const commands=[
 ['frac','分式','frac{}{}'],['dfrac','行间分式','dfrac{}{}'],['sqrt','根式','sqrt{}'],['sum','求和','sum_{k=1}^{n} '],['prod','连乘','prod_{k=1}^{n} '],['int','积分','int_{a}^{b} '],['iint','二重积分','iint '],['lim','极限','lim_{n\\to\\infty} '],['infty','无穷','infty'],['alpha','希腊字母','alpha'],['beta','希腊字母','beta'],['gamma','希腊字母','gamma'],['epsilon','希腊字母','epsilon'],['varepsilon','希腊字母','varepsilon'],['lambda','希腊字母','lambda'],['theta','希腊字母','theta'],['pi','希腊字母','pi'],['sigma','希腊字母','sigma'],['Delta','大写希腊字母','Delta'],['partial','偏导','partial'],['nabla','梯度','nabla'],['mathbb','黑板粗体','mathbb{}'],['mathbf','粗体','mathbf{}'],['mathrm','正体','mathrm{}'],['mathcal','花体','mathcal{}'],['operatorname','算子','operatorname{}'],['text','数学环境内文本','text{}'],['left','左定界符','left('],['right','右定界符','right)'],['leq','小于等于','leq'],['geq','大于等于','geq'],['neq','不等','neq'],['subseteq','子集','subseteq'],['in','属于','in'],['forall','全称量词','forall'],['exists','存在量词','exists'],['to','趋向','to'],['implies','推出','implies'],['iff','当且仅当','iff'],['cdot','乘积','cdot'],['times','乘号','times'],['pm','正负号','pm'],['infty','无穷','infty'],['overline','上横线','overline{}'],['underbrace','下括号','underbrace{}'],['begin','环境开始','begin{}'],['end','环境结束','end{}'],['label','标签','label{}'],['ref','交叉引用','ref{}'],['eqref','公式引用','eqref{}'],['cite','文献引用','cite{}'],['input','导入子文件','input{}'],['include','包含章节','include{}'],['includegraphics','插入图片','includegraphics{}'],['section','节','section{}'],['subsection','小节','subsection{}'],['chapter','章','chapter{}'],['usepackage','宏包','usepackage{}'],['newcommand','自定义命令','newcommand{}{}'],['newtheorem','定理声明','newtheorem{}{}'],['documentclass','文档类','documentclass{}']
];
const envs=['equation','equation*','align','align*','aligned','gather','gather*','cases','matrix','pmatrix','bmatrix','vmatrix','theorem','lemma','proposition','corollary','definition','remark','proof','enumerate','itemize','figure','table','tabular','tikzpicture','abstract','document'];

// Conservative literal scanner; no macro expansion or catcode interpretation.
function literalContext(source,limit,onEnvironment=()=>{}){
 source=source.replace(/\r(?!\n)/g,'\n');
 let i=0,opaque=null;
 while(i<limit){
  if(opaque){
   const end='\\end{'+opaque+'}',at=source.indexOf(end,i);
   if(at<0||at>=limit)return false;
   const nl=source.indexOf('\n',at+end.length);
   const before=source.slice(source.lastIndexOf('\n',at-1)+1,at);
   const after=source.slice(at+end.length,nl<0?source.length:nl);
   i=at+end.length;
   if(opaqueEndLine(before+end+after,opaque))opaque=null;
   continue;
  }
  if(source[i]==='%'){const nl=source.indexOf('\n',i);if(nl<0||nl>=limit)return false;i=nl+1;continue}
  if(source[i]!=='\\'){i++;continue}
  const env=source.slice(i,i+160).match(/^\\(begin|end)[ \t]*\{([A-Za-z][A-Za-z0-9*@-]{0,60})\}/);
  if(env){
   const end=i+env[0].length;if(end>limit)return false;
   onEnvironment(env[1],env[2],i);
   if(env[1]==='begin'&&isOpaqueEnvironment(env[2]))opaque=env[2];
   i=end;continue;
  }
  const verb=source.slice(i,i+12).match(/^\\verb\*?([^A-Za-z\s])/);
  if(verb){
   const end=source.indexOf(verb[1],i+verb[0].length),nl=source.indexOf('\n',i);
   if(end<0||(nl>=0&&end>nl)){if(nl<0||nl>=limit)return false;i=nl+1;continue}
   if(end>=limit)return false;i=end+1;continue;
  }
  i++;
  if(/[A-Za-z@]/.test(source[i]||'')){while(i<source.length&&/[A-Za-z@]/.test(source[i]))i++}
  else if(i<source.length)i++;
 }
 return i===limit&&!opaque;
}
function tokenEnd(source,cursor,re){let end=cursor;while(end<source.length&&re.test(source[end]))end++;return end}
export function suggestions(source,cursor){
 source=String(source).replace(/\r(?!\n)/g,'\n');
 if(!Number.isSafeInteger(cursor)||cursor<0||cursor>source.length)return [];
 const start=source.lastIndexOf('\n',cursor-1)+1,pre=source.slice(start,cursor);
 const env=pre.match(/\\(begin|end)\{([A-Za-z0-9*@-]*)$/);
 if(env&&literalContext(source,start+env.index)){
  const prefix=env[2],from=cursor-prefix.length,to=tokenEnd(source,cursor,/[A-Za-z0-9*@-]/),closed=source[to]==='}';
  return envs.filter(x=>x.startsWith(prefix)).slice(0,10).map(x=>({label:x,description:'环境',from,to,insert:x+(closed?'':'}'),caret:x.length+(closed?0:1)}));
 }
 const match=pre.match(/\\([A-Za-z@]{1,32})$/);
 if(!match||!literalContext(source,start+match.index))return [];
 const prefix=match[1],from=cursor-prefix.length,to=tokenEnd(source,cursor,/[A-Za-z@]/);
 return [...new Map(commands.filter(x=>x[0].startsWith(prefix)&&x[0]!==prefix).map(x=>[x[0],x])).values()].slice(0,10).map(([name,description,template])=>{
  const insert=['{','[','*'].includes(source[to])?name:template;
  return {label:'\\'+name,description,from,to,insert,caret:insert.includes('{}')?insert.indexOf('{}')+1:insert.length};
 });
}
export function closeEnvironment(source,cursor){
 source=String(source).replace(/\r(?!\n)/g,'\n');
 if(!Number.isSafeInteger(cursor)||cursor<0||cursor>source.length)return null;
 const m=source.slice(Math.max(0,cursor-160),cursor).match(/\\begin\{([A-Za-z][A-Za-z0-9*@-]{0,60})\}$/);
 if(!m||isOpaqueEnvironment(m[1]))return null;
 const start=cursor-m[0].length;
 if(!literalContext(source,start))return null;
 const lineEnd=source.indexOf('\n',cursor);
 if(source.slice(cursor,lineEnd<0?source.length:lineEnd).trim())return null;
 // A later explicit matching end is reason to leave the document alone.
 let existing=false;
 literalContext(source,source.length,(kind,name,at)=>{if(at>=cursor&&kind==='end'&&name===m[1])existing=true});
 if(existing)return null;
 const row=source.slice(source.lastIndexOf('\n',start-1)+1,start);
 const indent=(row.match(/^[ \t]*/)||[''])[0];
 return {insert:'\n'+indent+'  \n'+indent+'\\end{'+m[1]+'}',caret:indent.length+3};
}
// Scan explicit braces and environments. Ignore comments, escaped characters,
// inline verb and recognized verbatim environments; macro expansion/catcodes are out of scope.
export function lintTex(source){
 const text=String(source).replace(/\r\n|\r/g,'\n'),groups=[],env=[],issues=[];let line=1,i=0,opaque=null;
 const add=(at,message)=>{if(issues.length<30)issues.push({line:at,message})};
 while(i<text.length&&issues.length<30){
  const c=text[i];
  if(c==='\n'){line++;i++;continue}
  if(opaque){
   const closing='\\end{'+opaque+'}';
   const start=text.lastIndexOf('\n',i-1)+1,stop=text.indexOf('\n',i);
   if(text.startsWith(closing,i)&&opaqueEndLine(text.slice(start,stop<0?text.length:stop),opaque)){env.pop();opaque=null;i+=closing.length}else i++;
   continue;
  }
  if(c==='%'){while(i<text.length&&text[i]!=='\n')i++;continue}
  if(c==='\\'){
   const m=text.slice(i,i+160).match(/^\\(begin|end)[ \t]*\{([A-Za-z][A-Za-z0-9*@-]{0,60})\}/);
   if(m){const [,kind,name]=m;if(kind==='begin'){env.push({name,line});if(isOpaqueEnvironment(name))opaque=name}else{const top=env.at(-1);if(top?.name===name)env.pop();else add(line,'环境结束 '+name+' 与 '+(top?.name||'无对应开始')+' 不匹配。')}i+=m[0].length;continue}
   const verb=text.slice(i,i+12).match(/^\\verb\*?([^a-zA-Z\s])/);
   if(verb){const stop=text.indexOf(verb[1],i+verb[0].length),nl=text.indexOf('\n',i);if(stop>=0&&(nl<0||stop<nl))i=stop+1;else{add(line,'行内 verb 定界符可能未闭合。');i=nl<0?text.length:nl}continue}
   if(/[A-Za-z@]/.test(text[i+1]||'')){i+=2;while(i<text.length&&/[A-Za-z@]/.test(text[i]))i++}else i+=Math.min(2,text.length-i);
   continue;
  }
  if(c==='{')groups.push(line);
  if(c==='}'){if(groups.length)groups.pop();else add(line,'可能存在多余的右花括号。')}
  i++;
 }
 for(const g of groups.slice(-10))add(g,'左花括号可能缺少对应的右花括号。');
 for(const x of env.slice(-10))add(x.line,'环境 '+x.name+' 可能未闭合。');
 return issues.sort((a,b)=>a.line-b.line);
}

// A literal key slot only; do not complete definitions or opaque text.
export function projectKeyContext(source,cursor){
 if(typeof source!=='string'||!Number.isSafeInteger(cursor)||cursor<0||cursor>source.length)return null;
 const start=Math.max(source.lastIndexOf('\n',cursor-1),source.lastIndexOf('\r',cursor-1))+1;
 const pre=source.slice(start,cursor);
 const m=pre.match(/\\(eqref|ref|pageref|autoref|cref|Cref|vref|Vref|nameref|cite|citep|citet|parencite|textcite|autocite|footcite|citeauthor|citeyear|citeyearpar|nocite)\*?[ \t]*(?:\[[^\]\r\n]*\][ \t]*){0,2}\{([^{}\r\n\\%#]{0,240})$/);
 if(!m||!literalContext(source.replace(/\r\n|\r/g,v=>v.length===2?'\r\n':'\n'),start+m.index))return null;
 const kind=/^(?:cite|citep|citet|parencite|textcite|autocite|footcite|citeauthor|citeyear|citeyearpar|nocite)$/.test(m[1])?'bib':'label';
 const multi=kind==='bib'||['cref','Cref'].includes(m[1]);
 const raw=m[2].split(',');
 if(!multi&&raw.length>1)return null;
 const tail=raw.at(-1),prefix=tail.trimStart();
 if(/[\s{}\\%#,\x00-\x1f\x7f]/.test(prefix))return null;
 const from=cursor-prefix.length;
 let to=cursor;
 while(to<source.length&&to-from<240&&!/[\s{}\\%#,\x00-\x1f\x7f]/.test(source[to]))to++;
 if(to<source.length&&!/[\s{},]/.test(source[to]))return null;
 // Only replace a literal token; do not swallow subsequent arguments or
 // manufacture a closing brace. An unfinished argument can remain unfinished.
 return {kind,prefix,from,to,existing:raw.slice(0,-1).map(x=>x.trim())};
}
export function projectKeySuggestions(source,cursor,entries){
 const context=projectKeyContext(source,cursor);
 if(!context||!Array.isArray(entries))return [];
 const {kind,prefix,from,to,existing}=context,seen=new Map();
 for(const entry of entries){
  const key=entry?.key;
  if(entry?.kind!==kind||typeof key!=='string'||!key||key.length>240||/[\s{}\\%#,\x00-\x1f\x7f]/.test(key)||!key.startsWith(prefix)||existing.includes(key))continue;
  if(!seen.has(key))seen.set(key,{label:key,description:(kind==='label'?'工程标签':'工程文献')+' · '+entry.path+':'+entry.line,from,to,insert:key,caret:key.length});
 }
 return [...seen.values()].sort((a,b)=>a.label<b.label?-1:a.label>b.label?1:0).slice(0,30);
}


// Conservative root-relative resource suggestions; catalog package IDs are
// not proof of .sty filenames or the active compiler's installed resources.
const resourceCommands={usepackage:'sty',RequirePackage:'sty',RequirePackageWithOptions:'sty',documentclass:'cls',LoadClass:'cls',LoadClassWithOptions:'cls',input:'tex',include:'tex',subfile:'tex',bibliography:'bib',addbibresource:'bib',bibliographystyle:'bst',includegraphics:'image'};
const resourceLists=new Set(['usepackage','RequirePackage','RequirePackageWithOptions','bibliography']);
const resourceChar=/[\p{L}\p{N}_.+/-]/u;
function literalResourcePath(path){
 return typeof path==='string'&&path.length>0&&path.length<=240&&/^[\p{L}\p{N}_.+/-]+$/u.test(path)&&!path.startsWith('/')&&path.split('/').every(p=>p&&p!=='.'&&p!=='..'&&!p.endsWith('.'));
}
export function projectResourceContext(source,cursor){
 if(typeof source!=='string'||!Number.isSafeInteger(cursor)||cursor<0||cursor>source.length)return null;
 const start=Math.max(source.lastIndexOf('\n',cursor-1),source.lastIndexOf('\r',cursor-1))+1;
 const m=source.slice(start,cursor).match(/\\(usepackage|RequirePackage|RequirePackageWithOptions|documentclass|LoadClass|LoadClassWithOptions|input|include|subfile|bibliography|addbibresource|bibliographystyle|includegraphics)\*?[ \t]*(?:\[[^\]\r\n]*\][ \t]*)?\{([^{}\r\n\\%#]{0,240})$/);
 if(!m||!literalContext(source.replace(/\r\n|\r/g,v=>v.length===2?'\r\n':'\n'),start+m.index))return null;
 const command=m[1],parts=m[2].split(',');
 if(!resourceLists.has(command)&&parts.length>1)return null;
 const prefix=parts.at(-1).trimStart();
 if(prefix&&(!/^[\p{L}\p{N}_.+/-]+$/u.test(prefix)||prefix.startsWith('/')||prefix.split('/').some(p=>p==='.'||p==='..')))return null;
 const from=cursor-prefix.length;
 let to=cursor;
 while(to<source.length&&resourceChar.test(source[to])&&to-from<240)to++;
 if(to<source.length&&!/[\s},]/.test(source[to]))return null;
 return {command,kind:resourceCommands[command],prefix,from,to,existing:parts.slice(0,-1).map(x=>x.trim())};
}
export function projectResourceSuggestions(source,cursor,paths,catalog=[],resources=null){
 const c=projectResourceContext(source,cursor);
 if(!c||!Array.isArray(paths))return [];
 const {kind,command,prefix,from,to,existing}=c,seen=new Map();
 function add(key,description,rank){
  if(!literalResourcePath(key)||!key.startsWith(prefix)||existing.includes(key)||seen.has(key))return;
  seen.set(key,{label:key,description,from,to,insert:key,caret:key.length,rank});
 }
 for(const path of paths){
  if(!literalResourcePath(path))continue;
  if(kind==='image'){
   if(/\.(?:pdf|png|jpg|jpeg|eps|mps)$/i.test(path))add(path,'工程图形文件',0);
   continue;
  }
  if(!path.endsWith('.'+kind))continue;
  const remove=['sty','cls','bst'].includes(kind)||['include','bibliography'].includes(command);
  add(remove?path.slice(0,-kind.length-1):path,'工程文件 · '+path,0);
 }
 if(Array.isArray(resources)&&['sty','cls','bst'].includes(kind)){
  // An ambiguous basename may resolve differently under actual kpathsea.
  const grouped=new Map();
  for(const row of resources){
   if(!row?.name?.endsWith('.'+kind))continue;
   const list=grouped.get(row.name)||[];list.push(row);grouped.set(row.name,list);
  }
  for(const [name,rows] of grouped){
   if(rows.length!==1||rows[0].present!==true)continue;
   add(name.slice(0,-kind.length-1),'发行树登记且可读 · '+rows[0].package+' r'+rows[0].revision+'（离线报告）',1);
  }
 }
 if(kind==='cls'&&!Array.isArray(resources))for(const name of ['article','report','book','letter','beamer','ctexart','ctexrep','ctexbook'])add(name,'常用文档类（未核验当前环境）',1);
 if(kind==='sty'&&!Array.isArray(resources)&&Array.isArray(catalog))for(const p of catalog){
  if(p?.category==='Package'&&typeof p.name==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.+-]{0,127}$/.test(p.name))add(p.name,'目录包 ID（不保证同名 sty 或当前环境可用）',2);
 }
 return [...seen.values()].sort((a,b)=>a.rank-b.rank||(a.label<b.label?-1:a.label>b.label?1:0)).slice(0,30).map(({rank,...item})=>item);
}
