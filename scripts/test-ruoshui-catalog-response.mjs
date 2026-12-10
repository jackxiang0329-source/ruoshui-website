import assert from 'node:assert/strict';
import {createCatalogStore} from '../cloudflare-rh/src/catalog-store.mjs';
let n=0;
const eq=(a,b)=>{assert.deepEqual(a,b);n++};
const bad=async(fn,status,message)=>{await assert.rejects(fn,e=>e.status===status&&e.message===message);n++};
const date='2026-12-10T00:00:00Z';
const row=id=>({id,subject:'math',title:'数学',published_at:date});
for(const config of [null,[],true,'postgres',{backend:['postgres']},{backend:new String('d1')},{backend:'__proto__'}]){
 await bad(async()=>createCatalogStore(config),503,'Catalog backend unavailable');
}
for(const backend of ['d1','postgres']){
 let response,calls=0,params,throws=false;
 const run=async(...p)=>{calls++;params=p;if(throws)throw Error('secret connection');return response};
 const store=createCatalogStore({backend,d1:{prepare(){return {bind(...p){return {all:()=>run(...p)}}}}},postgres:{query:(_,p)=>run(...p)}});
 const wrap=rows=>backend==='d1'?{success:true,results:rows}:{rows};
 for(const input of [null,[],true,'math',{subject:'math',limit:0},{subject:'math',limit:1.5},{subject:'math',limit:'2'},{subject:'math',after:null}])await bad(()=>store.list(input),400,'Invalid catalog query');
 eq(calls,0);
 for(const invalid of [null,{},wrap(null),wrap({}),wrap([null]),wrap(Array(1)),wrap([row('a'),row('b')]),wrap([row('b')])]){
  response=invalid;await bad(()=>store.get('a'),503,'Catalog data unavailable');
 }
 for(const rows of [[row('a'),row('a')],[row('b'),row('a')],[row('a')],[{...row('b'),subject:'physics'}],Array(2),[row('b'),row('c'),row('d')]]){
  response=wrap(rows);await bad(()=>store.list({subject:'math',after:'a',limit:1}),503,'Catalog data unavailable');
 }
 if(backend==='d1')for(const success of [false,0,null,'true',undefined,1,[],{}]){response={success,results:[row('a')]};await bad(()=>store.get('a'),503,'Catalog data unavailable')}
 if(backend==='d1'){response={results:[row('a')]};await bad(()=>store.get('a'),503,'Catalog data unavailable');response={results:[]};await bad(()=>store.list({subject:'math'}),503,'Catalog data unavailable')}
 response=wrap([row('b'),row('c')]);eq(await store.list({subject:'math',after:'a',limit:1}),{items:[{id:'b',subject:'math',title:'数学',publishedAt:date}],nextAfter:'b'});eq(params,['math','a',2]);
 response=wrap([]);eq(await store.get('a'),null);eq(await store.list({subject:'math'}),{items:[],nextAfter:null});
 throws=true;await bad(()=>store.get('a'),503,'Catalog data unavailable');
}
console.log('Catalog response: '+n+' assertions passed (mock response envelopes and invalid inputs)');
