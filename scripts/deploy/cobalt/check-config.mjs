// 本机媒体主机预检：只读取显式配置，不联网、不输出值或密钥。
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
export function validateConfig(text){
 if(typeof text!=='string'||text.length>8192)throw Error('配置文件超限');
 const values=Object.create(null);
 for(const line of text.split(/\r?\n/)){
  if(!line.trim()||line.trimStart().startsWith('#'))continue;
  const m=/^(COBALT_IMAGE|COBALT_API_URL)=([^\s#]+)$/.exec(line);
  if(!m||Object.hasOwn(values,m[1]))throw Error('仅允许两个不重复的配置字段');
  values[m[1]]=m[2];
 }
 if(!/^ghcr\.io\/imputnet\/cobalt@sha256:[a-f0-9]{64}$/.test(values.COBALT_IMAGE||''))throw Error('镜像必须固定官方摘要');
 const url=new URL(values.COBALT_API_URL||'');
 const host=url.hostname;
 if(url.protocol!=='https:'||url.username||url.password||url.port||url.pathname!=='/'||url.search||url.hash||!host.includes('.')||host.endsWith('.')||host.includes(':')||/^[0-9.]+$/.test(host)||/\.(local|internal|localhost|test|invalid|example|onion|home|lan)$/.test(host)||host==='cobalt.tools'||host.endsWith('.cobalt.tools'))throw Error('必须是独立授权HTTPS根域名');
 return true;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{validateConfig(readFileSync(new URL('.env',import.meta.url),'utf8'));console.log('配置格式通过；尚未验证镜像内容、DNS、网络或实例。')}catch{console.error('配置不符合固定镜像及独立HTTPS域名约束。');process.exitCode=1}
}
