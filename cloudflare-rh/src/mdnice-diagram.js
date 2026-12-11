// SPDX-License-Identifier: MIT
import mermaid from 'mermaid';
import {safeDiagramSource} from '../public/toolbox/mdnice-core.js';
const SVG='http://www.w3.org/2000/svg';
let counter=0;
mermaid.initialize({startOnLoad:false,securityLevel:'strict',htmlLabels:false,theme:'neutral',fontFamily:'system-ui, sans-serif',maxTextSize:5000,maxEdges:60,suppressErrorRendering:true,flowchart:{htmlLabels:false,useMaxWidth:false},sequence:{useMaxWidth:false}});
function safeCss(value){
 if(/@import|javascript:|expression\s*\(|(?:https?|data|blob):|\\/i.test(value))return false;
 return [...value.matchAll(/url\s*\(([^)]*)\)/gi)].every(m=>/^['"]?#[A-Za-z0-9_.:-]+['"]?$/.test(m[1].trim()));
}
export async function renderDiagram(source){
 const canonical=safeDiagramSource(source);
 const id='rh-diagram-'+(++counter);
 const {svg}=await mermaid.render(id,canonical);
 return sanitizeDiagramSvg(svg);
}
// Validate every descendant, including static SVG symbol definitions used by Mermaid sequence diagrams.
export function sanitizeDiagramSvg(svg){
 if(typeof svg!=='string'||svg.length>1500000)throw Error('图表 SVG 超限');
 const doc=new DOMParser().parseFromString(svg,'image/svg+xml'),root=doc.documentElement;
 if(root.localName!=='svg'||root.namespaceURI!==SVG||doc.querySelector('parsererror'))throw Error('图表 SVG 无效');
 const tags=new Set(['svg','g','path','rect','line','polygon','polyline','circle','ellipse','text','tspan','defs','marker','style','title','desc','use','clipPath','symbol']);
 for(const el of [root,...root.querySelectorAll('*')]){
  if(el.namespaceURI!==SVG||!tags.has(el.localName))throw Error('图表包含不支持的 SVG 元素：'+el.localName);
  if(el.localName==='style'&&!safeCss(el.textContent))throw Error('图表样式不安全');
  for(const a of el.attributes){
   if(/^on/i.test(a.localName)||a.localName==='src'||a.localName==='base'||a.localName==='cursor')throw Error('图表包含不安全属性');
   if(a.localName==='href'&&!/^#[A-Za-z0-9_.:-]+$/.test(a.value))throw Error('图表外部引用被拒绝');
   if((a.localName==='style'||/url\s*\(/i.test(a.value))&&!safeCss(a.value))throw Error('图表样式引用不安全');
  }
 }
 const view=(root.getAttribute('viewBox')||'').trim().split(/\s+/).map(Number);
 if(view.length!==4||view.some(v=>!Number.isFinite(v))||view[2]<=0||view[3]<=0||view[2]>12000||view[3]>12000)throw Error('图表尺寸超限');
 root.setAttribute('width',String(Math.ceil(view[2])));root.setAttribute('height',String(Math.ceil(view[3])));
 root.removeAttribute('style');root.setAttribute('role','img');
 return new XMLSerializer().serializeToString(root);
}
