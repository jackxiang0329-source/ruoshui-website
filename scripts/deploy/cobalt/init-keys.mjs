// 在管理员自己的媒体主机执行；绝不打印密钥，不覆盖既有配置。
import {randomUUID,randomBytes} from 'node:crypto';
import {writeFileSync} from 'node:fs';
const key=randomUUID(), access=randomBytes(32).toString('base64url');
const dir=new URL('./',import.meta.url);
const keys=new URL('keys.json',dir);
const secrets=new URL('rhmath-media-secrets.local',dir);
try{
  writeFileSync(keys,JSON.stringify({[key]:{name:'RHMath',limit:10}},null,2)+'\n',{flag:'wx',mode:0o600});
  writeFileSync(secrets,'COBALT_API_KEY='+key+'\nRHMATH_MEDIA_ACCESS_TOKEN='+access+'\n',{flag:'wx',mode:0o600});
  console.log('已在当前目录创建本地密钥文件。请通过安全渠道配置 Pages Secrets；不要提交。');
}catch(e){console.error('密钥初始化失败；未覆盖任何文件。检查文件是否已存在或部分创建。');process.exitCode=1}
