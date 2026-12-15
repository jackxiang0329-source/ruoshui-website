import assert from 'node:assert/strict';
import {createCatalogPostgresPoolAdapter,CATALOG_POSTGRES_SQL as SQL} from '../cloudflare-rh/src/catalog-postgres-pool.mjs';
let n=0;
const eq=(a,b)=>{assert.deepEqual(a,b);n++};
const bad=async(p)=>{await assert.rejects(p,{message:'Catalog PostgreSQL query failed'});n++};
function fixture({failAt,wrongAt,releaseFails=false,connectFails=false}={}){
 const calls=[],releases=[];let connects=0;
 const pool={async connect(){connects++;if(connectFails)throw Error('private DSN');return {async query(sql,params){calls.push([sql,params]);const i=calls.length;if(i===failAt)throw Error('private query');return {command:i===wrongAt?'ROLLBACK':i===1?'BEGIN':i===4?'COMMIT':'SELECT',rows:i===3?[{id:'a'}]:[]}},release(destroy){releases.push(destroy);if(releaseFails)throw Error('private release')}}}};
 return {pool,calls,releases,connects:()=>connects};
}
for(const opts of [{pool:null},{statementTimeoutMs:0},{statementTimeoutMs:10001},{lockTimeoutMs:0},{lockTimeoutMs:2501},{lockTimeoutMs:1.5}]){assert.throws(()=>createCatalogPostgresPoolAdapter({pool:fixture().pool,...opts}),/Invalid catalog pool configuration/);n++}
for(const [sql,params] of [[SQL.get,['a']],[SQL.list,['math','',21]]]){
 const f=fixture();const adapter=createCatalogPostgresPoolAdapter({pool:f.pool});eq(await adapter.query(sql,params),{rows:[{id:'a'}]});eq(f.calls.map(x=>x[0]),['BEGIN READ ONLY',"SELECT pg_catalog.set_config('statement_timeout',$1,true), pg_catalog.set_config('lock_timeout',$2,true)",sql,'COMMIT']);eq(f.calls[1][1],['2500','1000']);eq(f.calls[2][1],params);eq(f.releases,[false]);eq(f.connects(),1);
}
for(const key of ['failAt','wrongAt'])for(let i=1;i<=4;i++){
 const f=fixture({[key]:i});await bad(createCatalogPostgresPoolAdapter({pool:f.pool}).query(SQL.get,['a']));eq(f.releases,[true]);eq(f.calls.length,i);
}
for(const opts of [{connectFails:true},{releaseFails:true},{failAt:3,releaseFails:true}]){
 const f=fixture(opts);await bad(createCatalogPostgresPoolAdapter({pool:f.pool}).query(SQL.get,['a']));eq(f.releases,opts.connectFails?[]:[!!opts.failAt]);
}
const f=fixture();const adapter=createCatalogPostgresPoolAdapter({pool:f.pool});
for(const [sql,params] of [['DELETE FROM public.rs_public_catalog',[]],[SQL.get,[]],[SQL.list,['math']], [SQL.get,null]])await bad(adapter.query(sql,params));eq(f.connects(),0);
console.log('Catalog PostgreSQL pool: '+n+' assertions passed (mock pool)');
