// 生成待审核 R2 对象清单，或核验下载回来的真实文件；不调用云服务、不写生产配置。
import {createHash} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {lstat,readFile,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {MEDIA_FILES,MEDIA_RELEASE,mediaPins,mediaObjectKey} from '../cloudflare-rh/src/media-asset-route.mjs';
export async function inspectAssets(dir){
 const assets={};
 for(const name of MEDIA_FILES){
  const path=join(dir,name),info=await lstat(path),max=(name.endsWith('.wasm')?64:4)*1024*1024;
  if(!info.isFile()||info.size<1||info.size>max)throw Error('资源类型或大小异常：'+name);
  const hash=createHash('sha256');let bytes=0;
  for await(const chunk of createReadStream(path)){bytes+=chunk.length;if(bytes>max)throw Error('资源超过限制：'+name);hash.update(chunk)}
  if(bytes!==info.size)throw Error('资源读取期间大小变化：'+name);
  assets[name]={bytes,sha256:hash.digest('hex')};
 }
 return assets;
}
export async function preparePlan(dir){
 const m=JSON.parse(await readFile(join(dir,'manifest.json'),'utf8'));
 if(m.wrapper!=='0.12.15'||m.core!=='0.12.10'||m.enabled!==true)throw Error('请先使用既有固定版本 staging 脚本');
 const assets=await inspectAssets(dir);
 if(m.wasmBytes!==assets['core/ffmpeg-core.wasm'].bytes)throw Error('WASM 大小与 staging 清单不一致');
 const pins=JSON.stringify({release:MEDIA_RELEASE,assets});
 return {pins,objects:MEDIA_FILES.map(name=>({name,key:mediaObjectKey(name,assets[name]),...assets[name],contentType:name.endsWith('.wasm')?'application/wasm':'application/javascript',metadata:{sha256:assets[name].sha256,release:MEDIA_RELEASE}}))};
}
export async function verifyReadback(dir,raw){
 const pins=mediaPins(raw);if(!pins)throw Error('无效固定资源清单');
 const actual=await inspectAssets(dir);
 for(const n of MEDIA_FILES)if(actual[n].bytes!==pins[n].bytes||actual[n].sha256!==pins[n].sha256)throw Error('真实字节读回不一致：'+n);
 return MEDIA_FILES.length;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const [mode,dir,file]=process.argv.slice(2);
 if(!dir||!file||!['plan','verify'].includes(mode)||process.argv.length!==5)throw Error('用法：node scripts/prepare-rhmath-media-r2.mjs plan|verify <资源目录> <计划 JSON 文件>');
 if(mode==='plan'){const p=await preparePlan(dir);await writeFile(file,JSON.stringify(p,null,2)+'\n',{flag:'wx'});console.log('已生成候选对象清单，未上传任何资源。')}
 else{const p=JSON.parse(await readFile(file,'utf8'));console.log('真实字节 SHA-256 核验通过：'+await verifyReadback(dir,p.pins)+' 项。')}
}
