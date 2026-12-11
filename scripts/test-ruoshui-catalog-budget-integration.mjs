import assert from 'node:assert/strict';
import {createCatalogStore} from '../cloudflare-rh/src/catalog-store.mjs';
let n=0;
const eq=(a,b)=>{assert.deepEqual(a,b);n++};
const bad=async(p,status,message)=>{await assert.rejects(p,e=>e.status===status&&e.message===message);n++};
const row={id:'a',subject:'math',title:'数学',published_at:'2026-12-10T00:00:00Z'};
for(const backend of ['d1','postgres']){
 let calls=0,resolve,reject,mode='hang';
 const wrap=()=>backend==='d1'?{success:true,results:[row]}:{rows:[row]};
 const query=()=>{calls++;return mode==='hang'?new Promise((r,j)=>{resolve=r;reject=j}):Promise.resolve(wrap())};
 const config={backend,d1:{prepare(){return {bind(){return {all:query}}}}},postgres:{query},timeoutMs:40,maxInFlight:1};
 for(const options of [{timeoutMs:0},{maxInFlight:0}])await bad(Promise.resolve().then(()=>createCatalogStore({...config,...options})),503,'Catalog backend unavailable');
 const store=createCatalogStore(config);
 const unavailable=p=>bad(p,503,'Catalog data unavailable');
 const first=unavailable(store.get('a'));
 await unavailable(store.list({subject:'math'}));await first;eq(calls,1);
 await bad(store.get('INVALID'),400,'Invalid catalog id');
 await unavailable(store.get('a'));eq(calls,1);
 resolve(wrap());await new Promise(r=>setImmediate(r));
 mode='ok';eq((await store.get('a')).id,'a');eq(calls,2);
 mode='hang';await unavailable(store.get('a'));reject(Error('private backend detail'));await new Promise(r=>setImmediate(r));
 mode='ok';eq((await store.list({subject:'math'})).items.length,1);eq(calls,4);
}
console.log('Catalog budget integration: '+n+' assertions passed');
