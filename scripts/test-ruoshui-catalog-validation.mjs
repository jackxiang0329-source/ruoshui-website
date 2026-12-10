import assert from 'node:assert/strict';
import {createCatalogStore} from '../cloudflare-rh/src/catalog-store.mjs';
let n=0;const eq=(a,b)=>{assert.deepEqual(a,b);n++};
const base={id:'a',subject:'math',title:'数学',published_at:'2026-12-10T00:00:00Z'};
const dates=['2024-02-29T23:59:59Z','2000-02-29T00:00:00Z','0001-01-01T00:00:00Z','9999-12-31T23:59:59Z'];
const badDates=['2026-02-29T00:00:00Z','1900-02-29T00:00:00Z','2026-04-31T00:00:00Z','2026-00-01T00:00:00Z','2026-01-00T00:00:00Z','2026-13-01T00:00:00Z','2026-01-01T24:00:00Z','2026-01-01T00:60:00Z','2026-01-01T00:00:60Z','0000-01-01T00:00:00Z','2026-01-01T00:00:00Z\n','2026-01-01T00:00:00+00:00',null];
const titles=['数学','𠀀'.repeat(512),'😀'.repeat(512),'é'.repeat(512),'e\u0301'.repeat(256)];
const badTitles=['',' \t\n','𠀀'.repeat(513),'a'.repeat(513),'x\0y','\ud800','\udc00',null];
for(const backend of ['d1','postgres']){
 let row=base,queries=[];
 const query=async(sql,params)=>{queries.push([sql,params]);return [row]};
 const store=createCatalogStore({backend,d1:{prepare(sql){return {bind(...p){return {async all(){return {success:true,results:await query(sql,p)}}}}}}},postgres:{async query(sql,p){return {rows:await query(sql,p)}}}});
 for(const published_at of dates){row={...base,published_at};eq((await store.get('a')).publishedAt,published_at)}
 for(const title of titles){row={...base,title};eq((await store.get('a')).title,title)}
 for(const published_at of badDates){row={...base,published_at};await assert.rejects(()=>store.get('a'),e=>e.status===503&&e.message==='Catalog data unavailable');n++}
 for(const title of badTitles){row={...base,title};await assert.rejects(()=>store.get('a'),e=>e.status===503&&e.message==='Catalog data unavailable');n++}
 row=base;await store.list({subject:'math'});eq(queries.at(-1)[0].includes(backend==='postgres'?'FROM public.rs_public_catalog':'FROM rs_public_catalog'),true);
 eq(queries.at(-1)[1],['math','',21]);
}
console.log('Catalog validation: '+n+' assertions passed (mock D1 and PostgreSQL response contracts)');
