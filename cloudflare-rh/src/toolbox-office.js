// Reflow extracted PDF text into native OOXML, not visual or table reconstruction.
import {generateLocalOffice} from './latex-ai-office-local.js';
const mime={docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',pptx:'application/vnd.openxmlformats-officedocument.presentationml.presentation'};
const fail=m=>{throw Error(m)};
function pieces(s,max){const out=[];let part='';for(const ch of s){if(part.length+ch.length>max){out.push(part);part=''}part+=ch}if(part)out.push(part);return out}
export function pdfOfficeSpec(target,pages){
 if(!Array.isArray(pages)||!pages.length||pages.length>40)fail('页数范围1–40');
 if(pages.some(p=>!Number.isInteger(p.page)||p.page<1||!Array.isArray(p.lines)||p.lines.some(s=>typeof s!=='string')))fail('页文本结构无效');
 if(!pages.some(p=>p.lines.some(s=>s.trim())))fail('没有可提取文字；扫描件需OCR，本工具不提供');
 const clean=pages.map(p=>({page:p.page,lines:p.lines.map(s=>s.replace(/[\u0000-\u001f\ufffe\uffff]/gu,' ').trim()).filter(Boolean)}));
 if(clean.reduce((n,p)=>n+p.lines.reduce((a,s)=>a+s.length,0),0)>40000)fail('文字总量超过4万字符，请减少页数');
 if(target==='docx'){
  const blocks=clean.flatMap(p=>[{kind:'heading',text:'原 PDF 第 '+p.page+' 页'},...(p.lines.length?p.lines.flatMap(s=>pieces(s,1800)).map(text=>({kind:'paragraph',text})):[{kind:'paragraph',text:'（无可提取文字）'}])]);
  if(blocks.length>150)fail('段落超过150，请减少页数');return {title:'PDF 文本重排',blocks,pageNumbers:true};
 }
 if(target==='xlsx'){
  const rows=[['原页码','行序','文字（非表格识别）']];
  for(const p of clean){if(!p.lines.length)rows.push([p.page,0,'（无可提取文字）']);else for(const [i,s] of p.lines.entries())for(const part of pieces(s,480))rows.push([p.page,i+1,part])}
  if(rows.length>200)fail('文字行超过199，请减少页数');return {sheets:[{name:'PDF 文本',rows}]};
 }
 if(target==='pptx'){
  const slides=[];
  for(const p of clean){const chunks=p.lines.flatMap(s=>pieces(s,60));if(!chunks.length)chunks.push('（无可提取文字）');for(let i=0;i<chunks.length;i+=3)slides.push({title:'原 PDF 第 '+p.page+' 页 · '+(Math.floor(i/3)+1),bullets:chunks.slice(i,i+3)})}
  if(slides.length>30)fail('重排后超过30张幻灯片，请减少页数');return {title:'PDF 文本重排',slides};
 }
 fail('未知 Office 格式');
}
export function pdfOffice(target,pages){
 const result=generateLocalOffice(target,pdfOfficeSpec(target,pages));
 return {blob:new Blob([result.bytes],{type:mime[target]}),name:'rhmath-pdf-text.'+target};
}
