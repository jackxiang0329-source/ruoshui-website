import assert from 'node:assert/strict';
import {createHyperdriveCatalog} from '../cloudflare-rh/src/catalog-hyperdrive.mjs';
import {CATALOG_POSTGRES_SQL as SQL} from '../cloudflare-rh/src/catalog-postgres-pool.mjs';
let n=0;const eq=(a,b)=>{assert.deepEqual(a,b);n++};
const bad=async(p)=>{await assert.rejects(p,{status:503,message:'Catalog data unavailable'});n++};
const row={id:'a',subject:'math',title:'数学',published_at:'2026-12-10T00:00:00Z'};
const dsn='postgres://fixture:synthetic-secret@hyperdrive.example.test/catalog';
let clients=[],mode='ok',finish;
class Client {
 constructor(options){this.options=options;this.calls=[];this.ends=0;clients.push(this);if(mode==='constructor')throw Error('secret')}
 on(name,fn){assert.equal(name,'error');this.listener=fn}
 async connect(){if(mode==='connect')throw Error('secret');if(mode==='event-connect')this.listener(Error('secret'))}
 async query(sql,params){this.calls.push([sql,params]);if(sql==='BEGIN READ ONLY')return {command:'BEGIN'};if(sql==='COMMIT')return {command:'COMMIT'};if(sql===SQL.get||sql===SQL.list){if(mode==='query')throw Error('secret');if(mode==='event-query')this.listener(Error('secret'));if(mode==='hang')await new Promise(r=>{finish=r});return {command:'SELECT',rows:[row]}}return {command:'SELECT',rows:[]}}
 async end(){this.ends++;if(mode==='end')throw Error('secret')}
}
const config={binding:{connectionString:dsn},Client};
for(const extra of [{binding:null},{binding:{connectionString:'https://wrong'}},{binding:{connectionString:'postgres://host/db'}},{binding:{connectionString:'postgres://user@host/'}},{binding:{connectionString:dsn+'#x'}},{Client:null},{connectionTimeoutMillis:99},{connectionTimeoutMillis:10001},{maxInFlight:0},{maxInFlight:5},{timeoutMs:0},{statementTimeoutMs:0},{lockTimeoutMs:2501}]){assert.throws(()=>createHyperdriveCatalog({...config,...extra}),{message:'Invalid catalog Hyperdrive configuration'});n++}
const store=createHyperdriveCatalog({...config,timeoutMs:60});eq(clients.length,0);eq((await store.get('a')).title,'数学');eq((await store.list({subject:'math'})).items.length,1);eq(clients.length,2);eq(clients.map(c=>c.ends),[1,1]);eq(clients[0].options,{connectionString:dsn,connectionTimeoutMillis:2000});eq(clients[0].calls.map(c=>c[0]),['BEGIN READ ONLY',"SELECT pg_catalog.set_config('statement_timeout',$1,true), pg_catalog.set_config('lock_timeout',$2,true)",SQL.get,'COMMIT']);eq(clients[1].calls[2][1],['math','',21]);
for(const failure of ['connect','event-connect','query','event-query','end','constructor']){mode=failure;await bad(store.get('a'));eq(clients.at(-1).ends,failure==='constructor'?0:1)}
mode='hang';const first=bad(store.get('a'));await first;const count=clients.length;await bad(store.get('a'));eq(clients.length,count);eq(clients.at(-1).ends,0);finish();await new Promise(r=>setImmediate(r));eq(clients.at(-1).ends,1);
mode='ok';eq((await store.get('a')).id,'a');eq(clients.length,count+1);eq(clients.at(-1).ends,1);
const another=createHyperdriveCatalog(config);eq((await another.get('a')).id,'a');eq(clients.length,count+2);eq(clients.at(-1).ends,1);
console.log('Hyperdrive catalog: '+n+' assertions passed (mock Client; no network)');
