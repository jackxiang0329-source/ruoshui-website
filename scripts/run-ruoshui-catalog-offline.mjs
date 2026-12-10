// Dependency-free catalog acceptance. The real PostgreSQL driver fixture is deliberately excluded.
import {spawnSync} from 'node:child_process';
import {mkdirSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
const root=fileURLToPath(new URL('../',import.meta.url));
const suites=[
 'admission','api','api-sqlite','audit-archive','audit-budget','audit-crypto','audit-schema','audit-verify',
 'backup-confirm','backup-r2','budget-integration','budget','deployment-metadata','direct','gateway','http-loopback','hyperdrive',
 'import-plan','pg-driver-guard','pool-integration','pool','postgres-health',
 'release-diff','release-history','response','sqlite-rehearsal','sqlite-writer','store','ui','validation'
];
if(process.argv.length!==2)throw Error('No arguments supported');
const tasks=suites.map(name=>({name,args:['scripts/test-ruoshui-catalog-'+name+'.mjs']}));
tasks.push({name:'gateway-full-worker',args:['scripts/test-ruoshui-catalog-gateway.mjs','--worker']});
tasks.push({name:'http-loopback-full-worker',args:['scripts/test-ruoshui-catalog-http-loopback.mjs','--worker']});
tasks.push({name:'google-callback-boundary',args:['scripts/test-ruoshui-google-callback-boundary.mjs']});
tasks.push({name:'google-login-api',args:['scripts/test-ruoshui-google-login-api.mjs']});
tasks.push({name:'cloud-preflight',args:['scripts/test-ruoshui-cloud-preflight.mjs']});
tasks.push({name:'approved-manifest',args:['scripts/preview-ruoshui-catalog-import.mjs','--check','data/catalog/approved-manifest.json'],privateOutput:true});
const results=[];
for(const task of tasks){
 const start=performance.now();
 const r=spawnSync(process.execPath,['--experimental-sqlite','--unhandled-rejections=strict',...task.args],{cwd:root,encoding:'utf8',timeout:30000,maxBuffer:256*1024,windowsHide:true});
 const ok=r.status===0&&!r.error&&!r.signal;
 const result={name:task.name,ok,exitCode:r.status??null,signal:r.signal??null,errorCode:r.error?.code??null,elapsedMs:Math.round(performance.now()-start)};
 // Manifest preview may include approved metadata; never copy it to logs or artifacts.
 if(!task.privateOutput){result.stdout=(r.stdout??'').slice(-8192);result.stderr=(r.stderr??'').slice(-8192)}
 results.push(result);
 console.log((ok?'PASS ':'FAIL ')+task.name+' ('+result.elapsedMs+' ms)');
 if(!ok&&!task.privateOutput)console.error(result.stderr||result.stdout||result.errorCode||'No diagnostic output');
}
const report={schema:1,scope:'offline-catalog-only',node:process.version,passed:results.filter(r=>r.ok).length,total:results.length,results};
mkdirSync(join(root,'test-results'),{recursive:true});
writeFileSync(join(root,'test-results','ruoshui-catalog-offline.json'),JSON.stringify(report,null,2)+'\n');
console.log('Catalog offline acceptance: '+report.passed+'/'+report.total+' checks passed');
if(report.passed!==report.total)process.exitCode=1;
