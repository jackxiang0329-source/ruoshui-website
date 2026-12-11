import {imageDimensions,verifyDecodedDimensions} from './latex-ai-attachments.js';
import {GAME_IMAGE_COUNT,GAME_IMAGE_SOURCE_LIMIT,GAME_IMAGE_DATA_LIMIT,gameImageScale} from '../public/gameanything-ai-core.mjs';
// Decode and re-encode locally; original bytes, filenames and embedded metadata are not sent.
export async function prepareGameImages(files,signal){
 if(!Array.isArray(files)||files.length>GAME_IMAGE_COUNT)throw Error('最多选择3张图片');
 const out=[];let size=0;
 for(const file of files){
  signal.throwIfAborted();
  if(!file||!Number.isSafeInteger(file.size)||file.size<1||file.size>GAME_IMAGE_SOURCE_LIMIT||!['image/png','image/jpeg','image/webp'].includes(file.type))throw Error('仅支持2 MiB以内的 PNG、JPEG、静态 WebP');
  const bytes=new Uint8Array(await file.arrayBuffer());signal.throwIfAborted();
  const expected=imageDimensions(bytes,file.type);gameImageScale(expected.width,expected.height);
  if(typeof createImageBitmap!=='function')throw Error('当前浏览器不支持安全本地图片解码，请更换浏览器');
  let bitmap=null,canvas=null;
  try{
   bitmap=await createImageBitmap(new Blob([bytes],{type:file.type}));signal.throwIfAborted();
   verifyDecodedDimensions(expected,bitmap.width,bitmap.height);
   const dim=gameImageScale(bitmap.width,bitmap.height);
   canvas=document.createElement('canvas');canvas.width=dim.width;canvas.height=dim.height;
   const ctx=canvas.getContext('2d');if(!ctx)throw Error('无法创建本地画布');
   ctx.fillStyle='#fff';ctx.fillRect(0,0,dim.width,dim.height);ctx.drawImage(bitmap,0,0,dim.width,dim.height);
   const url=canvas.toDataURL('image/jpeg',0.82);signal.throwIfAborted();
   if(!url.startsWith('data:image/jpeg;base64,'))throw Error('JPEG 编码失败');
   size+=url.length;if(size>GAME_IMAGE_DATA_LIMIT)throw Error('视觉资料编码后总量超过3 MiB');out.push(url);
  }finally{bitmap?.close();if(canvas)canvas.width=canvas.height=0}
 }
 return out;
}
