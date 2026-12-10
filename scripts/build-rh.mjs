import {cp,rm,mkdir,writeFile,readFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
// 统一构建子进程契约：顺序执行，继承日志，保留原失败退出码。
function runCommand(command,args){
 const result=spawnSync(command,args,{stdio:'inherit'});
 if(result.status!==0)process.exit(result.status??1);
}
const runNode=args=>runCommand(process.execPath,args);
for(const p of ['cloudflare-rh/src/worker.js','cloudflare-rh/public/app.js','cloudflare-rh/public/workspace.js','cloudflare-rh/public/open-math-workspace.js','cloudflare-rh/public/open-math-guides.js','cloudflare-rh/public/open-math-pages.js','cloudflare-rh/public/open-math-ui.js','cloudflare-rh/public/open-math-archive.js','cloudflare-rh/public/open-math-offline.js','cloudflare-rh/public/open-math-global.js','cloudflare-rh/public/open-math-analytics.js','cloudflare-rh/public/open-math-research.js','cloudflare-rh/public/open-math-admin.js','cloudflare-rh/public/problems.js','cloudflare-rh/public/sw.js','cloudflare-rh/public/atlas.js','cloudflare-rh/public/independent-sample.js','cloudflare-rh/scripts/collect-independent.mjs','cloudflare-rh/scripts/translate-open-math.mjs','cloudflare-rh/scripts/translate-open-math-google.mjs','cloudflare-rh/scripts/translate-open-math-free.mjs','cloudflare-rh/scripts/verify-open-math.mjs','cloudflare-rh/scripts/build-lean-runner.mjs','cloudflare-rh/scripts/import-open-math-formal.mjs','cloudflare-rh/scripts/import-open-math-unsolved.mjs']){
 runNode(['--check',p]);
}
runNode(['scripts/test-ruoshui-brand.mjs']);
runNode(['--experimental-sqlite','scripts/test-ruoshui-site-security.mjs']);
runNode(['--experimental-sqlite','scripts/test-ruoshui-research-admin-security.mjs']);
runNode(['scripts/test-ruoshui-cloud-preflight.mjs']);
runNode(['scripts/test-ruoshui-storage-capacity.mjs']);
runNode(['scripts/test-ruoshui-storage-topology.mjs']);
runNode(['--experimental-sqlite','scripts/test-ruoshui-catalog-store.mjs']);
runNode(['scripts/test-ruoshui-catalog-postgres-health.mjs']);
runNode(['scripts/test-ruoshui-catalog-validation.mjs']);
runNode(['scripts/test-ruoshui-catalog-response.mjs']);
runNode(['--unhandled-rejections=strict','scripts/test-ruoshui-catalog-budget.mjs']);
runNode(['--unhandled-rejections=strict','scripts/test-ruoshui-catalog-budget-integration.mjs']);
runNode(['--unhandled-rejections=strict','scripts/test-ruoshui-catalog-pool.mjs']);
runNode(['--unhandled-rejections=strict','scripts/test-ruoshui-catalog-pool-integration.mjs']);
runNode(['scripts/test-ruoshui-catalog-pg-driver-guard.mjs']);
runNode(['--unhandled-rejections=strict','scripts/test-ruoshui-catalog-direct.mjs']);
runNode(['--unhandled-rejections=strict','scripts/test-ruoshui-catalog-hyperdrive.mjs']);
runNode(['--unhandled-rejections=strict','scripts/test-ruoshui-catalog-api.mjs']);
runNode(['--unhandled-rejections=strict','scripts/test-ruoshui-catalog-ui.mjs']);
runNode(['scripts/test-ruoshui-catalog-import-plan.mjs']);
runNode(['--unhandled-rejections=strict','scripts/test-ruoshui-catalog-release-diff.mjs']);
runNode(['--experimental-sqlite','--unhandled-rejections=strict','scripts/test-ruoshui-catalog-sqlite-rehearsal.mjs']);
runNode(['--experimental-sqlite','--unhandled-rejections=strict','scripts/test-ruoshui-catalog-release-history.mjs']);
runNode(['--experimental-sqlite','--unhandled-rejections=strict','scripts/test-ruoshui-catalog-audit-schema.mjs']);
runNode(['--experimental-sqlite','--unhandled-rejections=strict','scripts/test-ruoshui-catalog-sqlite-writer.mjs']);
runNode(['--experimental-sqlite','--unhandled-rejections=strict','scripts/test-ruoshui-catalog-audit-verify.mjs']);
runNode(['--experimental-sqlite','--unhandled-rejections=strict','scripts/test-ruoshui-catalog-audit-budget.mjs']);
runNode(['scripts/preview-ruoshui-catalog-import.mjs','data/catalog/approved-manifest.json']);
runNode(['--experimental-sqlite','scripts/test-ruoshui-account-core.mjs']);
runNode(['--experimental-sqlite','scripts/test-ruoshui-account-session-api.mjs']);
runNode(['--experimental-sqlite','scripts/test-ruoshui-google-identity.mjs']);
runNode(['scripts/test-ruoshui-google-transport.mjs']);
runNode(['--experimental-sqlite','scripts/test-ruoshui-google-login-transaction.mjs']);
runNode(['--experimental-sqlite','scripts/test-ruoshui-google-login-api.mjs']);
runNode(['--experimental-sqlite','scripts/test-ruoshui-google-login-maintenance.mjs']);
runNode(['--experimental-sqlite','scripts/test-ruoshui-google-confirmation.mjs']);
runNode(['scripts/test-ruoshui-account-center.mjs']);
runNode(['--experimental-sqlite','scripts/test-ruoshui-workspace-core.mjs']);
runNode(['--experimental-sqlite','scripts/test-ruoshui-workspace-export.mjs']);
runNode(['--experimental-sqlite','scripts/test-ruoshui-private-files.mjs']);
runNode(['--experimental-sqlite','scripts/test-ruoshui-file-recovery.mjs']);
runNode(['--experimental-sqlite','scripts/test-ruoshui-backup-crypto.mjs']);
runNode(['--experimental-sqlite','scripts/test-ruoshui-session-retention.mjs']);
runNode(['scripts/test-ruoshui-api-security-gate.mjs']);
runNode(['scripts/test-ruoshui-exam-request.mjs']);
runNode(['scripts/test-rhmath-network-core.mjs']);
runNode(['scripts/test-rhmath-network-gateway.mjs']);
runNode(['scripts/test-rhmath-network-ui.mjs']);
runNode(['scripts/test-rhmath-mdnice-library.mjs']);
runNode(['scripts/test-rhmath-mdnice-core.mjs']);
runNode(['scripts/test-rhmath-mdnice-formula-core.mjs']);
runNode(['scripts/test-rhmath-mdnice-mathjax-stage.mjs']);
runNode(['scripts/test-rhmath-media-assets.mjs']);
runNode(['scripts/test-rhmath-media-r2-plan.mjs']);
runNode(['scripts/test-rhmath-media-asset-stream.mjs']);
runNode(['scripts/test-rhmath-media-local.mjs']);
runNode(['scripts/test-rhmath-media-workbench.mjs']);
runNode(['--experimental-sqlite','scripts/test-rhmath-media-budget.mjs']);
runNode(['scripts/test-rhmath-media-subtitles.mjs']);
runNode(['scripts/test-rhmath-media-timeline.mjs']);
runNode(['scripts/test-rhmath-exam-integration.mjs']);
runNode(['scripts/test-rhmath-exam-service.mjs']);
runNode(['scripts/sync-rh-corpus.mjs','--self-test']);
runNode(['cloudflare-rh/scripts/collect-independent.mjs','--self-test']);
runNode(['cloudflare-rh/scripts/test-open-math.mjs']);
runNode(['--experimental-sqlite','cloudflare-rh/scripts/test-open-math-local.mjs']);
runNode(['cloudflare-rh/scripts/verify-open-math.mjs','--self-test']);
runNode(['cloudflare-rh/scripts/verify-open-math-batch.mjs','--self-test']);
runNode(['cloudflare-rh/scripts/audit-known-evidence.mjs']);
runNode(['cloudflare-rh/scripts/translate-open-math.mjs','--self-test']);
runNode(['cloudflare-rh/scripts/translate-open-math-google.mjs','--self-test']);
runNode(['cloudflare-rh/scripts/translate-open-math-free.mjs','--self-test']);
await rm('dist-rh',{recursive:true,force:true});
await mkdir('dist-rh');
await cp('cloudflare-rh/public','dist-rh',{recursive:true});
runNode(['scripts/build-rh-latex.mjs','dist-rh']);
runNode(['cloudflare-rh/scripts/import-open-math-formal.mjs','dist-rh']);
runNode(['cloudflare-rh/scripts/import-open-math-unsolved.mjs','dist-rh']);
if(process.env.OM_MO_POSTS_XML||process.env.OM_MO_USERS_XML||process.env.OM_MO_SNAPSHOT){if(!process.env.OM_MO_POSTS_XML||!process.env.OM_MO_USERS_XML||!process.env.OM_MO_SNAPSHOT)throw Error('Incomplete MathOverflow snapshot configuration');
const python=process.env.OM_PYTHON||'python3';
for(const args of [['--self-test'],['--posts',process.env.OM_MO_POSTS_XML,'--users',process.env.OM_MO_USERS_XML,'--snapshot',process.env.OM_MO_SNAPSHOT,'--output','dist-rh/open-math-mathoverflow-index.json']]){runCommand(python,['cloudflare-rh/scripts/import-mathoverflow.py',...args]);
 }
}
runNode(['scripts/sync-rh-research-index.mjs','--self-test']);
runNode(['scripts/sync-rh-research-text.mjs','--self-test']);
runNode(['scripts/audit-rh-research-text.mjs','--self-test']);
let hasText=false;try{await readFile('cloudflare-rh/public/open-math-text/manifest.json');hasText=true}catch(e){if(e.code!=='ENOENT')throw e}if(hasText){
 runNode(['scripts/audit-rh-research-text.mjs','dist-rh']);
 runNode(['scripts/audit-rh-source-dedup.mjs']);
}
const routeSource=await readFile('cloudflare-rh/public/open-math-pages.js','utf8');
const {pages}=await import('data:text/javascript;base64,'+Buffer.from(routeSource).toString('base64'));
const template=await readFile('dist-rh/open-math.html','utf8');
// 百宝箱首页由 public/index.html 提供；开放数学独立路由沿用原模板。
for(const [key,page] of Object.entries(pages)){if(key==='home')continue;
if(!/^[a-z]+(?:\/[a-z]+(?:-[a-z]+)*)?$/.test(key))throw Error('非法开放数学页面路径');
const dir='dist-rh/open-math/'+key;
await mkdir(dir,{recursive:true});
await writeFile(dir+'/index.html',template.replace(/<title>[^<]*<\/title>/,'<title>'+page.title+' · RHMath · 弱水百宝箱</title>'));}console.log('Open Math routes generated: '+Object.keys(pages).length);
// 自包含 Pages Worker；固定资源路由只在显式版本与既有 R2 绑定下启用。
await import('esbuild').then(({build})=>build({entryPoints:['cloudflare-rh/src/worker.js'],outfile:'dist-rh/_worker.js',bundle:true,format:'esm',platform:'neutral',target:'es2022',legalComments:'inline'}));
const revision=process.env.GITHUB_SHA||'development';
if(!/^(?:[a-f0-9]{40}|development)$/.test(revision))throw Error('Invalid release revision');
await writeFile('dist-rh/open-math-release.json',JSON.stringify({revision,openMathSchema:'0006',homepage:'ruoshui-toolbox',rhCollection:'retired',builtAt:new Date().toISOString()}));
await writeFile('dist-rh/_routes.json',JSON.stringify({version:1,include:['/api/*','/texlyre/core/busytex/*','/static/media-engine/*'],exclude:[]}));
const p=JSON.parse(await readFile('dist-rh/problems.json','utf8'));
if(p.problems.length!==8||p.community.group!=='1098718508'||p.community.title!=='数学爱好者交流群'||p.problems.some(x=>!x.progress?.length))throw Error('Catalog invalid');
console.log('Pages build ready: dist-rh');