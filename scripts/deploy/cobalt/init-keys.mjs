// 仅在管理员自己的主机执行；不打印或覆盖密钥，失败回滚本次创建。
import {randomUUID,randomBytes} from 'node:crypto';
import {writeFileSync,openSync,closeSync,unlinkSync} from 'node:fs';
const key=randomUUID(),access=randomBytes(32).toString('base64url');
const dir=new URL('./',import.meta.url),created=[];
try{
 for(const [name,body] of [['keys.json',JSON.stringify({[key]:{name:'RHMath',limit:10}},null,2)+'\n'],['rhmath-media-secrets.local','COBALT_API_KEY='+key+'\nRHMATH_MEDIA_ACCESS_TOKEN='+access+'\n']]){
  const file=new URL(name,dir),fd=openSync(file,'wx',0o600);created.push(file);
  try{writeFileSync(fd,body)}finally{closeSync(fd)}
 }
 console.log('已创建本地密钥文件。请通过安全渠道配置 Pages Secrets；不要提交。');
}catch{
 let rollback=true;for(const file of created.reverse())try{unlinkSync(file)}catch{rollback=false}
 console.error(rollback?'初始化失败；本次创建已回滚，既有文件未覆盖。':'初始化失败；回滚不完整，请管理员检查本地目录。');
 process.exitCode=1;
}
