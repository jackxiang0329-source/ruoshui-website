import katex from 'katex';
import 'katex/contrib/mhchem';
import {toMdAst} from '../../src/services/markdown/parse.ts';
import {formatDisplayMath} from '../../src/services/markdown/mathSource.ts';
export function renderAiReply(root,source){
 root.replaceChildren();
 if(typeof source!=='string'||source.length>300000){root.textContent=String(source);return}
 try{
  const ast=toMdAst(source,{sources:undefined,disableLink:true});let count=0;
  function node(n,depth=0){
   if(++count>15000||depth>60)throw Error('渲染结构过大');
   if(n.type==='text'||n.type==='html')return document.createTextNode(n.value||'');
   if(n.type==='math'||n.type==='inlineMath'){const display=n.type==='math',el=document.createElement(display?'div':'span');if(display)el.className='ai-math-display';try{katex.render(display?formatDisplayMath(n.value,'web'):n.value,el,{displayMode:display,trust:false,strict:'ignore',throwOnError:true,maxExpand:500,maxSize:12})}catch{el.textContent=n.value}return el}
   if(n.type==='image')return document.createTextNode('[图像：'+(n.alt||'未命名')+']');
   const tags={paragraph:'p',strong:'strong',emphasis:'em',blockquote:'blockquote',inlineCode:'code',code:'pre',thematicBreak:'hr',break:'br',table:'table',tableRow:'tr',tableCell:'td',listItem:'li'};
   const tag=n.type==='heading'?'h'+Math.min(6,Math.max(2,n.depth||2)):n.type==='list'?(n.ordered?'ol':'ul'):Object.hasOwn(tags,n.type)?tags[n.type]:'span';const el=document.createElement(tag);
   if(n.type==='list'&&n.ordered&&Number.isSafeInteger(n.start))el.start=n.start;if(typeof n.value==='string')el.textContent=n.value;for(const child of n.children||[])el.append(node(child,depth+1));return el;
  }
  const frag=document.createDocumentFragment();for(const child of ast.children)frag.append(node(child));root.append(frag);
 }catch{root.textContent=source}
}
