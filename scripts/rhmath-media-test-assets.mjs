// 测试专用：真实本地文件流模拟 R2 接口，不访问云端。
import {createReadStream} from 'node:fs';
import {lstat} from 'node:fs/promises';
import {join} from 'node:path';
import {Readable} from 'node:stream';
import {preparePlan} from './prepare-rhmath-media-r2.mjs';
export async function fileMediaFixture(dir){
 const plan=await preparePlan(dir),objects=new Map(plan.objects.map(x=>[x.key,x]));
 const counts={head:0,get:0};
 async function read(key,body){
  const p=objects.get(key);if(!p)return null;
  const path=join(dir,p.name),info=await lstat(path).catch(e=>{if(e.code==='ENOENT')return null;throw e});
  if(!info?.isFile())return null;
  return {size:info.size,customMetadata:p.metadata,...(body?{body:Readable.toWeb(createReadStream(path))}:{})};
 }
 const env={RHMATH_MEDIA_ENGINE_ENABLED:'1',RHMATH_MEDIA_ENGINE_PINS:plan.pins,RHMATH_MEDIA_ENGINE_ASSETS:{head:async k=>{counts.head++;return read(k,false)},get:async k=>{counts.get++;return read(k,true)}}};
 return {env,plan,counts};
}
