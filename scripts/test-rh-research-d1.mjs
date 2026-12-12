import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFile,readdir} from 'node:fs/promises';
import {verifyResearchDatabase,verifyResearchBinding} from './preflight-rh-research-d1.mjs';
const account='a'.repeat(32),token='fixture-only-token',database='12345678-1234-1234-1234-123456789abc';
const config={account,token,database};
const project={name:'rhmath',production_branch:'main',subdomain:'rhmath.pages.dev',deployment_configs:{production:{d1_databases:{DB:{id:database}}}}};
const db=new DatabaseSync(':memory:');
try{
 const dir=new URL('../cloudflare-rh/migrations/',import.meta.url);
 const names=(await readdir(dir)).filter(n=>/^000[2-9]_open_math.*\.sql$/.test(n)).sort();
 assert.equal(names.length,8);
 for(const name of names)db.exec(await readFile(new URL(name,dir),'utf8'));
 const calls=[];
 const fetcher=async(url,opts)=>{
  calls.push({url,method:opts.method});
  assert.equal(opts.redirect,'error');assert.equal(opts.headers.Authorization,'Bearer '+token);
  const path=url.replace('https://api.cloudflare.com/client/v4/accounts/'+account,'');
  if(path==='/pages/projects/rhmath'){assert.equal(opts.method,'GET');return Response.json({success:true,result:project})}
  if(path==='/d1/database/'+database){assert.equal(opts.method,'GET');return Response.json({success:true,result:{uuid:database}})}
  assert.equal(path,'/d1/database/'+database+'/query');assert.equal(opts.method,'POST');
  const {sql}=JSON.parse(opts.body);
  assert.match(sql,/^(SELECT name,type FROM sqlite_master WHERE name LIKE 'om_%'|PRAGMA table_info\(om_[a-z_]+\))$/);
  return Response.json({success:true,result:[{success:true,results:db.prepare(sql).all(),meta:{changed_db:false,changes:0,rows_written:0}}]});
 };
 assert.equal((await verifyResearchDatabase(config,fetcher)).schema,'0009');assert.equal(calls.length,19);
 db.exec('DROP INDEX om_follow_task; DROP TRIGGER om_discussion_published; ALTER TABLE om_source_cursor RENAME COLUMN through_at TO old_through_at');
 await assert.rejects(()=>verifyResearchDatabase(config,fetcher),/column:om_source_cursor.through_at.*index:om_follow_task.*trigger:om_discussion_published/);
 for(const p of [{...project,name:'other'},{...project,production_branch:'preview'},{...project,deployment_configs:{production:{d1_databases:{DB:{id:'other'}}}}}])assert.throws(()=>verifyResearchBinding(p,database));
 await assert.rejects(()=>verifyResearchDatabase({...config,token:''},()=>{throw Error('unexpected request')}),/authorization/);
 for(const fail of [Response.json({success:false}),Response.json({success:true,result:[{success:false}]}),Response.json({success:true,result:[{success:true,results:[],meta:{changed_db:true}}]}),new Response('',{status:403})]){
  await assert.rejects(()=>verifyResearchDatabase(config,(url,opts)=>url.endsWith('/query')?fail.clone():fetcher(url,opts)),/schema incomplete/);
 }
 console.log('PASS actual eight SQLite migrations through D1 REST fixture, exact binding, missing index/trigger/column and response rejection; no Cloudflare requests');
}finally{db.close()}
