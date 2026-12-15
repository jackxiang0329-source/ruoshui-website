export function imageParts(images){
 if(!Array.isArray(images)||images.length>2)throw Error('最多两张参考图片');
 let size=0;
 return images.map(url=>{
  if(typeof url!=='string'||!/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(url))throw Error('图片格式无效');
  size+=url.length;if(size>5_600_000)throw Error('图片编码超过 5.6 MB');
  return {type:'image_url',image_url:{url}};
 });
}
export function imageMime(bytes){
 if(!(bytes instanceof Uint8Array)||!bytes.length||bytes.length>2*1024*1024)throw Error('每张参考图片最多 2 MiB');
 if(bytes.length>=8&&[137,80,78,71,13,10,26,10].every((x,i)=>bytes[i]===x))return 'image/png';
 if(bytes.length>=3&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255)return 'image/jpeg';
 if(bytes.length>=12&&String.fromCharCode(...bytes.slice(0,4))==='RIFF'&&String.fromCharCode(...bytes.slice(8,12))==='WEBP')return 'image/webp';
 throw Error('仅支持实际 PNG、JPEG、WebP 图片');
}
