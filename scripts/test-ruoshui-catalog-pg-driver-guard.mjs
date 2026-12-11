import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const script=fileURLToPath(new URL('./test-ruoshui-catalog-pg-driver.mjs',import.meta.url));
const baseline={...process.env,GITHUB_ACTIONS:'true',RUOSHUI_PG_FIXTURE:'disposable-ci-only',PGHOST:'127.0.0.1',PGDATABASE:'rs_catalog',PGUSER:'postgres',PGPASSWORD:'fixture-only',PGPORT:'5432',RUOSHUI_PG_MODULE:'/nonexistent/pg'};
const cases=[['GITHUB_ACTIONS','false'],['RUOSHUI_PG_FIXTURE','incorrect'],['PGHOST','example.invalid'],['PGDATABASE','production'],['PGUSER','root'],['PGPASSWORD','wrong'],['PGPORT','65536'],['RUOSHUI_PG_MODULE','pg']];
for(const [key,value] of cases){
 const result=spawnSync(process.execPath,['--unhandled-rejections=strict',script],{env:{...baseline,[key]:value},encoding:'utf8',timeout:5000});
 assert.equal(result.status,1,key);assert.match(result.stderr,/Refusing real driver fixture outside disposable CI/,key);
}
console.log('Catalog real driver guard: '+cases.length+' refusal scenarios passed');
