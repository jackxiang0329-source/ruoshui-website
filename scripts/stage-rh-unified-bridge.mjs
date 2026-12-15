// Pages 仅安装经过验收的轻量桥接与对应源码，不复制 WASM/data。
import {createHash} from 'node:crypto';
import {lstat,readdir,readFile,writeFile,mkdir,copyFile,realpath} from 'node:fs/promises';
import {join,resolve,dirname,relative} from 'node:path';
import {fileURLToPath} from 'node:url';
import {RELEASE} from '../cloudflare-rh/latex-workbench/quick/unified-runtime-pins.mjs';
const MAX=25*1024*1024,MAX_TOTAL=64*1024*1024,MAX_MANIFEST=64*1024;
const sourceNames=['rhmath-quick-source.tar.gz','texlyre-source.tar.gz','texlyre-LICENSE.txt','texlyre-source.txt'];
const allowed=p=>p==='bridge.html'||/^assets\/[A-Za-z0-9_-]+\.(?:js|mjs|css)$/.test(p)||sourceNames.includes(p);
const digest=b=>({bytes:b.length,sha256:createHash('sha256').update(b).digest('hex')});
async function inventory(root,dir='',result=[]){
 for(const name of await readdir(join(root,dir))){
  const p=dir?dir+'/'+name:name,stat=await lstat(join(root,p));
  if(p==='installation.json'){
   if(!stat.isFile()||stat.size<1||stat.size>MAX_MANIFEST)throw Error('已有安装清单文件异常');
   continue;
  }
  if(stat.isDirectory()&&p==='assets'){await inventory(root,p,result);continue}
  if(!stat.isFile()||!allowed(p)||stat.size<1||stat.size>MAX)throw Error('桥接安装目录含不允许的路径或文件：'+p);
  result.push(p);if(result.length>64)throw Error('桥接文件数超限');
 }
 return result;
}
async function inspectBridge(input,requireManifest=false){
 const rootStat=await lstat(input);if(!rootStat.isDirectory())throw Error('桥接根目录必须为真实目录');
 const root=await realpath(input),paths=(await inventory(root)).sort();
 for(const p of ['bridge.html',...sourceNames])if(!paths.includes(p))throw Error('缺少桥接页面或对应源码：'+p);
 const files={};let total=0;
 // Validate the same HTML snapshot that is hashed and later copied.
 function checkBridgeHtml(data){
  const html=new TextDecoder('utf-8',{fatal:true}).decode(data);
  const scripts=[...html.matchAll(/<script\b[^>]*>/gi)];
  const src=scripts.length===1?[...scripts[0][0].matchAll(/^<script\s+type="module"(?:\s+crossorigin)?\s+src="([^"]+)"\s*>$/g)]:[];
  if(src.length!==1||!/^\/texlyre\/rhmath-bridge\/assets\/[A-Za-z0-9_-]+\.(?:js|mjs)$/.test(src[0][1])||!paths.includes(src[0][1].slice('/texlyre/rhmath-bridge/'.length)))throw Error('桥接脚本路径不属于固定目录或脚本数量异常');
 }
 // Validate every byte before any output. Never overwrite an existing bridge.
 for(const p of paths){const data=await readFile(join(root,p));if(data.length>MAX||!data.length)throw Error('桥接文件长度异常');if(p==='bridge.html')checkBridgeHtml(data);files[p]=digest(data);total+=data.length;if(total>MAX_TOTAL)throw Error('桥接安装大小超限')}
 const manifest={schema:1,release:RELEASE,scope:'static-bridge-only-not-resource-readiness',files,totalBytes:total};
 const manifestBytes=Buffer.from(JSON.stringify(manifest,null,2)+'\n');
 // CI 产物已含安装清单；只接受与本轮完整字节重算结果精确一致的清单。
 const prior=await lstat(join(root,'installation.json')).catch(error=>{if(error.code==='ENOENT')return null;throw error});
 if(requireManifest&&!prior)throw Error('缺少桥接安装清单');
 if(prior){
  if(!prior.isFile()||prior.size!==manifestBytes.length||prior.size>MAX_MANIFEST||!(await readFile(join(root,'installation.json'))).equals(manifestBytes))throw Error('已有安装清单与实际桥接字节不一致');
 }
 return {root,paths,files,manifest,manifestBytes};
}
// 发布前复核已经落盘的全部桥接文件；不写文件，不把清单当作可信签名。
export async function verifyStagedBridge(input){return (await inspectBridge(input,true)).manifest;}
export async function stageBridge(input,output){
 const {root,paths,files,manifest,manifestBytes}=await inspectBridge(input);
 await mkdir(output,{recursive:false});
 for(const p of paths){
  const data=await readFile(join(root,p));if(JSON.stringify(digest(data))!==JSON.stringify(files[p]))throw Error('复制期间桥接文件发生变化');
  await mkdir(dirname(join(output,p)),{recursive:true});
  await writeFile(join(output,p),data,{flag:'wx'});
 }
 await writeFile(join(output,'installation.json'),manifestBytes,{flag:'wx'});
 return manifest;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 if(process.argv.length!==4)throw Error('用法: node scripts/stage-rh-unified-bridge.mjs <完整桥接输入目录> <新桥接输出目录>');
 const report=await stageBridge(process.argv[2],process.argv[3]);console.log('PASS: Pages bridge static bytes',Object.keys(report.files).length,report.totalBytes);
}
