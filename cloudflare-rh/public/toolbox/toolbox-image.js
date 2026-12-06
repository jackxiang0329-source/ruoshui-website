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
// Remove only colour-matching pixels connected to an edge; interior islands stay intact.
export function removeEdgeBackground(data,w,h,hex,tolerance){
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||w*h>8000000||data.length!==w*h*4||!/^#[0-9a-f]{6}$/i.test(hex))fail('背景参数或像素超限');
 const t=int(tolerance,0,255),rgb=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)),seen=new Uint8Array(w*h),queue=new Int32Array(w*h);let head=0,tail=0;
 function visit(p){if(seen[p])return;seen[p]=1;const j=p*4;if(data[j+3]===0||Math.max(...rgb.map((v,k)=>Math.abs(data[j+k]-v)))<=t)queue[tail++]=p}
 for(let x=0;x<w;x++){visit(x);visit((h-1)*w+x)}for(let y=0;y<h;y++){visit(y*w);visit(y*w+w-1)}
 while(head<tail){const p=queue[head++],x=p%w;data[p*4+3]=0;if(x)visit(p-1);if(x<w-1)visit(p+1);if(p>=w)visit(p-w);if(p<(h-1)*w)visit(p+w)}
 return tail;
}
export function medianPixels(data,w,h,radius){
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||w*h>1000000||data.length!==w*h*4)fail('中值滤波最多100万像素');
 const r=int(radius,1,2),out=new Uint8ClampedArray(data),vals=[[],[],[]];
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  for(const a of vals)a.length=0;
  for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++){const i=(Math.min(h-1,Math.max(0,y+dy))*w+Math.min(w-1,Math.max(0,x+dx)))*4;for(let k=0;k<3;k++)vals[k].push(data[i+k])}
  const j=(y*w+x)*4;for(let k=0;k<3;k++){vals[k].sort((a,b)=>a-b);out[j+k]=vals[k][vals[k].length>>1]}
 }
 return out;
}
export function oilPixels(data,w,h,radius,levels){
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||w*h>1000000||data.length!==w*h*4)fail('油画滤镜最多100万像素');
 const r=int(radius,1,4),bins=int(levels,4,32),out=new Uint8ClampedArray(data),count=new Uint16Array(bins),sums=new Uint32Array(bins*3);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  count.fill(0);sums.fill(0);let best=0;
  for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++){
   const i=(Math.min(h-1,Math.max(0,y+dy))*w+Math.min(w-1,Math.max(0,x+dx)))*4;
   if(!data[i+3])continue;
   const b=Math.min(bins-1,Math.floor(luminance(data,i)*bins/256));count[b]++;for(let k=0;k<3;k++)sums[b*3+k]+=data[i+k];
   if(count[b]>count[best])best=b;
  }
  const j=(y*w+x)*4;if(count[best])for(let k=0;k<3;k++)out[j+k]=Math.round(sums[best*3+k]/count[best]);
 }
 return out;
}
// Unit square -> clockwise convex quadrilateral. Reject degenerate/concave selections.
export function quadTransform(points){
 if(!Array.isArray(points)||points.length!==4||points.some(p=>!Array.isArray(p)||p.length!==2||p.some(v=>!Number.isFinite(v))))fail('需要四个有效角点');
 const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0]);
 if(points.some((p,i)=>cross(p,points[(i+1)%4],points[(i+2)%4])<1e-6))fail('角点须按左上、右上、右下、左下顺序形成凸四边形');
 const [[x0,y0],[x1,y1],[x2,y2],[x3,y3]]=points,dx1=x1-x2,dx2=x3-x2,dy1=y1-y2,dy2=y3-y2,dx3=x0-x1+x2-x3,dy3=y0-y1+y2-y3;
 let g=0,h=0;if(Math.abs(dx3)+Math.abs(dy3)>1e-8){const det=dx1*dy2-dx2*dy1;if(Math.abs(det)<1e-8)fail('角点退化');g=(dx3*dy2-dx2*dy3)/det;h=(dx1*dy3-dx3*dy1)/det}
 if(Math.min(1,1+g,1+h,1+g+h)<1e-6)fail('透视变换不稳定');
 return (u,v)=>{const d=g*u+h*v+1;return [((x1-x0+g*x1)*u+(x3-x0+h*x3)*v+x0)/d,((y1-y0+g*y1)*u+(y3-y0+h*y3)*v+y0)/d]};
}
async function stitchImages(values){
 const [files,axis,gapRaw,bg]=values,gap=int(gapRaw,0,100);
 if(!['horizontal','vertical'].includes(axis)||!/^#[0-9a-f]{6}$/i.test(bg))fail('方向或背景颜色无效');
 if(!Array.isArray(files)||files.length<2||files.length>12||files.reduce((n,f)=>n+f.size,0)>40*1024*1024)fail('请选择2–12张、总40 MiB以内图片');
 const images=[];let c;
 try{
  let pixels=0;for(const f of files){if(!(f instanceof File)||!['image/png','image/jpeg','image/webp'].includes(f.type)||!f.size)fail('仅支持非空PNG/JPEG/WebP');const im=await createImageBitmap(f);images.push(im);pixels+=im.width*im.height;if(pixels>16000000)fail('输入总像素超限')}
  const horizontal=axis==='horizontal',w=horizontal?images.reduce((n,i)=>n+i.width,0)+gap*(images.length-1):Math.max(...images.map(i=>i.width)),h=horizontal?Math.max(...images.map(i=>i.height)):images.reduce((n,i)=>n+i.height,0)+gap*(images.length-1);
  if(w>8192||h>8192)fail('拼接单边最多8192像素');
  c=canvas(w,h);const x=ctx(c);x.fillStyle=bg;x.fillRect(0,0,w,h);let pos=0;
  for(const im of images){x.drawImage(im,horizontal?pos:Math.floor((w-im.width)/2),horizontal?Math.floor((h-im.height)/2):pos);pos+=(horizontal?im.width:im.height)+gap}
  return [file(await blob(c),'rhmath-stitched.png')];
 }finally{for(const im of images)im.close();if(c)c.width=c.height=1}
}
// Sampled, connected foreground selection. A classical color classifier, not a semantic model.
function pixelShape(data,w,h,max){
 if(!(data instanceof Uint8ClampedArray)||!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||w*h>max||data.length!==4*w*h)fail('输入像素无效或超限');
}
export function sampledForeground(data,w,h,fx,fy,bx,by,biasRaw){
 pixelShape(data,w,h,4000000);
 const f=int(fy,0,h-1)*w+int(fx,0,w-1),b=int(by,0,h-1)*w+int(bx,0,w-1),bias=int(biasRaw,-100,100);
 const distance=(i,j)=>{let n=0;for(let k=0;k<3;k++)n+=(data[4*i+k]-data[4*j+k])**2;return n};
 if(!data[4*f+3]||!data[4*b+3]||distance(f,b)<100)fail('请选择颜色明显不同且非透明的前景、背景取样点');
 const threshold=distance(f,b)*bias/200,seen=new Uint8Array(w*h),keep=new Uint8Array(w*h),q=new Int32Array(w*h);let head=0,tail=0;
 function visit(p){
  if(seen[p])return;seen[p]=1;
  if(p===b||!data[4*p+3]||distance(p,f)-distance(p,b)>threshold)return;
  keep[p]=1;q[tail++]=p;
 }
 visit(f);
 while(head<tail){const p=q[head++],x=p%w;if(x)visit(p-1);if(x<w-1)visit(p+1);if(p>=w)visit(p-w);if(p<(h-1)*w)visit(p+w)}
 const out=new Uint8ClampedArray(data);for(let p=0;p<keep.length;p++)if(!keep[p])out[4*p+3]=0;
 return out;
}
// Small interior rectangular defect: fixed boundary, Gauss-Seidel harmonic interpolation.
// Preserve every pixel outside the selected rectangle. Opaque neighborhood only.
export function repairRectangle(data,w,h,leftRaw,topRaw,widthRaw,heightRaw,iterationsRaw){
 pixelShape(data,w,h,4000000);
 if(w<3||h<3)fail('图片至少3×3像素');
 const left=int(leftRaw,1,w-2),top=int(topRaw,1,h-2),rw=int(widthRaw,1,w-left-1),rh=int(heightRaw,1,h-top-1),iterations=int(iterationsRaw,10,200);
 if(rw*rh>20000||rw*rh*iterations>2000000)fail('选区或迭代次数超限');
 const stride=rw+2,patch=new Float32Array(stride*(rh+2)*3);
 const src=(x,y)=>4*((top+y-1)*w+left+x-1),idx=(x,y)=>3*(y*stride+x);
 for(let y=0;y<rh+2;y++)for(let x=0;x<rw+2;x++){
  const p=src(x,y),q=idx(x,y);
  if(data[p+3]!==255)fail('选区与一像素边界须为不透明像素');
  for(let k=0;k<3;k++){
   if(x===0||x===rw+1||y===0||y===rh+1)patch[q+k]=data[p+k];
   else{const t=x/(rw+1),s=y/(rh+1);patch[q+k]=((1-t)*data[src(0,y)+k]+t*data[src(rw+1,y)+k]+(1-s)*data[src(x,0)+k]+s*data[src(x,rh+1)+k])/2}
  }
 }
 for(let i=0;i<iterations;i++)for(let y=1;y<=rh;y++)for(let x=1;x<=rw;x++){
  const p=idx(x,y);for(let k=0;k<3;k++)patch[p+k]=(patch[p-3+k]+patch[p+3+k]+patch[p-3*stride+k]+patch[p+3*stride+k])/4;
 }
 const out=new Uint8ClampedArray(data);
 for(let y=1;y<=rh;y++)for(let x=1;x<=rw;x++){const p=src(x,y),q=idx(x,y);for(let k=0;k<3;k++)out[p+k]=patch[q+k]}
 return out;
}
// Suppress high-frequency color aliasing by a separable box filter on R-Y and B-Y.
// Preserve luminance before clipping; cannot remove luminance moire or recover lost detail.
export function smoothChroma(data,w,h,radiusRaw,strengthRaw){
 pixelShape(data,w,h,2000000);
 const r=int(radiusRaw,1,6),s=int(strengthRaw,0,100)/100,out=new Uint8ClampedArray(data);
 if(!s)return out;
 const rb=new Float32Array(w*h*2),horizontal=new Float32Array(rb.length);
 for(let p=0;p<w*h;p++){if(data[4*p+3]!==255)fail('色度平滑仅支持不透明图片');const y=luminance(data,4*p);rb[p*2]=data[4*p]-y;rb[p*2+1]=data[4*p+2]-y}
 const clampCoord=(x,n)=>Math.max(0,Math.min(n-1,x)),den=2*r+1;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++)for(let k=0;k<2;k++){
  let sum=0;for(let dx=-r;dx<=r;dx++)sum+=rb[(y*w+clampCoord(x+dx,w))*2+k];horizontal[(y*w+x)*2+k]=sum/den;
 }
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const p=y*w+x,i=4*p,Y=luminance(data,i);let dr=0,db=0;
  for(let dy=-r;dy<=r;dy++){const j=(clampCoord(y+dy,h)*w+x)*2;dr+=horizontal[j];db+=horizontal[j+1]}
  dr=rb[2*p]*(1-s)+dr/den*s;db=rb[2*p+1]*(1-s)+db/den*s;
  out[i]=Y+dr;out[i+2]=Y+db;out[i+1]=Y-(.2126*dr+.0722*db)/.7152;
 }
 return out;
}
// Apply an explicit grayscale mask; white retains, black removes, alpha is multiplied.
// Never claim that a mask is generated or that a person's identity is inferred.
export function applyMask(data,mask,w,h,invertRaw='normal'){
 pixelShape(data,w,h,4000000);pixelShape(mask,w,h,4000000);
 if(!['normal','invert'].includes(invertRaw))fail('遮罩方向 normal/invert');
 const out=new Uint8ClampedArray(data);
 for(let i=0;i<data.length;i+=4){const v=luminance(mask,i)/255,coverage=(invertRaw==='invert'?1-v:v)*mask[i+3]/255;out[i+3]=Math.round(data[i+3]*coverage)}
 return out;
}
async function maskImages(values){
 const [files,mode]=values;
 if(!Array.isArray(files)||files.length!==2||files.reduce((n,f)=>n+f.size,0)>40*1024*1024)fail('请选择两张图片：原图在前、灰度遮罩在后');
 const images=[];let c,m;
 try{
  for(const f of files){if(!(f instanceof File)||!['image/png','image/jpeg','image/webp'].includes(f.type)||!f.size)fail('仅支持PNG/JPEG/WebP');const im=await createImageBitmap(f);images.push(im);if(im.width*im.height>4000000)fail('单张图片最多400万像素')}
  const [source,mask]=images,w=source.width,h=source.height;
  if(w!==mask.width||h!==mask.height)fail('原图与遮罩须完全相同尺寸');
  c=canvas(w,h);m=canvas(w,h);const x=ctx(c),y=ctx(m);x.drawImage(source,0,0);y.drawImage(mask,0,0);
  const d=x.getImageData(0,0,w,h);d.data.set(applyMask(d.data,y.getImageData(0,0,w,h).data,w,h,mode));x.putImageData(d,0,0);
  return [await encode(c,'png')];
 }finally{for(const im of images)im.close();if(c)c.width=c.height=1;if(m)m.width=m.height=1}
}
// Four-neighbour unsharp filter with alpha-aware local smoothing.
export function sharpenPixels(data,w,h,strengthRaw,thresholdRaw){
 pixelShape(data,w,h,4000000);
 const s=int(strengthRaw,0,200)/100,t=int(thresholdRaw,0,100),out=new Uint8ClampedArray(data);
 if(!s)return out;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=(y*w+x)*4;if(!data[i+3])continue;
  const ids=[(y*w+Math.max(0,x-1))*4,(y*w+Math.min(w-1,x+1))*4,(Math.max(0,y-1)*w+x)*4,(Math.min(h-1,y+1)*w+x)*4];
  let weight=0;const sums=[0,0,0];for(const j of ids){const a=data[j+3];weight+=a;for(let k=0;k<3;k++)sums[k]+=data[j+k]*a}
  if(!weight)continue;
  for(let k=0;k<3;k++){const detail=data[i+k]-sums[k]/weight;if(Math.abs(detail)>=t)out[i+k]=data[i+k]+s*detail}
 }
 return out;
}
// Classical posterization and luminance edge threshold; no AI style transfer.
export function comicPixels(data,w,h,levelsRaw,edgeRaw){
 pixelShape(data,w,h,4000000);
 const levels=int(levelsRaw,2,16),threshold=int(edgeRaw,5,255),out=new Uint8ClampedArray(data);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=(y*w+x)*4;if(!data[i+3])continue;
  const l=luminance(data,i),ids=[(y*w+Math.max(0,x-1))*4,(y*w+Math.min(w-1,x+1))*4,(Math.max(0,y-1)*w+x)*4,(Math.min(h-1,y+1)*w+x)*4];
  const edge=ids.some(j=>data[j+3]&&Math.abs(l-luminance(data,j))>=threshold);
  for(let k=0;k<3;k++)out[i+k]=edge?Math.round(data[i+k]*.22):Math.round(Math.round(data[i+k]*(levels-1)/255)*255/(levels-1));
 }
 return out;
}
async function framedAvatar(source,args){
 const size=int(args[0],64,1600),width=int(args[1],1,Math.floor(size/4)),color=String(args[2]),style=args[3];
 if(!/^#[0-9a-f]{6}$/i.test(color)||!['circle','square'].includes(style))fail('颜色须为六位HEX；形状 circle/square');
 const c=canvas(size,size),x=ctx(c),inner=size-2*width,k=Math.max(inner/source.width,inner/source.height),sw=inner/k,sh=inner/k;
 try{
  x.fillStyle=color;if(style==='circle'){x.beginPath();x.arc(size/2,size/2,size/2,0,Math.PI*2);x.fill()}else x.fillRect(0,0,size,size);
  x.save();x.beginPath();if(style==='circle')x.arc(size/2,size/2,inner/2,0,Math.PI*2);else x.rect(width,width,inner,inner);x.clip();
  x.clearRect(width,width,inner,inner);x.drawImage(source,(source.width-sw)/2,(source.height-sh)/2,sw,sh,width,width,inner,inner);x.restore();
  return [await encode(c,'png')];
 }finally{c.width=c.height=1}
}
export async function processImage(id,values){
 if(id==='image-stitch')return stitchImages(values);
 if(id==='image-mask')return maskImages(values);
 const [input,...args]=values;if(!(input instanceof File)||!['image/png','image/jpeg','image/webp','image/gif','image/bmp'].includes(input.type)||input.size>20*1024*1024||input.size===0)fail('请选择20 MB以内的受支持图片');
 // Inspect image dimensions before drawing; input decode is bounded by file size.
 let source;try{source=await createImageBitmap(input);const w=source.width,h=source.height;if(w*h>16000000||w<1||h<1)fail('图片像素超过1600万');
 if(id==='image-avatar-frame')return framedAvatar(source,args);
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
 if(id==='image-sharpen'||id==='image-comic'){
  if(w*h>4000000)fail('该工具最多400万像素，请先缩小');
  x.drawImage(source,0,0);const d=x.getImageData(0,0,w,h);d.data.set(id==='image-sharpen'?sharpenPixels(d.data,w,h,...args):comicPixels(d.data,w,h,...args));x.putImageData(d,0,0);return [await encode(c,'png')];
 }
 if(['image-foreground','image-repair-rect','image-chroma-smooth'].includes(id)){
  if(w*h>(id==='image-chroma-smooth'?2000000:4000000))fail('该工具输入像素超限，请先缩小');
  x.drawImage(source,0,0);const d=x.getImageData(0,0,w,h);
  const out=id==='image-foreground'?sampledForeground(d.data,w,h,...args):id==='image-repair-rect'?repairRectangle(d.data,w,h,...args):smoothChroma(d.data,w,h,...args);
  d.data.set(out);x.putImageData(d,0,0);return [await encode(c,'png')];
 }
 if(id==='image-background'||id==='image-oil'||id==='image-denoise'||id==='image-perspective'){
  if(w*h>(id==='image-background'?8000000:id==='image-perspective'?8000000:1000000))fail('该像素运算输入超限，请先缩小图片');
  x.drawImage(source,0,0);const d=x.getImageData(0,0,w,h);
  if(id==='image-background'){removeEdgeBackground(d.data,w,h,args[0],args[1]);x.putImageData(d,0,0);return [await encode(c,'png')]}
  if(id==='image-oil'||id==='image-denoise'){d.data.set(id==='image-oil'?oilPixels(d.data,w,h,args[0],args[1]):medianPixels(d.data,w,h,args[0]));x.putImageData(d,0,0);return [await encode(c,'png')]}
  const raw=String(args[0]).split(';');if(raw.length!==4)fail('格式 x,y;x,y;x,y;x,y（像素坐标）');
  const points=raw.map(s=>{const p=s.split(',');if(p.length!==2)return [];return p.map(v=>{if(!v.trim())fail('角点不能为空');return Number(v)})});
  if(points.some(p=>p.length!==2||p[0]<0||p[0]>w-1||p[1]<0||p[1]>h-1))fail('角点须在图像范围内');
  const transform=quadTransform(points),ow=int(args[1],2,2400),oh=int(args[2],2,2400);
  if(ow*oh>3000000)fail('矫正输出最多300万像素');
  c=canvas(ow,oh);x=ctx(c);const out=x.createImageData(ow,oh);
  for(let yy=0;yy<oh;yy++)for(let xx=0;xx<ow;xx++){
   const [sx,sy]=transform(xx/(ow-1),yy/(oh-1)),px=Math.max(0,Math.min(w-1,sx)),py=Math.max(0,Math.min(h-1,sy)),ix=Math.floor(px),iy=Math.floor(py),jx=Math.min(w-1,ix+1),jy=Math.min(h-1,iy+1),fx=px-ix,fy=py-iy;
   const weights=[(1-fx)*(1-fy),fx*(1-fy),(1-fx)*fy,fx*fy],ids=[(iy*w+ix)*4,(iy*w+jx)*4,(jy*w+ix)*4,(jy*w+jx)*4],k=(yy*ow+xx)*4;
   const alpha=ids.reduce((n,i,p)=>n+d.data[i+3]*weights[p],0);out.data[k+3]=alpha;
   if(alpha>0)for(let channel=0;channel<3;channel++)out.data[k+channel]=ids.reduce((n,i,p)=>n+d.data[i+channel]*d.data[i+3]*weights[p],0)/alpha;
  }
  x.putImageData(out,0,0);return [await encode(c,'png')];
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
