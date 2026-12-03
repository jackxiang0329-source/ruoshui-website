import assert from "node:assert/strict";
import {revisionOf,requireRevision,autoPreference,hasUnsavedChanges,createDeferredAction,projectTransaction} from "./persistence.mjs";
assert.equal(revisionOf(null),null);
assert.equal(revisionOf(undefined),null);
assert.equal(revisionOf({version:1}),"legacy");
assert.equal(revisionOf({revision:"r1"}),"r1");
assert.doesNotThrow(()=>requireRevision(null,null));
assert.doesNotThrow(()=>requireRevision({version:1},"legacy"));
assert.doesNotThrow(()=>requireRevision({revision:"r1"},"r1"));
assert.throws(()=>requireRevision({revision:"r2"},"r1"),/另一标签页/);
assert.throws(()=>requireRevision(null,"r1"));
assert.throws(()=>requireRevision({version:1},null));
assert.equal(autoPreference("0"),false);
assert.equal(autoPreference(null),true);
assert.equal(autoPreference("1"),true);
console.log("高级工程版本和保存偏好逻辑测试通过（非真实 IndexedDB 浏览器测试）");

assert.equal(hasUnsavedChanges(0,0),false);
assert.equal(hasUnsavedChanges(3,2),true);
assert.equal(hasUnsavedChanges(3,3),false);
assert.equal(hasUnsavedChanges(0,-1),true);


// Deterministic timer callbacks and mocked transaction lifecycle; no real IndexedDB claim.
let seq=0,runs=0,revision=1,ready=true;const callbacks=new Map();
const scheduler=createDeferredAction({eligible:()=>ready,generation:()=>revision,run:()=>runs++,setTimer:cb=>{callbacks.set(++seq,cb);return seq},clearTimer:id=>callbacks.delete(id)});
assert.equal(scheduler.schedule(),true);const stale=callbacks.get(1);
assert.equal(scheduler.schedule(),true);stale();assert.equal(runs,0);
const current=callbacks.get(2);current();current();assert.equal(runs,1);
scheduler.schedule();revision++;callbacks.get(3)();assert.equal(runs,1);
scheduler.schedule();ready=false;callbacks.get(4)();assert.equal(runs,1);
assert.equal(scheduler.schedule(),false);ready=true;scheduler.schedule();const cancelled=callbacks.get(5);scheduler.cancel();cancelled();assert.equal(runs,1);
function mockDb(){
 let tx,req,closed=0,writes=0;
 const store={get:key=>(req={key,result:{revision:'r1'}}),put:()=>{writes++}};
 const db={transaction:()=>tx={objectStore:()=>store,abort:()=>tx.onabort()},close:()=>{closed++}};
 return {db,get tx(){return tx},get req(){return req},get closed(){return closed},get writes(){return writes}};
}
const good=mockDb();
const saved=projectTransaction(async()=>good.db,'projects','readwrite',store=>store.get('active'),(store,row)=>{requireRevision(row,'r1');store.put({revision:'r2'},'active');return 'r2'},'failed');
await Promise.resolve();good.req.onsuccess();assert.equal(good.writes,1);good.tx.oncomplete();assert.equal(await saved,'r2');assert.equal(good.closed,1);
const conflict=mockDb();
const rejected=projectTransaction(async()=>conflict.db,'projects','readwrite',store=>store.get('active'),(store,row)=>{requireRevision(row,'stale');store.put({},'active')},'failed');
const result=assert.rejects(rejected,/另一标签页/);
await Promise.resolve();conflict.req.onsuccess();await result;assert.equal(conflict.writes,0);assert.equal(conflict.closed,1);
