// 在管理员自己的媒体主机执行；绝不打印密钥，不覆盖既有配置。
import {randomUUID,randomBytes} from 'node:crypto';
import {openSync,writeFileSync,closeSync,unlinkSync,lstatSync} from 'node:fs';
const key=randomUUID(), access=randomBytes(32).toString('base64url');
const dir=new URL('./',import.meta.url);
const keys=new URL('keys.json',dir);
const secrets=new URL('rhmath-media-secrets.local',dir);
const created=[];
function exists(path){
  try{lstatSync(path);return true}catch(e){if(e.code==='ENOENT')return false;throw e}
}
function create(path,text){
  const fd=openSync(path,'wx',0o600);created.push(path);
  try{writeFileSync(fd,text)}finally{closeSync(fd)}
}
try{
  if(exists(keys)||exists(secrets))throw Error('密钥文件已存在');
  create(keys,JSON.stringify({[key]:{name:'RHMath',limit:10}},null,2)+'\n');
  create(secrets,'COBALT_API_KEY='+key+'\nRHMATH_MEDIA_ACCESS_TOKEN='+access+'\n');
  console.log('已在当前目录创建本地密钥文件。请通过安全渠道配置 Pages Secrets；不要提交。');
}catch(e){
  let clean=true;
  for(const path of created.reverse())try{unlinkSync(path)}catch{clean=false}
  console.error(clean?'密钥初始化失败；既有文件未覆盖，本次新建文件已清理。':'密钥初始化失败；清理未完成，请管理员检查残留文件。');
  process.exitCode=1;
}
