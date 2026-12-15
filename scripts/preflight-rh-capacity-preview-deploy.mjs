// Read only the existing authorized Pages project snapshot. No Cloudflare credentials or writes.
import {readFile} from 'node:fs/promises';
import {verifyCapacityPreviewDeploymentGate} from './ruoshui-cloud-preflight.mjs';
try{
 if(process.argv.length!==2)throw Error('仅接受固定生产项目快照');
 const data=JSON.parse(await readFile('/tmp/rhmath.json','utf8'));
 if(data.success!==true)throw Error('生产项目元数据无效');
 console.log(JSON.stringify(verifyCapacityPreviewDeploymentGate(data.result)));
}catch{
 console.error('独立预览隔离配置核验失败；禁止生产写入。请核对预览域名、固定版本及独立桶绑定。');
 process.exitCode=1;
}
