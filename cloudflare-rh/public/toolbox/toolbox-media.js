// 本地二维码 Model 2（L级，版本1–5）与 GIF89a 编码。
export function qrMatrix(value){
 const bytes=Array.from(encodeURIComponent(String(value)).matchAll(/%([0-9A-F]{2})|([^%])/g),m=>m[1]?parseInt(m[1],16):m[2].charCodeAt(0)),eci=bytes.some(v=>v>=128);
 const versions=[[19,7],[34,10],[55,15],[80,20],[108,26]],k=versions.findIndex(([d])=>12+8*bytes.length+(eci?12:0)<=8*d);
 if(!bytes.length||k<0)throw Error('内容须为1至106个ASCII字节，或最多105个UTF-8字节');
 const [dc,ec]=versions[k],n=21+4*k,bits=[],put=(v,w)=>{for(let i=w-1;i>=0;i--)bits.push((v>>>i)&1)};
 if(eci){put(7,4);put(26,8)}put(4,4);put(bytes.length,8);for(const v of bytes)put(v,8);
 put(0,Math.min(4,8*dc-bits.length));while(bits.length%8)bits.push(0);
 const data=[];for(let i=0;i<bits.length;i+=8)data.push(bits.slice(i,i+8).reduce((a,b)=>a*2+b,0));
 for(let i=0;data.length<dc;i++)data.push(i%2?17:236);
 const mul=(a,b)=>{let r=0;while(b){if(b&1)r^=a;a=(a<<1)^((a&128)?285:0);b>>>=1}return r};
 let g=[1],p=1;for(let i=0;i<ec;i++){const h=Array(g.length+1).fill(0);for(let j=0;j<g.length;j++){h[j]^=g[j];h[j+1]^=mul(g[j],p)}g=h;p=mul(p,2)}
 const work=[...data,...Array(ec).fill(0)];for(let i=0;i<dc;i++){const a=work[i];for(let j=0;j<g.length;j++)work[i+j]^=mul(g[j],a)}
 const stream=[...data,...work.slice(dc)].flatMap(x=>Array.from({length:8},(_,i)=>(x>>>(7-i))&1)),m=Array.from({length:n},()=>Array(n).fill(null));
 const set=(x,y,v)=>{if(x>=0&&x<n&&y>=0&&y<n)m[y][x]=v?1:0};
 const finder=(cx,cy)=>{for(let dy=-4;dy<=4;dy++)for(let dx=-4;dx<=4;dx++){const d=Math.max(Math.abs(dx),Math.abs(dy));set(cx+dx,cy+dy,d!==2&&d!==4)}};
 finder(3,3);finder(n-4,3);finder(3,n-4);
 for(let i=8;i<n-8;i++){set(i,6,i%2===0);set(6,i,i%2===0)}
 if(k){for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++)set(n-7+dx,n-7+dy,Math.max(Math.abs(dx),Math.abs(dy))!==1)}
 const f=0x77c4,fb=i=>(f>>>i)&1;
 for(let i=0;i<=5;i++)set(8,i,fb(i));set(8,7,fb(6));set(8,8,fb(7));set(7,8,fb(8));for(let i=9;i<15;i++)set(14-i,8,fb(i));
 for(let i=0;i<8;i++)set(n-1-i,8,fb(i));for(let i=8;i<15;i++)set(8,n-15+i,fb(i));set(8,n-8,1);
 let bit=0,up=true;for(let right=n-1;right>=1;right-=2){if(right===6)right--;for(let i=0;i<n;i++){const y=up?n-1-i:i;for(let x=right;x>=right-1;x--){if(m[y][x]!==null)continue;m[y][x]=(stream[bit++]||0)^((x+y)%2===0?1:0)}}up=!up}
 return m;
}
export function gifBytes(w,h,frames,delay,loop){
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||w>1024||h>1024||!frames.length||frames.length>40||w*h*frames.length>8000000||!Number.isInteger(delay)||delay<2||delay>1000||!Number.isInteger(loop)||loop<0||loop>65535)throw Error('GIF参数或总像素超限');
 const out=[71,73,70,56,57,97],u16=v=>out.push(v&255,v>>>8);
 u16(w);u16(h);out.push(0xf7,0,0);
 for(let i=0;i<256;i++)out.push(Math.round((i>>5)*255/7),Math.round(((i>>2)&7)*255/7),Math.round((i&3)*255/3));
 out.push(33,255,11,78,69,84,83,67,65,80,69,50,46,48,3,1);u16(loop);out.push(0);
 for(const frame of frames){
  if(frame.length!==w*h*4)throw Error('帧尺寸不一致');
  out.push(33,249,4,4);u16(delay);out.push(0,0,44,0,0,0,0);u16(w);u16(h);out.push(0,8);
  const packed=[];let acc=0,bits=0;const code=v=>{acc|=v<<bits;bits+=9;while(bits>=8){packed.push(acc&255);acc>>>=8;bits-=8}};
  // Clear periodically so LZW code width remains 9 bits.
  for(let i=0;i<w*h;i++){if(i%250===0)code(256);const j=i*4,a=frame[j+3]/255,r=Math.round((frame[j]*a+255*(1-a))*7/255),g=Math.round((frame[j+1]*a+255*(1-a))*7/255),b=Math.round((frame[j+2]*a+255*(1-a))*3/255);code(r*32+g*4+b)}
  code(257);if(bits)packed.push(acc&255);for(let i=0;i<packed.length;i+=255){const chunk=packed.slice(i,i+255);out.push(chunk.length,...chunk)}out.push(0);
 }
 out.push(59);return Uint8Array.from(out);
}

const fail=m=>{throw Error(m)};
const integer=(v,min,max)=>{if(!String(v??'').trim()||!Number.isInteger(Number(v))||Number(v)<min||Number(v)>max)fail('整数范围 '+min+' 至 '+max);return Number(v)};
const canvas=(w,h)=>{if(w<1||h<1||w*h>8000000)fail('像素超限');const c=document.createElement('canvas');c.width=w;c.height=h;return c};
const png=c=>new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(Error('PNG编码失败')),'image/png'));
const file=(blob,name)=>({blob,name});
function inputFile(f,types){if(!(f instanceof File)||!types.includes(f.type)||f.size<1||f.size>20*1024*1024)fail('请选择20 MB以内的受支持图片');return f}
async function qrImage(value,scale,fg='#000000',bg='#FFFFFF'){
 if(!/^#[0-9a-f]{6}$/i.test(fg)||!/^#[0-9a-f]{6}$/i.test(bg))fail('颜色须为六位HEX');
 const lum=s=>[1,3,5].map(i=>parseInt(s.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);
 if((lum(bg)+.05)/(lum(fg)+.05)<7)fail('请使用深色前景与浅色背景，对比至少7:1');
 const m=qrMatrix(value),k=integer(scale,2,20),c=canvas((m.length+8)*k,(m.length+8)*k),x=c.getContext('2d');
 x.fillStyle=bg;x.fillRect(0,0,c.width,c.height);x.fillStyle=fg;
 for(let y=0;y<m.length;y++)for(let z=0;z<m.length;z++)if(m[y][z])x.fillRect((z+4)*k,(y+4)*k,k,k);
 return file(await png(c),'rhmath-qr.png');
}
export async function processMedia(id,values){
 if(id==='qr-generate')return [await qrImage(values[0],values[1])];
 if(id==='qr-style')return [await qrImage(...values)];
 if(id==='qr-card'){const [name,tel,email,scale]=values;for(const s of [name,tel,email])if(/[\r\n]/.test(s))fail('名片字段不得换行');if(!name.trim())fail('请输入姓名');const esc=s=>s.replaceAll('\\','\\\\').replaceAll(';','\\;').replaceAll(',','\\,');return [await qrImage('BEGIN:VCARD\r\nVERSION:3.0\r\nN:'+esc(name)+';;;;\r\nFN:'+esc(name)+'\r\n'+(tel?'TEL:'+esc(tel)+'\r\n':'')+(email?'EMAIL:'+esc(email)+'\r\n':'')+'END:VCARD',scale)]}
 if(id==='qr-scan'){
  const f=inputFile(values[0],['image/png','image/jpeg','image/webp','image/bmp']);
  if(typeof BarcodeDetector==='undefined'||!(await BarcodeDetector.getSupportedFormats()).includes('qr_code'))fail('本浏览器没有二维码识别接口，请使用支持 BarcodeDetector 的浏览器');
  const im=await createImageBitmap(f);try{if(im.width*im.height>8000000)fail('图片像素超限');const codes=await new BarcodeDetector({formats:['qr_code']}).detect(im);if(!codes.length)fail('未检测到二维码');return [file(new Blob([JSON.stringify(codes.map(c=>c.rawValue),null,2)],{type:'application/json'}),'rhmath-qr-result.json')]}finally{im.close()}
 }
 if(id==='gif-compose'){
  const [files,a,b,d,l]=values,w=integer(a,1,1024),h=integer(b,1,1024),delay=integer(d,20,10000),loop=integer(l,0,65535);
  if(!Array.isArray(files)||files.length<2||files.length>40||w*h*files.length>8000000||files.reduce((n,f)=>n+f.size,0)>40*1024*1024)fail('请选择2至40帧；总文件40 MB、总输出800万像素以内');
  const c=canvas(w,h),x=c.getContext('2d',{willReadFrequently:true}),frames=[];
  for(const f of files){const im=await createImageBitmap(inputFile(f,['image/png','image/jpeg','image/webp']));try{if(im.width*im.height>8000000)fail('输入图片像素超限');x.fillStyle='#fff';x.fillRect(0,0,w,h);const k=Math.min(w/im.width,h/im.height),sw=im.width*k,sh=im.height*k;x.drawImage(im,(w-sw)/2,(h-sh)/2,sw,sh);frames.push(x.getImageData(0,0,w,h).data)}finally{im.close()}}
  return [file(new Blob([gifBytes(w,h,frames,Math.round(delay/10),loop)],{type:'image/gif'}),'rhmath-animation.gif')];
 }
 if(id==='gif-split'){
  const f=inputFile(values[0],['image/gif']),head=new Uint8Array(await f.slice(0,10).arrayBuffer());
  if(head.length<10||!/^GIF8[79]a$/.test(String.fromCharCode(...head.slice(0,6))))fail('GIF文件头无效');
  const w=head[6]+256*head[7],h=head[8]+256*head[9];if(!w||!h||w*h>8000000)fail('GIF画布像素超限');
  if(typeof ImageDecoder==='undefined'||!(await ImageDecoder.isTypeSupported('image/gif')))fail('本浏览器不支持多帧GIF解码');
  const decoder=new ImageDecoder({data:await f.arrayBuffer(),type:'image/gif'}),out=[],meta=[];
  try{await decoder.tracks.ready;const count=decoder.tracks.selectedTrack?.frameCount??0;if(count<1||count>40||w*h*count>8000000)fail('GIF最多40帧、总800万像素');let total=0;
   for(let i=0;i<count;i++){const {image}=await decoder.decode({frameIndex:i,completeFramesOnly:true});try{const c=canvas(image.displayWidth,image.displayHeight);c.getContext('2d').drawImage(image,0,0);const blob=await png(c);total+=blob.size;if(total>40*1024*1024)fail('PNG总输出超过40 MB');const name='rhmath-frame-'+String(i+1).padStart(2,'0')+'.png';out.push(file(blob,name));meta.push({file:name,durationMs:image.duration==null?null:image.duration/1000})}finally{image.close()}}
   out.push(file(new Blob([JSON.stringify(meta,null,2)],{type:'application/json'}),'rhmath-frames.json'));return out;
  }finally{decoder.close()}
 }
 fail('未知媒体工具');
}
