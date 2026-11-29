// 使用真实样例源码与模拟浏览器验证 ZIP；不等价于真实浏览器 WASM 编译验收。
import {readFile} from "node:fs/promises";
function encode(s){return Uint8Array.from(encodeURIComponent(s).replace(/%([0-9A-F]{2})/g,(_,h)=>String.fromCharCode(parseInt(h,16))),c=>c.charCodeAt(0));}
function decode(b){return decodeURIComponent(Array.from(b,x=>"%"+x.toString(16).padStart(2,"0")).join(""));}
async function checkZip(src,files,mode){
  const controls=[],requested=[],downloads=[];
  let archived,released=false;
  const el=tag=>({tag,textContent:"",disabled:false,addEventListener(k,f){this[k]=f},setAttribute(){},click(){downloads.push(this.download)},remove(){}});
  const document={getElementById:id=>el(id),querySelector:()=>({closest:()=>({before:(...items)=>controls.push(...items)})}),createElement:el,body:{append(){}}};
  const fetcher=async(path,opts)=>{requested.push(path);if(opts.redirect!=="error"||opts.credentials!=="same-origin")throw Error("非预期请求方式");const name=path.split("/latex/examples/")[1];const bad=mode==="html"&&name==="sections/proof.tex";const missing=mode==="missing"&&name==="references.bib";return {ok:!missing,headers:{get:()=>bad?"text/html":"text/plain"},arrayBuffer:async()=>encode(bad?"<html>oops":files[name]).buffer}};
  const url={createObjectURL:b=>{archived=b.parts[0];return "blob:test"},revokeObjectURL:()=>{released=true}};
  const BlobMock=class{constructor(parts){this.parts=parts}};
  const Decoder=class{decode(b){return decode(b)}};
  new Function("document","location","fetch","URL","Blob","AbortSignal","TextDecoder","setTimeout",src)(document,{origin:"https://rhmath.pages.dev"},fetcher,url,BlobMock,{timeout:()=>null},Decoder,f=>f());
  if(controls.length!==2)throw Error("按钮或状态节点缺失");await controls[0].click();
  if(mode!=="ok"){if(archived||downloads.length||!controls[1].textContent.includes("逐个下载")||controls[0].disabled)throw Error("异常响应未被拒绝");return;}
  if(downloads[0]!=="rhmath-latex-acceptance.zip"||!released||controls[0].disabled||requested.length!==3)throw Error("下载生命周期不完整");
  const v=new DataView(archived.buffer),end=archived.length-22;
  if(v.getUint32(end,true)!==0x06054b50||v.getUint16(end+10,true)!==3)throw Error("ZIP 结束记录无效");
  let p=v.getUint32(end+16,true);const restored={};
  for(let i=0;i<v.getUint16(end+10,true);i++){
    if(v.getUint32(p,true)!==0x02014b50)throw Error("ZIP 中央目录无效");
    const n=v.getUint16(p+28,true),name=decode(archived.slice(p+46,p+46+n)),off=v.getUint32(p+42,true),size=v.getUint32(p+24,true);
    if(v.getUint32(off,true)!==0x04034b50)throw Error("ZIP 本地头无效");
    const bytes=archived.slice(off+30+n,off+30+n+size);
    let crc=0xffffffff;for(const b of bytes){crc^=b;for(let k=0;k<8;k++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}
    if(((crc^0xffffffff)>>>0)!==v.getUint32(p+16,true))throw Error("CRC32 不一致");
    restored[name]=decode(bytes);p+=46+n;
  }
  if(p!==end)throw Error("中央目录长度不一致");for(const n of Object.keys(files)){if(restored[n]!==files[n])throw Error("工程内容不一致："+n)}
}
const base=new URL("../cloudflare-rh/public/latex/",import.meta.url);
const source=await readFile(new URL("workbench.js",base),"utf8");
const files={};for(const name of ["main.tex","sections/proof.tex","references.bib"])files[name]=await readFile(new URL("examples/"+name,base),"utf8");
for(const mode of ["ok","html","missing"])await checkZip(source,files,mode);
console.log("LaTeX ZIP regression: 3/3 passed (mock browser, not WASM compilation)");
