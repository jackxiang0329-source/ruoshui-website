// A bounded 32x32 RGB texture encoded as lowercase hexadecimal, not a URL or executable asset.
export function validateTexture(raw){
 if(typeof raw!=='string'||raw.length!==32*32*6||!/^[0-9a-fA-F]+$/.test(raw))throw Error('贴图必须是32×32 RGB十六进制像素');
 return raw.toLowerCase();
}
export function textureBytes(raw){
 const hex=validateTexture(raw),bytes=new Uint8Array(32*32*3);
 for(let i=0;i<bytes.length;i++)bytes[i]=parseInt(hex.slice(i*2,i*2+2),16);
 return bytes;
}
export function pixelsToTexture(rgba){
 if(!(rgba instanceof Uint8ClampedArray)||rgba.length!==32*32*4)throw Error('无效贴图像素');
 let hex='';
 for(let i=0;i<rgba.length;i+=4)for(let j=0;j<3;j++)hex+=rgba[i+j].toString(16).padStart(2,'0');
 return hex;
}
export function pngTextureDimensions(header){
 if(!(header instanceof Uint8Array)||header.length<33||![137,80,78,71,13,10,26,10].every((v,i)=>header[i]===v))throw Error('仅支持有效PNG图片');
 const v=new DataView(header.buffer,header.byteOffset,header.byteLength);
 if(v.getUint32(8)!==13||String.fromCharCode(...header.slice(12,16))!=='IHDR')throw Error('PNG头部无效');
 const width=v.getUint32(16),height=v.getUint32(20);
 if(width<1||height<1||width>4096||height>4096||width*height>8000000)throw Error('PNG尺寸超限');
 return {width,height};
}
export async function prepareLocalTexture(file,doc=document){
 if(!file||file.type!=='image/png'||!file.size||file.size>2*1024*1024)throw Error('请选择2 MiB以内PNG图片');
 const dims=pngTextureDimensions(new Uint8Array(await file.slice(0,33).arrayBuffer()));
 if(typeof createImageBitmap!=='function')throw Error('浏览器不支持本地图片解码');
 let bitmap,canvas;
 try{
  bitmap=await createImageBitmap(file);
  if(bitmap.width!==dims.width||bitmap.height!==dims.height)throw Error('解码尺寸与PNG头部不一致');
  canvas=doc.createElement('canvas');canvas.width=32;canvas.height=32;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});if(!ctx)throw Error('画布不可用');
  ctx.fillStyle='#ffffff';ctx.fillRect(0,0,32,32);ctx.drawImage(bitmap,0,0,32,32);
  return pixelsToTexture(ctx.getImageData(0,0,32,32).data);
 }finally{bitmap?.close();if(canvas){canvas.width=0;canvas.height=0}}
}
