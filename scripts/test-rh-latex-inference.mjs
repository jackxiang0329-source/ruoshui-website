import assert from 'node:assert/strict';
import {test} from 'node:test';
import {calculateExact,EXACT_PLAN_PROMPT} from '../cloudflare-rh/src/latex-ai-exact.js';
import {parseUnifiedPlan,needsMathTools,runUnifiedMath} from '../cloudflare-rh/src/latex-ai-tools.js';
const calc=task=>calculateExact(task).result;
const frac=s=>{const [a,b='1']=s.split('/');return [BigInt(a),BigInt(b)]};
const cmp=(a,b)=>{const [x,y]=frac(a),[u,v]=frac(b);return x*v-u*y};
const pascal=[[1n]];for(let i=1;i<=256;i++)pascal.push(Array.from({length:i+1},(_,j)=>(pascal[i-1][j-1]??0n)+(pascal[i-1][j]??0n)));
const fisher=(table,alternative='two-sided')=>({op:'fisher_exact_test',table,alternative,alpha:'1/20'});
const ci=(n,successes,steps=12)=>({op:'binomial_confidence_interval',n,successes,alpha:'1/20',steps});
test('Fisher 全小列联表与 Pascal 独立组合数核对',()=>{
 let checks=0;
 for(let a=0;a<=4;a++)for(let b=0;b<=4;b++)for(let c=0;c<=4;c++)for(let d=0;d<=4;d++){
  const N=a+b+c+d;if(!N)continue;const R=a+b,C=a+c,den=pascal[N][R],rows=[];
  for(let x=Math.max(0,R+C-N);x<=Math.min(R,C);x++)rows.push([x,pascal[C][x]*pascal[N-C][R-x]]);
  const w=rows.find(v=>v[0]===a)[1];
  for(const alt of ['less','greater','two-sided']){
   const r=calc(fisher([[a,b],[c,d]],alt)),num=rows.filter(([x,v])=>alt==='less'?x<=a:alt==='greater'?x>=a:v<=w).reduce((s,v)=>s+v[1],0n);
   assert.equal(cmp(r.pValue,num+'/'+den),0n);assert.equal(r.rejectNull,num*20n<=den);checks++;
  }
 }
 assert.equal(checks,1872);
});
test('二项区间外扩覆盖率、端点尾概率及宽度的精确独立核对',()=>{
 let checks=0,coverage=0;
 for(let n=1;n<=16;n++){
  const rs=[];
  for(let k=0;k<=n;k++){
   const r=calc(ci(n,k));rs.push(r);
   for(const [side,ep] of [['lower',r.lowerEndpoint],['upper',r.upperEndpoint]]){
    assert.ok(cmp(ep.width,'1/4096')<=0n);
    const tail=s=>{const [x,d]=frac(s);let m=0n;for(let j=0;j<=n;j++)if(side==='lower'?j>=k:j<=k)m+=pascal[n][j]*x**BigInt(j)*(d-x)**BigInt(n-j);return 40n*m-d**BigInt(n)};
    if(!ep.boundary){assert.ok(side==='lower'?tail(ep.lower)<=0n&&tail(ep.upper)>=0n:tail(ep.lower)>=0n&&tail(ep.upper)<=0n);}
    else assert.equal(ep.lower,side==='lower'?'0':'1');
   }
   assert.ok(cmp(r.interval.lower,r.interval.upper)<=0n);checks++;
  }
  for(let p=0;p<=20;p++){let mass=0n;for(let k=0;k<=n;k++)if(cmp(rs[k].interval.lower,p+'/20')<=0n&&cmp(rs[k].interval.upper,p+'/20')>=0n)mass+=pascal[n][k]*BigInt(p)**BigInt(k)*BigInt(20-p)**BigInt(n-k);assert.ok(mass*20n>=19n*20n**BigInt(n));coverage++;}
 }
 assert.equal(checks,152);assert.equal(coverage,336);
});
test('边界与拒绝非法参数',()=>{
 assert.equal(calc(fisher([[1,0],[0,1]])).oddsRatioStatus,'infinite');
 assert.equal(calc(fisher([[0,0],[1,2]])).oddsRatioStatus,'undefined');
 assert.equal(calc(fisher([[0,0],[1,2]])).pValue,'1');
 assert.equal(calc(ci(64,32,32)).certificate.tailBracketsVerified,true);
 for(const task of [fisher([[0,0],[0,0]]),fisher([[1,2],[3,-1]]),fisher([[257,0],[0,0]]),fisher([[1,2],[3,4]],'other'),{...ci(2,1),alpha:'1'},ci(2,3),ci(2,1,33),{...ci(2,1),extra:1}])assert.throws(()=>calc(task));
});
test('统计推断路由、授权与不计算意图',async()=>{
 const tasks=[fisher([[1,9],[11,3]]),ci(8,2)].map(task=>({tool:'exact',task}));
 const raw=JSON.stringify({tasks});
 assert.deepEqual(parseUnifiedPlan(raw,{exact:true}),tasks);
 assert.throws(()=>parseUnifiedPlan(raw,{}));
 for(const {task} of tasks)assert.ok(EXACT_PLAN_PROMPT.includes(task.op));
 for(const prompt of ['Fisher 精确检验','求置信区间','Clopper-Pearson confidence interval'])assert.ok(needsMathTools(prompt));
 assert.ok(!needsMathTools('不要计算，只排版置信区间'));
 const result=await runUnifiedMath({config:{},prompt:'计算 Fisher 检验和置信区间',exact:true,request:async()=>raw});
 assert.equal(result.planning,'completed');assert.equal(result.records.length,2);assert.equal(result.records[0].result.pValue,'41/14858');assert.equal(result.records[1].result.kind,'exact-binomial-confidence-bracket');
});
