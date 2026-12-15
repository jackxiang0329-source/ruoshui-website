// 生成上传计划：核对每个文件的完整真实字节，不写远程、不接收任意对象键。
import {createHash} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {lstat,writeFile,realpath} from 'node:fs/promises';
import {resolve,join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {RELEASE,ASSETS,objectKey} from '../cloudflare-rh/latex-workbench/quick/unified-runtime-pins.mjs';
export async function verifyUnifiedAssets(directory){
 const root=await realpath(directory),objects=[];
 for(const [name,pin] of Object.entries(ASSETS)){
  const path=join(root,name),stat=await lstat(path);
  if(!stat.isFile()||stat.size!==pin.bytes||dirname(await realpath(path))!==root)throw Error('资源大小或路径不匹配：'+name);
  const hash=createHash('sha256');let bytes=0;
  for await(const chunk of createReadStream(path)){hash.update(chunk);bytes+=chunk.length;if(bytes>pin.bytes)throw Error('资源读取越界：'+name)}
  if(bytes!==pin.bytes||hash.digest('hex')!==pin.sha256)throw Error('资源完整字节摘要不匹配：'+name);
  objects.push({name,key:objectKey(name),bytes,sha256:pin.sha256,customMetadata:{sha256:pin.sha256,release:RELEASE},contentType:name.endsWith('.js')?'application/javascript':name.endsWith('.wasm')?'application/wasm':'application/octet-stream'});
 }
 return {schema:1,release:RELEASE,objects,totalBytes:objects.reduce((n,x)=>n+x.bytes,0),scope:'verified-local-files-only; not uploaded'};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 if(process.argv.length!==4)throw Error('用法: node scripts/stage-rh-unified-assets.mjs <资源目录> <新计划JSON>');
 const plan=await verifyUnifiedAssets(process.argv[2]);await writeFile(process.argv[3],JSON.stringify(plan,null,2)+'\n',{flag:'wx'});
 console.log('PASS: fixed actual assets',plan.objects.length,plan.totalBytes,'bytes; no remote write');
}
