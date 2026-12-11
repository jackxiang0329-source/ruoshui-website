import assert from 'node:assert/strict';
import {createCatalogAdmission,createCatalogQueryBudget} from '../cloudflare-rh/src/catalog-query-budget.mjs';
import {catalogApi} from '../cloudflare-rh/src/catalog-api.mjs';
import {CATALOG_POSTGRES_SQL as SQL} from '../cloudflare-rh/src/catalog-postgres-pool.mjs';
let n=0;const eq=(a,b)=>{assert.deepEqual(a,b);n++};const bad=async(p,re)=>{await assert.rejects(p,re);n++};const pause=()=>new Promise(r=>setImmediate(r));
for(const limit of [0,65,1.5,'2']){assert.throws(()=>createCatalogAdmission(limit),/Invalid query admission/);n++}
const admit=createCatalogAdmission(1),release=admit();assert.throws(admit,/exhausted/);n++;release();release();const next=admit();assert.throws(admit,/exhausted/);n++;next();
const one=createCatalogQueryBudget({timeoutMs:30,maxInFlight:1,admit}),two=createCatalogQueryBudget({timeoutMs:30,maxInFlight:1,admit});
let finish;const a=one(()=>new Promise(r=>{finish=r}));const expired=bad(a,/deadline/);await pause();await bad(two(()=>0),/exhausted/);await expired;await bad(two(()=>0),/exhausted/);finish();await pause();eq(await two(()=>42),42);
await bad(one(()=>{throw Error('sync failure')}),/sync failure/);eq(await two(()=>43),43);
let reject;const late=one(()=>new Promise((r,j)=>{reject=j}));await bad(late,/deadline/);await bad(two(()=>0),/exhausted/);reject(Error('late failure'));await pause();eq(await two(()=>44),44);
const row={id:'a',subject:'math',title:'合成',published_at:'2026-12-10T00:00:00Z'};
const pending=[];let d1Calls=0,pgCalls=0,clients=0,ends=0;
const hold=()=>new Promise((resolve,reject)=>pending.push({resolve,reject}));
const db={prepare(){d1Calls++;return {bind(){return {async all(){await hold();return {success:true,results:[row]}}}}}}};
class Client{constructor(){clients++}on(){}async connect(){}async query(sql){if(sql===SQL.get){pgCalls++;await hold();return {command:'SELECT',rows:[row]}}return {command:sql==='BEGIN READ ONLY'?'BEGIN':sql==='COMMIT'?'COMMIT':'SELECT',rows:[]}}async end(){ends++}}
const d1={RUOSHUI_API_GATE:'1',RUOSHUI_CATALOG_BACKEND:'d1',CATALOG_DB:db},hd={RUOSHUI_API_GATE:'1',RUOSHUI_CATALOG_BACKEND:'hyperdrive',CATALOG_HYPERDRIVE:{connectionString:'postgres://fixture:secret@hyperdrive.example.test/catalog'}};
const call=(env,q='?id=a')=>catalogApi(new Request('https://fixture.test/api/public-catalog'+q),env,{Client});
const requests=Array.from({length:8},(_,i)=>call(i%2?hd:d1));await pause();eq(pending.length,8);eq(d1Calls,4);eq(pgCalls,4);eq(clients,4);
for(const env of [d1,hd]){const blocked=await call(env);eq(blocked.status,503);eq(await blocked.json(),{error:'Catalog unavailable'})}
eq((await call(d1,'?id=BAD')).status,400);eq(d1Calls,4);eq(clients,4);
for(const p of pending)p.resolve();eq((await Promise.all(requests)).map(r=>r.status),Array(8).fill(200));eq(ends,4);
const recovery=call(hd);await pause();eq(pending.length,9);pending.at(-1).resolve();eq((await recovery).status,200);eq(ends,5);
console.log('Catalog cross-request admission: '+n+' assertions passed (mock D1/Hyperdrive; shared counter)');
