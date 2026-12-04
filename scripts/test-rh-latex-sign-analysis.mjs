import assert from 'node:assert/strict';
import {test} from 'node:test';
import {calculateExact,EXACT_PLAN_PROMPT} from '../cloudflare-rh/src/latex-ai-exact.js';
import {parseUnifiedPlan,needsMathTools,runUnifiedMath} from '../cloudflare-rh/src/latex-ai-tools.js';
const calc=t=>calculateExact(t).result;
const rational=(numerator,denominator,relation='ge',bits=12)=>({op:'rational_inequality',numerator,denominator,relation,bits});
const factor=(roots,sign)=>roots.reduce((p,r)=>{const q=Array(p.length+1).fill(0n);p.forEach((v,i)=>{q[i]-=v*BigInt(r);q[i+1]+=v});return q},[BigInt(sign)]).map(String);
const compare=(x,s)=>{const [a,b='1']=s.split('/');return BigInt(x)*BigInt(b)-2n*BigInt(a)};
const rootCompare=(x,r)=>{if(compare(x,r.isolation.lower)<0n)return -1;if(compare(x,r.isolation.upper)>0n)return 1;if(r.isolation.exact)return 0;throw Error('测试样本位于未精确表示的隔离段');};
const cellContains=(r,c,x)=>{const l=c.leftRoot===null?1:rootCompare(x,r.roots[c.leftRoot-1]),u=c.rightRoot===null?-1:rootCompare(x,r.roots[c.rightRoot-1]);return (l>0||l===0&&c.leftClosed)&&(u<0||u===0&&c.rightClosed)};
test('六种比较关系及定义域的独立因式符号核对',()=>{
 const sets=[[],[-2],[-1,-1],[0],[0,0,1],[-2,1,1],[-2,0,2]];
 let cases=0,checks=0;
 // 整数根在二分中不一定恰好命中；根据已知因式根顺序独立确定代数根位置。
 for(const ns of sets)for(const ds of sets)for(const sn of [-1,0,1])for(const sd of [-1,1]){
  const n=sn===0?['0']:factor(ns,sn),d=factor(ds,sd),known=[...new Set(sn===0?ds:[...ns,...ds])].sort((a,b)=>a-b);
  for(const relation of ['lt','le','eq','ne','ge','gt']){
   const r=calc(rational(n,d,relation));assert.equal(r.roots.length,known.length);
   r.roots.forEach((root,i)=>{const v=2*known[i];assert.ok(compare(v,root.isolation.lower)>=0n&&compare(v,root.isolation.upper)<=0n);assert.equal(root.denominatorMultiplicity,ds.filter(x=>x===known[i]).length);assert.equal(root.numeratorMultiplicity,sn===0?null:ns.filter(x=>x===known[i]).length)});
   for(let j=-6;j<=6;j++){
    const x=j/2,sgn=(roots,s)=>roots.reduce((v,a)=>v*Math.sign(x-a),s),dn=sgn(ds,sd),nn=sgn(ns,sn),s=dn?nn*dn:null;
    const expected=s!==null&&({lt:s<0,le:s<=0,eq:s===0,ne:s!==0,ge:s>=0,gt:s>0})[relation];
    const actual=r.solution.some(c=>{const l=c.leftRoot===null?-Infinity:known[c.leftRoot-1],u=c.rightRoot===null?Infinity:known[c.rightRoot-1];return (x>l||x===l&&c.leftClosed)&&(x<u||x===u&&c.rightClosed)});
    assert.equal(actual,expected);checks++;
   }cases++;
  }
 }
 assert.equal(cases,1764);assert.equal(checks,22932);
});
test('无理根、可去间断点、零分子及未定义点',()=>{
 const q=calc(rational('x^2-2','x^2-2','eq'));assert.equal(q.solution.length,0);assert.equal(q.roots.length,2);assert.ok(q.roots.every(x=>x.classification==='removable-hole'));
 const r=calc(rational('x^2-2','x^2-2','ge'));assert.equal(r.solution.length,3);assert.deepEqual(r.domain.excludedRootIds,[1,2]);
 const z=calc(rational('0','x-1','eq'));assert.equal(z.solution.length,2);
 const chart=calc({op:'polynomial_sign_chart',polynomial:'(x-1)^2*(x+2)',bits:16});assert.deepEqual(chart.intervals.map(x=>x.sign),[-1,1,1]);
 const zero=calc({op:'polynomial_inequality',polynomial:'0',relation:'ge',bits:12});assert.deepEqual(zero.solution,[{leftRoot:null,rightRoot:null,leftClosed:false,rightClosed:false}]);
 const p=calc(rational('1','x-1','gt'));assert.equal(p.roots[0].classification,'pole');assert.deepEqual(p.solution,[{leftRoot:1,rightRoot:null,leftClosed:false,rightClosed:false}]);
 for(const task of [rational('1','0'),rational('x^16','x'),rational('1','1','bad'),rational('1','1','gt',33),{...rational('1','1'),extra:1}])assert.throws(()=>calc(task));
});
test('符号表及不等式任务接入统一 AI 工具和权限边界',async()=>{
 const tasks=[{op:'polynomial_sign_chart',polynomial:'x^2-2',bits:12},rational('x-1','x+1','ge'),{op:'polynomial_inequality',polynomial:'x^2-2',relation:'le',bits:12}].map(task=>({tool:'exact',task}));
 const raw=JSON.stringify({tasks});assert.deepEqual(parseUnifiedPlan(raw,{exact:true}),tasks);assert.throws(()=>parseUnifiedPlan(raw,{}));
 for(const {task} of tasks)assert.ok(EXACT_PLAN_PROMPT.includes(task.op));
 assert.ok(needsMathTools('求分式不等式'));assert.ok(!needsMathTools('不要计算，只排版符号表'));
 const r=await runUnifiedMath({config:{},prompt:'计算多项式不等式和符号表',exact:true,request:async()=>raw});assert.equal(r.planning,'completed');assert.equal(r.records.length,3);assert.equal(r.records[0].result.kind,'exact-polynomial-sign-chart');assert.equal(r.records[1].result.domain.excludedRootIds.length,1);
});
