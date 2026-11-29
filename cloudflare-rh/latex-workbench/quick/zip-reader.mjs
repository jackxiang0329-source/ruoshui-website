// Shared bounded ZIP reader for both RHMath workbenches. No disk access and no extraction outside memory.
// Standard UTF-8 filenames, stored and deflate only. Reject ZIP64, encryption, links and overlapping entries.
const crcTable=Uint32Array.from({length:256},(_,i)=>{let n=i;for(let k=0;k<8;k++)n=(n>>>1)^((n&1)?0xedb88320:0);return n>>>0});
export function zipCrc32(bytes){
 let crc=0xffffffff;
 for(const b of bytes)crc=(crc>>>8)^crcTable[(crc^b)&255];
 return (crc^0xffffffff)>>>0;
}
export function inspectArchive(bytes,{maxArchive,maxBytes,maxFiles,pathOf}){
 const invalid=()=>{throw Error('ZIP 结构无效或格式不受支持。')};
 if(!(bytes instanceof Uint8Array)||bytes.length<22||bytes.length>maxArchive)invalid();
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),u16=o=>view.getUint16(o,true),u32=o=>view.getUint32(o,true);
 let end=-1;
 for(let i=bytes.length-22;i>=Math.max(0,bytes.length-22-65535);i--)if(u32(i)===0x06054b50&&i+22+u16(i+20)===bytes.length){end=i;break}
 if(end<0)invalid();
 const count=u16(end+10),start=u32(end+16),centralSize=u32(end+12);
 if(!count||count>maxFiles+512||u16(end+4)||u16(end+6)||u16(end+8)!==count||start+centralSize!==end)invalid();
 const names=new Map(),ranges=[],files=[],decoder=new TextDecoder('utf-8',{fatal:true});let p=start,total=0;
 for(let i=0;i<count;i++){
  if(p+46>end||u32(p)!==0x02014b50)invalid();
  const flags=u16(p+8),method=u16(p+10),crc=u32(p+16),packed=u32(p+20),size=u32(p+24),nl=u16(p+28),xl=u16(p+30),cl=u16(p+32),offset=u32(p+42);
  const unixType=(u32(p+38)>>>16)&0xf000;
  if(!nl||p+46+nl+xl+cl>end||u16(p+34)||flags&~0x080e||![0,8].includes(method)||[packed,size,offset].includes(0xffffffff)||![0,0x4000,0x8000].includes(unixType))invalid();
  const nameBytes=bytes.subarray(p+46,p+46+nl),raw=decoder.decode(nameBytes),dir=raw.endsWith('/'),name=pathOf(dir?raw.slice(0,-1):raw),key=name.toLowerCase();
  if(names.has(key))throw Error('ZIP 路径重复：'+name);names.set(key,dir);
  if((unixType===0x4000&&!dir)||(unixType===0x8000&&dir))invalid();
  p+=46+nl+xl+cl;
  if(offset+30>start||u32(offset)!==0x04034b50||u16(offset+6)!==flags||u16(offset+8)!==method||u16(offset+26)!==nl)invalid();
  const data=offset+30+nl+u16(offset+28),finish=data+packed;
  if(data>start||finish>start||!nameBytes.every((v,k)=>v===bytes[offset+30+k]))invalid();
  let recordEnd=finish;
  if(flags&8){
   const descriptorMatches=q=>q+12<=start&&u32(q)===crc&&u32(q+4)===packed&&u32(q+8)===size;
   if(finish+16<=start&&u32(finish)===0x08074b50&&descriptorMatches(finish+4))recordEnd=finish+16;
   else if(descriptorMatches(finish))recordEnd=finish+12;
   else invalid();
  }else if(u32(offset+14)!==crc||u32(offset+18)!==packed||u32(offset+22)!==size)invalid();
  ranges.push([offset,recordEnd]);
  if(method===0&&packed!==size)invalid();
  if(dir){if(size!==0||crc!==0)invalid();continue}
  total+=size;if(total>maxBytes||files.length>=maxFiles)throw Error('ZIP 解压大小或文件数量超限。');
  files.push({name,method,crc,size,compressed:bytes.subarray(data,finish)});
 }
 if(p!==end||!files.length)invalid();
 ranges.sort((a,b)=>a[0]-b[0]);for(let i=1;i<ranges.length;i++)if(ranges[i][0]<ranges[i-1][1])invalid();
 for(const name of names.keys()){let q=name;while(q.includes('/')){q=q.slice(0,q.lastIndexOf('/'));if(names.get(q)===false)throw Error('ZIP 文件与目录路径冲突：'+q)}}
 return files;
}
export async function extractArchive(entries){
 const out=[];
 for(const e of entries){
  let data;
  if(e.method===0)data=e.compressed.slice();
  else{
   if(typeof DecompressionStream!=='function')throw Error('浏览器不支持此 ZIP 解压方式，请更新浏览器或使用无压缩 ZIP。');
   let stream;
   try{stream=new Blob([e.compressed]).stream().pipeThrough(new DecompressionStream('deflate-raw'))}catch{throw Error('浏览器不支持 deflate ZIP；请使用无压缩 ZIP。')}
   const reader=stream.getReader();data=new Uint8Array(e.size);let offset=0;
   try{for(;;){const next=await reader.read();if(next.done)break;if(offset+next.value.byteLength>data.byteLength){await reader.cancel();throw Error('ZIP 实际解压长度超限：'+e.name)}data.set(next.value,offset);offset+=next.value.byteLength}if(offset!==e.size)throw Error('ZIP 解压长度不一致：'+e.name)}
   finally{reader.releaseLock()}
  }
  if(data.length!==e.size||zipCrc32(data)!==e.crc)throw Error('ZIP CRC 校验失败：'+e.name);
  out.push([e.name,data]);
 }
 return out;
}
