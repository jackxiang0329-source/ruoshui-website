// Existing pinned Markdown/GFM parser; emit only our explicit HTML allowlist.
import {fromMarkdown} from 'mdast-util-from-markdown';
import {gfm} from 'micromark-extension-gfm';
import {gfmFromMarkdown} from 'mdast-util-gfm';
import {math} from 'micromark-extension-llm-math';
import {mathFromMarkdown} from 'mdast-util-math';
import katex from 'katex';
import Prism from 'prismjs';
import {safeRasterData,safeArticleLink} from '../public/toolbox/mdnice-core.js';
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;");
export function renderMarkdown(source,options={}){
 if(typeof source!=='string'||source.length>50000)throw Error('Markdown最多5万字符');
 const root=fromMarkdown(source,{extensions:[gfm(),math()],mdastExtensions:[gfmFromMarkdown(),mathFromMarkdown()]});
 const profile=options.profile??'generic';
 if(!['generic','wechat','zhihu','juejin','csdn'].includes(profile))throw Error('无效发布配置');
 const refs=new Map(),links=new Map(),notes=new Map(),usedNotes=new Map(),noteRefs=new Map(),headings=[];
 for(const n of root.children){if(n.type==='definition'&&!refs.has(n.identifier))refs.set(n.identifier,n.url);if(n.type==='footnoteDefinition'&&!notes.has(n.identifier))notes.set(n.identifier,n)}
 if(notes.size>100)throw Error('脚注最多100条');
 let count=0;
 const numberedNote=id=>{if(!usedNotes.has(id))usedNotes.set(id,usedNotes.size+1);return usedNotes.get(id)};
 function link(label,url){
  const safe=safeArticleLink(url);if(!safe)return label+'（链接已省略）';
  if(profile==='wechat'){if(!links.has(safe))links.set(safe,links.size+1);return label+'<sup>['+links.get(safe)+']</sup>'}
  return '<a href="'+esc(safe)+'" rel="noopener noreferrer" target="_blank">'+label+'</a>';
 }
 function image(alt,url){
  const safe=safeRasterData(url);return safe?'<img src="'+safe+'" alt="'+esc(alt)+'" style="display:block;max-width:100%;height:auto;margin:12px auto">':'<span data-rh-blocked-image="1">[图片：'+esc(alt)+'；外部图片不自动加载]</span>';
 }
 function walk(n,depth=0){
  if(++count>30000||depth>80)throw Error('Markdown结构复杂度超限');
  const children=()=> (n.children||[]).map(x=>walk(x,depth+1)).join('');
  const wrap=t=>'<'+t+'>'+children()+'</'+t+'>';
  switch(n.type){
   case 'root':return children();
   case 'text':return esc(n.value);
   case 'paragraph':return wrap('p');
   case 'heading':{const level=Math.max(1,Math.min(6,Number(n.depth)||1)),key='rh-h-'+(headings.length+1),label=children();headings.push({key,level,label:plain(n)});return '<h'+level+' id="'+key+'">'+label+'</h'+level+'>'}
   case 'strong':return wrap('strong');case 'emphasis':return wrap('em');case 'delete':return wrap('del');
   case 'blockquote':return wrap('blockquote');
   case 'inlineCode':return '<code>'+esc(n.value)+'</code>';
   case 'inlineMath':case 'math':{
    const displayMode=n.type==='math';
    const tag=displayMode?'div':'span';
    const start='<'+tag+' data-rh-formula="'+esc(n.value)+'" data-rh-display="'+(displayMode?'1':'0')+'"'+(displayMode?' style="max-width:100%;overflow:auto"':'')+'>';
    const end='</'+tag+'>';
    const failed=()=>start.replace(' data-rh-display=',' data-rh-math-error="1" data-rh-display=')+'<code>'+esc(n.value)+'</code>'+end;
    if(n.value.length>2000)return failed();
    try{return start+katex.renderToString(n.value,{displayMode,output:'mathml',trust:false,throwOnError:true,maxExpand:100,maxSize:20})+end}catch{return failed()}
   }
   case 'code':{
    const lang=String(n.lang||'').toLowerCase();
    const allowed=['javascript','js','css','markup','html','clike'];
    const grammar=allowed.includes(lang)?Prism.languages[lang]:null;
    const text=grammar&&n.value.length<=10000?Prism.highlight(n.value,grammar,lang):esc(n.value);
    return '<pre><code>'+text+'</code></pre>';
   }
   case 'break':return '<br>';case 'thematicBreak':return '<hr>';
   case 'list':return n.ordered?'<ol start="'+Math.max(1,Math.min(1000000,Number(n.start)||1))+'">'+children()+'</ol>':wrap('ul');
   case 'listItem':return '<li>'+(typeof n.checked==='boolean'?(n.checked?'☑ ':'☐ '):'')+children()+'</li>';
   case 'table':return '<table><thead>'+row(n.children[0],true,depth,n.align)+'</thead><tbody>'+n.children.slice(1).map(x=>row(x,false,depth,n.align)).join('')+'</tbody></table>';
   case 'link':return link(children(),n.url);
   case 'image':return image(n.alt,n.url);
   case 'linkReference':return link(children(),refs.get(n.identifier));
   case 'imageReference':return image(n.alt,refs.get(n.identifier));
   case 'definition':return '';
   case 'footnoteReference':{
    if(!notes.has(n.identifier))return '<sup>[^'+esc(n.label||n.identifier)+']</sup>';
    const num=numberedNote(n.identifier),occurrence=(noteRefs.get(n.identifier)||0)+1;noteRefs.set(n.identifier,occurrence);
    return profile==='wechat'?'<sup>[注'+num+']</sup>':'<sup id="rh-mdnice-ref-'+num+'-'+occurrence+'"><a href="#rh-mdnice-note-'+num+'">[注'+num+']</a></sup>';
   }
   case 'footnoteDefinition':return '';
   case 'html':return '<code>'+esc(n.value)+'</code>';
   default:return n.children?children():esc(n.value);
  }
 }
 function row(n,head,depth,align=[]){if(!n)return '';const tag=head?'th':'td';return '<tr>'+n.children.map((c,i)=>'<'+tag+(['left','center','right'].includes(align?.[i])?' align="'+align[i]+'"':'')+'>'+c.children.map(x=>walk(x,depth+1)).join('')+'</'+tag+'>').join('')+'</tr>'}
 function plain(n){return n.value??(n.children||[]).map(plain).join('')}
 let body=walk(root);
 if(options.toc===true&&headings.length){body='<p><strong>目录</strong></p><ol>'+headings.map(h=>'<li>'+(profile==='wechat'?esc(h.label):'<a href="#'+h.key+'">'+esc(h.label)+'</a>')+'</li>').join('')+'</ol>'+body}
 // Referenced notes first; preserve unreferenced definitions too.
 for(const id of notes.keys())numberedNote(id);
 if(usedNotes.size){
  const items=[];
  for(const [id,num] of usedNotes){
   const content=(notes.get(id).children||[]).map(n=>walk(n,1)).join('');
   items.push({id,num,content});
  }
  body+='<p><strong>脚注</strong></p><ol>'+items.map(({id,num,content})=>'<li id="rh-mdnice-note-'+num+'">'+content+(profile!=='wechat'&&noteRefs.has(id)?'<a href="#rh-mdnice-ref-'+num+'-1">返回正文</a>':'')+'</li>').join('')+'</ol>';
 }
 if(links.size){body+='<p><strong>外部链接</strong></p><ol>'+Array.from(links.keys()).map(url=>'<li>'+esc(url)+'</li>').join('')+'</ol>'}
 return {body,html:'<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \u0027none\u0027; style-src \u0027unsafe-inline\u0027; img-src data:"><title>Markdown 文档</title><style>body{max-width:900px;margin:auto;padding:16px;font:16px/1.6 system-ui;overflow-wrap:anywhere}table{border-collapse:collapse}td,th{border:1px solid #888;padding:6px}pre{white-space:pre-wrap}</style></head><body>'+body+'</body></html>'};
}
