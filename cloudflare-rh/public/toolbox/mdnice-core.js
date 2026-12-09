// SPDX-License-Identifier: MIT
import {normalizeStyle,parseArticleCss} from './mdnice-library.js';
// Accept only HTML produced by the existing allowlist Markdown renderer.
const THEMES=Object.freeze({classic:['#244b40','#eff6f3'],blue:['#244c80','#edf4fc'],ink:['#222222','#f3f3f3'],green:['#356345','#edf5ec'],warm:['#86532c','#fcf2e4'],purple:['#684b8c','#f4effb'],slate:['#38566a','#eef3f6'],rose:['#8e3f63','#f9edf2']});
export function validateOrigin(config,mainOrigin){
 if(config?.enabled!==true||typeof config.origin!=='string')return null;
 try{const u=new URL(config.origin);if(u.protocol!=='https:'||u.origin===mainOrigin||u.username||u.password||u.pathname!=='/'||u.search||u.hash||u.port)return null;return u.origin+'/'}catch{return null}
}
export function safeRasterData(value){
 if(typeof value!=='string'||value.length>36000)return null;
 return /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value)?value:null;
}
export function safeArticleLink(value){
 if(typeof value!=='string'||value.length>2048)return null;
 try{const u=new URL(value);return ['https:','http:'].includes(u.protocol)&&!u.username&&!u.password?u.href:null}catch{return null}
}
export function themeHtml(body,theme,custom){
 if(typeof body!=='string'||body.length>2000000)throw Error('输出超限');
 if(!Object.hasOwn(THEMES,theme))throw Error('无效主题');
 const style=normalizeStyle(custom);const [baseAccent,bg]=THEMES[theme];const accent=style.accent||baseAccent;
 const styles={h1:'font-size:26px',h2:'font-size:21px',h3:'font-size:18px',h4:'font-size:16px',h5:'font-size:15px',h6:'font-size:14px',p:'margin:12px 0;line-height:'+style.line,blockquote:'margin:14px 0;padding:10px 14px;border-left:4px solid '+accent+';background:'+bg,pre:'white-space:pre-wrap;background:'+bg+';padding:12px;border-radius:6px;overflow-wrap:anywhere',code:'font-family:monospace',table:'border-collapse:collapse;max-width:100%',th:'padding:8px;border:1px solid #aaa;background:'+bg,td:'padding:8px;border:1px solid #aaa',hr:'border:0;border-top:1px solid #aaa',li:'margin:6px 0'};
 for(const h of ['h1','h2','h3','h4','h5','h6'])styles[h]+=';color:'+accent+';margin:20px 0 10px;line-height:1.35';
 const overrides=parseArticleCss(style.css??'');
 for(const [tag,decl] of Object.entries(overrides))styles[tag]=[styles[tag],...Object.entries(decl).map(([k,v])=>k+':'+v)].filter(Boolean).join(';');
 const colors={comment:'#55705d',keyword:'#8250df',string:'#146347',number:'#9a4a00',function:'#234e9b',operator:'#73407d',punctuation:'#626262'};
 const highlighted=body.replace(/<span class="token ([a-z]+)">/g,(m,t)=>Object.hasOwn(colors,t)?'<span style="color:'+colors[t]+'">':m);
 const styled=highlighted.replace(/<(h[1-6]|p|blockquote|pre|code|table|th|td|hr|li|a|strong|em)( [^<>]*?)?>/g,(whole,tag,attrs='')=>{
  if(!Object.hasOwn(styles,tag))return whole;
  // Only trusted parser output is accepted; leave any pre-existing inline styles unchanged.
  if(/\sstyle=/.test(attrs))return whole;
  return '<'+tag+attrs+' style="'+styles[tag]+'">';
 });
 return '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; img-src data:"><title>RHMath 排版文档</title></head><body><section style="max-width:'+style.width+'px;margin:auto;padding:14px;font:'+style.font+'px/'+style.line+' system-ui,sans-serif;color:#222;background:#fff;overflow-wrap:anywhere">'+styled+'</section></body></html>';
}
