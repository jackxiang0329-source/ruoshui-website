// Browser-only image operations. No remote calls or image persistence.
const fail=m=>{throw Error(m)};
const int=(v,min,max)=>{const n=Number(v);if(!Number.isInteger(n)||n<min||n>max)fail('整数范围 '+min+' 至 '+max);return n};
const canvas=(w,h)=>{if(w*h>16000000)fail('输出像素超过1600万');const c=document.createElement('canvas');c.width=w;c.height=h;return c};
const ctx=c=>{const x=c.getContext('2d',{willReadFrequently:true});if(!x)fail('浏览器不支持 Canvas');return x};
const blob=(c,type='image/png',quality=.9)=>new Promise((resolve,reject)=>c.toBlob(b=>b&&b.type===type?resolve(b):reject(Error('浏览器不支持指定编码')),type,quality));
const file=(b,n)=>({blob:b,name:n});
const mime=f=>({'png':'image/png','jpeg':'image/jpeg','webp':'image/webp'}[f]||fail('格式必须为 png/jpeg/webp'));
async function encode(c,format,q=.9){return file(await blob(c,mime(format),q),'rhmath-image.'+(format==='jpeg'?'jpg':format))}
export async function processImage(id,values){
 const [input,...args]=values;if(!(input instanceof File)||!['image/png','image/jpeg','image/webp','image/gif','image/bmp'].includes(input.type)||input.size>20*1024*1024||input.size===0)fail('请选择20 MB以内的受支持图片');
 // Inspect image dimensions before drawing; input decode is bounded by file size.
 let source;try{source=await createImageBitmap(input);const w=source.width,h=source.height;if(w*h>16000000||w<1||h<1)fail('图片像素超过1600万');
 let c=canvas(w,h),x=ctx(c);
 if(id==='image-format'||id==='image-compress'){const f=args[0];if(id==='image-compress'&&!['jpeg','webp'].includes(f))fail('压缩格式仅支持 jpeg/webp');const q=id==='image-compress'?Number(args[1]):.9;if(!Number.isFinite(q)||q<.05||q>1)fail('质量范围 0.05–1');if(f==='jpeg'){x.fillStyle='#fff';x.fillRect(0,0,w,h)}x.drawImage(source,0,0);return [await encode(c,f,q)]}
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
