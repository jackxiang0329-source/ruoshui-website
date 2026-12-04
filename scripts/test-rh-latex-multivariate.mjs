import {calculateExact as calc} from '../cloudflare-rh/src/latex-ai-exact.js';
const check=(v,m)=>{if(!v)throw Error(m)};
const eq=(a,b,m)=>check(JSON.stringify(a)===JSON.stringify(b),m+': '+JSON.stringify(a)+' != '+JSON.stringify(b));
const rejects=(fn,m)=>{let fail=false;try{fn()}catch{fail=true}check(fail,m)};
let fixed=0;const test=(m,fn)=>{fn();fixed++;console.log('PASS '+m)};
const term=(coefficient,powers)=>({coefficient,powers});
const variables=['x','y'],p=[term('1',[2,1]),term('3',[0,2]),term('2',[0,0])];
const run=(op,terms,extra={},vars=variables)=>calc({op,variables:vars,terms,...extra}).result;
const deriv=(terms,vars)=>run('multivariate_derivatives',terms,{},vars);
const evalAt=(terms,point,vars)=>run('multivariate_evaluate',terms,{point},vars);
const integral=(terms,lower,upper,vars)=>run('multivariate_box_integral',terms,{lower,upper},vars);
const quadratic=(terms,vars)=>run('multivariate_quadratic',terms,{},vars);
test('符号梯度 Hessian 与 LaTeX',()=>{const r=deriv(p);eq(r.gradientLatex,['2xy','x^{2}+6y'],'gradient');eq(r.hessianLatex,[['2y','2x'],['2x','6']],'Hessian');check(r.certificate.mixedPartialsVerified,'symmetry')});
test('分数坐标精确求值',()=>{const r=evalAt(p,['1/2','2/3']);eq(r.value,'7/2','value');eq(r.gradient,['2/3','17/4'],'gradient');eq(r.hessian,[['4/3','1'],['1','6']],'Hessian')});
test('同类项约分与零多项式',()=>{const r=deriv([term('1/2',[2,0]),term('-1/2',[2,0]),term('3',[0,0])]);eq(r.terms,[term('3',[0,0])],'combine');eq(r.gradientLatex,['0','0'],'constant');eq(deriv([]).latex,'0','zero')});
test('精确二重积分及零体积',()=>{eq(integral(p,['0','0'],['1','2']).value,'38/3','integral');eq(integral(p,['0','1'],['1','1']).value,'0','zero volume');rejects(()=>integral(p,['1','0'],['0','1']),'reversed')});
test('正定二次函数唯一全局极小',()=>{const r=quadratic([term('2',[2,0]),term('2',[1,1]),term('2',[0,2]),term('-6',[1,0]),term('-6',[0,1])]);eq(r.definiteness,'positive-definite','positive');eq(r.stationary.particular,['1','1'],'stationary');eq(r.stationary.value,'-6','minimum');eq(r.classification,'global-minimum','classification')});
test('负定二次函数唯一全局极大',()=>{const r=quadratic([term('-1',[2,0]),term('-2',[0,2]),term('4',[1,0])]);eq(r.definiteness,'negative-definite','negative');eq(r.stationary.particular,['2','0'],'point');eq(r.stationary.value,'4','max');eq(r.classification,'global-maximum','classification')});
test('半正定非孤立极值与驻点仿射空间',()=>{const r=quadratic([term('1',[2,0]),term('2',[1,1]),term('1',[0,2]),term('-2',[1,0]),term('-2',[0,1]),term('1',[0,0])]);eq(r.definiteness,'positive-semidefinite','psd');eq(r.stationary.particular,['1','0'],'particular');eq(r.stationary.nullspaceBasis,[['-1','1']],'basis');eq(r.stationary.value,'0','min')});
test('鞍点、无驻点及常函数',()=>{eq(quadratic([term('1',[1,1])]).classification,'saddle','saddle');eq(quadratic([term('1',[2,0]),term('1',[0,1])]).stationary.kind,'none','none');const c=quadratic([term('5',[0,0])]);eq(c.classification,'constant','constant');eq(c.stationary.value,'5','value');eq(c.stationary.nullspaceBasis,[['1','0'],['0','1']],'all space')});
test('半负定全局极大',()=>{const r=quadratic([term('-1',[2,0]),term('2',[1,0])]);eq(r.definiteness,'negative-semidefinite','nsd');eq(r.stationary.value,'1','maximum');eq(r.stationary.kind,'affine','affine')});
test('维数、次数、稀疏数组与参数白名单',()=>{for(const v of [[],['x','x'],['x','\\'],Array(2),['x','y','z','a','b']])rejects(()=>deriv([],v),'variables');for(const v of [Array(1),[term('1',[13,0])],[term('1',[7,6])],[term('1',[1])],[term('1',[,1])],[term('1/0',[1,1])],[{...term('1',[1,1]),extra:1}],Array(65).fill(term('1',[0,0]))])rejects(()=>deriv(v),'terms');rejects(()=>evalAt(p,['1']),'point');rejects(()=>quadratic(p),'nonquadratic');rejects(()=>calc({op:'multivariate_derivatives',variables,terms:p,extra:1}),'extra')});
// Independent fraction oracle: evaluate monomials using falling factorials,
// and integrate via a product of endpoint differences, without symbolic differentiation.
function norm(a,b){if(b<0n){a=-a;b=-b}let x=a<0n?-a:a,y=b;while(y){const t=x%y;x=y;y=t}return [a/x,b/x]}
const frac=s=>{const [a,b='1']=s.split('/');return norm(BigInt(a),BigInt(b))};
const plus=([a,b],[c,d])=>norm(a*d+b*c,b*d),mul=([a,b],[c,d])=>norm(a*c,b*d),same=([a,b],[c,d])=>a*d===b*c;
const pow=([a,b],k)=>[a**BigInt(k),b**BigInt(k)];
const negative=([a,b])=>[-a,b];
function direct(terms,point,orders){
 let sum=[0n,1n];
 for(const t of terms){
  let c=frac(t.coefficient);
  for(let i=0;i<orders.length;i++){
   const e=t.powers[i],k=orders[i];if(e<k){c=[0n,1n];break}
   for(let j=0;j<k;j++)c=mul(c,[BigInt(e-j),1n]);
   c=mul(c,pow(frac(point[i]),e-k));
  }
  sum=plus(sum,c);
 }
 return sum;
}
let seed=1204;const next=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed>>>8};
let cases=0,valueChecks=0,gradientChecks=0,hessianChecks=0,integralChecks=0;
for(let i=0;i<120;i++){
 const n=2+i%3,vars=['x','y','z','t'].slice(0,n),terms=Array.from({length:1+i%24},()=>term(String(next()%15-7)+'/3',Array.from({length:n},()=>next()%4)));
 const point=vars.map(()=>String(next()%9-4)+'/5'),lo=vars.map(()=>'-1/2'),hi=vars.map(()=>String(1+next()%3)+'/2');
 const r=evalAt(terms,point,vars),sym=deriv(terms,vars),z=vars.map(()=>0);
 check(same(frac(r.value),direct(terms,point,z)),'value '+i);valueChecks++;
 for(let j=0;j<n;j++){
  const g=z.slice();g[j]++;
  const expected=direct(terms,point,g);
  check(same(frac(r.gradient[j]),expected)&&same(direct(sym.gradient[j],point,z),expected),'gradient '+i);gradientChecks++;
  for(let k=0;k<n;k++){
   const h=g.slice();h[k]++;
   const expected=direct(terms,point,h);
   check(same(frac(r.hessian[j][k]),expected)&&same(direct(sym.hessian[j][k],point,z),expected),'Hessian '+i);hessianChecks++;
  }
 }
 let expected=[0n,1n];
 for(const t of terms){
  let c=frac(t.coefficient);
  for(let j=0;j<n;j++){const k=t.powers[j]+1;c=mul(c,mul(plus(pow(frac(hi[j]),k),negative(pow(frac(lo[j]),k))),[1n,BigInt(k)]))}
  expected=plus(expected,c);
 }
 check(same(frac(integral(terms,lo,hi,vars).value),expected),'integral '+i);integralChecks++;cases++;
}
console.log(JSON.stringify({fixed,cases,valueChecks,gradientChecks,hessianChecks,integralChecks}));

// Independent quadratic construction: f(x)=c+sum d_i (L(x-a))_i^2,
// where L is nonsingular lower triangular. Inertia and extrema follow by
// congruence, not by the production principal-minor criterion.
let quadraticCases=0,stationaryChecks=0,basisChecks=0;
const quadraticExpected=['positive-definite','negative-definite','positive-semidefinite','negative-semidefinite','indefinite','zero'];
for(let i=0;i<96;i++){
 const n=2+i%3,vars=['x','y','z','t'].slice(0,n),category=i%6,a=vars.map(()=>BigInt(next()%7-3));
 const L=vars.map((_,j)=>vars.map((_,k)=>j===k?1n:k<j?BigInt(next()%5-2):0n));
 const weights=vars.map((_,j)=>category===0?BigInt(j+1):category===1?-BigInt(j+1):category===2?(j===0?0n:BigInt(j+1)):category===3?(j===0?0n:-BigInt(j+1)):category===4?(j===0?-1n:BigInt(j+1)):0n);
 const terms=[term('7/3',vars.map(()=>0))];
 for(let j=0;j<n;j++){
  const linear=L[j],constant=-linear.reduce((s,v,k)=>s+v*a[k],0n),pieces=[{coef:constant,powers:vars.map(()=>0)},...linear.map((coef,k)=>({coef,powers:vars.map((_,l)=>k===l?1:0)}))];
  for(let k=0;k<pieces.length;k++)for(let l=k;l<pieces.length;l++){
   const c=weights[j]*pieces[k].coef*pieces[l].coef*(k===l?1n:2n);
   if(c)terms.push(term(String(c),pieces[k].powers.map((p,h)=>p+pieces[l].powers[h])));
  }
 }
 const r=quadratic(terms,vars),rankExpected=weights.filter(v=>v!==0n).length;
 eq(r.definiteness,quadraticExpected[category],'inertia '+i);
 eq(r.classification,category===0||category===2?'global-minimum':category===1||category===3?'global-maximum':category===4?'saddle':'constant','classification '+i);
 eq(r.rank,rankExpected,'rank '+i);
 eq(r.stationary.kind,rankExpected===n?'unique':'affine','stationary kind');
 eq(r.stationary.value,'7/3','stationary value');
 const z=vars.map(()=>0),point=r.stationary.particular;
 check(same(direct(terms,point,z),[7n,3n]),'independent value');stationaryChecks++;
 for(let j=0;j<n;j++){const g=z.slice();g[j]=1;check(direct(terms,point,g)[0]===0n,'independent gradient');stationaryChecks++}
 eq(r.stationary.nullspaceBasis.length,n-rankExpected,'nullity');
 for(const v of r.stationary.nullspaceBasis){
  for(let j=0;j<n;j++)if(weights[j]){const d=L[j].reduce((s,c,k)=>plus(s,mul([c,1n],frac(v[k]))),[0n,1n]);check(d[0]===0n,'independent nullspace');basisChecks++}
 }
 quadraticCases++;
}
console.log(JSON.stringify({quadraticCases,stationaryChecks,basisChecks}));
import {EXACT_PLAN_PROMPT} from '../cloudflare-rh/src/latex-ai-exact.js';
import {parseUnifiedPlan,needsMathTools,runUnifiedMath} from '../cloudflare-rh/src/latex-ai-tools.js';
const tasks=[
 {tool:'exact',task:{op:'multivariate_derivatives',variables,terms:p}},
 {tool:'exact',task:{op:'multivariate_evaluate',variables,terms:p,point:['1/2','2/3']}},
 {tool:'exact',task:{op:'multivariate_box_integral',variables,terms:p,lower:['0','0'],upper:['1','2']}},
 {tool:'exact',task:{op:'multivariate_quadratic',variables,terms:[term('1',[2,0]),term('1',[0,2])]}}
];
test('多元计算任务白名单及用户不计算意图',()=>{
 for(const {task} of tasks){
  const raw=JSON.stringify({tasks:[{tool:'exact',task}]});
  eq(parseUnifiedPlan(raw,{exact:true}),[{tool:'exact',task}],'plan');
  rejects(()=>parseUnifiedPlan(raw,{}),'disabled');
  check(EXACT_PLAN_PROMPT.includes(task.op),'prompt');
  const missing={...task};delete missing.terms;
  rejects(()=>parseUnifiedPlan(JSON.stringify({tasks:[{tool:'exact',task:missing}]}),{exact:true}),'missing');
  rejects(()=>parseUnifiedPlan(JSON.stringify({tasks:[{tool:'exact',task:{...task,extra:1}}]}),{exact:true}),'extra');
 }
 check(needsMathTools('求梯度与 Hessian')&&needsMathTools('quadratic form')&&needsMathTools('求三重积分'),'intent');
 check(!needsMathTools('不要计算，只排版 Hessian'),'opt out');
});
let calls=0;
const report=await runUnifiedMath({config:{},prompt:'求多元函数梯度、Hessian、重积分及二次函数驻点',exact:true,request:async({messages})=>{calls++;check(messages[0].content.includes('multivariate_quadratic'),'prompt');return JSON.stringify({tasks})}});
check(calls===1&&report.planning==='completed'&&report.records.length===4,'dispatch');
eq(report.records[0].result.gradientLatex,['2xy','x^{2}+6y'],'derivative');
eq(report.records[1].result.value,'7/2','point');
eq(report.records[2].result.value,'38/3','integral');
eq(report.records[3].result.classification,'global-minimum','quadratic');
const failed=await runUnifiedMath({config:{},prompt:'求多元函数极值',exact:true,request:async()=>JSON.stringify({tasks:[{...tasks[3],task:{...tasks[3].task,terms:p}},tasks[1]]})});
check(failed.records[0].status==='failed'&&!Object.hasOwn(failed.records[0],'result'),'reject nonquadratic');
eq(failed.records[1].result.value,'7/2','subsequent result');
console.log(JSON.stringify({totalFixed:fixed,dispatch:'passed',failureIsolation:'passed'}));
