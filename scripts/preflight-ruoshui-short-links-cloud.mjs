// Read-only invocation; credentials are supplied through the environment, never arguments.
import {verifyShortLinkCloudConfig} from './ruoshui-cloud-preflight.mjs';
const input={
 account:process.env.CLOUDFLARE_ACCOUNT_ID,
 token:process.env.CLOUDFLARE_API_TOKEN,
 productionDatabase:process.env.SHORT_LINK_PRODUCTION_DATABASE_ID,
 previewDatabase:process.env.SHORT_LINK_PREVIEW_DATABASE_ID
};
if(process.argv.length!==2){
 console.error('不接受命令行参数；使用环境变量配置只读 Cloudflare 预检。');
 process.exitCode=1;
}else{
 try{
  const result=await verifyShortLinkCloudConfig(input);
  console.log(JSON.stringify(result,null,2));
 }catch(e){
  // Preflight errors are generated locally, with no remote response body or credential.
  console.error(String(e?.message||'短链云端只读预检失败'));
  process.exitCode=1;
 }
}
