// SPDX-License-Identifier: MIT
// MathJax is a pinned, same-origin, on-demand asset. No remote formula service.
let ready;
async function engine(){
 if(!ready)ready=(async()=>{
  if(globalThis.MathJax)throw Error('公式引擎命名空间已被占用');
  globalThis.MathJax={startup:{typeset:false},tex:{packages:['base','ams'],maxBuffer:4096,maxMacros:500},svg:{fontCache:'none'},options:{enableMenu:false}};
  await new Promise((resolve,reject)=>{const script=document.createElement('script');script.src=new URL('./mdnice-mathjax.js',import.meta.url).href;script.onload=resolve;script.onerror=()=>reject(Error('本机公式引擎加载失败'));document.head.append(script)});
  const mj=globalThis.MathJax;await mj.startup.promise;
  if(typeof mj.tex2svgPromise!=='function')throw Error('公式引擎未就绪');return mj;
 })();
 return ready;
}
const SVG='http://www.w3.org/2000/svg';
const tags=new Set(['svg','g','path','rect','line','polygon','polyline','circle','ellipse','text']);
const attrs=new Set(['viewBox','d','transform','stroke','fill','stroke-width','stroke-linecap','stroke-linejoin','x','y','x1','x2','y1','y2','cx','cy','r','rx','ry','width','height','points','font-size','font-family','text-anchor','dominant-baseline','opacity']);
function sanitize(node,state={count:0},depth=0){
 if(++state.count>12000||depth>80)throw Error('公式 SVG 结构超限');
 if(node.namespaceURI!==SVG||!tags.has(node.localName))throw Error('公式包含不支持的 SVG 元素');
 const out=document.createElementNS(SVG,node.localName);
 for(const attr of node.attributes){
  if(!attrs.has(attr.name))continue;
  if(attr.value.length>100000||/[<>"'\\]/.test(attr.value)||/url\s*\(|javascript:|data:/i.test(attr.value))throw Error('不安全的 SVG 属性');
  out.setAttribute(attr.name,attr.value);
 }
 for(const child of node.childNodes){
  if(child.nodeType===1)out.append(sanitize(child,state,depth+1));
  else if(child.nodeType===3&&node.localName==='text')out.append(document.createTextNode(child.textContent));
 }
 return out;
}
async function renderFormulaSvgInternal(tex,display=true){
 if(typeof tex!=='string'||!tex.trim()||tex.length>2000)throw Error('请输入 1—2000 字符的 LaTeX 公式');
 if(/\\(?:require|autoload|def|gdef|edef|xdef|newcommand|renewcommand|let|csname|htmlClass|htmlStyle|htmlId|href|style|class|cssId|unicode|includegraphics)\b/i.test(tex))throw Error('公式含不支持的命令');
 const mj=await engine();const node=await mj.tex2svgPromise(tex,{display:!!display});
 if(node.querySelector('[data-mml-node="merror"],mjx-merror'))throw Error('LaTeX 公式解析失败');
 const svg=node.querySelector('svg');if(!svg)throw Error('公式无 SVG 输出');
 const out=sanitize(svg),view=out.getAttribute('viewBox')?.trim().split(/\s+/).map(Number);
 if(!view||view.length!==4||view.some(n=>!Number.isFinite(n))||view[2]<=0||view[3]<=0||view[2]>1e6||view[3]>1e6)throw Error('公式尺寸超限');
 const factor=Math.min(0.02,4096/view[2],4096/view[3]);
 out.setAttribute('width',String(Math.max(1,Math.ceil(view[2]*factor))));out.setAttribute('height',String(Math.max(1,Math.ceil(view[3]*factor))));
 out.setAttribute('color','#111');out.setAttribute('role','img');out.setAttribute('aria-label',tex);
 const result=new XMLSerializer().serializeToString(out);
 if(result.length>1000000)throw Error('SVG 输出超限');return result;
}

// Serialize access to the single mutable MathJax document. A failure must not poison the queue.
let queue=Promise.resolve();
export function renderFormulaSvg(tex,display=true){
 const task=queue.then(()=>renderFormulaSvgInternal(tex,display));queue=task.catch(()=>{});return task;
}

// Transform only trusted, parser-produced formula wrappers; never scan raw Markdown with regex.
// Export is atomic: any failed formula prevents an incomplete SVG publication.
export async function articleFormulaSvg(html,{isCurrent=()=>true,onProgress=()=>{},convert=renderFormulaSvg}={}){
 if(typeof html!=='string'||html.length>2000000)throw Error('文章超限');
 const doc=new DOMParser().parseFromString(html,'text/html');
 const nodes=Array.from(doc.body.querySelectorAll('[data-rh-formula][data-rh-display]'));
 if(!nodes.length)throw Error('文章中没有可识别的数学公式');
 if(nodes.length>40)throw Error('单次最多转换40条公式');
 const cache=new Map();let size=0;
 for(let i=0;i<nodes.length;i++){
  if(!isCurrent())throw Error('文章已变化，取消转换');
  const n=nodes[i],tex=n.getAttribute('data-rh-formula'),display=n.getAttribute('data-rh-display')==='1',key=JSON.stringify([tex,display]);
  let svg=cache.get(key);
  if(!svg){try{svg=await convert(tex,display)}catch(e){throw Error('第 '+(i+1)+' 条公式转换失败：'+e.message)}cache.set(key,svg)}
  if(!isCurrent())throw Error('文章已变化，取消转换');
  const uri='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
  size+=uri.length;if(size>6000000)throw Error('公式图片总大小超限');
  const image=doc.createElement('img');image.src=uri;image.alt=tex;
  image.setAttribute('style',display?'display:block;max-width:100%;height:auto;margin:12px auto':'display:inline-block;max-width:100%;height:auto;vertical-align:middle');
  n.replaceChildren(image);n.removeAttribute('data-rh-formula');n.removeAttribute('data-rh-display');
  onProgress(i+1,nodes.length);
 }
 const output='<!doctype html>'+doc.documentElement.outerHTML;
 if(output.length>8000000)throw Error('文章导出超限');return {html:output,count:nodes.length};
}
