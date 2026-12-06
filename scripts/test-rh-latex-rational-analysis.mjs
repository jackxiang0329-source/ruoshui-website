import assert from 'node:assert/strict';
import {test} from 'node:test';
import {calculateExact,EXACT_PLAN_PROMPT} from '../cloudflare-rh/src/latex-ai-exact.js';
import {parseUnifiedPlan,needsMathTools,runUnifiedMath} from '../cloudflare-rh/src/latex-ai-tools.js';
const task=(kind,numerator,denominator,extra={})=>({op:'rational_function_'+kind,numerator,denominator,bits:10,...extra});
const calc=(...a)=>calculateExact(task(...a)).result;
const frac=s=>{const [a,b='1']=s.split('/');return [BigInt(a),BigInt(b)]};
const cmp=(a,b)=>{const [x,y]=frac(a),[u,v]=frac(b);return x*v-u*y};
const numeric=s=>{const [a,b]=frac(s);return Number(a)/Number(b)};
test('245个多项式定积分精确值',()=>{
 let cases=0;
 for(let a=-3;a<=3;a++)for(let b=-3;b<=3;b++)for(let c=-2;c<=2;c++){
 const r=calc('definite_integral',[String(a),String(b),String(c)],'1',{lower:'-1',upper:'2',maxPanels:16});
 assert.equal(r.kind,'exact-rational-definite-integral');assert.equal(cmp(r.value,(6*a+3*b+6*c)+'/2'),0n);cases++;
 }assert.equal(cases,245);
});
test('严格定积分包围、反向积分与已知超越数对照',()=>{
 for(let k=1;k<=8;k++)for(let a=0;a<=4;a++){
 const r=calc('definite_integral',String(k),'x^2+1',{lower:String(a),upper:String(a+1),maxPanels:64});
 const value=k*(Math.atan(a+1)-Math.atan(a));
 assert.ok(r.enclosure);assert.ok(numeric(r.enclosure.lower)<=value&&numeric(r.enclosure.upper)>=value);
 assert.equal(r.certificate.outwardRounding,true);
 if(r.certificate.targetReached)assert.ok(cmp(r.enclosure.width,'1/1024')<=0n);
 }
 const f=calc('definite_integral','1','x^2+1',{lower:'0',upper:'1',maxPanels:64});
 const r=calc('definite_integral','1','x^2+1',{lower:'1',upper:'0',maxPanels:64});
 assert.equal(cmp(f.enclosure.lower,r.enclosure.upper.startsWith('-')?r.enclosure.upper.slice(1):'-'+r.enclosure.upper),0n);
 const narrow=calc('definite_integral','1','x^2+1',{lower:'0',upper:'1',maxPanels:1,bits:24});assert.equal(narrow.kind,'unresolved');assert.ok(narrow.enclosure);
});
test('可去间断点、极点及反常积分',()=>{
 const a=calc('definite_integral','x-1','x-1',{lower:'0',upper:'2',maxPanels:16});assert.equal(a.value,'2');assert.equal(a.excludedPointMultiplicity,1);
 for(const [n,d,l,u] of [['1','x','-1','1'],['1','x^2','0','1'],['1','x^2-2','1','2']]){
 const r=calc('definite_integral',n,d,{lower:l,upper:u,maxPanels:16});assert.equal(r.kind,'divergent-improper-integral');assert.equal(r.certificate.nonremovablePoleVerified,true);
 }
});
test('44个抛物线、驻点拐点及排除点',()=>{
 for(let k=-5;k<=5;k++)for(const a of [-3,-1,1,3]){
 const r=calc('analysis',[String(a*k*k),String(-2*a*k),String(a)],'1');
 assert.equal(r.points.length,1);assert.ok(r.points[0].classification.includes(a>0?'strict-local-minimum':'strict-local-maximum'));
 }
 const c=calc('analysis','x^3','1');assert.ok(c.points[0].classification.includes('inflection'));assert.ok(c.points[0].classification.includes('stationary'));
 const h=calc('analysis','(x-1)*x^2','x-1');assert.ok(h.points.some(p=>p.classification.includes('removable-hole')));assert.ok(h.points.some(p=>p.classification.includes('strict-local-minimum')));
 const p=calc('analysis','1','x');assert.equal(p.points[0].classification[0],'pole');assert.ok(!p.points[0].classification.includes('inflection'));
 const q=calc('analysis','x^4-2*x^2','1');assert.equal(q.points.filter(p=>p.classification.includes('strict-local-minimum')).length,2);assert.equal(q.points.filter(p=>p.classification.includes('inflection')).length,2);
});
test('权限与参数范围',async()=>{
 const tasks=[task('analysis','x^3','1'),task('definite_integral','1','x^2+1',{lower:'0',upper:'1',maxPanels:64})].map(task=>({tool:'exact',task}));
 const raw=JSON.stringify({tasks});assert.deepEqual(parseUnifiedPlan(raw,{exact:true}),tasks);assert.throws(()=>parseUnifiedPlan(raw,{}));
 for(const {task} of tasks)assert.ok(EXACT_PLAN_PROMPT.includes(task.op));
 assert.ok(needsMathTools('计算函数单调性'));assert.ok(!needsMathTools('不要计算，只排版反常积分'));
 assert.throws(()=>calc('definite_integral','1','x',{lower:'0',upper:'1',maxPanels:3}));
 const r=await runUnifiedMath({config:{},prompt:'求函数性质与严格定积分',exact:true,request:async()=>raw});assert.equal(r.planning,'completed');assert.equal(r.records.length,2);
});
