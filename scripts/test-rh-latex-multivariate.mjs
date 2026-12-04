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
