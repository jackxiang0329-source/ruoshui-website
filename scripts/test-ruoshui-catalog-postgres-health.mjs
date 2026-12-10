import assert from 'node:assert/strict';
import {probeCatalogPostgres} from '../cloudflare-rh/src/catalog-postgres-health.mjs';
let n=0;const eq=(a,b)=>{assert.deepEqual(a,b);n++};const bad=async(f,re)=>{await assert.rejects(f,re);n++};
const config={expectedDatabase:'rs_catalog',expectedRole:'rs_catalog_reader',timeoutMs:1000};
const valid={database_ok:true,role_ok:true,role_restricted:true,can_read:true,can_write:false};
let calls=[],closed=0;
const connect=async()=>({async query(sql,p){calls.push([sql,p]);return {rows:sql.includes('pg_roles')?[valid]:[]}},async close(){closed++}});
eq(await probeCatalogPostgres({...config,connect}),{ok:true,backend:'postgres',scope:'identity, selected role privileges and catalog columns only'});eq(calls.length,2);eq(calls[0][1],['rs_catalog','rs_catalog_reader']);eq(calls[1][1],[]);eq(closed,1);
for(const extra of [{expectedDatabase:'bad;sql'},{expectedRole:''},{timeoutMs:0},{timeoutMs:10001},{connect:null}])await bad(()=>probeCatalogPostgres({...config,connect,...extra}),/configuration/);
for(const row of [{...valid,database_ok:false},{...valid,role_ok:false},{...valid,role_restricted:false},{...valid,can_read:false},{...valid,can_write:true},{...valid,can_write:null}]){
 let count=0;await bad(()=>probeCatalogPostgres({...config,connect:async()=>({query:async()=>({rows:[row]}),close:async()=>{count++}})}),/probe failed/);eq(count,1);
}
await bad(()=>probeCatalogPostgres({...config,connect:async()=>({query:async()=>({rows:[valid,valid]}),close:async()=>{}})}),/probe failed/);
await bad(()=>probeCatalogPostgres({...config,connect:async()=>({query:async()=>{throw Error('secret dsn')},close:async()=>{}})}),/^Error: Catalog PostgreSQL probe failed$/);
await bad(()=>probeCatalogPostgres({...config,connect:async()=>({query:async()=>({rows:[valid]}),close:async()=>{}})}),/probe failed/);
let late,lateClosed=0;await bad(()=>probeCatalogPostgres({...config,timeoutMs:10,connect:()=>new Promise(r=>{late=r})}),/probe failed/);late({close:async()=>{lateClosed++}});await new Promise(r=>setTimeout(r,0));eq(lateClosed,1);
let stalledClosed=0;await bad(()=>probeCatalogPostgres({...config,timeoutMs:10,connect:async()=>({query:()=>new Promise(()=>{}),close:async()=>{stalledClosed++}})}),/probe failed/);eq(stalledClosed,1);
await bad(()=>probeCatalogPostgres({...config,timeoutMs:10,connect:async()=>({query:async(sql)=>({rows:sql.includes('pg_roles')?[valid]:[]}),close:()=>new Promise(()=>{})})}),/probe failed/);
console.log('PostgreSQL health probe: '+n+' assertions passed (mock connection lifecycle)');
