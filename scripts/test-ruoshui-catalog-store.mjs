import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFile} from 'node:fs/promises';
import {createCatalogStore} from '../cloudflare-rh/src/catalog-store.mjs';
let n=0;const eq=(a,b)=>{assert.deepEqual(a,b);n++};const bad=async(f,status)=>{await assert.rejects(f,e=>e.status===status);n++};
const sqlite=new DatabaseSync(':memory:');
try{
 const schema=await readFile(new URL('../cloudflare-rh/catalog-migrations/d1/0001_public_catalog.sql',import.meta.url),'utf8');sqlite.exec(schema);sqlite.exec(schema);
 const date='2026-12-10T00:00:00Z',insert=sqlite.prepare('INSERT INTO rs_public_catalog VALUES(?,?,?,?,?)');
 for(const [id,subject,title,published] of [['a','math','代数',1],['b','math','分析',1],['c','math','草稿',0],['d','physics','力学',1]])insert.run(id,subject,title,published,date);
 const d1={prepare(sql){return {bind(...p){return {async all(){return {success:true,results:sqlite.prepare(sql).all(...p)}}}}}}};
 let pgCalls=[];const postgres={async query(sql,p){pgCalls.push([sql,p]);assert.ok(sql.includes('$1'));assert.ok(!sql.includes('?'));return {rows:sqlite.prepare(sql.replace('public.rs_public_catalog','rs_public_catalog').replace(/\$[1-3]/g,'?')).all(...p)}}};
 for(const [backend,config] of [['d1',{d1}],['postgres',{postgres}]]){
  const s=createCatalogStore({backend,...config});const a={id:'a',subject:'math',title:'代数',publishedAt:date};
  eq(await s.get('a'),a);eq(await s.get('c'),null);eq(await s.get('unknown'),null);
  eq(await s.list({subject:'math',limit:1}),{items:[a],nextAfter:'a'});
  eq(await s.list({subject:'math',after:'a',limit:1}),{items:[{id:'b',subject:'math',title:'分析',publishedAt:date}],nextAfter:null});
  eq(await s.list({subject:'chemistry'}),{items:[],nextAfter:null});
  await bad(()=>s.get("a' OR 1=1"),400);await bad(()=>s.list({subject:'all'}),400);await bad(()=>s.list({subject:'math',limit:51}),400);await bad(()=>s.list({subject:'math',after:'../bad'}),400);
 }
 eq(pgCalls.length,6);eq(pgCalls[3][1],['math','',2]);
 await bad(async()=>createCatalogStore({backend:'postgres',d1}),503);await bad(async()=>createCatalogStore({backend:'other',d1}),503);
 const broken=createCatalogStore({backend:'postgres',postgres:{async query(){throw Error('private connection secret')}}});await bad(()=>broken.get('a'),503);
 const malformed=createCatalogStore({backend:'postgres',postgres:{async query(){return {rows:[{id:'b',subject:'math',title:'x',published_at:date}]}}}});await bad(()=>malformed.get('a'),503);
 const wrong=createCatalogStore({backend:'postgres',postgres:{async query(){return {rows:[{id:'a',subject:'physics',title:'x',published_at:date}]}}}});await bad(()=>wrong.list({subject:'math'}),503);
 eq(sqlite.prepare('SELECT count(*) AS n FROM rs_public_catalog').get().n,4);
 console.log('Catalog adapter: '+n+' assertions passed (real SQLite; simulated PostgreSQL query contract)');
}finally{sqlite.close()}
