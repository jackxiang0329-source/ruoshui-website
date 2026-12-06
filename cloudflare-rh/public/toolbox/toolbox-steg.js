// Local, interoperable within RHMath only. AES-GCM authenticates the payload;
// hiding is fragile under editing/re-encoding and is not a guarantee of secrecy.
const fail=m=>{throw Error(m)},utf8=new TextEncoder(),decode=new TextDecoder('utf-8',{fatal:true});
const magic=Uint8Array.of(82,72,83,1),head=36,max=131072;
async function key(pass,salt){
 if(typeof pass!=='string'||pass.length<12||pass.length>256)fail('口令须为12–256字符');
 const material=await crypto.subtle.importKey('raw',utf8.encode(pass),'PBKDF2',false,['deriveKey']);
 return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:210000},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
export async function seal(bytes,pass,kind=0){
 if(!(bytes instanceof Uint8Array)||!bytes.length||bytes.length>max||![0,1].includes(kind))fail('负载大小或类型无效');
 const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12)),header=new Uint8Array(head);
 header.set(magic);header[4]=kind;header.set(salt,5);header.set(iv,21);
 // Three-byte big-endian ciphertext length, including authentication tag.
 const n=bytes.length+16;header[33]=n>>>16;header[34]=(n>>>8)&255;header[35]=n&255;
 const cipher=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:header},await key(pass,salt),bytes));
 const packet=new Uint8Array(head+cipher.length);packet.set(header);packet.set(cipher,head);return packet;
}
function packetSize(h){
 if(h.length<head||!magic.every((v,i)=>h[i]===v)||![0,1].includes(h[4]))fail('没有可识别的若水隐写数据');
 const n=h[33]*65536+h[34]*256+h[35];if(n<17||n>max+16)fail('负载长度无效');
 return head+n;
}
export async function unseal(packet,pass){
 if(!(packet instanceof Uint8Array)||packetSize(packet)!==packet.length)fail('隐写数据不完整');
 const h=packet.slice(0,head),iv=h.slice(21,33);
 try{return {kind:h[4],bytes:new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:h},await key(pass,h.slice(5,21)),packet.slice(head)))}}
 catch{fail('口令不正确或隐写数据已损坏')}
}
const start='\u2063\u2063\u2063',end='\u2064\u2064\u2064',zero='\u200b',one='\u200c',reserved=/[\u2063\u2064\u200b\u200c]/u;
export async function textHide(carrier,message,pass){
 if(typeof carrier!=='string'||!carrier.trim()||carrier.length>60000||reserved.test(carrier))fail('载体须为1–60000字符且不含本工具控制字符');
 const bytes=utf8.encode(String(message));if(!bytes.length||bytes.length>4000)fail('秘密文本最多4000 UTF-8字节');
 const packet=await seal(bytes,pass),bits=Array.from(packet,b=>b.toString(2).padStart(8,'0').replace(/0/g,zero).replace(/1/g,one)).join('');
 return carrier+start+bits+end;
}
export async function textReveal(value,pass){
 if(typeof value!=='string'||value.length>100000)fail('文本超限');
 const pos=value.indexOf(start);if(pos<1||!value.endsWith(end)||reserved.test(value.slice(0,pos)))fail('没有完整隐写标记');
 const bits=value.slice(pos+start.length,-end.length);
 if(!bits.length||bits.length%8||bits.length>(head+4016)*8||/[^\u200b\u200c]/u.test(bits))fail('隐写数据不完整');
 const packet=new Uint8Array(bits.length/8);
 for(let i=0;i<bits.length;i++)packet[i>>3]=(packet[i>>3]<<1)|(bits[i]===one?1:0);
 const r=await unseal(packet,pass);if(r.kind!==0)fail('不是文本负载');return decode.decode(r.bytes);
}
function shape(data,w,h){
 if(!(data instanceof Uint8ClampedArray)||!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||w*h>4000000||data.length!==w*h*4)fail('图片像素超限');
}
function opaqueSlots(data){let n=0;for(let i=3;i<data.length;i+=4)if(data[i]===255)n+=3;return n}
export function hidePixels(data,w,h,packet){
 shape(data,w,h);if(!(packet instanceof Uint8Array)||packetSize(packet)!==packet.length||opaqueSlots(data)<packet.length*8)fail('图片不透明像素容量不足或负载无效');
 const out=new Uint8ClampedArray(data);let bit=0;
 for(let i=0;i<out.length&&bit<packet.length*8;i+=4){if(out[i+3]!==255)continue;for(let k=0;k<3&&bit<packet.length*8;k++,bit++)out[i+k]=(out[i+k]&254)|((packet[bit>>3]>>(7-(bit&7)))&1)}
 return out;
}
export function revealPixels(data,w,h){
 shape(data,w,h);const capacity=Math.floor(opaqueSlots(data)/8);
 if(capacity<head)fail('图片容量不足');
 let bytes=new Uint8Array(head),bit=0,limit=head*8;
 for(let i=0;i<data.length&&bit<limit;i+=4){
  if(data[i+3]!==255)continue;
  for(let k=0;k<3&&bit<limit;k++){
   bytes[bit>>3]=(bytes[bit>>3]<<1)|(data[i+k]&1);bit++;
   if(bit===head*8){const size=packetSize(bytes);if(size>capacity)fail('隐写数据被截断');const a=new Uint8Array(size);a.set(bytes);bytes=a;limit=size*8}
  }
 }
 if(bit!==limit)fail('隐写数据被截断');return bytes;
}
export async function imageSteg(id,values){
 const [f,message,payloadFile,pass]=values;
 if(!(f instanceof File)||!f.size||f.size>20*1024*1024||!['image/png','image/jpeg','image/webp'].includes(f.type))fail('请选择20 MiB以内的PNG/JPEG/WebP');
 if(id==='image-steg-reveal'&&f.type!=='image/png')fail('提取仅支持本工具输出的未修改PNG');
 const im=await createImageBitmap(f);let c;
 try{
  if(im.width*im.height>4000000)fail('最多400万像素');c=document.createElement('canvas');c.width=im.width;c.height=im.height;
  const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(im,0,0);const d=x.getImageData(0,0,c.width,c.height);
  if(id==='image-steg-reveal'){
   const r=await unseal(revealPixels(d.data,c.width,c.height),pass);
   return r.kind===0?{text:decode.decode(r.bytes)}:{item:{name:'rhmath-hidden-file.bin',blob:new Blob([r.bytes],{type:'application/octet-stream'})}};
  }
  if(id!=='image-steg-hide')fail('未知图片工具');
  if(Boolean(payloadFile)===Boolean(String(message||'').length))fail('文本和文件负载二选一');
  if(payloadFile&&(!(payloadFile instanceof File)||!payloadFile.size||payloadFile.size>max))fail('文件负载最多128 KiB');
  const bytes=payloadFile?new Uint8Array(await payloadFile.arrayBuffer()):utf8.encode(message);
  const packet=await seal(bytes,pass,payloadFile?1:0);d.data.set(hidePixels(d.data,c.width,c.height,packet));x.putImageData(d,0,0);
  const blob=await new Promise((ok,no)=>c.toBlob(b=>b?ok(b):no(Error('PNG编码失败')),'image/png'));
  return {item:{name:'rhmath-hidden.png',blob}};
 }finally{im.close();if(c)c.width=c.height=1}
}
