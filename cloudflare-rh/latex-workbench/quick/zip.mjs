// Bounded ZIP reader/writer: UTF-8 names, stored/deflate, no encryption, ZIP64 or multi-disk.
import {pathOf,validate,LIMIT} from "./policy.mjs";
const U16=0xffff,U32=0xffffffff, MAX_ARCHIVE=LIMIT+2*1024*1024;
const dv=b=>new DataView(b.buffer,b.byteOffset,b.byteLength);
const fail=()=>{throw Error("ZIP 格式无效或不受支持")};
const crcTable=Uint32Array.from({length:256},(_,n)=>{for(let i=0;i<8;i++)n=(n&1)?0xedb88320^(n>>>1):n>>>1;return n>>>0});
export function crc32(bytes){let c=U32;for(const b of bytes)c=crcTable[(c^b)&255]^(c>>>8);return(c^U32)>>>0}
const enc=new TextEncoder(),dec=new TextDecoder("utf-8",{fatal:true});
function same(a,b){return a.length===b.length&&a.every((v,i)=>v===b[i])}
export function inspectZip(bytes){
 if(!(bytes instanceof Uint8Array)||bytes.length<22||bytes.length>MAX_ARCHIVE)fail();
 const d=dv(bytes);let e=-1;
 for(let i=bytes.length-22;i>=Math.max(0,bytes.length-22-U16);i--)if(d.getUint32(i,true)===0x06054b50&&i+22+d.getUint16(i+20,true)===bytes.length){e=i;break}
 if(e<0)fail();
 const count=d.getUint16(e+10,true),size=d.getUint32(e+12,true),start=d.getUint32(e+16,true);
 if(d.getUint16(e+4,true)||d.getUint16(e+6,true)||d.getUint16(e+8,true)!==count||!count||count>1024||start+size!==e)fail();
 let p=start,total=0;const entries=[],seen=new Set(),ranges=[];
 for(let i=0;i<count;i++){
  if(p+46>e||d.getUint32(p,true)!==0x02014b50)fail();
  const flag=d.getUint16(p+8,true),method=d.getUint16(p+10,true),crc=d.getUint32(p+16,true),compressed=d.getUint32(p+20,true),length=d.getUint32(p+24,true),nl=d.getUint16(p+28,true),extra=d.getUint16(p+30,true),comment=d.getUint16(p+32,true),disk=d.getUint16(p+34,true),mode=d.getUint32(p+38,true)>>>16,offset=d.getUint32(p+42,true);
  if(!nl||p+46+nl+extra+comment>e||disk||flag&~0x080e||![0,8].includes(method)||compressed===U32||length===U32||offset===U32||(mode&0xf000)===0xa000)fail();
  const nameBytes=bytes.subarray(p+46,p+46+nl),raw=dec.decode(nameBytes),directory=raw.endsWith("/"),path=pathOf(directory?raw.slice(0,-1):raw);
  p+=46+nl+extra+comment;
  const key=path.toLowerCase();if(seen.has(key))throw Error("ZIP 路径重复："+path);seen.add(key);
  if(offset+30>start||d.getUint32(offset,true)!==0x04034b50||d.getUint16(offset+6,true)!==flag||d.getUint16(offset+8,true)!==method)fail();
  const ln=d.getUint16(offset+26,true),le=d.getUint16(offset+28,true),data=offset+30+ln+le,end=data+compressed;
  if(data>start||end>start||!same(bytes.subarray(offset+30,offset+30+ln),nameBytes))fail();
  if(!(flag&8)&&(d.getUint32(offset+14,true)!==crc||d.getUint32(offset+18,true)!==compressed||d.getUint32(offset+22,true)!==length))fail();
  ranges.push([offset,end]);if(directory){if(length||compressed&&method===0)fail();continue}
  if(method===0&&compressed!==length)fail();total+=length;if(total>LIMIT||entries.length>=512)throw Error("ZIP 解压超过64 MiB或512个文件");
  entries.push({path,method,crc,length,compressed:bytes.subarray(data,end)});
 }
 if(p!==e||!entries.length)fail();ranges.sort((a,b)=>a[0]-b[0]);for(let i=1;i<ranges.length;i++)if(ranges[i][0]<ranges[i-1][1])fail();
 const fileNames=new Set(entries.map(x=>x.path.toLowerCase()));for(const x of entries){const seg=x.path.toLowerCase().split("/");while(seg.length>1){seg.pop();if(fileNames.has(seg.join("/")))throw Error("ZIP 文件与目录冲突")}}
 return entries;
}
export async function unpackZip(bytes){
 const entries=inspectZip(bytes),out=[];
 for(const e of entries){
  let content;
  if(e.method===0)content=e.compressed.slice();
  else{
   if(typeof DecompressionStream!=="function")throw Error("当前浏览器不支持 ZIP 解压");
   const reader=new Blob([e.compressed]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
   content=new Uint8Array(e.length);let n=0;
   try{while(true){const r=await reader.read();if(r.done)break;if(n+r.value.length>content.length){await reader.cancel();throw Error("ZIP 声明大小与解压结果不一致")}content.set(r.value,n);n+=r.value.length}if(n!==e.length)fail()}finally{reader.releaseLock()}
  }
  if(content.length!==e.length||crc32(content)!==e.crc)throw Error("ZIP CRC 校验失败："+e.path);
  out.push({path:e.path,content});
 }
 return out;
}
export function packZip(files,main){
 validate(files,main);const rows=files.map(f=>({name:enc.encode(pathOf(f.path)),content:f.content,crc:crc32(f.content)}));
 let size=22;for(const r of rows)size+=76+2*r.name.length+r.content.length;
 if(size>MAX_ARCHIVE)throw Error("ZIP 超过上限");
 const bytes=new Uint8Array(size),d=dv(bytes);let p=0;
 for(const r of rows){r.offset=p;d.setUint32(p,0x04034b50,true);d.setUint16(p+4,20,true);d.setUint16(p+6,0x800,true);d.setUint16(p+12,0x21,true);d.setUint32(p+14,r.crc,true);d.setUint32(p+18,r.content.length,true);d.setUint32(p+22,r.content.length,true);d.setUint16(p+26,r.name.length,true);bytes.set(r.name,p+30);bytes.set(r.content,p+30+r.name.length);p+=30+r.name.length+r.content.length}
 const start=p;
 for(const r of rows){d.setUint32(p,0x02014b50,true);d.setUint16(p+4,20,true);d.setUint16(p+6,20,true);d.setUint16(p+8,0x800,true);d.setUint16(p+14,0x21,true);d.setUint32(p+16,r.crc,true);d.setUint32(p+20,r.content.length,true);d.setUint32(p+24,r.content.length,true);d.setUint16(p+28,r.name.length,true);d.setUint32(p+42,r.offset,true);bytes.set(r.name,p+46);p+=46+r.name.length}
 d.setUint32(p,0x06054b50,true);d.setUint16(p+8,rows.length,true);d.setUint16(p+10,rows.length,true);d.setUint32(p+12,p-start,true);d.setUint32(p+16,start,true);
 return bytes;
}
