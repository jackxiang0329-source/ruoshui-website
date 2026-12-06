import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createResearchWorkerLease} from '../cloudflare-rh/src/latex-research-worker-lease.js';
function fixture(){
 let id=0;const timers=new Map(),made=[];
 const lease=createResearchWorkerLease(()=>{const w={terminated:0,terminate(){this.terminated++}};made.push(w);return w},{idleMs:15,schedule:fn=>{timers.set(++id,fn);return id},unschedule:n=>timers.delete(n)});
 return {lease,made,timers};
}
test('reuse a successfully completed worker; release idle resource',()=>{
 const {lease,made,timers}=fixture(),a=lease.acquire();lease.release(a);assert.equal(timers.size,1);assert.equal(lease.acquire(),a);assert.equal(timers.size,0);assert.equal(made.length,1);
 lease.release(a);[...timers.values()][0]();assert.equal(a.terminated,1);assert.notEqual(lease.acquire(),a);
});
test('discard cancelled or failed worker, idle error and close',()=>{
 const {lease,timers}=fixture();const a=lease.acquire();lease.discard(a);assert.equal(a.terminated,1);const b=lease.acquire();lease.release(b);b.onerror();assert.equal(b.terminated,1);assert.equal(timers.size,0);const c=lease.acquire();lease.release(c);lease.close();assert.equal(c.terminated,1);assert.equal(timers.size,0);
});
