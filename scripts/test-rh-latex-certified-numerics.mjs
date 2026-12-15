import assert from 'node:assert/strict';
import {test} from 'node:test';
import {calculateExact,EXACT_PLAN_PROMPT} from '../cloudflare-rh/src/latex-ai-exact.js';
import {parseUnifiedPlan,needsMathTools,runUnifiedMath} from '../cloudflare-rh/src/latex-ai-tools.js';
const calc=t=>calculateExact(t).result;
const elem=(fn,x,digits=10)=>({op:'certified_elementary',function:fn,x,digits});
const constant=(name,digits)=>({op:'certified_constant',name,digits});
const interval=(operator,left,right,digits=20)=>({op:'certified_interval_arithmetic',operator,left,right,digits});
const parse=s=>{const [a,b='']=s.replace('-','').split('.');return [BigInt(a+b)*(s.startsWith('-')?-1n:1n),10n**BigInt(b.length)]};
const cmp=(a,b)=>{const [x,y]=parse(a),[u,v]=parse(b);return x*v-u*y};
const contains=(r,s)=>cmp(r.enclosure.lower,s)<=0n&&cmp(r.enclosure.upper,s)>=0n;
test('独立初等函数数值对照与目标宽度',()=>{
 for(let i=-16;i<=16;i++){
  for(const fn of ['exp','sin','cos','atan',...(i>=0?['sqrt']:[]),...(i>0?['ln']:[])]){
   const r=calc(elem(fn,String(i)));const v=Math[fn==='ln'?'log':fn](i);
   assert.equal(r.kind,'certified-numeric-enclosure');
   assert.ok(Number(r.enclosure.lower)<=v+Math.abs(v)*Number.EPSILON&&Number(r.enclosure.upper)>=v-Math.abs(v)*Number.EPSILON);
   assert.equal(r.certificate.targetWidthReached,true);
  }
 }
});
test('100位常数严格包围与整数平方根不等式',()=>{
 const known={"pi":"3.141592653589793238462643383279502884197169399375105820974944592307816406286208998628034825342117067982148086513282306647","e":"2.718281828459045235360287471352662497757247093699959574966967627724076630353547594571382178525166427427466391932003059","ln2":"0.693147180559945309417232121458176568075500134360255254120680009493393621969694715605863326996418687542001481020570685"};
 for(const [name,value] of Object.entries(known))for(const digits of [20,50,100]){
  const r=calc(constant(name,digits));assert.equal(r.kind,'certified-numeric-enclosure');assert.ok(contains(r,value));
 }
 const r=calc(elem('sqrt','2',100)),[a,b]=parse(r.enclosure.lower),[c,d]=parse(r.enclosure.upper);
 assert.ok(a*a<=2n*b*b&&c*c>=2n*d*d);
 assert.ok(contains(calc(elem('sqrt','9/4',100)),'1.5'));
});
test('区间四则运算、负除数、端点及错误输入',()=>{
 for(let i=-3;i<=3;i++)for(let j=i;j<=3;j++)for(let k=1;k<=3;k++)for(let l=k;l<=3;l++)for(const operator of ['add','subtract','multiply','divide']){
  const r=calc(interval(operator,[String(i),String(j)],[String(k),String(l)]));
  for(const x of [i,j])for(const y of [k,l]){
   const numerator=BigInt(operator==='add'?x+y:operator==='subtract'?x-y:operator==='multiply'?x*y:x),denominator=BigInt(operator==='divide'?y:1);
   const [a,b]=parse(r.enclosure.lower),[c,d]=parse(r.enclosure.upper);
   assert.ok(a*denominator<=numerator*b&&c*denominator>=numerator*d);
  }
 }
 assert.ok(contains(calc(interval('divide',['1','2'],['-2','-1'])),'-2'));
 for(const t of [elem('sqrt','-1'),elem('ln','0'),elem('exp','17'),elem('sin','33'),constant('pi',101),interval('divide',['1','2'],['-1','1']),interval('add',['2','1'],['0','1']),{...elem('cos','0'),extra:1}])assert.throws(()=>calc(t));
});
test('精确有理端点：极小非零除数、大动态范围及最紧十进制包围',()=>{
 const huge='1'+'0'.repeat(59);
 const cases=[
  ['divide',['1/'+huge,'2/'+huge],['1/'+huge,'2/'+huge],'0.500','2.000'],
  ['divide',['1/'+huge,'2/'+huge],['-2/'+huge,'-1/'+huge],'-2.000','-0.500'],
  ['multiply',['1/'+huge,'1/'+huge],[huge,huge],'1.000','1.000'],
  ['add',['1/3','1/3'],['2/3','2/3'],'1.000','1.000'],
  ['subtract',['1/3','1/3'],['1/3','1/3'],'0.000','0.000'],
  ['divide',['-1','2'],['-3','-2'],'-1.000','0.500'],
  ['divide',['1','1'],['3','3'],'0.333','0.334']
 ];
 for(const [op,left,right,lower,upper] of cases){
  const result=calc(interval(op,left,right,1));
  assert.equal(result.enclosure.lower,lower);
  assert.equal(result.enclosure.upper,upper);
 }
 for(const right of [['-1','1'],['0','1'],['-1','0']])
  assert.throws(()=>calc(interval('divide',['1','2'],right,1)),/包含零/);
});
test('数学任务路由和权限',async()=>{
 const tasks=[constant('pi',100),elem('ln','2',50),interval('multiply',['-1','2'],['3','4'])].map(task=>({tool:'exact',task}));
 const raw=JSON.stringify({tasks});assert.deepEqual(parseUnifiedPlan(raw,{exact:true}),tasks);assert.throws(()=>parseUnifiedPlan(raw,{}));
 for(const {task} of tasks)assert.ok(EXACT_PLAN_PROMPT.includes(task.op));
 assert.ok(needsMathTools('计算高精度圆周率'));assert.ok(!needsMathTools('不要计算，只排版区间算术'));
 const r=await runUnifiedMath({config:{},prompt:'计算高精度圆周率和区间算术',exact:true,request:async()=>raw});assert.equal(r.records.length,3);
});
