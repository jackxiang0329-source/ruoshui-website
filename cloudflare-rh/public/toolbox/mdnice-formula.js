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

// Rasterize only SVG produced by the local, bounded formula renderer.
export async function formulaPng(svg){
 if(typeof svg!=='string'||svg.length>1000000)throw Error('公式 SVG 超限');
 let image=new Image();
 const url=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'}));
 try{
  image.src=url;
  try{await image.decode()}catch{
   // Retry the same locally generated bounded SVG, never fetch remote resources.
   image=new Image();image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
   try{await image.decode()}catch{throw Error('公式 SVG 无法解码')}
  }
  const w=image.naturalWidth,h=image.naturalHeight;
  if(!w||!h||w>4096||h>4096)throw Error('公式图像尺寸无效');
  const scale=Math.min(2,2048/w,2048/h,Math.sqrt(2000000/(w*h)));
  const canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.floor(w*scale));canvas.height=Math.max(1,Math.floor(h*scale));
  const ctx=canvas.getContext('2d');if(!ctx)throw Error('本机 Canvas 不可用');
  ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.drawImage(image,0,0,canvas.width,canvas.height);
  const data=canvas.toDataURL('image/png');
  if(!data.startsWith('data:image/png;base64,')||data.length>2000000)throw Error('PNG 公式图像超限');
  return data;
 }finally{URL.revokeObjectURL(url)}
}

// Plain-text clipboard preserves image alternatives instead of silently dropping formulas.
export function articleClipboardText(html){
 if(typeof html!=='string'||html.length>8000000)throw Error('文章超限');
 const doc=new DOMParser().parseFromString(html,'text/html');
 for(const formula of doc.body.querySelectorAll('[data-rh-formula][data-rh-display]')){
  const tex=formula.getAttribute('data-rh-formula')||'';
  formula.replaceWith(doc.createTextNode(formula.getAttribute('data-rh-display')==='1'?'\n'+tex+'\n':tex));
 }
 for(const img of doc.body.querySelectorAll('img'))img.replaceWith(doc.createTextNode(img.alt||'[图片]'));
 for(const br of doc.body.querySelectorAll('br'))br.replaceWith(doc.createTextNode('\n'));
 for(const row of doc.body.querySelectorAll('tr')){
  const cells=Array.from(row.children).filter(el=>['TD','TH'].includes(el.tagName));
  for(const cell of cells.slice(0,-1))cell.append(doc.createTextNode('\t'));
 }
 for(const block of doc.body.querySelectorAll('h1,h2,h3,h4,h5,h6,p,li,pre,blockquote,tr,div'))block.append(doc.createTextNode('\n'));
 return doc.body.textContent.trim();
}

// Transform only trusted, parser-produced formula wrappers; never scan raw Markdown with regex.
// Export is atomic: any failed formula prevents an incomplete SVG publication.
export async function articleFormulaSvg(html,{isCurrent=()=>true,onProgress=()=>{},convert=renderFormulaSvg,format='svg'}={}){
 if(!['svg','png'].includes(format))throw Error('不支持的公式图片格式');
 if(typeof html!=='string'||html.length>2000000)throw Error('文章超限');
 const doc=new DOMParser().parseFromString(html,'text/html');
 const nodes=Array.from(doc.body.querySelectorAll('[data-rh-formula][data-rh-display]'));
 if(!nodes.length)throw Error('文章中没有可识别的数学公式');
 if(nodes.length>40)throw Error('单次最多转换40条公式');
 const cache=new Map();let size=0;
 for(let i=0;i<nodes.length;i++){
  if(!isCurrent())throw Error('文章已变化，取消转换');
  const n=nodes[i],tex=n.getAttribute('data-rh-formula'),display=n.getAttribute('data-rh-display')==='1',key=JSON.stringify([tex,display]);
  let uri=cache.get(key);
  if(!uri){try{const svg=await convert(tex,display);if(!isCurrent())throw Error('文章已变化，取消转换');uri=format==='png'?await formulaPng(svg):'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg)}catch(e){throw Error('第 '+(i+1)+' 条公式转换失败：'+e.message)}cache.set(key,uri)}
  if(!isCurrent())throw Error('文章已变化，取消转换');
  size+=uri.length;if(size>6000000)throw Error('公式图片总大小超限');
  const image=doc.createElement('img');image.src=uri;image.alt=tex;
  image.setAttribute('style',display?'display:block;max-width:100%;height:auto;margin:12px auto':'display:inline-block;max-width:100%;height:auto;vertical-align:middle');
  n.replaceChildren(image);n.removeAttribute('data-rh-formula');n.removeAttribute('data-rh-display');n.removeAttribute('data-rh-math-error');
  onProgress(i+1,nodes.length);
 }
 if(!isCurrent())throw Error('文章已变化，取消转换');
 const output='<!doctype html>'+doc.documentElement.outerHTML;
 if(output.length>8000000)throw Error('文章导出超限');return {html:output,count:nodes.length,format};
}

// Publication diagnostics inspect only locally generated HTML, never fetch external resources.
export function publicationReport(html){
 if(typeof html!=='string'||!html.trim()||html.length>8000000)throw Error('发布内容无效或超限');
 const doc=new DOMParser().parseFromString(html,'text/html'),body=doc.body;
 const count=selector=>body.querySelectorAll(selector).length;
 const report={bytes:new TextEncoder().encode(html).byteLength,formulas:count('[data-rh-formula][data-rh-display]'),invalidMath:count('[data-rh-math-error]'),raster:0,svg:0,otherImages:0,blockedImages:count('[data-rh-blocked-image]'),links:count('a[href]'),tables:count('table')};
 for(const img of body.querySelectorAll('img')){
  const src=img.getAttribute('src')||'';
  if(/^data:image\/(?:png|jpeg|webp);base64,/i.test(src))report.raster++;
  else if(/^data:image\/svg\+xml(?:;[^,]*)?,/i.test(src))report.svg++;
  else report.otherImages++;
 }
 return report;
}
export function publicationWarnings(report,profile){
 const warnings=[];
 if(report.invalidMath)warnings.push('有 '+report.invalidMath+' 条公式未能正常排版，请先修正 LaTeX。');
 if(report.formulas)warnings.push('有 '+report.formulas+' 条原始公式，目标平台可能过滤 MathML；可先转换 PNG。');
 if(report.svg)warnings.push('有 '+report.svg+' 张 SVG 图片，目标平台可能过滤内嵌 SVG。');
 if(report.raster)warnings.push('有 '+report.raster+' 张内嵌位图，目标平台可能要求单独上传图片。');
 if(report.blockedImages||report.otherImages)warnings.push('有 '+(report.blockedImages+report.otherImages)+' 张非本机图片未确认可用，请核对。');
 if(report.tables)warnings.push('含表格，请检查目标平台表格样式与手机宽度。');
 if(profile==='wechat'&&report.links)warnings.push('含可点击链接，请核对微信编辑器是否保留。');
 warnings.push('本机检查不能保证目标平台保留样式、图片或公式；粘贴后必须核对。');
 return warnings;
}
