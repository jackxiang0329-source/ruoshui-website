import assert from 'node:assert/strict';
import {renderFormulaSvg,formulaPng,articleFormulaSvg,articleClipboardText,publicationReport,publicationWarnings} from '../cloudflare-rh/public/toolbox/mdnice-formula.js';
// 模拟 DOM 与 MathJax 输出：测试独立安全、排队与导出契约，不代替真实浏览器排版。
let checks=0;
const eq=(a,b)=>{assert.deepEqual(a,b);checks++};
const ok=x=>{assert.ok(x);checks++};
const rejects=async(f,re)=>{await assert.rejects(f,re);checks++};
const throws=(f,re)=>{assert.throws(f,re);checks++};
const SVG='http://www.w3.org/2000/svg';
class Element{
 constructor(tag,attrs={},children=[],ns=SVG){this.localName=tag;this.tagName=tag.toUpperCase();this.namespaceURI=ns;this.nodeType=1;this.attrs=new Map(Object.entries(attrs));this.childNodes=children;this.children=children}
 get attributes(){return [...this.attrs].map(([name,value])=>({name,value}))}
 getAttribute(name){return this.attrs.get(name)??null}
 setAttribute(name,value){this.attrs.set(name,String(value))}
 removeAttribute(name){this.attrs.delete(name)}
 append(...children){this.childNodes.push(...children)}
 replaceChildren(...children){this.childNodes=children;this.children=children}
 replaceWith(node){this.replacement=node}
 get outerHTML(){return '<'+this.localName+' '+this.attributes.map(a=>a.name+'="'+a.value+'"').join(' ')+'>'+this.childNodes.map(n=>n.outerHTML??n.textContent??'').join('')+'</'+this.localName+'>'}
}
let calls=0,active=0,peak=0,loads=0;
const canvas={getContext:()=>({fillRect(){},drawImage(){}}),toDataURL:()=> 'data:image/png;base64,AAAA'};
globalThis.document={createElementNS:(ns,name)=>new Element(name,{},[],ns),createTextNode:text=>({nodeType:3,textContent:text}),createElement:name=>name==='canvas'?canvas:{},head:{append(script){loads++;ok(script.src.endsWith('/mdnice-mathjax.js'));globalThis.MathJax.startup.promise=Promise.resolve();globalThis.MathJax.tex2svgPromise=async tex=>{calls++;active++;peak=Math.max(peak,active);await Promise.resolve();active--;let child=new Element('path',{d:'M0 0','onclick':'evil',href:'https://invalid.example'});if(tex==='unsafe')child=new Element('script');if(tex==='badfill')child.setAttribute('fill','url(https://invalid.example)');const svg=new Element('svg',{viewBox:tex==='huge'?'0 0 1000001 1':'0 0 500 100'},[child]);return {querySelector:q=>q==='svg'?svg:tex==='badmath'?{}:null}};script.onload()}}};
globalThis.XMLSerializer=class{serializeToString(node){return node.outerHTML}};
for(const tex of ['',null,'x'.repeat(2001),'\\require{html}','\\href{https://example.org}{x}'])await rejects(()=>renderFormulaSvg(tex),/LaTeX|不支持/);
eq(loads,0);
const [a,b]=await Promise.all([renderFormulaSvg('x'),renderFormulaSvg('y')]);
eq(loads,1);eq(peak,1);eq(calls,2);ok(a.includes('width="10"'));ok(b.includes('height="2"'));ok(!a.includes('onclick'));ok(!a.includes('href='));
await rejects(()=>renderFormulaSvg('unsafe'),/不支持的 SVG/);await rejects(()=>renderFormulaSvg('badfill'),/不安全/);await rejects(()=>renderFormulaSvg('huge'),/尺寸超限/);await rejects(()=>renderFormulaSvg('badmath'),/解析失败/);ok((await renderFormulaSvg('z')).includes('aria-label="z"'));
let dimensions=[4096,4096];globalThis.Image=class{get naturalWidth(){return dimensions[0]}get naturalHeight(){return dimensions[1]}async decode(){}};
eq(await formulaPng(a),'data:image/png;base64,AAAA');ok(canvas.width<=2048&&canvas.height<=2048);ok(canvas.width*canvas.height<=2000000);
dimensions=[4097,1];await rejects(()=>formulaPng(a),/尺寸无效/);await rejects(()=>formulaPng('x'.repeat(1000001)),/超限/);
const makeFormula=(tex,display='1')=>new Element('span',{'data-rh-formula':tex,'data-rh-display':display,'data-rh-math-error':'1'});
let formulas=[],images=[],blocked=[],links=[],tables=[],breaks=[];
let last;
globalThis.DOMParser=class{parseFromString(){const map={'[data-rh-formula][data-rh-display]':formulas,'[data-rh-math-error]':formulas,'[data-rh-blocked-image]':blocked,'a[href]':links,table:tables,img:images,br:breaks};last={body:{querySelectorAll:s=>map[s]??[],get textContent(){return [...formulas,...images,...breaks].map(x=>x.replacement?.textContent??'').join('')}},createElement:n=>new Element(n),createTextNode:t=>({textContent:t}),documentElement:{get outerHTML(){return formulas.map(x=>x.outerHTML).join('')}}};return last}};
formulas=[makeFormula('x'),makeFormula('x'),makeFormula('x','0')];let converted=0,progress=[];
const result=await articleFormulaSvg('fixture',{convert:async()=>{converted++;return a},onProgress:(i,n)=>progress.push([i,n])});
eq(result.count,3);eq(converted,2);eq(progress,[[1,3],[2,3],[3,3]]);ok(!result.html.includes('data-rh-math-error'));ok(formulas.every(f=>f.childNodes[0].alt==='x'));
formulas=[makeFormula('x')];await rejects(()=>articleFormulaSvg('fixture',{isCurrent:()=>false}),/取消转换/);
let current=true;await rejects(()=>articleFormulaSvg('fixture',{isCurrent:()=>current,convert:async()=>{current=false;return a}}),/取消转换/);
await rejects(()=>articleFormulaSvg('fixture',{convert:async()=>{throw Error('synthetic failure')}}),/第 1 条公式转换失败/);
formulas=Array.from({length:41},()=>makeFormula('x'));await rejects(()=>articleFormulaSvg('fixture'),/最多转换40/);
formulas=[];await rejects(()=>articleFormulaSvg('fixture'),/没有可识别/);await rejects(()=>articleFormulaSvg('fixture',{format:'jpeg'}),/不支持/);
formulas=[makeFormula('x')];images=[new Element('img',{src:'data:image/png;base64,AAAA'}),new Element('img',{src:'data:image/svg+xml;charset=utf-8,a'}),new Element('img',{src:'https://example.org/a'})];images[0].alt='图片说明';blocked=[{}];links=[{}];tables=[{}];
const report=publicationReport('中文');eq(report,{bytes:6,formulas:1,invalidMath:1,raster:1,svg:1,otherImages:1,blockedImages:1,links:1,tables:1});eq(publicationWarnings(report,'wechat').length,8);eq(publicationWarnings(report,'generic').length,7);eq(publicationWarnings({},'generic').length,1);throws(()=>publicationReport(' '),/无效/);
const plain=articleClipboardText('fixture');ok(plain.includes('x'));ok(plain.includes('图片说明'));ok(plain.includes('[图片]'));
console.log('公式导出及发布诊断：'+checks+' 项真实 Node 断言通过（模拟 DOM/MathJax/Canvas）');
