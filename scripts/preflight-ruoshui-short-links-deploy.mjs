// Read the project snapshot from the existing authorization step. Never print it.
import {readFile} from 'node:fs/promises';
import {verifyShortLinkDeploymentGate} from './ruoshui-cloud-preflight.mjs';
try{
 if(process.argv.length!==2)throw Error('仅接受固定生产项目快照');
 const data=JSON.parse(await readFile('/tmp/rhmath.json','utf8'));
 if(data.success!==true)throw Error('生产项目元数据无效');
 const result=await verifyShortLinkDeploymentGate(data.result,{
  account:process.env.CLOUDFLARE_ACCOUNT_ID,token:process.env.CLOUDFLARE_API_TOKEN,
  productionDatabase:process.env.SHORT_LINK_PRODUCTION_DATABASE_ID,previewDatabase:process.env.SHORT_LINK_PREVIEW_DATABASE_ID
 });
 console.log(JSON.stringify(result));
}catch{
 console.error('短链发布前只读配置核验失败；请核查两个环境的开关、隔离数据库 UUID、权限与安全配置。未执行迁移。');
 process.exitCode=1;
}
