// Lightweight editor helpers: no CDN, no executable TeX, no source uploaded.
export function cursorPosition(source,index){
 const offset=Math.max(0,Math.min(source.length,index)),before=source.slice(0,offset),last=before.lastIndexOf('\n');
 return {line:1+(before.match(/\n/g)||[]).length,column:offset-last};
}
export function findNext(source,query,start=0){
 if(!query)return null;
 const at=source.indexOf(query,Math.max(0,start)),found=at<0?source.indexOf(query):at;
 return found<0?null:[found,found+query.length];
}
export function literalReplace(source,query,replacement){
 if(!query)return {text:source,count:0};
 const parts=source.split(query),count=parts.length-1;
 return {text:parts.join(replacement),count};
}
export function outline(source,mode='tex'){
 const out=[];let verbatim=null;
 for(const [i,row] of source.split(/\r?\n/).entries()){
  if(mode==='markdown'){
   const fence=row.match(/^\s{0,3}(\x60{3,}|~{3,})/);
   if(fence){if(!verbatim)verbatim=fence[1];else if(fence[1][0]===verbatim[0]&&fence[1].length>=verbatim.length)verbatim=null;continue}
   if(verbatim)continue;
   const m=row.match(/^\s{0,3}(#{1,6})\s+(.+?)\s*#*\s*$/);if(m)out.push({line:i+1,level:m[1].length,title:m[2].slice(0,100)});
  }else{
   if(verbatim){if(row.includes('\\end{'+verbatim+'}'))verbatim=null;continue}
   const clean=row.replace(/(^|[^\\])(?:\\\\)*%.*/,'$1'),v=clean.match(/\\begin\{(verbatim\*?|lstlisting|minted)\}/);
   if(v){if(!clean.includes('\\end{'+v[1]+'}'))verbatim=v[1];continue}
   const m=clean.match(/^\s*\\(part|chapter|section|subsection|subsubsection|paragraph)\*?\s*(?:\[[^\]]*\]\s*)?\{([^{}]+)\}/);
   if(m)out.push({line:i+1,level:['part','chapter','section','subsection','subsubsection','paragraph'].indexOf(m[1])+1,title:m[2].slice(0,100)});
  }
  if(out.length>=200)break;
 }
 return out;
}
export const snippets={
 fraction:['\\frac{','}{ denominator }'],
 integral:['\\int_{a}^{b} ','\\,\\mathrm{d}x'],
 equation:['\\begin{equation}\n','\n\\end{equation}'],
 align:['\\begin{align*}\n','\n\\end{align*}'],
 matrix:['\\begin{pmatrix}\n','\n\\end{pmatrix}'],
 theorem:['\\begin{theorem}\n','\n\\end{theorem}'],
 proof:['\\begin{proof}\n','\n\\end{proof}'],
 section:['\\section{','}']
};
export function snippetEdit(source,start,end,key,mode='tex'){
 const pair=Object.hasOwn(snippets,key)?snippets[key]:null;if(!pair||start<0||end<start||end>source.length)throw Error('无效的插入位置');
 const selected=source.slice(start,end);
 let [left,right]=pair;
 if(mode==='markdown'){if(key==='section'){left='## ';right=''}else if(['fraction','integral'].includes(key)){left='$'+left;right+='$'}else if(key==='equation'){left='$$\n';right='\n$$'}else if(key==='align'){left='$$\n\\begin{aligned}\n';right='\n\\end{aligned}\n$$'}else if(key==='matrix'){left='$$\n'+left;right+='\n$$'}else throw Error('定理与证明环境请使用 LaTeX 模式。')}
 return {insert:left+selected+right,selection:[start+left.length,start+left.length+selected.length]};
}
export function bindEditor({source,dependency,mode,position,outlineList,query,replacement,findButton,replaceButton,snippet,insertButton,goLine,goButton,syntaxEnabled,syntaxPreview,notice,onCompile,onSave}){
 let field=source,timer=null;
 const currentMode=()=>field===dependency?'tex':mode.value;
 function update(){
  if(field===dependency&&dependency.closest('[hidden]'))field=source;
  const p=cursorPosition(field.value,field.selectionStart);
  position.textContent=(field===source?'主文件':'子文件')+' · 行 '+p.line+' · 列 '+p.column;
  clearTimeout(timer);timer=setTimeout(()=>{drawOutline();drawHighlight()},180);
 }
 function drawHighlight(){if(!syntaxEnabled||!syntaxPreview)return;syntaxPreview.hidden=!syntaxEnabled.checked;if(!syntaxEnabled.checked){syntaxPreview.replaceChildren();return}const result=highlightTokens(field.value,currentMode());const frag=document.createDocumentFragment();for(const token of result.tokens){if(token.type==='text')frag.append(document.createTextNode(token.value));else{const span=document.createElement('span');span.className='lx-'+token.type;span.textContent=token.value;frag.append(span)}}if(result.truncated)frag.append(document.createTextNode('\n… 仅高亮前 48000 个字符；原始源码保持完整。'));syntaxPreview.replaceChildren(frag)}
 if(syntaxEnabled)syntaxEnabled.onchange=drawHighlight;
 function drawOutline(){
  outlineList.replaceChildren();
  for(const item of outline(field.value,currentMode())){
   const opt=document.createElement('option');opt.value=String(item.line);opt.textContent='  '.repeat(Math.min(item.level-1,4))+item.title+' · '+item.line;outlineList.append(opt)
  }
  if(!outlineList.options.length){const opt=document.createElement('option');opt.textContent='未发现章节';opt.value='';outlineList.append(opt)}
  outlineList.selectedIndex=-1;
 }
 function select(a,b){field.focus();field.setSelectionRange(a,b);update()}
 function jump(line){
  if(field.disabled)return;
  const n=Number(line);if(!Number.isInteger(n)||n<1){notice('请输入有效行号。');return}
  let start=0;for(let i=1;i<n;i++){const x=field.value.indexOf('\n',start);if(x<0){notice('行号超出范围。');return}start=x+1}
  let end=field.value.indexOf('\n',start);if(end<0)end=field.value.length;select(start,end);
 }
 function changed(){field.dispatchEvent(new Event('input',{bubbles:true}));update()}
 for(const el of [source,dependency]){
  for(const name of ['focus','input','click','keyup','select'])el.addEventListener(name,()=>{field=el;update()});
  el.addEventListener('keydown',e=>{
   if(e.isComposing||e.altKey)return;
   if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();onCompile()}
   else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){e.preventDefault();onSave()}
   else if(e.key==='Tab'&&!e.shiftKey&&!e.ctrlKey&&!e.metaKey&&!matchMedia('(pointer: coarse)').matches&&!el.disabled){e.preventDefault();el.setRangeText('  ',el.selectionStart,el.selectionEnd,'end');changed()}
  });
 }
 findButton.onclick=()=>{if(field.disabled)return;const r=findNext(field.value,query.value,field.selectionEnd);if(r)select(...r);else notice('未找到匹配文字。')};
 replaceButton.onclick=()=>{if(field.disabled)return;const r=literalReplace(field.value,query.value,replacement.value);if(!r.count){notice('未找到匹配文字。');return}if(!confirm('在当前文件替换全部 '+r.count+' 处匹配？'))return;field.setRangeText(r.text,0,field.value.length,'preserve');changed();notice('已替换 '+r.count+' 处。')};
 insertButton.onclick=()=>{if(field.disabled)return;try{const start=field.selectionStart,end=field.selectionEnd,r=snippetEdit(field.value,start,end,snippet.value,currentMode());field.setRangeText(r.insert,start,end,'end');select(...r.selection);changed()}catch(e){notice(e.message)}};
 outlineList.onchange=()=>{if(outlineList.value)jump(outlineList.value)};
 goButton.onclick=()=>jump(goLine.value);
 mode.addEventListener('change',update);update();
 return {refresh:update};
}

export function highlightTokens(source,mode='tex',limit=48000){
 const input=String(source),s=input.slice(0,limit),tokens=[];
 const re=mode==='markdown'?/^(?:#{1,6})[ \t]+[^\r\n]*|\\[a-zA-Z@]+\*?|\\[^\r\n]|\$\$?|\{|\}/gm:/\\[a-zA-Z@]+\*?|\\[^\r\n]|%[^\r\n]*|\$\$?|\{|\}|\[|\]/g;
 let at=0;
 for(const m of s.matchAll(re)){
  if(m.index>at)tokens.push({type:'text',value:s.slice(at,m.index)});
  const v=m[0],type=v.startsWith('\\')?'command':v.startsWith('%')?'comment':v.startsWith('$')?'math':v.startsWith('#')?'heading':'brace';
  tokens.push({type,value:v});at=m.index+v.length;
 }
 if(at<s.length)tokens.push({type:'text',value:s.slice(at)});
 return {tokens,truncated:input.length>s.length};
}
