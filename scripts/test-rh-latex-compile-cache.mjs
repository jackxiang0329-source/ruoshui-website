import assert from 'node:assert/strict';
import {compileRuntimeOptions,runtimeResultIsObsolete,compileIdentity,sameCompileInput,createIdleCompile,idleCompileEligible,resultIsCurrent,shouldCompileNext,reusableCompile,boundedCompileRecord,MAX_REUSE_BYTES} from '../cloudflare-rh/src/latex-compile-cache.js';
const main={doc:'source',name:'main.tex',engine:'xelatex'},file=new Blob(['test']),files=new Map([['a.tex',file]]),id=compileIdentity(main,files);
assert.ok(sameCompileInput(id,compileIdentity(main,files)));
assert.ok(!sameCompileInput(id,compileIdentity({...main,doc:'new'},files)));
assert.ok(!sameCompileInput(id,compileIdentity({...main,engine:'pdflatex'},files)));
assert.ok(!sameCompileInput(id,compileIdentity({...main,name:'new.tex'},files)));
assert.ok(!sameCompileInput(id,compileIdentity(main,new Map([['a.tex',new Blob(['test'])]]))));
assert.ok(!sameCompileInput(id,compileIdentity(main,new Map([['b.tex',file]]))));
files.clear();assert.ok(!sameCompileInput(id,compileIdentity(main,files)));
let eligible=true,runs=0,n=0,callbacks=new Map();
const idle=createIdleCompile({eligible:()=>eligible,run:()=>runs++,setTimer:fn=>{callbacks.set(++n,fn);return n},clearTimer:k=>callbacks.delete(k)});
assert.ok(idle.schedule());const old=callbacks.get(1);assert.ok(idle.schedule());old();assert.equal(runs,0);
callbacks.get(2)();assert.equal(runs,1);
idle.schedule();eligible=false;callbacks.get(3)();assert.equal(runs,1);
assert.equal(idle.schedule(),false);eligible=true;idle.schedule();const late=callbacks.get(4);idle.cancel();late();assert.equal(runs,1);
console.log('Exact input PDF reuse and idle scheduling regression passed.');

const job={generation:5,abort:new AbortController()},other={generation:5,abort:new AbortController()};
assert.equal(resultIsCurrent(job,job,5),true);
assert.equal(resultIsCurrent(job,job,6),false);
assert.equal(resultIsCurrent(job,other,5),false);
assert.equal(shouldCompileNext(job,6,true),true);
assert.equal(shouldCompileNext(job,5,true),false);
assert.equal(shouldCompileNext(job,6,false),false);
job.abort.abort();
assert.equal(resultIsCurrent(job,job,5),false);
assert.equal(shouldCompileNext(job,6,true),false);

const prior=boundedCompileRecord(id,{size:100},'log','synctex');
assert.equal(reusableCompile(prior,id),prior);
assert.equal(reusableCompile(prior,id,true),null);
assert.equal(reusableCompile(null,id),null);
assert.equal(reusableCompile(prior,compileIdentity({...main,engine:'pdflatex'},new Map([['a.tex',file]]))),null);
assert.equal(boundedCompileRecord(id,{size:MAX_REUSE_BYTES},'x',null),null);
assert.equal(boundedCompileRecord(id,{size:MAX_REUSE_BYTES-4},'x','y').sync,'y');
assert.equal(boundedCompileRecord(id,{size:0},'',null),null);
assert.equal(boundedCompileRecord(id,{size:MAX_REUSE_BYTES-2},'x','y'),null);
console.log('Compile cache eligibility and combined PDF/log/SyncTeX size budget passed.');

const eligibleDraft={enabled:true,active:null,engineBusy:false,ioBusy:false,pendingZip:null,composingSource:false,composingChild:false,hidden:false,source:'\\documentclass{book}'};
assert.equal(idleCompileEligible(eligibleDraft),true);
for(const key of ['active','engineBusy','ioBusy','pendingZip','composingSource','composingChild','hidden'])assert.equal(idleCompileEligible({...eligibleDraft,[key]:true}),false,key);
assert.equal(idleCompileEligible({...eligibleDraft,enabled:false}),false);
assert.equal(idleCompileEligible({...eligibleDraft,source:'  '}),false);
let childGeneration=20,childRuns=0,childState={...eligibleDraft},childCallbacks=new Map(),childCounter=0;
const childIdle=createIdleCompile({eligible:()=>idleCompileEligible(childState),run:()=>childRuns++,setTimer:fn=>{childCallbacks.set(++childCounter,fn);return childCounter},clearTimer:key=>childCallbacks.delete(key)});
const childJob={generation:childGeneration,abort:new AbortController()};
childState.active=childJob;childGeneration++; // unsaved child edit while a compile snapshot is running
assert.equal(resultIsCurrent(childJob,childJob,childGeneration),false);
assert.equal(childIdle.schedule(),false);
assert.equal(shouldCompileNext(childJob,childGeneration,true),true);
childState.active=null;childState.composingChild=true;
assert.equal(childIdle.schedule(),false);
childState.composingChild=false;assert.equal(childIdle.schedule(),true);
const staleChildTimer=childCallbacks.get(1);
childGeneration++;assert.equal(childIdle.schedule(),true);
staleChildTimer();assert.equal(childRuns,0);
childCallbacks.get(2)();assert.equal(childRuns,1);
childIdle.schedule();const discardedChildTimer=childCallbacks.get(3);childIdle.cancel();discardedChildTimer();assert.equal(childRuns,1);

// Identical source cannot reuse a PDF from a different runtime/lifecycle.
{
 const input=new Map([['a.tex',file]]);
 const modes=[compileRuntimeOptions(false,false),compileRuntimeOptions(false,true),compileRuntimeOptions(true,false)];
 assert.deepEqual(modes.map(m=>m.runtimeMode),['siglum-shared','siglum-isolated','busytex']);
 assert.equal(compileRuntimeOptions(true,true).runtimeMode,'busytex');
 assert.ok(modes.every(Object.isFrozen));
 assert.throws(()=>compileRuntimeOptions('true',false));
 assert.throws(()=>compileIdentity(main,input,'unknown'));
 for(const mode of modes){const identity=compileIdentity(main,input,mode.runtimeMode),record=boundedCompileRecord(identity,{size:100},'log',null);
  for(const next of modes){
   assert.equal(!!reusableCompile(record,compileIdentity(main,input,next.runtimeMode)),mode.runtimeMode===next.runtimeMode);
   assert.equal(runtimeResultIsObsolete(identity,next.runtimeMode),mode.runtimeMode!==next.runtimeMode);
  }
  assert.equal(reusableCompile(record,{...identity,runtimeMode:undefined}),null);
 }
}

// Native PDF and no-result states are independent of browser runtime switching.
assert.equal(runtimeResultIsObsolete({name:'main.tex',doc:'native'},'busytex'),false);
assert.equal(runtimeResultIsObsolete(null,'siglum-shared'),false);
assert.throws(()=>runtimeResultIsObsolete(id,'unknown'));
