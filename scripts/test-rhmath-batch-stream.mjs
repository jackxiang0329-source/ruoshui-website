import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const context=vm.createContext({TextDecoder,TextEncoder});
vm.runInContext(readFileSync(new URL('./rhmath-batch-stream.js',import.meta.url),'utf8'),context);
const api=context.RHMathBatchStream;
const hash='a'.repeat(64),batch={schema:'rhmath-scientific-batch/1',projects:['实验一','实验二'].map(id=>({id,project:{jobs:[{}]}}))};
const rows=[{schema:'rhmath-batch-project/1',index:1,id:'实验一',projectSha256:hash,status:'completed',result:{schema:'rhmath-scientific-project-result/1',projectSha256:hash,completedSteps:1,failedStep:null}},{schema:'rhmath-batch-project/1',index:2,id:'实验二',projectSha256:hash,status:'failed',error:'数值失败'},{schema:'rhmath-batch-summary/1',completedProjects:1,failedProjects:1,totalProjects:2,plannedJobs:2}];
const text=values=>values.map(r=>JSON.stringify(r)+'\n').join('');
function reader(s,size=7){const bytes=new TextEncoder().encode(s);let i=0;return new ReadableStream({pull(c){if(i>=bytes.length)c.close();else c.enqueue(bytes.slice(i,i+=size))}}).getReader()}
test('chunked UTF-8, progress, exact JSONL and final counts',async()=>{const out=[],meta=[];const result=await api.consume(reader(text(rows)),batch,(line,m)=>{out.push(line);meta.push(m)});assert.equal(out.join(''),text(rows));assert.equal(meta[1].error,'数值失败');assert.equal(result.failedProjects,1)});
test('truncated stream retains only complete verified rows',async()=>{const out=[];await assert.rejects(api.consume(reader(text(rows.slice(0,1))+'{"partial":'),batch,line=>out.push(line)),/连接中断/);assert.equal(out.join(''),text(rows.slice(0,1)))});
test('wrong order, summary, digest and extra rows rejected',async()=>{for(const bad of [[rows[1]], [rows[0],rows[1],{...rows[2],completedProjects:2}], [{...rows[0],projectSha256:'bad'}], [...rows,rows[0]]])await assert.rejects(api.consume(reader(text(bad)),batch,()=>{}))});

test('multi-project metric CSV: missing, failure, unexecuted, unsafe path and formula text',async()=>{
 const j={engine:'scipy',operation:'fixture',parameters:{x:2,label:'=SUM(1,2)'}};const plan={schema:'rhmath-scientific-batch/1',projects:['-a','b','c','d'].map(id=>({id,project:{jobs:[j]}}))};
 const completed=(id,index,result)=>({schema:'rhmath-batch-project/1',index,id,status:'completed',result:{steps:[{status:'completed',jobJson:JSON.stringify(j),resultJson:JSON.stringify({engine:'scipy',operation:'fixture',status:'completed',result})}]}});
 const inputs=[completed('-a',1,{metrics:[0,3]}),completed('b',2,{other:1}),{schema:'rhmath-batch-project/1',index:3,id:'c',status:'failed',error:'failed'}].map(x=>new Blob([JSON.stringify(x)+'\n']));
 const r=await api.compare(plan,inputs,1,['metrics',0],['x','label']);assert.equal(r.completed,1);assert.deepEqual(Array.from(r.rows,x=>x.status),['completed','missing-metric','failed','not-run']);assert.equal(r.rows[0].metric,0);assert.ok(r.csv.includes("'=SUM(1,2)"));assert.ok(r.csv.includes("'-a"));assert.ok(r.csv.includes(',2,'));
 await assert.rejects(api.compare(plan,inputs,1,['constructor']),/路径/);await assert.rejects(api.compare(plan,[inputs[1]],1,['metrics']),/顺序/);
});

test('checkpoint import discards incomplete final line and rejects malformed completed rows',()=>{
 assert.equal(api.parseCheckpoint(text(rows.slice(0,1))+'{"partial":').length,1);
 assert.equal(api.parseCheckpoint(text(rows)).length,3);
 for(const s of ['','{"partial":','not json\n','{"schema":"wrong"}\n',text(Array(18).fill(rows[0])),'a'.repeat(8000001)])assert.throws(()=>api.parseCheckpoint(s));
});

test('UTF-8 row budget includes newline; exact bound accepted',async()=>{const base={...rows[0],padding:''};const n=5100000-Buffer.byteLength(text([base]));const padding='研'.repeat(Math.floor(n/3))+'a'.repeat(n%3);const exact={...base,padding};assert.equal(Buffer.byteLength(text([exact])),5100000);await api.consume(reader(text([exact,...rows.slice(1)]),8191),batch,()=>{});await assert.rejects(api.consume(reader(text([{...exact,padding:padding+'a'},...rows.slice(1)]),8191),batch,()=>{}),/响应行超过预算/)});
test('no premature summary on trailing data or read failure',async()=>{for(const tail of ['x','\n',text([rows[0]])]){const out=[];await assert.rejects(api.consume(reader(text(rows)+tail),batch,line=>out.push(line)),/顺序/);assert.equal(out.join(''),text(rows.slice(0,2)))}const out=[];let calls=0;const r={async read(){if(calls++===0)return {done:false,value:new TextEncoder().encode(text(rows))};throw Error('disconnected')},async cancel(){},releaseLock(){}};await assert.rejects(api.consume(r,batch,line=>out.push(line)),/disconnected/);assert.equal(out.join(''),text(rows.slice(0,2)))});
test('reject invalid UTF-8 and release reader',async()=>{let released=false,cancelled=false;const r={async read(){return {done:false,value:new Uint8Array([0xff,10])}},async cancel(){cancelled=true},releaseLock(){released=true}};await assert.rejects(api.consume(r,batch,()=>{}));assert.ok(released&&cancelled)});

test('checkpoint rejects out-of-order, duplicate, invalid completion and premature summary',()=>{
 const malformed=[[rows[1]],[rows[0],{...rows[1],id:rows[0].id}],[{...rows[0],projectSha256:'bad'}],[{...rows[0],result:{...rows[0].result,completedSteps:true}}],[{...rows[0],result:{...rows[0].result,failedStep:1}}],[{...rows[0],status:'pending'}],[rows[2]],[rows[0],rows[1],{...rows[2],failedProjects:0}],[...rows,rows[0]]];
 for(const input of malformed)assert.throws(()=>api.parseCheckpoint(text(input)),/断点/);
 assert.throws(()=>api.parseCheckpoint(text(rows)+'partial'),/额外内容/);
 assert.equal(api.parseCheckpoint(text(rows.slice(0,2))+'{"partial":').length,2);
});
test('checkpoint line budget includes newline and multibyte text',()=>{
 const base={...rows[0],padding:''};const n=5100000-Buffer.byteLength(text([base]));const padding='研'.repeat(Math.floor(n/3))+'a'.repeat(n%3);
 assert.equal(api.parseCheckpoint(text([{...base,padding}])).length,1);
 assert.throws(()=>api.parseCheckpoint(text([{...base,padding:padding+'a'}])),/断点行超限/);
});
test('metric comparison rejects malformed or premature batch summaries',async()=>{
 const blobs=input=>input.map(r=>new Blob([JSON.stringify(r)+'\n']));
 for(const input of [[rows[2],...rows.slice(0,2)],[...rows,rows[2]],[rows[0],rows[1],{...rows[2],totalProjects:1}],[rows[0],rows[1],{...rows[2],plannedJobs:3}],[{...rows[0],status:'pending'}]])await assert.rejects(api.compare(batch,blobs(input),1,['value']),/结果/);
 const result=await api.compare(batch,blobs(rows),1,['value']);assert.equal(result.rows.length,2);assert.equal(result.completed,0);
});
