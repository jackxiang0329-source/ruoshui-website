import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {reserveMediaBudget,MEDIA_MINUTE_LIMIT,MEDIA_DAY_LIMIT} from '../cloudflare-rh/src/media-budget.mjs';
const schema=readFileSync(new URL('./deploy/cobalt/media-budget.sql',import.meta.url),'utf8');
const sql=new DatabaseSync(':memory:');sql.exec(schema);
// D1 接口适配，实际 SQL 由 SQLite 执行，不模拟扣减逻辑。
const db={prepare(query){const stmt=sql.prepare(query);return {bind(...args){return {first:async()=>stmt.get(Object.fromEntries(args.map((v,i)=>['?'+(i+1),v])))??null}},first:async()=>stmt.get()??null}}};
const start=86400000*20000+1234;
try{
 assert.deepEqual(await reserveMediaBudget(null,start),{ok:false,status:503});
 assert.deepEqual(await reserveMediaBudget({prepare(){throw Error('private')}},start),{ok:false,status:503});
 const first=await Promise.all(Array.from({length:25},()=>reserveMediaBudget(db,start)));
 assert.equal(first.filter(x=>x.ok).length,MEDIA_MINUTE_LIMIT);
 assert.equal(first.filter(x=>x.status===429).length,15);assert.equal(first.find(x=>!x.ok).retryAfter,59);
 sql.exec(schema);assert.equal((await reserveMediaBudget(db,start)).status,429);
 for(let minute=1;minute<30;minute++)for(let i=0;i<10;i++)assert.equal((await reserveMediaBudget(db,start+minute*60000)).ok,true);
 const daily=await reserveMediaBudget(db,start+30*60000);assert.equal(daily.status,429);assert.equal(daily.retryAfter,84599);
 assert.equal(sql.prepare('SELECT day_count FROM rhmath_media_budget').get().day_count,MEDIA_DAY_LIMIT);
 assert.equal((await reserveMediaBudget(db,start+86400000)).ok,true);
 assert.equal((await reserveMediaBudget(db,start)).status,503);
 sql.exec('DELETE FROM rhmath_media_budget');assert.equal((await reserveMediaBudget(db,start)).status,503);
 sql.exec(schema);assert.equal((await reserveMediaBudget(db,start)).ok,true);
 console.log('真实 SQLite：并发调用上限、分钟/UTC 日预算、重复初始化、时钟回退及缺行拒绝通过');
}finally{sql.close()}
