import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {reservePilotAttempt} from '../cloudflare-rh/src/rhmath-hosted-ai.mjs';
test('real sqlite atomic statement enforces day/calls/output/images and does not refund',async()=>{
 const sqlite=new DatabaseSync(':memory:');
 sqlite.exec(readFileSync(new URL('../cloudflare-rh/ai-pilot-schema/0001_daily.sql',import.meta.url),'utf8'));
 const db={prepare:sql=>({bind:(...args)=>({run:async()=>({success:true,meta:{changes:Number(sqlite.prepare(sql).run(...args).changes)}})})})};
 const day=Date.UTC(2026,11,9);
 for(let i=0;i<8;i++)assert.equal(await reservePilotAttempt(db,{max_tokens:8192,images:1},day),true);
 assert.equal(await reservePilotAttempt(db,{max_tokens:1,images:0},day),false);
 assert.equal(await reservePilotAttempt(db,{max_tokens:1,images:1},day),false);
 assert.deepEqual({...sqlite.prepare('SELECT calls,output_tokens,images FROM ai_pilot_daily').get()},{calls:8,output_tokens:65536,images:8});
 for(let i=0;i<40;i++)assert.equal(await reservePilotAttempt(db,{max_tokens:1,images:0},day+86400000),true);
 assert.equal(await reservePilotAttempt(db,{max_tokens:1,images:0},day+86400000),false);
 sqlite.close();
});
