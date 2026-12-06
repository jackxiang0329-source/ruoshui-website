import {calculateExact,parsePolynomial,EXACT_PLAN_PROMPT} from '../cloudflare-rh/src/latex-ai-exact.js';
import {parseUnifiedPlan,needsMathTools,unifiedPlanPrompt,runUnifiedMath} from '../cloudflare-rh/src/latex-ai-tools.js';
let passed=0;
const check=(condition,label)=>{if(!condition)throw Error(label)};
const equal=(a,b,label)=>check(JSON.stringify(a)===JSON.stringify(b),label+': '+JSON.stringify(a)+' != '+JSON.stringify(b));
const throws=(fn,label)=>{let rejected=false;try{fn()}catch{rejected=true}check(rejected,label)};
const run=(label,fn)=>{fn();passed++;console.log('PASS '+label)};
const calc=(op,dividend,divisor)=>calculateExact({op,dividend,divisor}).result;
const dm=(a,b)=>calc('polynomial_divmod',a,b),gcd=(a,b)=>calc('polynomial_gcd',a,b);
run('精确多项式带余除法',()=>{const r=dm('x^3-2x+1','x-2');equal(r.quotient,['2','2','1'],'quotient');equal(r.remainder,['5'],'remainder')});
run('有理数系数除法',()=>{const r=dm('x^2/2+1/3','2x+1');equal(r.quotient,['-1/8','1/4'],'quotient');equal(r.remainder,['11/24'],'remainder')});
run('被除式次数不足',()=>{const r=dm('x+1','x^2+2');equal(r.quotient,['0'],'quotient');equal(r.remainder,['1','1'],'remainder')});
run('零被除式与常数除式',()=>{equal(dm('0','x').quotient,['0'],'zero');equal(dm('x^2-1','2').quotient,['-1/2','0','1/2'],'constant')});
run('零除式拒绝',()=>throws(()=>dm('x','x-x'),'division by zero'));
run('首一最大公因式',()=>equal(gcd('2(x-1)^2(x+2)','3(x-1)(x+3)').gcd,['-1','1'],'gcd'));
run('互素多项式',()=>equal(gcd('x^2+1','x-1').gcd,['1'],'coprime'));
run('零多项式单侧及双侧',()=>{equal(gcd('0','-2x+2').gcd,['-1','1'],'left zero');equal(gcd('3x-3','0').gcd,['-1','1'],'right zero');throws(()=>gcd('0','0'),'double zero')});
run('非整数有理根的首一最大公因式',()=>equal(gcd('(x/2-1/4)^2(x+1/3)','(3x-3/2)(x-2/5)').gcd,['-1/2','1'],'rational gcd'));
run('常数最大公因式',()=>equal(gcd('3/7','-4/5').gcd,['1'],'constants'));
run('数组与表达式混合',()=>equal(gcd(['-2','0','2'],'x-1').gcd,['-1','1'],'mixed'));
run('次数边界与无效操作数',()=>{equal(dm('x^32-1','x-1').quotient,Array(32).fill('1'),'degree 32');throws(()=>dm('x^33','x'),'degree');throws(()=>gcd('sin(x)','x'),'unsupported');throws(()=>dm([],['1']),'empty');throws(()=>dm('x',['1/0']),'zero denominator')});
run('不允许额外参数',()=>throws(()=>calculateExact({op:'polynomial_gcd',dividend:'x',divisor:'x',code:'anything'}),'extra'));
run('统一规划授权及任务识别',()=>{const task={op:'polynomial_gcd',dividend:'x^2-1',divisor:'x-1'},raw=JSON.stringify({tasks:[{tool:'exact',task}]});equal(parseUnifiedPlan(raw,{exact:true}),[{tool:'exact',task}],'plan');throws(()=>parseUnifiedPlan(raw,{}),'disabled');throws(()=>parseUnifiedPlan(JSON.stringify({tasks:[{tool:'exact',task:{op:'polynomial_divmod',dividend:'x'}}]}),{exact:true}),'missing');check(needsMathTools('求最大公因式'),'intent');check(EXACT_PLAN_PROMPT.includes('polynomial_divmod')&&unifiedPlanPrompt({exact:true}).includes('polynomial_gcd'),'prompt')});
run('既有精确微积分和矩阵运算兼容',()=>{equal(calculateExact({op:'definite_integral',expression:'x^2',lower:'0',upper:'3'}).result,'9','integral');equal(calculateExact({op:'determinant',matrix:[['1','2'],['3','4']]}).result,'-2','det');equal(parsePolynomial('(x-1)^2'),['1','-2','1'],'parse')});
// Independent integer-polynomial construction and fraction evaluation certificates.
const multiply=(a,b)=>{const r=Array(a.length+b.length-1).fill(0n);for(let i=0;i<a.length;i++)for(let j=0;j<b.length;j++)r[i+j]+=a[i]*b[j];return r};
const linear=roots=>roots.reduce((p,r)=>multiply(p,[-BigInt(r),1n]),[1n]);
const evalInt=(p,x)=>p.reduceRight((v,c)=>v*x+c,0n);
const read=s=>s.split('/').map(BigInt);
const addF=([a,b],[c,d])=>[a*d+b*c,b*d],mulF=([a,b],[c,d])=>[a*c,b*d];
const evalF=(p,x)=>p.reduceRight((v,s)=>{const [a,b=1n]=read(s);return addF(mulF(v,[x,1n]),[a,b])},[0n,1n]);
const equalF=([a,b],[c,d])=>a*d===b*c;
let state=1204,certificates=0;
const next=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state};
for(let i=0;i<124;i++){
 const common=linear(Array.from({length:i<120?i%5:16},()=>next()%9-4)),left=linear(Array.from({length:i<120?1+i%4:16},()=>-12-next()%5)),right=linear(Array.from({length:i<120?1+(i+1)%4:16},()=>12+next()%5));
 const scale=BigInt(1+next()%5),A=multiply(common,left).map(v=>v*scale);
 const B=multiply(common,right).map(v=>v*(-2n));
 const a=A.map(String),b=B.map(String),d=dm(a,b),g=gcd(a,b);
 equal(g.gcd,common.map(String),'known monic gcd '+i);
 check(d.remainder.every(s=>s==='0')||d.remainder.length<b.length,'remainder degree '+i);
 // Check exact polynomial identities at more points than their possible degree.
 const degree=Math.max(A.length,B.length,d.quotient.length+B.length-1,g.bezout.u.length+A.length-1,g.bezout.v.length+B.length-1);
 for(let j=0;j<=degree;j++){
  const x=BigInt(j)-5n,av=evalInt(A,x),bv=evalInt(B,x);
  check(equalF([av,1n],addF(mulF([bv,1n],evalF(d.quotient,x)),evalF(d.remainder,x))),'division identity '+i);
  check(equalF([evalInt(common,x),1n],addF(mulF([av,1n],evalF(g.bezout.u,x)),mulF([bv,1n],evalF(g.bezout.v,x)))),'Bezout identity '+i);
  certificates+=2;
 }
}
console.log('RHMath exact polynomial: '+passed+' fixed tests, 124 constructed polynomial pairs, '+certificates+' exact identity checks passed.');

const task=(op,dividend,divisor)=>({tool:'exact',task:{op,dividend,divisor}});
let modelCalls=0;
const plan=[task('polynomial_divmod','x^4-1','x-1'),task('polynomial_gcd','(x-1)^2(x+3)','(x-1)(x+2)')];
const report=await runUnifiedMath({config:{},prompt:'请计算多项式带余除法及最大公因式',exact:true,request:async({messages})=>{
 modelCalls++;check(messages[0].content.includes('polynomial_gcd'),'planning prompt missing');return JSON.stringify({tasks:plan});
}});
check(modelCalls===1&&report.planning==='completed'&&report.records.length===2,'dispatch status');
equal(report.records[0].result.quotient,['1','1','1','1'],'dispatch division');
equal(report.records[1].result.gcd,['-1','1'],'dispatch gcd');
const failed=await runUnifiedMath({config:{},prompt:'计算带余除法与公因式',exact:true,request:async()=>JSON.stringify({tasks:[task('polynomial_divmod','x','0'),plan[1]]})});
check(failed.records.length===2&&failed.records[0].status==='failed'&&!Object.hasOwn(failed.records[0],'result'),'division failure status');
equal(failed.records[1].result.gcd,['-1','1'],'subsequent successful task');
console.log('RHMath exact polynomial unified dispatch: 2 successful operations; mixed failure/success preserved.');
