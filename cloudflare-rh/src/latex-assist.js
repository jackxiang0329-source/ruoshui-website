// Conservative, local-only TeX lexical assistance. Not a TeX interpreter.
const commands=[
 ['frac','分式','frac{}{}'],['dfrac','行间分式','dfrac{}{}'],['sqrt','根式','sqrt{}'],['sum','求和','sum_{k=1}^{n} '],['prod','连乘','prod_{k=1}^{n} '],['int','积分','int_{a}^{b} '],['iint','二重积分','iint '],['lim','极限','lim_{n\\to\\infty} '],['infty','无穷','infty'],['alpha','希腊字母','alpha'],['beta','希腊字母','beta'],['gamma','希腊字母','gamma'],['epsilon','希腊字母','epsilon'],['varepsilon','希腊字母','varepsilon'],['lambda','希腊字母','lambda'],['theta','希腊字母','theta'],['pi','希腊字母','pi'],['sigma','希腊字母','sigma'],['Delta','大写希腊字母','Delta'],['partial','偏导','partial'],['nabla','梯度','nabla'],['mathbb','黑板粗体','mathbb{}'],['mathbf','粗体','mathbf{}'],['mathrm','正体','mathrm{}'],['mathcal','花体','mathcal{}'],['operatorname','算子','operatorname{}'],['text','数学环境内文本','text{}'],['left','左定界符','left('],['right','右定界符','right)'],['leq','小于等于','leq'],['geq','大于等于','geq'],['neq','不等','neq'],['subseteq','子集','subseteq'],['in','属于','in'],['forall','全称量词','forall'],['exists','存在量词','exists'],['to','趋向','to'],['implies','推出','implies'],['iff','当且仅当','iff'],['cdot','乘积','cdot'],['times','乘号','times'],['pm','正负号','pm'],['infty','无穷','infty'],['overline','上横线','overline{}'],['underbrace','下括号','underbrace{}'],['begin','环境开始','begin{}'],['end','环境结束','end{}'],['label','标签','label{}'],['ref','交叉引用','ref{}'],['eqref','公式引用','eqref{}'],['cite','文献引用','cite{}'],['input','导入子文件','input{}'],['include','包含章节','include{}'],['includegraphics','插入图片','includegraphics{}'],['section','节','section{}'],['subsection','小节','subsection{}'],['chapter','章','chapter{}'],['usepackage','宏包','usepackage{}'],['newcommand','自定义命令','newcommand{}{}'],['newtheorem','定理声明','newtheorem{}{}'],['documentclass','文档类','documentclass{}']
];
const envs=['equation','equation*','align','align*','aligned','gather','gather*','cases','matrix','pmatrix','bmatrix','vmatrix','theorem','lemma','proposition','corollary','definition','remark','proof','enumerate','itemize','figure','table','tabular','tikzpicture','abstract','document'];
const skipEnvs=new Set(['verbatim','verbatim*','lstlisting','minted','Verbatim']);
function escaped(s,index){let n=0;while(index>0&&s[--index]==='\\')n++;return n%2===1}
export function suggestions(source,cursor){
 if(!Number.isSafeInteger(cursor)||cursor<0||cursor>source.length)return [];
 const start=source.lastIndexOf('\n',cursor-1)+1,pre=source.slice(start,cursor);
 for(let k=0;k<pre.length;k++)if(pre[k]==='%'&&!escaped(pre,k))return [];
 if(/\\verb\*?[^a-zA-Z]/.test(pre))return [];
 const env=pre.match(/\\(begin|end)\{([A-Za-z*]*)$/);
 if(env&&!escaped(pre,env.index)){
  const prefix=env[2],from=cursor-prefix.length;
  return envs.filter(x=>x.startsWith(prefix)).slice(0,10).map(x=>({label:x,description:'环境',from,to:cursor,insert:x+(source[cursor]==='}'?'':'}'),caret:x.length+(source[cursor]==='}'?0:1)}));
 }
 const match=pre.match(/\\([A-Za-z@]{1,32})$/);
 if(!match||escaped(pre,match.index))return [];
 const prefix=match[1],from=cursor-prefix.length;
 return [...new Map(commands.filter(x=>x[0].startsWith(prefix)&&x[0]!==prefix).map(x=>[x[0],x])).values()].slice(0,10).map(([name,description,template])=>{
  const insert=source[cursor]==='{'?name:template;
  return {label:'\\'+name,description,from,to:cursor,insert,caret:insert.includes('{}')?insert.indexOf('{}')+1:insert.length};
 });
}
export function closeEnvironment(source,cursor){
 if(!Number.isSafeInteger(cursor)||cursor<0||cursor>source.length)return null;
 const m=source.slice(Math.max(0,cursor-160),cursor).match(/\\begin\{([A-Za-z][A-Za-z0-9*@-]{0,60})\}$/);
 if(!m||skipEnvs.has(m[1]))return null;
 const start=cursor-m[0].length;if(escaped(source,start))return null;
 const row=source.slice(source.lastIndexOf('\n',start-1)+1,start);
 for(let i=0;i<row.length;i++)if(row[i]==='%'&&!escaped(row,i))return null;
 const indent=(row.match(/^\s*/)||[''])[0];
 if(source.slice(cursor).trimStart().startsWith('\\end{'+m[1]+'}'))return null;
 return {insert:'\n'+indent+'  \n'+indent+'\\end{'+m[1]+'}',caret:indent.length+3};
}
// Scan explicit braces and environments. Ignore comments, escaped characters,
// inline verb and recognized verbatim environments; macro expansion/catcodes are out of scope.
export function lintTex(source){
 const text=String(source),groups=[],env=[],issues=[];let line=1,i=0,opaque=null;
 const add=(at,message)=>{if(issues.length<30)issues.push({line:at,message})};
 while(i<text.length&&issues.length<30){
  const c=text[i];
  if(c==='\n'){line++;i++;continue}
  if(opaque){
   const closing='\\end{'+opaque+'}';
   if(text.startsWith(closing,i)){env.pop();opaque=null;i+=closing.length}else i++;
   continue;
  }
  if(c==='%'){while(i<text.length&&text[i]!=='\n')i++;continue}
  if(c==='\\'){
   const m=text.slice(i,i+160).match(/^\\(begin|end)[ \t]*\{([A-Za-z][A-Za-z0-9*@-]{0,60})\}/);
   if(m){const [,kind,name]=m;if(kind==='begin'){env.push({name,line});if(skipEnvs.has(name))opaque=name}else{const top=env.at(-1);if(top?.name===name)env.pop();else add(line,'环境结束 '+name+' 与 '+(top?.name||'无对应开始')+' 不匹配。')}i+=m[0].length;continue}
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
