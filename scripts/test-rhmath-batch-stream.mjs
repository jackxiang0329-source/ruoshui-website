import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const context=vm.createContext({TextDecoder});
vm.runInContext(readFileSync(new URL('./rhmath-batch-stream.js',import.meta.url),'utf8'),context);
const api=context.RHMathBatchStream;
const hash='a'.repeat(64),batch={schema:'rhmath-scientific-batch/1',projects:['实验一','实验二'].map(id=>({id,project:{jobs:[{}]}}))};
const rows=[{schema:'rhmath-batch-project/1',index:1,id:'实验一',projectSha256:hash,status:'completed',result:{schema:'rhmath-scientific-project-result/1',projectSha256:hash,completedSteps:1,failedStep:null}},{schema:'rhmath-batch-project/1',index:2,id:'实验二',projectSha256:hash,status:'failed',error:'数值失败'},{schema:'rhmath-batch-summary/1',completedProjects:1,failedProjects:1,totalProjects:2,plannedJobs:2}];
const text=values=>values.map(r=>JSON.stringify(r)+'\n').join('');
function reader(s){const bytes=new TextEncoder().encode(s);let i=0;return new ReadableStream({pull(c){if(i>=bytes.length)c.close();else c.enqueue(bytes.slice(i,i+=7))}}).getReader()}
test('chunked UTF-8, progress, exact JSONL and final counts',async()=>{const out=[],meta=[];const result=await api.consume(reader(text(rows)),batch,(line,m)=>{out.push(line);meta.push(m)});assert.equal(out.join(''),text(rows));assert.equal(meta[1].error,'数值失败');assert.equal(result.failedProjects,1)});
test('truncated stream retains only complete verified rows',async()=>{const out=[];await assert.rejects(api.consume(reader(text(rows.slice(0,1))+'{"partial":'),batch,line=>out.push(line)),/连接中断/);assert.equal(out.join(''),text(rows.slice(0,1)))});
test('wrong order, summary, digest and extra rows rejected',async()=>{for(const bad of [[rows[1]], [rows[0],rows[1],{...rows[2],completedProjects:2}], [{...rows[0],projectSha256:'bad'}], [...rows,rows[0]]])await assert.rejects(api.consume(reader(text(bad)),batch,()=>{}))});
