// Browser-only image operations. No remote calls or image persistence.
const fail=m=>{throw Error(m)};
const int=(v,min,max)=>{if(String(v??'').trim()==='')fail('请输入整数');const n=Number(v);if(!Number.isInteger(n)||n<min||n>max)fail('整数范围 '+min+' 至 '+max);return n};
const canvas=(w,h)=>{if(w*h>16000000)fail('输出像素超过1600万');const c=document.createElement('canvas');c.width=w;c.height=h;return c};
const ctx=c=>{const x=c.getContext('2d',{willReadFrequently:true});if(!x)fail('浏览器不支持 Canvas');return x};
const blob=(c,type='image/png',quality=.9)=>new Promise((resolve,reject)=>c.toBlob(b=>b&&b.type===type?resolve(b):reject(Error('浏览器不支持指定编码')),type,quality));
const file=(b,n)=>({blob:b,name:n});
const mime=f=>({'png':'image/png','jpeg':'image/jpeg','webp':'image/webp'}[f]||fail('格式必须为 png/jpeg/webp'));
function bmp(c){
 const w=c.width,h=c.height,stride=Math.ceil(w*3/4)*4,bytes=new Uint8Array(54+stride*h),v=new DataView(bytes.buffer);
 bytes.set([66,77]);v.setUint32(2,bytes.length,true);v.setUint32(10,54,true);v.setUint32(14,40,true);v.setInt32(18,w,true);v.setInt32(22,h,true);v.setUint16(26,1,true);v.setUint16(28,24,true);v.setUint32(34,stride*h,true);
 const d=ctx(c).getImageData(0,0,w,h).data;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4,j=54+(h-1-y)*stride+x*3,a=d[i+3]/255;for(let k=0;k<3;k++)bytes[j+k]=Math.round(d[i+2-k]*a+255*(1-a))}
 return new Blob([bytes],{type:'image/bmp'});
}
async function encode(c,format,q=.9){return file(format==='bmp'?bmp(c):await blob(c,mime(format),q),'rhmath-image.'+(format==='jpeg'?'jpg':format))}
const clamp=n=>Math.max(0,Math.min(255,n));
function shortText(v){const s=String(v).trim();if(!s||[...s].length>120||/[\r\n]/.test(s))fail('请输入1至120个单行字符');return s}
function solid(x,w,h){x.fillStyle='#fff';x.fillRect(0,0,w,h)}
function luminance(d,i){return .2126*d[i]+.7152*d[i+1]+.0722*d[i+2]}
async function targetSize(c,format,kib){
 if(!['jpeg','webp'].includes(format))fail('格式仅 jpeg/webp');
 const limit=int(kib,1,20480)*1024;
 let best=await blob(c,mime(format),.05);
 if(best.size>limit)fail('最低质量仍超过目标体积，请先缩小尺寸');
 let lo=.05,hi=1;
 const full=await blob(c,mime(format),1);if(full.size<=limit)best=full;
 else for(let i=0;i<9;i++){const q=(lo+hi)/2,b=await blob(c,mime(format),q);if(b.size<=limit){best=b;lo=q}else hi=q}
 return file(best,'rhmath-target.'+(format==='jpeg'?'jpg':'webp'));
}
export async function processImage(id,values){
 const [input,...args]=values;if(!(input instanceof File)||!['image/png','image/jpeg','image/webp','image/gif','image/bmp'].includes(input.type)||input.size>20*1024*1024||input.size===0)fail('请选择20 MB以内的受支持图片');
 // Inspect image dimensions before drawing; input decode is bounded by file size.
 let source;try{source=await createImageBitmap(input);const w=source.width,h=source.height;if(w*h>16000000||w<1||h<1)fail('图片像素超过1600万');
 let c=canvas(w,h),x=ctx(c);
 if(id==='image-format'||id==='image-compress'){const f=args[0];if(id==='image-compress'&&!['jpeg','webp'].includes(f))fail('压缩格式仅支持 jpeg/webp');const q=id==='image-compress'?Number(args[1]):.9;if(!Number.isFinite(q)||q<.05||q>1)fail('质量范围 0.05–1');if(f==='jpeg'){x.fillStyle='#fff';x.fillRect(0,0,w,h)}x.drawImage(source,0,0);return [await encode(c,f,q)]}
 if(id==='image-target'){solid(x,w,h);x.drawImage(source,0,0);return [await targetSize(c,args[0],args[1])]}
 if(id==='image-ascii'){
  const cols=int(args[0],8,200),rows=Math.max(1,Math.round(h/w*cols*.5));if(rows>400)fail('字符画超过400行，请减少列数或裁剪图片');
  c=canvas(cols,rows);x=ctx(c);solid(x,cols,rows);x.drawImage(source,0,0,cols,rows);
  const d=x.getImageData(0,0,cols,rows).data,palette='@%#*+=-:. ';let out=[];
  for(let y=0;y<rows;y++){let line='';for(let i=y*cols;i<(y+1)*cols;i++)line+=palette[Math.round(luminance(d,4*i)/255*(palette.length-1))];out.push(line)}
  return [file(new Blob([out.join('\n')+'\n'],{type:'text/plain;charset=utf-8'}),'rhmath-ascii.txt')];
 }
 if(id==='image-id-photo'){
  const cw=int(args[0],32,2400),ch=int(args[1],32,2400),bg=String(args[2]);if(!/^#[0-9a-f]{6}$/i.test(bg))fail('背景须为六位HEX颜色');
  c=canvas(cw,ch);x=ctx(c);x.fillStyle=bg;x.fillRect(0,0,cw,ch);const k=Math.max(cw/w,ch/h),sw=cw/k,sh=ch/k;
  x.drawImage(source,(w-sw)/2,(h-sh)/2,sw,sh,0,0,cw,ch);return [await encode(c,'png')];
 }
 if(id==='image-adjust'||id==='image-threshold'){
  const threshold=id==='image-threshold'?int(args[0],0,255):0,brightness=id==='image-adjust'?int(args[0],-100,100):0,contrast=id==='image-adjust'?int(args[1],-100,100):0,saturation=id==='image-adjust'?int(args[2],-100,100):0;
  if(id==='image-threshold')solid(x,w,h);x.drawImage(source,0,0);const d=x.getImageData(0,0,w,h),a=d.data;
  for(let i=0;i<a.length;i+=4){const l=luminance(a,i);if(id==='image-threshold'){a[i]=a[i+1]=a[i+2]=l>=threshold?255:0;continue}for(let k=0;k<3;k++)a[i+k]=clamp(((l+(a[i+k]-l)*(1+saturation/100))-128)*(1+contrast/100)+128+brightness*2.55)}
  x.putImageData(d,0,0);return [await encode(c,'png')];
 }
 if(id==='image-caption'||id==='image-watermark'){
  const caption=id==='image-caption',label=shortText(args[0]),size=int(args[1],8,300),color=String(args[2]);if(!/^#[0-9a-f]{6}$/i.test(color))fail('颜色须为六位HEX');
  const pad=Math.ceil(size*.5),band=caption?Math.ceil(size*1.8):0,opacity=caption?1:int(args[3],5,100)/100;
  if(caption){c=canvas(w,h+band);x=ctx(c);x.fillStyle='#222';x.fillRect(0,h,w,band)}x.drawImage(source,0,0);
  x.font=size+'px sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillStyle=color;x.globalAlpha=opacity;
  x.fillText(label,w/2,caption?h+band/2:h/2,Math.max(1,w-Math.min(w-1,pad*2)));x.globalAlpha=1;
  return [await encode(c,'png')];
 }
 if(id==='image-resize'){c=canvas(int(args[0],1,8192),int(args[1],1,8192));ctx(c).drawImage(source,0,0,c.width,c.height);return [await encode(c,'png')]}
 if(id==='image-grayscale'){x.drawImage(source,0,0);const d=x.getImageData(0,0,w,h);for(let i=0;i<d.data.length;i+=4){const n=Math.round(.2126*d.data[i]+.7152*d.data[i+1]+.0722*d.data[i+2]);d.data[i]=d.data[i+1]=d.data[i+2]=n}x.putImageData(d,0,0);return [await encode(c,'png')]}
 if(id==='image-pixelate'){const size=int(args[0],2,100),small=canvas(Math.max(1,Math.ceil(w/size)),Math.max(1,Math.ceil(h/size)));ctx(small).drawImage(source,0,0,small.width,small.height);x.imageSmoothingEnabled=false;x.drawImage(small,0,0,w,h);return [await encode(c,'png')]}
 if(id==='image-rotate'){const angle=int(args[0],0,270);if(angle%90)fail('角度仅支持0、90、180、270');c=canvas(angle%180?h:w,angle%180?w:h);x=ctx(c);x.translate(c.width/2,c.height/2);x.rotate(angle*Math.PI/180);x.drawImage(source,-w/2,-h/2);return [await encode(c,'png')]}
 if(id==='image-flip'){if(!['horizontal','vertical'].includes(args[0]))fail('方向 horizontal / vertical');x.translate(args[0]==='horizontal'?w:0,args[0]==='vertical'?h:0);x.scale(args[0]==='horizontal'?-1:1,args[0]==='vertical'?-1:1);x.drawImage(source,0,0);return [await encode(c,'png')]}
 if(id==='image-crop'){const left=int(args[0],0,w-1),top=int(args[1],0,h-1),cw=int(args[2],1,w-left),ch=int(args[3],1,h-top);c=canvas(cw,ch);ctx(c).drawImage(source,left,top,cw,ch,0,0,cw,ch);return [await encode(c,'png')]}
 if(id==='image-grid'){if(w<3||h<3)fail('图片宽高至少3像素');const out=[];for(let row=0;row<3;row++)for(let col=0;col<3;col++){const left=Math.floor(col*w/3),top=Math.floor(row*h/3),cw=Math.floor((col+1)*w/3)-left,ch=Math.floor((row+1)*h/3)-top;c=canvas(cw,ch);ctx(c).drawImage(source,left,top,cw,ch,0,0,cw,ch);out.push(file(await blob(c),'rhmath-grid-'+(row*3+col+1)+'.png'))}return out}
 fail('未知图片工具');
 }finally{source?.close()}
}
