// KaTeX is already a locked RHMath dependency. Convert its MathML, never execute TeX.
// Unsupported structures fail explicitly rather than falling back to screenshots or losing terms.
import katex from 'katex';
const ML='http://www.w3.org/1998/Math/MathML';
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'})[c]);
const elem=(tag,value)=>'<m:'+tag+'>'+value+'</m:'+tag+'>';
const variants={normal:['p'],italic:['i'],bold:['b'],'bold-italic':['bi'],'double-struck':['p','double-struck'],script:['p','script'],'bold-script':['b','script'],fraktur:['p','fraktur'],'bold-fraktur':['b','fraktur'],'sans-serif':['p','sans-serif'],'bold-sans-serif':['b','sans-serif'],'sans-serif-italic':['i','sans-serif'],'sans-serif-bold-italic':['bi','sans-serif'],monospace:['p','monospace']};
export function mathmlToOmml(root){
 if(root?.localName!=='math'||root.namespaceURI!==ML)throw Error('MathML 根元素无效。');
 let count=0;
 function convert(node,depth=0){
  if(!node||node.namespaceURI!==ML||depth>24||++count>800)throw Error('数学公式结构超限或无效。');
  const tag=node.localName,children=Array.from(node.children||[]),attr=k=>node.getAttribute(k),next=n=>convert(n,depth+1);
  const arity=n=>{if(children.length!==n)throw Error('数学结构参数不完整。')};
  const wrap=(name,n)=>elem(name,next(n));
  const seq=()=>children.map(next).join('');
  const styled=(value,style,normal)=>'<m:r>'+(normal?'<m:rPr><m:nor/></m:rPr>':style?'<m:rPr>'+(style[1]?'<m:scr m:val="'+style[1]+'"/>':'')+'<m:sty m:val="'+style[0]+'"/></m:rPr>':'')+'<m:t xml:space="preserve">'+esc(value)+'</m:t></m:r>';
  if(tag==='mrow'&&children.length>=3){
   const first=children[0],last=children.at(-1),open=first.textContent,close=last.textContent;
   if(first.localName==='mo'&&last.localName==='mo'&&first.getAttribute('fence')==='true'&&last.getAttribute('fence')==='true'&&['(','[','{','|','‖','⟨','⌈','⌊'].includes(open)&&[')',']','}','|','‖','⟩','⌉','⌋'].includes(close))
    return elem('d','<m:dPr><m:begChr m:val="'+esc(open)+'"/><m:endChr m:val="'+esc(close)+'"/><m:grow m:val="1"/></m:dPr>'+elem('e',children.slice(1,-1).map(next).join('')));
  }
  if(['math','mrow'].includes(tag))return seq();
  if(tag==='semantics'){
   const body=children.filter(n=>n.localName!=='annotation'&&n.localName!=='annotation-xml');
   if(body.length!==1)throw Error('数学语义树无效。');return next(body[0]);
  }
  if(['mi','mn','mo','mtext','ms'].includes(tag)){
   arity(0);const value=node.textContent||'';
   if(!value||value.length>500||/[\u0000-\u0008\u000b-\u001f\ufffe\uffff]/u.test(value))throw Error('数学文本无效。');
   const variant=attr('mathvariant');
   if(variant&&!Object.hasOwn(variants,variant))throw Error('暂不支持此数学字体变体。');
   return styled(value,variant?variants[variant]:[tag==='mi'&&Array.from(value).length===1?'i':'p'],tag==='mtext'||tag==='ms');
  }
  if(tag==='mfrac'){
   arity(2);const line=attr('linethickness');
   if(line!==null&&!/^(?:0(?:\.0+)?(?:px|pt|em)?|medium|thin|thick)$/.test(line))throw Error('暂不支持指定分式线宽。');
   return elem('f',(line&&/^0/.test(line)?'<m:fPr><m:type m:val="noBar"/></m:fPr>':'')+wrap('num',children[0])+wrap('den',children[1]));
  }
  if(tag==='msqrt'){if(!children.length)throw Error('根式为空。');return '<m:rad><m:radPr><m:degHide m:val="1"/></m:radPr><m:deg/>'+elem('e',seq())+'</m:rad>'}
  if(tag==='mroot'){arity(2);return elem('rad',wrap('deg',children[1])+wrap('e',children[0]))}
  if(tag==='msup'||tag==='msub'){arity(2);return elem(tag==='msup'?'sSup':'sSub',wrap('e',children[0])+wrap(tag==='msup'?'sup':'sub',children[1]))}
  if(tag==='msubsup'){arity(3);return elem('sSubSup',wrap('e',children[0])+wrap('sub',children[1])+wrap('sup',children[2]))}
  if(tag==='mover'||tag==='munder'){
   arity(2);const accent=attr(tag==='mover'?'accent':'accentunder')==='true';
   if(accent){
    const mark=children[1].textContent||'';
    if(tag!=='mover'||children[1].localName!=='mo'||!['^','ˆ','~','˜','¯','‾','→','˙','¨','ˇ','´','\u0302','\u0303','\u0304','\u0307','\u0308'].includes(mark))throw Error('暂不支持此数学重音。');
    const normalized=({'^':'\u0302','ˆ':'\u0302','~':'\u0303','˜':'\u0303','¯':'\u0304','‾':'\u0305','→':'\u20d7','˙':'\u0307','¨':'\u0308','ˇ':'\u030c','´':'\u0301'})[mark]||mark;
    return elem('acc','<m:accPr><m:chr m:val="'+esc(normalized)+'"/></m:accPr>'+wrap('e',children[0]));
   }
   return elem(tag==='mover'?'limUpp':'limLow',wrap('e',children[0])+wrap('lim',children[1]));
  }
  if(tag==='munderover'){
   arity(3);if(attr('accent')==='true'||attr('accentunder')==='true')throw Error('暂不支持双重数学重音。');
   return elem('limUpp',elem('e',elem('limLow',wrap('e',children[0])+wrap('lim',children[1])))+wrap('lim',children[2]));
  }
  if(tag==='mtable'){
   if(attr('frame')&&attr('frame')!=='none'||attr('rowlines')&&attr('rowlines')!=='none'||attr('columnlines')&&attr('columnlines')!=='none')throw Error('暂不支持带分隔线的数学矩阵。');
   if(!children.length||children.length>12||children.some(row=>row.localName!=='mtr'||row.namespaceURI!==ML))throw Error('矩阵行无效或超限。');
   const width=children[0].children.length;if(!width||width>12)throw Error('矩阵列超限。');
   return elem('m',children.map(row=>{
    if(row.children.length!==width)throw Error('矩阵列数不一致。');
    return elem('mr',Array.from(row.children).map(cell=>{
     if(cell.localName!=='mtd'||cell.namespaceURI!==ML||cell.hasAttribute('rowspan')||cell.hasAttribute('columnspan'))throw Error('暂不支持合并数学矩阵单元格。');
     return elem('e',Array.from(cell.children).map(next).join(''));
    }).join(''));
   }).join(''));
  }
  if(tag==='mstyle'){
   if(attr('mathcolor')||attr('mathbackground')||attr('mathvariant'))throw Error('暂不支持此数学样式。');
   return seq();
  }
  if(tag==='mspace'){
   arity(0);if(attr('height')||attr('depth')||attr('linebreak'))throw Error('暂不支持此数学间距。');
   return styled(' ',null,true);
  }
  throw Error('暂不支持 MathML 数学结构：'+tag+'。');
 }
 return '<m:oMath>'+convert(root)+'</m:oMath>';
}
export function latexToOmml(latex,{render=katex.renderToString,Parser=globalThis.DOMParser}={}){
 if(typeof latex!=='string'||!latex.trim()||latex.length>4000||typeof Parser!=='function')throw Error('LaTeX 公式无效、超限或浏览器缺少 XML 解析器。');
 let value=latex.trim();
 if(value.startsWith('\\[')&&value.endsWith('\\]'))value=value.slice(2,-2);
 else if(value.startsWith('$$')&&value.endsWith('$$'))value=value.slice(2,-2);
 else if(value.startsWith('\\(')&&value.endsWith('\\)'))value=value.slice(2,-2);
 else if(value.startsWith('$')&&value.endsWith('$'))value=value.slice(1,-1);
 if(!value.trim()||/\\(?:def|gdef|edef|xdef|newcommand|renewcommand|let|global|include|input|href|url|htmlClass|htmlId|htmlStyle|htmlData|includegraphics|color|textcolor|unicode|tag|label|ref)\b/.test(value))throw Error('公式含未支持的宏、外部资源、样式或引用。');
 const ml=render(value,{output:'mathml',displayMode:true,throwOnError:true,trust:false,strict:'error',maxExpand:100,maxSize:10});
 if(typeof ml!=='string'||ml.length>200000||/<!DOCTYPE|<!ENTITY/i.test(ml))throw Error('数学转换结果超限或无效。');
 // KaTeX wraps MathML in a span in some versions; extract exactly one math element.
 const match=ml.match(/<math(?:\s[^>]*)?>[\s\S]*?<\/math>/g);
 if(!match||match.length!==1)throw Error('数学转换未返回单一 MathML 公式。');
 const doc=new Parser().parseFromString(match[0],'application/xml');
 if(doc.getElementsByTagName('parsererror').length)throw Error('数学 XML 解析失败。');
 return mathmlToOmml(doc.documentElement);
}
