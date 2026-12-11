import assert from 'node:assert/strict';
import {examEditionEntries,compileExamEdition,createExamResultStore} from '../cloudflare-rh/src/latex-exam-editions.mjs';
const fixture={title:'数学模拟试卷',questions:String.raw`\section*{第1题} 求 $\int_0^1 x\,dx$。`,solutions:String.raw`\subsection*{第1题解析} 由原函数可得 $\int_0^1 x\,dx=\frac12$。`};
const q=new Map(examEditionEntries(fixture,'questions')),a=new Map(examEditionEntries(fixture,'solutions')),decode=x=>new TextDecoder().decode(x);
assert.deepEqual([...q.keys()],['main.tex','sections/questions.tex']);
assert.deepEqual([...a.keys()],['main.tex','sections/questions.tex','sections/solutions.tex']);
assert.deepEqual(q.get('sections/questions.tex'),a.get('sections/questions.tex'));
assert.ok(!decode(q.get('main.tex')).includes('solutions.tex'));
assert.ok(decode(a.get('main.tex')).includes('sections/solutions.tex'));
assert.ok(decode(q.get('main.tex')).includes('试题版'));
assert.ok(decode(a.get('main.tex')).includes('解析版'));
assert.deepEqual(examEditionEntries({...fixture,solutions:null},'questions'),[...q]);
assert.throws(()=>examEditionEntries({...fixture,solutions:''},'solutions'),/不能为空/);
assert.throws(()=>examEditionEntries({...fixture,questions:''},'questions'),/不能为空/);
assert.throws(()=>examEditionEntries({...fixture,title:'\\input{bad}'},'questions'),/标题/);
assert.throws(()=>examEditionEntries({...fixture,title:'x'.repeat(81)},'questions'),/标题/);
assert.throws(()=>examEditionEntries({...fixture,questions:'汉'.repeat(180000)},'questions'),/512/);
assert.throws(()=>examEditionEntries(fixture,'unknown'),/版本/);
assert.throws(()=>examEditionEntries({...fixture,solutions:'x'.repeat(524289)},'solutions'),/512/);
console.log('15 exam edition assertions passed.');


const abort={aborted:false,throwIfAborted(){if(this.aborted)throw Error('cancelled')}};
const goodPdf=new Uint8Array([1,2,3]);
let captured,passes=0,alive=true;
const options={signal:abort,isCurrent:()=>alive,run:async payload=>{passes++;captured=payload;return {success:true,pdf:goodPdf,log:'clean'}},validPdf:bytes=>bytes===goodPdf,assessLog:()=>({warnings:[]})};
const compiledQ=await compileExamEdition(fixture,'questions',options);
assert.equal(compiledQ.outcome,'compiled');
assert.equal(compiledQ.edition,'questions');
assert.deepEqual(Object.keys(captured.additionalFiles),['sections/questions.tex']);
assert.equal(captured.engine,'xelatex');
assert.equal(captured.mainFile,'main.tex');
assert.equal(captured.arphic,false);
assert.ok(!captured.source.includes('solutions.tex'));
assert.deepEqual(compiledQ.pdf,goodPdf);
assert.ok(compiledQ.pdf!==goodPdf);
const compiledA=await compileExamEdition(fixture,'solutions',options);
assert.deepEqual(Object.keys(captured.additionalFiles),['sections/questions.tex','sections/solutions.tex']);
assert.equal(compiledA.edition,'solutions');
assert.ok(captured.source.includes('sections/solutions.tex'));
assert.equal((await compileExamEdition(fixture,'questions',{...options,assessLog:()=>({warnings:['字体缺字']})})).outcome,'review');
const failed=await compileExamEdition(fixture,'questions',{...options,run:async()=>({success:false,error:'failure',log:'x'.repeat(17000)})});
assert.equal(failed.outcome,'failed');assert.equal(failed.pdf,undefined);assert.equal(failed.log.length,16000);
assert.equal((await compileExamEdition(fixture,'questions',{...options,validPdf:()=>false})).outcome,'failed');
await assert.rejects(()=>compileExamEdition(fixture,'questions',{...options,run:async()=>({success:true,pdf:new Uint8Array(30*1024*1024+1),log:'ok'}),validPdf:()=>true}),/30 MiB/);
alive=false;const before=passes;
await assert.rejects(()=>compileExamEdition(fixture,'questions',options),/失效/);
assert.equal(passes,before);
alive=true;
await assert.rejects(()=>compileExamEdition(fixture,'questions',{...options,run:async()=>{alive=false;return {success:true,pdf:goodPdf}}}),/失效/);
alive=true;
await assert.rejects(()=>compileExamEdition(fixture,'questions',{...options,run:async()=>{abort.aborted=true;return {success:true,pdf:goodPdf}}}),/cancelled/);
abort.aborted=false;
console.log('22 independent exam compile result and cancellation assertions passed.');


const store=createExamResultStore();
const qToken=store.begin('questions'),aToken=store.begin('solutions');
assert.ok(store.current(qToken));assert.ok(store.current(aToken));
assert.equal(store.publish(qToken,compiledQ),true);
assert.equal(store.publish(qToken,compiledQ),false);
assert.equal(store.publish(aToken,compiledA),true);
assert.equal(store.get('questions').edition,'questions');
assert.equal(store.get('solutions').edition,'solutions');
store.invalidate('solutions');
assert.equal(store.get('questions').edition,'questions');
assert.equal(store.get('solutions'),null);
const aOld=store.begin('solutions'),aNew=store.begin('solutions');
assert.equal(store.publish(aOld,compiledA),false);
assert.throws(()=>store.publish(aNew,compiledQ),/无效/);
assert.equal(store.publish(aNew,compiledA),true);
const aCancelled=store.begin('solutions');store.clear('solutions');
assert.equal(store.publish(aCancelled,compiledA),false);
assert.equal(store.get('questions').edition,'questions');
const qPending=store.begin('questions');store.invalidate('title');
assert.equal(store.publish(qPending,compiledQ),false);
assert.equal(store.get('questions'),null);assert.equal(store.get('solutions'),null);
const qAgain=store.begin('questions');store.publish(qAgain,compiledQ);
const aAgain=store.begin('solutions');store.publish(aAgain,compiledA);
store.invalidate('questions');
assert.equal(store.get('questions'),null);assert.equal(store.get('solutions'),null);
assert.throws(()=>store.begin('invalid'),/版本/);
assert.throws(()=>store.invalidate('invalid'),/未知/);
const last=store.begin('questions');store.clearAll();assert.equal(store.current(last),false);
console.log('22 independent result slot assertions passed.');

// Use the actual shared quality gate, not a mock that ignores engineTrace.
import {assessCompileLog} from '../cloudflare-rh/src/latex-starters.js';
const capacityTrace='Cannot enlarge memory, requested 603983872 bytes, but the limit is 603979776 bytes!';
const fontTrace='internal error; cannot read font names';
for(const edition of ['questions','solutions']){
 for(const [trace,warning] of [[capacityTrace,'引擎内存或容量故障'],[fontTrace,'底层字体初始化失败']]){
  const nominal=await compileExamEdition(fixture,edition,{...options,assessLog:assessCompileLog,run:async()=>({success:true,pdf:goodPdf,log:'Output written on main.pdf',engineTrace:trace})});
  assert.equal(nominal.outcome,'review');
  assert.ok(nominal.warnings.includes(warning));
  assert.ok(nominal.log.includes('[引擎回调（独立节选）]\\n'+trace));
  const rejected=await compileExamEdition(fixture,edition,{...options,assessLog:assessCompileLog,run:async()=>({success:false,error:'exit 1',log:'',engineTrace:trace})});
  assert.equal(rejected.outcome,'failed');
  assert.equal(rejected.pdf,undefined);
  assert.ok(rejected.warnings.includes(warning));
  assert.ok(rejected.log.includes(trace));
 }
 const clean=await compileExamEdition(fixture,edition,{...options,assessLog:assessCompileLog,run:async()=>({success:true,pdf:goodPdf,log:'Output written on main.pdf'})});
 assert.equal(clean.outcome,'compiled');
 assert.equal(clean.log,'Output written on main.pdf');
}
const separated=await compileExamEdition(fixture,'questions',{...options,assessLog:assessCompileLog,run:async()=>({success:true,pdf:goodPdf,log:'Output written on main.pdf\\nnot enough memo',engineTrace:'ry for buffer allocation'})});
assert.ok(!separated.warnings.includes('引擎内存或容量故障'));
console.log('Both exam editions preserve independent hard-runtime evidence and review classification.');
