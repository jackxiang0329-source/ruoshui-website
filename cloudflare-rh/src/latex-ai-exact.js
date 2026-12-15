import {approximation,complexRootDisk,rationalSimpson} from './latex-ai-approximation.js';
import {advancedSystems} from './latex-ai-advanced-systems.js';
import {complexLinear,intervalNewton,adaptiveODE,visualSamples,exactIdentity} from './latex-ai-numerical-geometry.js';
import {polynomialPDE} from './latex-ai-polynomial-pde.js';
import {specialFunctions,finiteField,certifiedRoot,polynomialODE} from './latex-ai-advanced-math.js';
import {certifiedNumerics} from './latex-ai-certified-numerics.js';
import {algebraicResultant,zeroDimensional} from './latex-ai-algebraic-systems.js';
import {groebner} from './latex-ai-groebner.js';
import {rationalAnalysis} from './latex-ai-rational-analysis.js';
import {rationalIntegral} from './latex-ai-rational-integral.js';
import {rationalCalculus} from './latex-ai-rational-calculus.js';
import {signAnalysis} from './latex-ai-sign-analysis.js';
import {realRoots} from './latex-ai-real-roots.js';
import {exactInference} from './latex-ai-inference.js';
import {NUMBER_THEORY_FIELDS,NUMBER_THEORY_PROMPT,calculateNumberTheory} from './latex-ai-number-theory.js';
// Exact bounded arithmetic: no eval, arbitrary code or network.
const abs=x=>x<0n?-x:x;
function rat(n,d=1n){if(!d)throw Error('分母不能为零。');if(d<0n){n=-n;d=-d}let a=abs(n),b=d;while(b)[a,b]=[b,a%b];n/=a;d/=a;if(abs(n).toString().length>4096||d.toString().length>4096)throw Error('结果过长。');return [n,d]}
function read(x){if(typeof x!=='string'||!/^[+-]?\d{1,60}(?:\/[+-]?\d{1,60})?$/.test(x.trim()))throw Error('仅支持整数或分数字符串，每部分最多60位。');const [a,b='1']=x.trim().split('/');return rat(BigInt(a),BigInt(b))}
const add=(a,b)=>rat(a[0]*b[1]+b[0]*a[1],a[1]*b[1]),neg=a=>[-a[0],a[1]],mul=(a,b)=>rat(a[0]*b[0],a[1]*b[1]),div=(a,b)=>rat(a[0]*b[1],a[1]*b[0]),fmt=a=>a[1]===1n?String(a[0]):a[0]+'/'+a[1],zero=()=>[0n,1n];
function determinant(values){
 if(!Array.isArray(values)||!values.length||values.length>8||values.some(r=>!Array.isArray(r)||r.length!==values.length))throw Error('矩阵须为1–8阶方阵。');
 const a=values.map(r=>r.map(read));let det=rat(1n);
 for(let i=0;i<a.length;i++){const j=a.findIndex((r,k)=>k>=i&&r[i][0]!==0n);if(j<0)return zero();if(j!==i){[a[i],a[j]]=[a[j],a[i]];det=neg(det)}const pivot=a[i][i];det=mul(det,pivot);for(let k=i+1;k<a.length;k++){const f=div(a[k][i],pivot);for(let l=i+1;l<a.length;l++)a[k][l]=add(a[k][l],neg(mul(f,a[i][l])));a[k][i]=zero()}}
 return det;
}
function readMatrix(values){
 if(!Array.isArray(values)||!values.length||values.length>8||!Array.isArray(values[0])||!values[0].length||values[0].length>8||values.some(r=>!Array.isArray(r)||r.length!==values[0].length))throw Error('矩阵行列数须在1–8之间，各行等长。');
 return values.map(r=>r.map(read));
}
function reduceRows(a,cols){
 const pivots=[];let row=0;
 for(let col=0;col<cols&&row<a.length;col++){
  const j=a.findIndex((r,k)=>k>=row&&r[col][0]!==0n);
  if(j<0)continue;
  [a[row],a[j]]=[a[j],a[row]];
  const pivot=a[row][col];a[row]=a[row].map(x=>div(x,pivot));
  for(let k=0;k<a.length;k++)if(k!==row&&a[k][col][0]){
   const f=a[k][col];a[k]=a[k].map((x,l)=>add(x,neg(mul(f,a[row][l]))));
  }
  pivots.push(col);row++;
 }
 return pivots;
}
function linearAlgebra(task){
 const a=readMatrix(task.matrix),rows=a.length,cols=a[0].length;
 if(task.op==='inverse'){
  if(rows!==cols)throw Error('只有方阵才可求逆。');
  for(let i=0;i<rows;i++)a[i].push(...Array.from({length:cols},(_,j)=>rat(i===j?1n:0n)));
  const pivots=reduceRows(a,cols);if(pivots.length!==cols)return {kind:'singular',rank:pivots.length};
  return {kind:'invertible',inverse:a.map(r=>r.slice(cols).map(fmt))};
 }
 if(task.op==='solve'){
  if(!Array.isArray(task.rhs)||task.rhs.length!==rows)throw Error('常数项向量长度须等于方程数。');
  for(let i=0;i<rows;i++)a[i].push(read(task.rhs[i]));
  const pivots=reduceRows(a,cols),rref=a.map(r=>r.map(fmt)),rank=pivots.length;
  if(a.some(r=>r.slice(0,cols).every(x=>!x[0])&&r[cols][0]))return {kind:'inconsistent',rank,augmentedRank:rank+1,reducedCoefficientRows:rref};
  const free=Array.from({length:cols},(_,i)=>i).filter(i=>!pivots.includes(i));
  const particular=Array.from({length:cols},zero);pivots.forEach((p,i)=>{particular[p]=a[i][cols]});
  const basis=free.map(f=>{const v=Array.from({length:cols},zero);v[f]=rat(1n);pivots.forEach((p,i)=>{v[p]=neg(a[i][f])});return v.map(fmt)});
  return {kind:free.length?'infinite':'unique',rank,particular:particular.map(fmt),nullspaceBasis:basis,freeColumns:free.map(i=>i+1),reducedCoefficientRows:rref,solutionForm:'x = particular + Σ t_i nullspaceBasis[i]'};
 }
 const pivots=reduceRows(a,cols);
 return {rank:pivots.length,pivotColumns:pivots.map(i=>i+1),rref:a.map(r=>r.map(fmt))};
}
function readPoly(values){
 if(!Array.isArray(values)||!values.length||values.length>33)throw Error('多项式须提供1–33个系数，常数项在前。');
 const p=Array.from(values,read);while(p.length>1&&!p.at(-1)[0])p.pop();return p;
}
function evaluatePoly(p,x){let v=zero();for(let i=p.length-1;i>=0;i--)v=add(mul(v,x),p[i]);return v}
function samplePoly(task,p){
 const lo=read(task.lower),hi=read(task.upper),delta=add(hi,neg(lo));
 if(delta[0]<=0n)throw Error('绘图区间下界须严格小于上界。');
 const count=task.samples??21;
 if(!Number.isSafeInteger(count)||count<2||count>65)throw Error('绘图采样点数须为2–65。');
 return {kind:'polynomial-samples',points:Array.from({length:count},(_,i)=>{const x=add(lo,mul(delta,rat(BigInt(i),BigInt(count-1))));return [fmt(x),fmt(evaluatePoly(p,x))]}),note:'有理数采样点为精确值；连线仅为图形近似，不代表连续区间的完整验证。'};
}

// Restricted univariate rational-polynomial grammar, never evaluates JS.
// Powers bind more tightly than unary signs. Division only by nonzero constants.
const trimPoly=p=>{while(p.length>1&&!p.at(-1)[0])p.pop();return p};
const pAdd=(a,b)=>trimPoly(Array.from({length:Math.max(a.length,b.length)},(_,i)=>add(a[i]??zero(),b[i]??zero())));
function pMul(a,b){if(a.length+b.length-2>32)throw Error('多项式最高次数为32。');const p=Array.from({length:a.length+b.length-1},zero);for(let i=0;i<a.length;i++)for(let j=0;j<b.length;j++)p[i+j]=add(p[i+j],mul(a[i],b[j]));return trimPoly(p)}
function pPower(a,n){if(!Number.isSafeInteger(n)||n<0||n>32)throw Error('指数须为0–32的整数。');if(n===0&&a.length===1&&!a[0][0])throw Error('0^0未定义。');let p=[rat(1n)];while(n){if(n%2)p=pMul(p,a);n=Math.floor(n/2);if(n)a=pMul(a,a)}return p}
export function parsePolynomial(expression){
 if(typeof expression!=='string'||expression.length>512)throw Error('表达式最多512字符。');
 const source=expression.replaceAll('−','-').replaceAll('×','*').replaceAll('÷','/').replaceAll('²','^2').replaceAll('³','^3');
 const tokens=[];let i=0;
 while(i<source.length){
  if(/\s/.test(source[i])){i++;continue}
  const m=/^(?:\d+(?:\.\d+)?|\.\d+|x|[()+*/^-])/.exec(source.slice(i));
  if(!m)throw Error('不支持的表达式字符：'+source[i]);
  const t=m[0];tokens.push(t);i+=t.length;if(tokens.length>256)throw Error('表达式过于复杂。');
 }
 let pos=0,depth=0;
 function number(t){const [a,b='']=t.split('.');if(a.length+b.length>60)throw Error('数字最多60位。');return rat(BigInt((a||'0')+b),10n**BigInt(b.length))}
 function primary(){
  if(++depth>40)throw Error('括号嵌套过深。');
  try{const t=tokens[pos++];if(t==='x')return [zero(),rat(1n)];if(t==='('){const p=sum();if(tokens[pos++]!==')')throw Error('缺少右括号。');return p}if(t&&/^(?:\d|\.)/.test(t))return [number(t)];throw Error('缺少数字、x或左括号。')}finally{depth--}
 }
 function power(){let p=primary();if(tokens[pos]==='^'){pos++;const t=tokens[pos++];if(!/^\d{1,2}$/.test(t??''))throw Error('指数须为0–32的整数。');p=pPower(p,Number(t))}return p}
 function unary(){let sign=1;while(tokens[pos]==='+'||tokens[pos]==='-'){if(tokens[pos++]==='-')sign=-sign}const p=power();return sign<0?p.map(neg):p}
 function product(){let p=unary();while(pos<tokens.length){const t=tokens[pos];if(t==='*'||t==='/'){pos++;const q=unary();if(t==='/'){if(q.length!==1)throw Error('暂不支持含变量的分母。');p=p.map(v=>div(v,q[0]))}else p=pMul(p,q)}else if(t==='x'||t==='('){p=pMul(p,power())}else break}return p}
 function sum(){let p=product();while(tokens[pos]==='+'||tokens[pos]==='-'){const op=tokens[pos++],q=product();p=pAdd(p,op==='-'?q.map(neg):q)}return p}
 const p=sum();if(pos!==tokens.length)throw Error('表达式存在未解析部分。');return trimPoly(p).map(fmt);
}
function formatPolyRat(p){
 const parts=[];
 for(let i=p.length-1;i>=0;i--){const [n,d]=p[i];if(n===0n)continue;const mag=abs(n),coef=d===1n?String(mag):'\\frac{'+mag+'}{'+d+'}';const variable=i===0?'':i===1?'x':'x^{'+i+'}';parts.push((n<0n?'-':parts.length?'+':'')+(i>0&&mag===d?'':coef)+variable)}
 return parts.join('')||'0';
}
export function polynomialLatex(coefficients){return formatPolyRat(readPoly(coefficients))}

// Exact polynomial Euclidean algorithm over Q[x]. All coefficients remain rational.
const isZeroPoly=p=>p.length===1&&p[0][0]===0n;
const onePoly=()=>[rat(1n)];
function readPolynomialOperand(value){
 if(Array.isArray(value))return readPoly(value);
 return parsePolynomial(value).map(v=>{const [n,d='1']=v.split('/');return rat(BigInt(n),BigInt(d))});
}
function pDivmod(a,b){
 if(isZeroPoly(b))throw Error('除式不能为零多项式。');
 const r=a.slice(),q=Array.from({length:Math.max(1,a.length-b.length+1)},zero);
 while(!isZeroPoly(r)&&r.length>=b.length){
  const k=r.length-b.length,c=div(r.at(-1),b.at(-1));
  q[k]=c;
  for(let j=0;j<b.length;j++)r[k+j]=add(r[k+j],neg(mul(c,b[j])));
  trimPoly(r);
 }
 return [trimPoly(q),r];
}
function pGcd(a,b){
 if(isZeroPoly(a)&&isZeroPoly(b))throw Error('两个零多项式没有首一最大公因式。');
 let r0=a,r1=b,u0=onePoly(),u1=[zero()],v0=[zero()],v1=onePoly();
 while(!isZeroPoly(r1)){
  const [q,r]=pDivmod(r0,r1);
  if(isZeroPoly(r)){r0=r1;u0=u1;v0=v1;break}
  const u=pAdd(u0,pMul(q,u1).map(neg)),v=pAdd(v0,pMul(q,v1).map(neg));
  [r0,r1]=[r1,r];[u0,u1]=[u1,u];[v0,v1]=[v1,v];
 }
 const lead=r0.at(-1),monic=p=>p.map(c=>div(c,lead));
 return [monic(r0),monic(u0),monic(v0)];
}
function polynomialEuclid(task){
 if(Object.keys(task).some(k=>!['op','dividend','divisor'].includes(k))||!Object.hasOwn(task,'dividend')||!Object.hasOwn(task,'divisor'))throw Error('多项式欧几里得算法参数无效。');
 const a=readPolynomialOperand(task.dividend),b=readPolynomialOperand(task.divisor);
 if(task.op==='polynomial_divmod'){
  const [q,r]=pDivmod(a,b);
  return {quotient:q.map(fmt),remainder:r.map(fmt),quotientLatex:formatPolyRat(q),remainderLatex:formatPolyRat(r),identity:'A = B Q + R; R = 0 or deg(R) < deg(B)'};
 }
 const [g,u,v]=pGcd(a,b);
 return {gcd:g.map(fmt),gcdLatex:formatPolyRat(g),bezout:{u:u.map(fmt),v:v.map(fmt)},identity:'u A + v B = gcd(A,B); gcd is monic'};
}
// Bounded rational-root extraction. Exhaustive search means exhaustive only over Q,
// never a claim that the remaining polynomial is irreducible over Q or C.
const integerGcd=(a,b)=>{a=abs(a);b=abs(b);while(b)[a,b]=[b,a%b];return a};
const ROOT_ENDPOINT_LIMIT=1000000000000n,ROOT_PAIR_LIMIT=50000;
function integerSqrt(n){
 if(n<0n)throw Error('负数不存在非负整数平方根。');
 if(n<2n)return n;
 let x=1n<<BigInt(Math.ceil(n.toString(2).length/2));
 for(;;){const y=(x+n/x)/2n;if(y>=x)return x;x=y}
}
function positiveDivisors(n){
 const low=[],high=[];
 for(let d=1n;d*d<=n;d++)if(n%d===0n){low.push(d);if(d*d!==n)high.push(n/d)}
 return low.concat(high.reverse());
}
function primitiveIntegerCoefficients(p){
 let denominator=1n;
 for(const c of p){
  denominator=denominator/integerGcd(denominator,c[1])*c[1];
  if(denominator.toString().length>4096)return null;
 }
 const values=p.map(c=>c[0]*(denominator/c[1]));
 const common=values.reduce(integerGcd,0n);
 return values.map(v=>v/common);
}
function rationalRoots(p){
 if(isZeroPoly(p))throw Error('零多项式的有理根有无限多个。');
 let residual=p.slice(),searchComplete=true,reason='exhausted',candidatePairs=0;
 const roots=[];
 const extract=r=>{
  let multiplicity=0;
  while(residual.length>1){
   const [q,rem]=pDivmod(residual,[neg(r),rat(1n)]);
   if(!isZeroPoly(rem))break;
   residual=q;multiplicity++;
  }
  if(multiplicity)roots.push({value:r,multiplicity});
 };
 // Exact zero, unit roots, and low-degree cases bypass enumeration limits.
 const finishSmall=()=>{
  if(residual.length===2)extract(div(neg(residual[0]),residual[1]));
  else if(residual.length===3){
   const [c,b,a]=residual,disc=add(mul(b,b),neg(mul(rat(4n),mul(a,c))));
   if(disc[0]>=0n){
    const u=integerSqrt(disc[0]),v=integerSqrt(disc[1]);
    if(u*u===disc[0]&&v*v===disc[1]){
     const s=rat(u,v),den=mul(rat(2n),a);
     extract(div(add(neg(b),s),den));
     if(u)extract(div(add(neg(b),neg(s)),den));
    }
   }
  }
  return residual.length<=3;
 };
 for(const r of [zero(),rat(1n),rat(-1n)])if(residual.length>3)extract(r);
 if(!finishSmall()){
  const ints=primitiveIntegerCoefficients(residual);
  if(!ints||abs(ints[0])>ROOT_ENDPOINT_LIMIT||abs(ints.at(-1))>ROOT_ENDPOINT_LIMIT){
   searchComplete=false;reason='coefficient-budget';
  }else{
   const numerators=positiveDivisors(abs(ints[0])),denominators=positiveDivisors(abs(ints.at(-1)));
   outer:for(const q of denominators)for(const n of numerators){
    if(candidatePairs>=ROOT_PAIR_LIMIT){searchComplete=false;reason='candidate-budget';break outer}
    candidatePairs++;
    if(integerGcd(n,q)!==1n)continue;
    // Evaluate the original primitive integer polynomial at n/q using
    // homogeneous Horner arithmetic; no floating point or rounded root.
    for(const sign of [1n,-1n]){
     const x=sign*n;let value=ints.at(-1),scale=1n;
     for(let k=ints.length-2;k>=0;k--){scale*=q;value=value*x+ints[k]*scale}
     if(value===0n)extract(rat(x,q));
     if(residual.length<=3){finishSmall();break outer}
    }
   }
  }
 }
 if(residual.length===1){searchComplete=true;reason='fully-split'}
 // Reconstruct exactly, preserving the original leading coefficient.
 let reconstructed=residual;
 for(const r of roots)for(let k=0;k<r.multiplicity;k++)reconstructed=pMul(reconstructed,[neg(r.value),rat(1n)]);
 if(reconstructed.length!==p.length||reconstructed.some((c,i)=>c[0]!==p[i][0]||c[1]!==p[i][1]))throw Error('有理根因子重构复核失败。');
 roots.sort((a,b)=>{const d=a.value[0]*b.value[1]-b.value[0]*a.value[1];return d<0n?-1:d>0n?1:0});
 return {roots,residual,searchComplete,reason,candidatePairs};
}
function rationalRootReport(p){
 const r=rationalRoots(p);
 return {roots:r.roots.map(v=>({value:fmt(v.value),multiplicity:v.multiplicity})),remainingCoefficients:r.residual.map(fmt),remainingLatex:formatPolyRat(r.residual),remainingDegree:r.residual.length-1,fullySplit:r.residual.length===1,rationalSearchComplete:r.searchComplete,reason:r.reason,candidatePairs:r.candidatePairs,identity:'p(x) = remaining(x) times product of (x-root)^multiplicity',scope:'仅提取有理一次因子；未分解部分不等于不可约。'};
}
// Exact square-matrix operations reuse the bounded rational arithmetic above.
export const MATRIX_EXACT_FIELDS=Object.freeze({
 characteristic_polynomial:Object.freeze(['matrix']),
 minimal_polynomial:Object.freeze(['matrix']),
 matrix_power:Object.freeze(['matrix','exponent']),
 matrix_polynomial:Object.freeze(['matrix','coefficients']),
 eigenspace:Object.freeze(['matrix','eigenvalue']),
 jordan_rational:Object.freeze(['matrix','eigenvalues']),
 rational_eigenvalues:Object.freeze(['matrix']),
 jordan_auto:Object.freeze(['matrix']),
 linear_ode_exact:Object.freeze(['matrix','initial','initialTime']),
 linear_ode_taylor:Object.freeze(['matrix','initial','initialTime','order']),
 linear_system_stability:Object.freeze(['matrix']),
 forced_ode_exact:Object.freeze(['matrix','initial','initialTime','forcing']),
 forced_ode_taylor:Object.freeze(['matrix','initial','initialTime','forcing','order']),
 matrix_exponential_quadratic:Object.freeze(['matrix']),
 matrix_exponential_taylor:Object.freeze(['matrix','time','order'])
});
const matrixIdentity=n=>Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>rat(i===j?1n:0n)));
const matrixZero=n=>Array.from({length:n},()=>Array.from({length:n},zero));
const matrixAdd=(a,b)=>a.map((r,i)=>r.map((v,j)=>add(v,b[i][j])));
const matrixScale=(a,c)=>a.map(r=>r.map(v=>mul(v,c)));
function matrixMultiply(a,b){
 const n=a.length,out=matrixZero(n);
 for(let i=0;i<n;i++)for(let k=0;k<n;k++)if(a[i][k][0])for(let j=0;j<n;j++)if(b[k][j][0])out[i][j]=add(out[i][j],mul(a[i][k],b[k][j]));
 return out;
}
const isZeroMatrix=a=>a.every(r=>r.every(v=>v[0]===0n));
function matrixPolynomial(a,p){
 const id=matrixIdentity(a.length);
 let r=matrixZero(a.length);
 for(let i=p.length-1;i>=0;i--)r=matrixAdd(matrixMultiply(r,a),matrixScale(id,p[i]));
 return r;
}
function characteristicPolynomial(a){
 // Faddeev-LeVerrier: c_k = -tr(A B_(k-1))/k, B_k = A B_(k-1)+c_k I.
 const n=a.length,id=matrixIdentity(n),p=Array(n+1),one=rat(1n);
 let b=id;p[n]=one;
 for(let k=1;k<=n;k++){
  const ab=matrixMultiply(a,b),trace=ab.reduce((s,r,i)=>add(s,r[i]),zero()),c=div(neg(trace),rat(BigInt(k)));
  p[n-k]=c;b=matrixAdd(ab,matrixScale(id,c));
 }
 if(!isZeroMatrix(b)||!isZeroMatrix(matrixPolynomial(a,p)))throw Error('特征多项式精确恒等式复核失败。');
 return p;
}
function minimalPolynomial(a){
 // First linear dependence of I,A,...,A^n; earlier powers must be independent.
 const n=a.length,columns=[matrixIdentity(n).flat()];let power=matrixIdentity(n);
 for(let d=1;d<=n;d++){
  power=matrixMultiply(power,a);
  const rhs=power.flat(),system=rhs.map((v,i)=>[...columns.map(c=>c[i]),neg(v)]);
  const pivots=reduceRows(system,d);
  if(pivots.length!==d)throw Error('最小多项式独立性复核失败。');
  if(!system.some(r=>r.slice(0,d).every(v=>v[0]===0n)&&r[d][0]!==0n)){
   const p=Array.from({length:d},zero);
   pivots.forEach((col,row)=>{p[col]=system[row][d]});p.push(rat(1n));
   if(!isZeroMatrix(matrixPolynomial(a,p)))throw Error('最小多项式精确恒等式复核失败。');
   return p;
  }
  columns.push(rhs);
 }
 throw Error('未找到次数上限内的最小多项式。');
}
function exactMatrixPower(a,e){
 const n=a.length;
 if(!Number.isSafeInteger(e)||e< -32||e>32)throw Error('矩阵幂指数须为 -32 至 32 的整数。');
 if(e<0){
  const id=matrixIdentity(n),augmented=a.map((r,i)=>[...r,...id[i]]);
  if(reduceRows(augmented,n).length!==n)throw Error('奇异矩阵不存在负整数幂。');
  a=augmented.map(r=>r.slice(n));e=-e;
 }
 let r=matrixIdentity(n);
 while(e){if(e%2)r=matrixMultiply(r,a);e=Math.floor(e/2);if(e)a=matrixMultiply(a,a)}
 return r;
}
// Exact rational eigenspaces and Jordan chains for supplied rational eigenvalues.
const matrixVector=(a,v)=>a.map(r=>r.reduce((s,c,i)=>add(s,mul(c,v[i])),zero()));
const vectorZero=v=>v.every(c=>c[0]===0n);
const transpose=a=>a[0].map((_,j)=>a.map(r=>r[j]));
const vectorRank=columns=>columns.length?reduceRows(transpose(columns),columns.length).length:0;
function kernelBasis(a){
 const n=a.length,r=a.map(v=>v.slice()),pivots=reduceRows(r,n);
 const free=Array.from({length:n},(_,i)=>i).filter(i=>!pivots.includes(i));
 const basis=free.map(j=>{const v=Array.from({length:n},zero);v[j]=rat(1n);pivots.forEach((p,i)=>{v[p]=neg(r[i][j])});return v});
 if(basis.some(v=>!vectorZero(matrixVector(a,v)))||vectorRank(basis)!==free.length)throw Error('核空间基底复核失败。');
 return basis;
}
function eigenStructure(a,lambda){
 const n=a.length,N=matrixAdd(a,matrixScale(matrixIdentity(n),neg(lambda)));
 let power=matrixIdentity(n);
 const kernels=[[]],nullities=[0];
 for(let k=1;k<=n;k++){
  power=matrixMultiply(power,N);const basis=kernelBasis(power);
  kernels.push(basis);nullities.push(basis.length);
  if(basis.length===nullities[k-1]||basis.length===n)break;
 }
 // d_k-d_(k-1) counts blocks of size at least k. The stabilized
 // generalized eigenspace dimension equals the algebraic multiplicity.
 const multiplicity=nullities.at(-1),blocks=[];
 for(let k=kernels.length-1;k>=1;k--){
  const count=2*nullities[k]-nullities[k-1]-(nullities[k+1]??multiplicity);
  if(count<0)throw Error('Jordan 块重数复核失败。');
  for(let j=0;j<count;j++)blocks.push(k);
 }
 if(blocks.reduce((s,k)=>s+k,0)!==multiplicity)throw Error('广义特征空间维数复核失败。');
 return {N,kernels,nullities,multiplicity,blocks};
}
function eigenReport(a,lambda){
 const s=eigenStructure(a,lambda),basis=s.kernels[1],generalized=s.kernels.at(-1);
 return {kind:s.multiplicity?'eigenvalue':'not-eigenvalue',eigenvalue:fmt(lambda),geometricMultiplicity:basis.length,algebraicMultiplicity:s.multiplicity,eigenspaceBasis:basis.map(v=>v.map(fmt)),generalizedEigenspaceBasis:generalized.map(v=>v.map(fmt)),kernelDimensions:s.nullities.slice(1),blockSizes:s.blocks,method:'exact-kernel-filtration'};
}
function jordanRational(a,values){
 const n=a.length;
 if(!Array.isArray(values)||!values.length||values.length>n)throw Error('须提供1至矩阵阶数个不同的有理特征值。');
 return jordanFromLambdas(a,Array.from(values,read));
}
function jordanFromLambdas(a,lambdas){
 const n=a.length;
 if(new Set(lambdas.map(fmt)).size!==lambdas.length)throw Error('特征值列表不得重复。');
 const structures=lambdas.map(l=>eigenStructure(a,l));
 if(structures.some(s=>!s.multiplicity))throw Error('给定值并非矩阵特征值。');
 if(structures.reduce((sum,s)=>sum+s.multiplicity,0)!==n)throw Error('给定有理特征值未覆盖全部代数重数，不能声称完成 Jordan 分解。');
 const columns=[],blocks=[],J=matrixZero(n);
 for(let i=0;i<lambdas.length;i++){
  const s=structures[i],bottoms=[];
  for(const k of s.blocks){
   let chain=null;
   for(const v of s.kernels[k]){
    const candidate=[v];for(let j=1;j<k;j++)candidate.push(matrixVector(s.N,candidate.at(-1)));
    const bottom=candidate.at(-1);
    if(vectorRank([...bottoms,bottom])===bottoms.length+1){chain=candidate.reverse();break}
   }
   if(!chain)throw Error('未找到独立 Jordan 链。');
   const start=columns.length;bottoms.push(chain[0]);columns.push(...chain);
   for(let j=0;j<k;j++){J[start+j][start+j]=lambdas[i];if(j+1<k)J[start+j][start+j+1]=rat(1n)}
   blocks.push({eigenvalue:fmt(lambdas[i]),size:k,startColumn:start+1});
  }
 }
 if(columns.length!==n||vectorRank(columns)!==n)throw Error('Jordan 变换矩阵不可逆。');
 const P=transpose(columns);
 if(!isZeroMatrix(matrixAdd(matrixMultiply(a,P),matrixScale(matrixMultiply(P,J),rat(-1n)))))throw Error('Jordan 相似恒等式复核失败。');
 return {kind:'rational-jordan',P:P.map(r=>r.map(fmt)),J:J.map(r=>r.map(fmt)),blocks,rankP:n,identity:'A P = P J',diagonalizable:blocks.every(b=>b.size===1),method:'exact-kernel-chain-basis'};
}
// Homogeneous constant-coefficient IVP x'=Ax. Time is tau=t-t0.
// Exact exponential-polynomial solutions require a completely rational spectrum.
const vectorAdd=(a,b)=>a.map((v,i)=>add(v,b[i]));
const vectorScale=(v,c)=>v.map(x=>mul(x,c));
const vectorEqual=(a,b)=>a.length===b.length&&a.every((v,i)=>v[0]===b[i][0]&&v[1]===b[i][1]);
function readInitial(task,n){
 if(!Array.isArray(task.initial)||task.initial.length!==n)throw Error('初值向量长度须等于矩阵阶数。');
 return {initial:Array.from(task.initial,read),initialTime:read(task.initialTime)};
}
function odeTaylor(a,task){
 const n=a.length,{initial,initialTime}=readInitial(task,n),order=task.order;
 if(!Number.isSafeInteger(order)||order<0||order>32)throw Error('Taylor 阶数须为0至32的整数。');
 const coefficients=[initial];
 for(let k=1;k<=order;k++)coefficients.push(vectorScale(matrixVector(a,coefficients.at(-1)),rat(1n,BigInt(k))));
 const terminationCertified=vectorZero(matrixVector(a,coefficients.at(-1)));
 return {kind:terminationCertified?'finite-polynomial':'taylor-truncation',initialTime:fmt(initialTime),variable:'tau = t - t0',order,coefficientVectors:coefficients.map(v=>v.map(fmt)),terminationCertified,scope:terminationCertified?'末项乘 A 为零，后续系数均为零。':'仅给出精确 Taylor 系数，不声称截断多项式是完整解或提供误差界。'};
}
function dynamicsSpectrum(a){
 const p=characteristicPolynomial(a),r=rationalRoots(p);
 return {roots:r.roots,fullySplit:r.residual.length===1,report:{roots:r.roots.map(v=>({value:fmt(v.value),multiplicity:v.multiplicity})),characteristicCoefficients:p.map(fmt),remainingCoefficients:r.residual.map(fmt),rationalSearchComplete:r.searchComplete,reason:r.reason}};
}
function exactLinearOde(a,task,internal=null){
 const n=a.length,{initial,initialTime}=internal??readInitial(task,n),s=internal?.s??dynamicsSpectrum(a);
 if(!s.fullySplit)return {kind:'unresolved',spectrum:s.report,note:'有理谱未完全分裂；未生成完整解析解。可另用 linear_ode_taylor 获取精确局部级数。'};
 const spaces=s.roots.map(r=>({lambda:r.value,...eigenStructure(a,r.value)}));
 if(spaces.some((v,i)=>v.multiplicity!==s.roots[i].multiplicity))throw Error('谱重数与广义特征空间不一致。');
 const columns=spaces.flatMap(v=>v.kernels.at(-1));
 if(columns.length!==n)throw Error('广义特征空间未构成全空间。');
 const system=transpose(columns).map((row,i)=>[...row,initial[i]]);
 if(reduceRows(system,n).length!==n)throw Error('广义特征空间基底不可逆。');
 const coordinates=system.map(row=>row[n]),terms=[];
 let offset=0,sum=Array.from({length:n},zero);
 for(const space of spaces){
  let v=Array.from({length:n},zero);
  for(const b of space.kernels.at(-1))v=vectorAdd(v,vectorScale(b,coordinates[offset++]));
  sum=vectorAdd(sum,v);
  if(vectorZero(v))continue;
  const coefficientVectors=[v];
  for(let k=1;k<=space.blocks[0];k++){
   v=vectorScale(matrixVector(space.N,v),rat(1n,BigInt(k)));
   if(vectorZero(v))break;
   coefficientVectors.push(v);
  }
  for(let k=0;k<coefficientVectors.length;k++){
   const c=coefficientVectors[k],next=coefficientVectors[k+1]??Array.from({length:n},zero);
   if(!vectorEqual(matrixVector(a,c),vectorAdd(vectorScale(c,space.lambda),vectorScale(next,rat(BigInt(k+1))))))throw Error('微分方程系数恒等式复核失败。');
  }
  terms.push({lambda:fmt(space.lambda),coefficients:coefficientVectors.map(v=>v.map(fmt))});
 }
 if(offset!==n||!vectorEqual(sum,initial))throw Error('微分方程初值复核失败。');
 return {kind:'exact-exponential-polynomial',initialTime:fmt(initialTime),variable:'tau = t - t0',terms,spectrum:s.report,certificate:{initialValue:initial.map(fmt),initialVerified:true,coefficientRecurrenceVerified:true},solutionForm:'x(t) = sum exp(lambda*tau) * sum coefficient[k]*tau^k'};
}
function linearStability(a){
 const s=dynamicsSpectrum(a);
 if(!s.fullySplit)return {kind:'unresolved',spectrum:s.report,note:'有理谱未完全分裂，不作完整稳定性判定。'};
 const eigenvalues=s.roots.map(r=>{
  const e=eigenStructure(a,r.value);
  if(e.multiplicity!==r.multiplicity)throw Error('稳定性谱重数复核失败。');
  return {value:fmt(r.value),sign:r.value[0]<0n?-1:r.value[0]>0n?1:0,blockSizes:e.blocks};
 });
 const unstable=eigenvalues.some(e=>e.sign>0||e.sign===0&&e.blockSizes.some(k=>k>1));
 const classification=unstable?'unstable':eigenvalues.every(e=>e.sign<0)?'asymptotically-stable':'stable-not-asymptotic';
 return {kind:'linear-continuous-stability',classification,eigenvalues,spectrum:s.report,scope:'连续时间齐次系统 x′=Ax 的零解稳定性。'};
}
// Polynomial forcing f(tau)=sum f[k] tau^k, tau=t-t0.
function readForcing(task,n){
 if(!Array.isArray(task.forcing)||task.forcing.length<1||task.forcing.length>9)throw Error('外力须提供1至9个系数向量（最高8次）。');
 return trimVectorPolynomial(Array.from(task.forcing,v=>{
  if(!Array.isArray(v)||v.length!==n)throw Error('外力系数向量长度须等于矩阵阶数。');
  return Array.from(v,read);
 }));
}
const zeroVector=n=>Array.from({length:n},zero);
function trimVectorPolynomial(p){while(p.length>1&&vectorZero(p.at(-1)))p.pop();return p}
function forcedTaylor(a,task){
 const n=a.length,{initial,initialTime}=readInitial(task,n),f=readForcing(task,n),order=task.order;
 if(!Number.isSafeInteger(order)||order<0||order>32)throw Error('Taylor 阶数须为0至32的整数。');
 const c=[initial],z=zeroVector(n);
 for(let k=0;k<order;k++)c.push(vectorScale(vectorAdd(matrixVector(a,c[k]),f[k]??z),rat(1n,BigInt(k+1))));
 const terminationCertified=f.length<=order+1&&vectorZero(vectorAdd(matrixVector(a,c.at(-1)),f[order]??z));
 return {kind:terminationCertified?'finite-polynomial':'taylor-truncation',initialTime:fmt(initialTime),variable:'tau = t - t0',order,coefficientVectors:c.map(v=>v.map(fmt)),terminationCertified,scope:terminationCertified?'所有剩余外力及递推余项为零。':'仅为精确 Taylor 系数，未提供截断误差界。'};
}
function forcedLinearOde(a,task){
 const n=a.length,{initial,initialTime}=readInitial(task,n),f=readForcing(task,n),s=dynamicsSpectrum(a),z=zeroVector(n);
 if(!s.fullySplit)return {kind:'unresolved',spectrum:s.report,note:'有理谱未完全分裂；未返回完整解析解。可使用 forced_ode_taylor。'};
 const spaces=s.roots.map(r=>({lambda:r.value,...eigenStructure(a,r.value)}));
 if(spaces.some((v,i)=>v.multiplicity!==s.roots[i].multiplicity))throw Error('外力谱投影重数复核失败。');
 const columns=spaces.flatMap(v=>v.kernels.at(-1));
 if(columns.length!==n)throw Error('广义特征空间未构成全空间。');
 // Solve for every forcing coefficient in one common basis.
 const system=transpose(columns).map((r,i)=>[...r,...f.map(v=>v[i])]);
 if(reduceRows(system,n).length!==n)throw Error('外力投影基底不可逆。');
 let offset=0,particular=Array.from({length:f.length+n},()=>zeroVector(n));
 for(const space of spaces){
  const basis=space.kernels.at(-1),g=f.map((_,j)=>basis.reduce((v,b,i)=>vectorAdd(v,vectorScale(b,system[offset+i][n+j])),zeroVector(n)));
  offset+=basis.length;
  let p;
  if(space.lambda[0]===0n){
   // Nilpotent component: zero initial particular solution by recurrence.
   p=[zeroVector(n)];
   for(let k=0;k<f.length+space.blocks[0]-1;k++)p.push(vectorScale(vectorAdd(matrixVector(a,p[k]),g[k]??z),rat(1n,BigInt(k+1))));
  }else{
   // Invert A restricted to this invariant subspace by a finite nilpotent series.
   const inv=v=>{
    let w=vectorScale(v,div(rat(1n),space.lambda)),sum=w;
    for(let k=1;k<space.blocks[0];k++){w=vectorScale(matrixVector(space.N,w),div(rat(-1n),space.lambda));sum=vectorAdd(sum,w)}
    if(!vectorEqual(matrixVector(a,sum),v))throw Error('非零谱子空间逆算子复核失败。');
    return sum;
   };
   p=Array.from({length:f.length},()=>zeroVector(n));
   for(let k=f.length-1;k>=0;k--)p[k]=inv(vectorAdd(vectorScale(p[k+1]??z,rat(BigInt(k+1))),vectorScale(g[k],rat(-1n))));
  }
  p.forEach((v,k)=>{particular[k]=vectorAdd(particular[k],v)});
 }
 trimVectorPolynomial(particular);
 // Verify all coefficients of p'=Ap+f, not just selected samples.
 for(let k=0;k<Math.max(particular.length,f.length);k++){
  if(!vectorEqual(vectorScale(particular[k+1]??z,rat(BigInt(k+1))),vectorAdd(matrixVector(a,particular[k]??z),f[k]??z)))throw Error('非齐次特解恒等式复核失败。');
 }
 const corrected=vectorAdd(initial,vectorScale(particular[0],rat(-1n)));
 const homogeneous=exactLinearOde(a,null,{initial:corrected,initialTime,s});
 if(homogeneous.kind!=='exact-exponential-polynomial')throw Error('齐次补偿解未完成。');
 // Merge the polynomial particular solution into the lambda=0 term.
 const internal=s=>{const [n,d='1']=s.split('/');return rat(BigInt(n),BigInt(d))};
 const terms=homogeneous.terms.map(t=>({lambda:internal(t.lambda),coefficients:t.coefficients.map(v=>v.map(internal))}));
 let polynomial=terms.find(t=>!t.lambda[0]);
 if(!polynomial){polynomial={lambda:zero(),coefficients:[z]};terms.push(polynomial)}
 polynomial.coefficients=trimVectorPolynomial(Array.from({length:Math.max(particular.length,polynomial.coefficients.length)},(_,k)=>vectorAdd(particular[k]??z,polynomial.coefficients[k]??z)));
 const nonzero=terms.filter(t=>t.coefficients.some(v=>!vectorZero(v)));
 nonzero.sort((u,v)=>{const d=u.lambda[0]*v.lambda[1]-v.lambda[0]*u.lambda[1];return d<0n?-1:d>0n?1:0});
 let sum=zeroVector(n);
 for(const t of nonzero){
  sum=vectorAdd(sum,t.coefficients[0]);
  for(let k=0;k<Math.max(t.coefficients.length,t.lambda[0]===0n?f.length:0);k++){
   const c=t.coefficients[k]??z,next=t.coefficients[k+1]??z,forcing=t.lambda[0]===0n?(f[k]??z):z;
   if(!vectorEqual(vectorAdd(vectorScale(c,t.lambda),vectorScale(next,rat(BigInt(k+1)))),vectorAdd(matrixVector(a,c),forcing)))throw Error('非齐次完整解恒等式复核失败。');
  }
 }
 if(!nonzero.some(t=>!t.lambda[0])&&f.some(v=>!vectorZero(v)))throw Error('非齐次解缺少多项式响应。');
 if(!vectorEqual(sum,initial))throw Error('非齐次完整解初值复核失败。');
 return {kind:'exact-forced-exponential-polynomial',initialTime:fmt(initialTime),variable:'tau = t - t0',terms:nonzero.map(t=>({lambda:fmt(t.lambda),coefficients:t.coefficients.map(v=>v.map(fmt))})),forcingCoefficients:f.map(v=>v.map(fmt)),spectrum:s.report,certificate:{initialValue:initial.map(fmt),initialVerified:true,coefficientRecurrenceVerified:true,forcingVerified:true},solutionForm:'x(t) = sum exp(lambda*tau) * sum coefficient[k]*tau^k'};
}
// Real closed form when the minimal polynomial has degree at most two.
// C_delta and S_delta are real entire functions with C'=delta*S, S'=C.
function quadraticExponential(a){
 const n=a.length,p=minimalPolynomial(a),id=matrixIdentity(n);
 if(p.length>3)return {kind:'unresolved',minimalCoefficients:p.map(fmt),note:'最小多项式超过二次，未返回此形式的矩阵指数。'};
 const alpha=p.length===2?neg(p[0]):div(neg(p[1]),rat(2n));
 const delta=p.length===2?zero():add(mul(alpha,alpha),neg(p[0]));
 const N=matrixAdd(a,matrixScale(id,neg(alpha)));
 if(!isZeroMatrix(matrixAdd(matrixMultiply(N,N),matrixScale(id,neg(delta)))))throw Error('矩阵指数二次恒等式复核失败。');
 const family=delta[0]<0n?'trigonometric':delta[0]>0n?'hyperbolic':'polynomial';
 return {kind:'exact-quadratic-matrix-exponential',alpha:fmt(alpha),delta:fmt(delta),family,identityMatrix:id.map(r=>r.map(fmt)),shiftedMatrix:N.map(r=>r.map(fmt)),variable:'tau',formula:'exp(alpha*tau)*(C_delta(tau)*I+S_delta(tau)*N)',functions:family==='trigonometric'?{C:'cos(sqrt(-delta)*tau)',S:'sin(sqrt(-delta)*tau)/sqrt(-delta)'}:family==='hyperbolic'?{C:'cosh(sqrt(delta)*tau)',S:'sinh(sqrt(delta)*tau)/sqrt(delta)'}:{C:'1',S:'tau'},certificate:{shiftedSquareVerified:true,initialMatrix:'I',derivativeRelations:["C'=delta*S","S'=C"]},scope:'实数时间解析矩阵指数；仅适用于最小多项式不超过二次的矩阵。'};
}
const rationalLess=(a,b)=>a[0]*b[1]<b[0]*a[1];
function infinityNorm(a){
 let max=zero();for(const row of a){const s=row.reduce((r,v)=>add(r,rat(abs(v[0]),v[1])),zero());if(rationalLess(max,s))max=s}return max;
}
function exponentialTaylorBound(a,task){
 const n=a.length,t=read(task.time),order=task.order;
 if(!Number.isSafeInteger(order)||order<0||order>32)throw Error('矩阵指数截断阶数须为0至32的整数。');
 const B=matrixScale(a,t),norm=infinityNorm(B);
 let term=matrixIdentity(n),sum=term;
 for(let k=1;k<=order;k++){term=matrixScale(matrixMultiply(term,B),rat(1n,BigInt(k)));sum=matrixAdd(sum,term)}
 const next=matrixScale(matrixMultiply(term,B),rat(1n,BigInt(order+1)));
 let bound=null,method='ratio-too-large';
 if(isZeroMatrix(next)){bound=zero();method='exact-termination'}
 else{
  const ratio=div(norm,rat(BigInt(order+2)));
  if(rationalLess(ratio,rat(1n))){
   let first=rat(1n);for(let k=1;k<=order+1;k++)first=div(mul(first,norm),rat(BigInt(k)));
   bound=div(first,add(rat(1n),neg(ratio)));method='geometric-tail';
  }
 }
 return {kind:method==='exact-termination'?'exact-matrix-exponential':'matrix-exponential-truncation',time:fmt(t),order,matrix:sum.map(r=>r.map(fmt)),norm:fmt(norm),errorBound:bound===null?null:fmt(bound),errorNorm:'induced-infinity-norm',boundMethod:method,certificate:{boundCertified:bound!==null},scope:bound===null?'仅给出精确截断矩阵，当前阶数不满足几何尾项界条件。':'无穷范数绝对误差上界为给出的精确有理数。'};
}
function matrixExact(task){
 const fields=MATRIX_EXACT_FIELDS[task.op];
 if(Object.keys(task).some(k=>k!=='op'&&!fields.includes(k))||fields.some(k=>!Object.hasOwn(task,k)))throw Error('精确矩阵运算参数无效。');
 const a=readMatrix(task.matrix),n=a.length;
 if(Array.from(a,r=>!Array.isArray(r)||Array.from(r,v=>!v).some(Boolean)).some(Boolean)||a.some(r=>r.length!==n))throw Error('此运算仅支持1–8阶方阵。');
 if(task.op==='matrix_exponential_quadratic')return quadraticExponential(a);
 if(task.op==='matrix_exponential_taylor')return exponentialTaylorBound(a,task);
 if(task.op==='forced_ode_exact')return forcedLinearOde(a,task);
 if(task.op==='forced_ode_taylor')return forcedTaylor(a,task);
 if(task.op==='linear_ode_exact')return exactLinearOde(a,task);
 if(task.op==='linear_ode_taylor')return odeTaylor(a,task);
 if(task.op==='linear_system_stability')return linearStability(a);
 if(task.op==='rational_eigenvalues'||task.op==='jordan_auto'){
  const p=characteristicPolynomial(a),r=rationalRootReport(p);
  const result={...r,characteristicCoefficients:p.map(fmt)};
  if(task.op==='rational_eigenvalues')return result;
  if(!r.fullySplit)return {...result,kind:'unresolved',note:'未能完整提取有理特征值；不返回伪造 Jordan 分解。'};
  // Roots produced internally may exceed the public 60-digit input limit.
  const lambdas=r.roots.map(v=>{const [n,d='1']=v.value.split('/');return rat(BigInt(n),BigInt(d))});
  return {...jordanFromLambdas(a,lambdas),spectrum:result};
 }
 if(task.op==='eigenspace')return eigenReport(a,read(task.eigenvalue));
 if(task.op==='jordan_rational')return jordanRational(a,task.eigenvalues);
 if(task.op==='matrix_power')return {matrix:exactMatrixPower(a,task.exponent).map(r=>r.map(fmt)),exponent:task.exponent};
 if(task.op==='matrix_polynomial'){
  const value=matrixPolynomial(a,readPoly(task.coefficients));
  return {matrix:value.map(r=>r.map(fmt)),isZero:isZeroMatrix(value)};
 }
 const minimal=task.op==='minimal_polynomial',p=minimal?minimalPolynomial(a):characteristicPolynomial(a);
 return {coefficients:p.map(fmt),latex:formatPolyRat(p),variable:'x',order:'常数项到最高次',degree:p.length-1,monic:true,annihilatesMatrix:true,...(minimal?{independentLowerPowers:p.length-1}:{}),method:minimal?'first-power-dependence':'faddeev-leverrier'};
}

// Unilateral Laplace transform over Q, causal functions on t>=0.
// No distributions, delays, or general complex/algebraic pole factorization.
export const LAPLACE_FIELDS=Object.freeze({
 laplace_exponential_polynomial:Object.freeze(['terms']),
 inverse_laplace_rational:Object.freeze(['numerator','denominator'])
});
const polyEqual=(a,b)=>a.length===b.length&&a.every((v,i)=>v[0]===b[i][0]&&v[1]===b[i][1]);
function exactQuotient(a,b){const [q,r]=pDivmod(a,b);if(!isZeroPoly(r))throw Error('变换多项式整除复核失败。');return q}
function laplaceReadPoly(v){const p=readPoly(v);if(p.length>17)throw Error('Laplace 多项式最高16次。');return p}
function laplaceNormalize(n,d){
 if(isZeroPoly(d))throw Error('Laplace 分母不能为零。');
 if(isZeroPoly(n))return [[zero()],onePoly()];
 const [g]=pGcd(n,d),num=exactQuotient(n,g),den=exactQuotient(d,g),lead=den.at(-1);
 return [num.map(v=>div(v,lead)),den.map(v=>div(v,lead))];
}
function laplaceFraction(n,d){
 return {numerator:n.map(fmt),denominator:d.map(fmt),variable:'s',latex:'\\frac{'+formatPolyRat(n).replaceAll('x','s')+'}{'+formatPolyRat(d).replaceAll('x','s')+'}'};
}
const laplaceOrder=(u,v)=>{const d=u.lambda[0]*v.lambda[1]-v.lambda[0]*u.lambda[1];return d<0n?-1:d>0n?1:0};
function laplaceForward(task){
 if(!Array.isArray(task.terms)||task.terms.length>8)throw Error('Laplace 变换最多8组指数多项式。');
 const grouped=new Map();
 for(const t of task.terms){
  if(!t||typeof t!=='object'||Array.isArray(t)||Object.keys(t).length!==2||!Object.hasOwn(t,'lambda')||!Object.hasOwn(t,'coefficients'))throw Error('指数多项式参数无效。');
  const lambda=read(t.lambda),p=laplaceReadPoly(t.coefficients),key=fmt(lambda);
  grouped.set(key,{lambda,p:pAdd(grouped.get(key)?.p??[zero()],p)});
 }
 const terms=[...grouped.values()].filter(t=>!isZeroPoly(t.p)).sort(laplaceOrder);
 if(terms.reduce((s,t)=>s+t.p.length,0)>16)throw Error('Laplace 总极点重数上限16。');
 let den=onePoly(),num=[zero()];
 for(const t of terms)den=pMul(den,pPower([neg(t.lambda),rat(1n)],t.p.length));
 for(const t of terms){
  const factor=[neg(t.lambda),rat(1n)];let q=den,factorial=1n;
  for(let k=0;k<t.p.length;k++){
   q=exactQuotient(q,factor);if(k>0)factorial*=BigInt(k);
   num=pAdd(num,q.map(v=>mul(v,mul(t.p[k],rat(factorial)))));
  }
 }
 // Distinct nonzero grouped polynomials have exactly their stated pole orders.
 const [n,d]=laplaceNormalize(num,den);
 return {kind:'exact-laplace',...laplaceFraction(n,d),regionOfConvergence:terms.length?{realPartGreaterThan:fmt(terms.at(-1).lambda)}:{allComplex:true},scope:'单边 Laplace 变换，t>=0；收敛域为严格右半平面（零函数除外）。'};
}
function inverseLaplace(task){
 const [n,d]=laplaceNormalize(laplaceReadPoly(task.numerator),laplaceReadPoly(task.denominator));
 const fraction=laplaceFraction(n,d);
 if(isZeroPoly(n))return {kind:'exact-inverse-laplace',...fraction,terms:[],regionOfConvergence:{allComplex:true},certificate:{reconstructionVerified:true}};
 if(n.length>=d.length)return {kind:'unresolved',...fraction,note:'约分后非真分式；可能涉及冲激及其导数，本机普通函数逆变换不支持。'};
 const spectrum=rationalRoots(d);
 if(spectrum.residual.length!==1)return {kind:'unresolved',...fraction,remainingCoefficients:spectrum.residual.map(fmt),rationalSearchComplete:spectrum.searchComplete,knownPoles:spectrum.roots.map(r=>({lambda:fmt(r.value),multiplicity:r.multiplicity})),note:'尚未完全分解为有理一次极点，不返回伪造的完整逆变换。'};
 const columns=[],locations=[];
 for(const root of spectrum.roots){
  let q=d;
  for(let j=1;j<=root.multiplicity;j++){q=exactQuotient(q,[neg(root.value),rat(1n)]);columns.push(q);locations.push({root,j})}
 }
 const degree=d.length-1;
 if(columns.length!==degree)throw Error('部分分式次数复核失败。');
 const system=Array.from({length:degree},(_,i)=>[...columns.map(c=>c[i]??zero()),n[i]??zero()]);
 if(reduceRows(system,degree).length!==degree)throw Error('部分分式基底不独立。');
 let reconstructed=[zero()],terms=[];
 for(let i=0;i<columns.length;i++){
  const c=system[i][degree],{root,j}=locations[i];
  reconstructed=pAdd(reconstructed,columns[i].map(v=>mul(v,c)));
  if(j===1)terms.push({lambda:fmt(root.value),coefficients:[]});
  let factorial=1n;for(let k=2;k<j;k++)factorial*=BigInt(k);
  terms.at(-1).coefficients.push(fmt(div(c,rat(factorial))));
 }
 if(!polyEqual(reconstructed,n))throw Error('部分分式分子重构复核失败。');
 return {kind:'exact-inverse-laplace',...fraction,terms,regionOfConvergence:{realPartGreaterThan:fmt(spectrum.roots.at(-1).value)},certificate:{reconstructionVerified:true},scope:'单边 Laplace 逆变换；仅限普通函数及完全有理一次极点。'};
}
function laplaceExact(task){
 const fields=LAPLACE_FIELDS[task.op];
 if(Object.keys(task).some(k=>k!=='op'&&!fields.includes(k))||fields.some(k=>!Object.hasOwn(task,k)))throw Error('Laplace 参数无效。');
 return task.op==='laplace_exponential_polynomial'?laplaceForward(task):inverseLaplace(task);
}

// Sparse multivariate polynomials over Q, with bounded degrees and term counts.
export const MULTIVARIATE_FIELDS=Object.freeze({
 multivariate_derivatives:Object.freeze(['variables','terms']),
 multivariate_evaluate:Object.freeze(['variables','terms','point']),
 multivariate_box_integral:Object.freeze(['variables','terms','lower','upper']),
 multivariate_quadratic:Object.freeze(['variables','terms']),
 vector_field_calculus:Object.freeze(['variables','components']),
 quadratic_equality_constraints:Object.freeze(['variables','terms','constraints','rhs']),
 multivariate_partial:Object.freeze(['variables','terms','orders']),
 multivariate_taylor:Object.freeze(['variables','terms','center','order']),
 multivariate_directional:Object.freeze(['variables','terms','point','direction','order'])
});
function mvRead(task){
 const variables=task.variables;
 if(!Array.isArray(variables)||variables.length<2||variables.length>4||Array.from(variables,v=>typeof v!=='string'||!/^[A-Za-z]$/.test(v)).some(Boolean)||new Set(variables).size!==variables.length)throw Error('须指定2至4个不同的单字母变量。');
 const n=variables.length;
 if(!Array.isArray(task.terms)||task.terms.length>64)throw Error('多元多项式最多64个输入单项式。');
 const map=new Map();
 for(const t of task.terms){
  if(!t||typeof t!=='object'||Array.isArray(t)||Object.keys(t).length!==2||!Object.hasOwn(t,'coefficient')||!Object.hasOwn(t,'powers')||!Array.isArray(t.powers)||t.powers.length!==n)throw Error('多元单项式参数无效。');
  const powers=Array.from(t.powers,p=>{if(!Number.isSafeInteger(p)||p<0||p>12)throw Error('单项式指数须为0至12的整数。');return p});
  if(powers.reduce((s,p)=>s+p,0)>12)throw Error('多元多项式总次数最高12。');
  const key=powers.join(','),coefficient=add(map.get(key)?.coefficient??zero(),read(t.coefficient));
  map.set(key,{coefficient,powers});
 }
 const terms=[...map.values()].filter(t=>t.coefficient[0]!==0n);
 terms.sort((a,b)=>{for(let i=0;i<n;i++)if(a.powers[i]!==b.powers[i])return b.powers[i]-a.powers[i];return 0});
 return {variables:[...variables],n,terms};
}
const mvDiff=(terms,j)=>terms.filter(t=>t.powers[j]>0).map(t=>({coefficient:mul(t.coefficient,rat(BigInt(t.powers[j]))),powers:t.powers.map((p,k)=>p-(k===j?1:0))}));
const mvWire=terms=>terms.map(t=>({coefficient:fmt(t.coefficient),powers:t.powers.slice()}));
const mvPow=(v,k)=>rat(v[0]**BigInt(k),v[1]**BigInt(k));
function mvEval(terms,x){return terms.reduce((s,t)=>add(s,t.powers.reduce((v,p,j)=>mul(v,mvPow(x[j],p)),t.coefficient)),zero())}
function mvVector(value,n){if(!Array.isArray(value)||value.length!==n)throw Error('坐标维数须与变量个数一致。');return Array.from(value,read)}
function mvLatex(terms,variables){
 const parts=[];
 for(const t of terms){
  const [n,d]=t.coefficient,m=abs(n),v=t.powers.map((p,i)=>p===0?'':p===1?variables[i]:variables[i]+'^{'+p+'}').join('');
  const c=v&&m===d?'':d===1n?String(m):'\\frac{'+m+'}{'+d+'}';
  parts.push((n<0n?'-':parts.length?'+':'')+c+v);
 }
 return parts.join('')||'0';
}
function mvDerivatives(terms,n){
 const gradient=Array.from({length:n},(_,i)=>mvDiff(terms,i)),hessian=gradient.map(t=>Array.from({length:n},(_,j)=>mvDiff(t,j)));
 for(let i=0;i<n;i++)for(let j=0;j<i;j++)if(JSON.stringify(mvWire(hessian[i][j]))!==JSON.stringify(mvWire(hessian[j][i])))throw Error('混合偏导一致性复核失败。');
 return {gradient,hessian};
}
function mvDet(a){
 if(a.length===1)return a[0][0];
 return a[0].reduce((v,c,j)=>add(v,mul(j%2?neg(c):c,mvDet(a.slice(1).map(r=>r.filter((_,k)=>k!==j))))),zero());
}
function mvQuadratic(p){
 const {n,terms}=p;
 if(terms.some(t=>t.powers.reduce((s,k)=>s+k,0)>2))throw Error('二次函数分析只接受总次数不超过2的多项式。');
 const {gradient,hessian}=mvDerivatives(terms,n),origin=Array.from({length:n},zero),H=hessian.map(r=>r.map(t=>mvEval(t,origin))),g=gradient.map(t=>mvEval(t,origin));
 let psd=true,nsd=true,pd=true,nd=true;const minors=[];
 for(let mask=1;mask<(1<<n);mask++){
  const indices=Array.from({length:n},(_,i)=>i).filter(i=>mask&(1<<i)),d=mvDet(indices.map(i=>indices.map(j=>H[i][j]))),signed=indices.length%2?neg(d):d;
  psd&&=d[0]>=0n;nsd&&=signed[0]>=0n;pd&&=d[0]>0n;nd&&=signed[0]>0n;
  minors.push({indices:indices.map(i=>i+1),determinant:fmt(d)});
 }
 const definiteness=pd?'positive-definite':nd?'negative-definite':psd&&nsd?'zero':psd?'positive-semidefinite':nsd?'negative-semidefinite':'indefinite';
 const system=H.map((r,i)=>[...r,neg(g[i])]),pivots=reduceRows(system,n);
 const base={kind:'exact-quadratic-analysis',variables:p.variables,hessian:H.map(r=>r.map(fmt)),linearGradient:g.map(fmt),definiteness,principalMinors:minors,rank:pivots.length};
 if(system.some(r=>r.slice(0,n).every(v=>!v[0])&&r[n][0]))return {...base,stationary:{kind:'none'},classification:'no-stationary-point',scope:'定义域为整个实数空间；无驻点，因此没有全局极值。'};
 const particular=origin.slice();pivots.forEach((c,i)=>{particular[c]=system[i][n]});
 const basis=kernelBasis(H);
 if(gradient.some(t=>mvEval(t,particular)[0]!==0n)||basis.length!==n-pivots.length)throw Error('二次函数驻点证书复核失败。');
 const classification=definiteness==='zero'?'constant':psd?'global-minimum':nsd?'global-maximum':'saddle';
 return {...base,stationary:{kind:basis.length?'affine':'unique',particular:particular.map(fmt),nullspaceBasis:basis.map(v=>v.map(fmt)),value:fmt(mvEval(terms,particular))},classification,certificate:{stationarityVerified:true,principalMinorCriterion:true},scope:'定义域为整个实数空间；驻点集合为 particular 加 nullspaceBasis 的任意实线性组合。'};
}
// Vector field calculus with symbolic polynomial coefficients.
function mvCombine(a,b,sign=1n){
 const map=new Map();
 for(const [terms,s] of [[a,1n],[b,sign]])for(const t of terms){
  const key=t.powers.join(','),coefficient=add(map.get(key)?.coefficient??zero(),mul(t.coefficient,rat(s)));
  map.set(key,{coefficient,powers:t.powers});
 }
 return [...map.values()].filter(t=>t.coefficient[0]).sort((a,b)=>{for(let i=0;i<a.powers.length;i++)if(a.powers[i]!==b.powers[i])return b.powers[i]-a.powers[i];return 0});
}
function vectorField(task){
 const {variables,n}=mvRead({variables:task.variables,terms:[]});
 if(!Array.isArray(task.components)||task.components.length<1||task.components.length>4)throw Error('向量函数须含1至4个多项式分量。');
 const components=Array.from(task.components,terms=>mvRead({variables,terms}).terms),J=components.map(t=>Array.from({length:n},(_,j)=>mvDiff(t,j)));
 const result={kind:'exact-vector-calculus',variables,jacobian:J.map(r=>r.map(mvWire)),jacobianLatex:J.map(r=>r.map(t=>mvLatex(t,variables)))};
 if(components.length!==n)return {...result,scope:'非方形向量函数仅返回 Jacobian。'};
 const divergence=J.reduce((s,r,i)=>mvCombine(s,r[i]),[]);
 const curl=n===2?[mvCombine(J[1][0],J[0][1],-1n)]:n===3?[mvCombine(J[2][1],J[1][2],-1n),mvCombine(J[0][2],J[2][0],-1n),mvCombine(J[1][0],J[0][1],-1n)]:null;
 return {...result,divergence:mvWire(divergence),divergenceLatex:mvLatex(divergence,variables),...(curl?{curl:curl.map(mvWire),curlLatex:curl.map(t=>mvLatex(t,variables)),curlType:n===2?'scalar':'vector'}:{}),scope:'散度要求同维向量场；旋度仅支持二维标量或三维向量形式。'};
}
function mvAffine(A,b,n){
 const rows=A.map((r,i)=>[...r,b[i]]),pivots=reduceRows(rows,n);
 if(rows.some(r=>r.slice(0,n).every(v=>!v[0])&&r[n][0]))return null;
 const particular=Array.from({length:n},zero);
 pivots.forEach((j,i)=>{particular[j]=rows[i][n]});
 const basis=Array.from({length:n},(_,i)=>i).filter(i=>!pivots.includes(i)).map(j=>{
  const v=Array.from({length:n},zero);v[j]=rat(1n);pivots.forEach((p,i)=>{v[p]=neg(rows[i][j])});return v;
 });
 if(!vectorEqual(matrixVector(A,particular),b)||basis.some(v=>!vectorZero(matrixVector(A,v)))||vectorRank(basis)!==basis.length)throw Error('仿射空间证书复核失败。');
 return {particular,basis,rank:pivots.length};
}
const mvDot=(a,b)=>a.reduce((s,v,i)=>add(s,mul(v,b[i])),zero());
function mvConstrained(p,task){
 const {n,terms,variables}=p;
 if(terms.some(t=>t.powers.reduce((s,k)=>s+k,0)>2))throw Error('等式约束优化只支持二次多项式。');
 if(!Array.isArray(task.constraints)||task.constraints.length<1||task.constraints.length>4)throw Error('须提供1至4条线性等式约束。');
 const C=Array.from(task.constraints,r=>mvVector(r,n)),b=mvVector(task.rhs,C.length),feasible=mvAffine(C,b,n);
 const base={kind:'exact-equality-constrained-quadratic',variables,scope:'实数空间上的线性等式约束 Cx=b；不处理不等式或非线性约束。'};
 if(!feasible)return {...base,classification:'infeasible',stationary:{kind:'none'}};
 const {particular:x0,basis:Z,rank}=feasible,d=Z.length,origin=Array.from({length:n},zero);
 const {gradient,hessian}=mvDerivatives(terms,n),H=hessian.map(r=>r.map(t=>mvEval(t,origin))),g=gradient.map(t=>mvEval(t,x0));
 const G=Z.map(u=>Z.map(v=>mvDot(u,matrixVector(H,v)))),h=Z.map(v=>mvDot(v,g));
 const feasibleReport={particular:x0.map(fmt),nullspaceBasis:Z.map(v=>v.map(fmt)),rank};
 let psd=true,nsd=true,pd=true,nd=true;const minors=[];
 for(let mask=1;mask<(1<<d);mask++){
  const ids=Array.from({length:d},(_,i)=>i).filter(i=>mask&(1<<i)),v=mvDet(ids.map(i=>ids.map(j=>G[i][j]))),signed=ids.length%2?neg(v):v;
  psd&&=v[0]>=0n;nsd&&=signed[0]>=0n;pd&&=v[0]>0n;nd&&=signed[0]>0n;
  minors.push({indices:ids.map(i=>i+1),determinant:fmt(v)});
 }
 const definiteness=d===0?'zero-dimensional':pd?'positive-definite':nd?'negative-definite':psd&&nsd?'zero':psd?'positive-semidefinite':nsd?'negative-semidefinite':'indefinite';
 const result={...base,feasible:feasibleReport,reducedHessian:G.map(r=>r.map(fmt)),reducedGradient:h.map(fmt),definiteness,principalMinors:minors};
 const sol=d?mvAffine(G,h.map(neg),d):{particular:[],basis:[],rank:0};
 if(!sol)return {...result,classification:'no-stationary-point',stationary:{kind:'none'}};
 const lift=v=>Z.reduce((s,z,i)=>vectorAdd(s,vectorScale(z,v[i])),origin.slice());
 const x=vectorAdd(x0,lift(sol.particular)),basis=sol.basis.map(lift),gx=gradient.map(t=>mvEval(t,x));
 const multiplier=mvAffine(transpose(C),gx.map(neg),C.length);
 if(!multiplier||!vectorEqual(matrixVector(C,x),b)||basis.some(v=>!vectorZero(matrixVector(C,v)))||vectorRank(basis)!==basis.length)throw Error('约束驻点或 KKT 证书复核失败。');
 // Verify every lifted stationary direction has Hessian orthogonal to the tangent space.
 if(basis.some(v=>Z.some(z=>mvDot(z,matrixVector(H,v))[0]!==0n)))throw Error('约束驻点方向复核失败。');
 const classification=d===0?'singleton':definiteness==='zero'?'constant-on-feasible-set':psd?'global-minimum':nsd?'global-maximum':'saddle';
 return {...result,classification,stationary:{kind:basis.length?'affine':'unique',particular:x.map(fmt),nullspaceBasis:basis.map(v=>v.map(fmt)),value:fmt(mvEval(terms,x))},multipliers:{particular:multiplier.particular.map(fmt),nullspaceBasis:multiplier.basis.map(v=>v.map(fmt)),convention:'grad f + C^T lambda = 0'},certificate:{feasibilityVerified:true,stationarityVerified:true,restrictedHessianVerified:true}};
}
// Exact higher derivatives and centered polynomial expansions over Q.
// Expansion size bounded by C(12+4,4)=1820 distinct monomials.
function mvOrder(k){if(!Number.isSafeInteger(k)||k<0||k>12)throw Error('导数或展开阶数须为0至12的整数。');return k}
const mvDegree=terms=>terms.reduce((d,t)=>Math.max(d,t.powers.reduce((s,k)=>s+k,0)),0);
function mvBinomial(n,k){let v=1n;for(let j=1;j<=k;j++)v=v*BigInt(n-j+1)/BigInt(j);return v}
function mvFactorial(k){let f=1n;for(let j=2;j<=k;j++)f*=BigInt(j);return f}
function mvPartial(p,task){
 if(!Array.isArray(task.orders)||task.orders.length!==p.n)throw Error('偏导阶数向量维数不符。');
 const orders=Array.from(task.orders,mvOrder),total=orders.reduce((s,k)=>s+k,0);
 mvOrder(total);
 const terms=p.terms.filter(t=>orders.every((k,j)=>k<=t.powers[j])).map(t=>{
  let coefficient=t.coefficient;
  orders.forEach((k,j)=>{for(let i=0;i<k;i++)coefficient=mul(coefficient,rat(BigInt(t.powers[j]-i)))});
  return {coefficient,powers:t.powers.map((k,j)=>k-orders[j])};
 });
 return {kind:'exact-higher-partial',variables:p.variables,orders,totalOrder:total,terms:mvWire(terms),latex:mvLatex(terms,p.variables)};
}
function mvTaylor(p,task){
 const center=mvVector(task.center,p.n),order=mvOrder(task.order),map=new Map();
 for(const t of p.terms){
  const powers=Array(p.n).fill(0);
  const visit=(j,c,remaining)=>{
   if(j===p.n){
    if(c[0]){
     const key=powers.join(','),coefficient=add(map.get(key)?.coefficient??zero(),c);
     map.set(key,{coefficient,powers:powers.slice()});
    }return;
   }
   const e=t.powers[j];
   for(let k=0;k<=Math.min(e,remaining);k++){
    const factor=mul(rat(mvBinomial(e,k)),mvPow(center[j],e-k));
    if(!factor[0])continue;
    powers[j]=k;visit(j+1,mul(c,factor),remaining-k);
   }
  };
  visit(0,t.coefficient,order);
 }
 const terms=[...map.values()].filter(t=>t.coefficient[0]).sort((a,b)=>{for(let i=0;i<p.n;i++)if(a.powers[i]!==b.powers[i])return b.powers[i]-a.powers[i];return 0});
 const degree=mvDegree(p.terms),complete=order>=degree;
 if(map.size>1820)throw Error('多元 Taylor 展开超过资源预算。');
 return {kind:complete?'exact-centered-polynomial':'taylor-truncation',variables:p.variables,center:center.map(fmt),coordinateConvention:'h_j = variable_j - center_j',order,originalDegree:degree,terms:mvWire(terms),latex:mvLatex(terms,p.variables.map((_,j)=>'h_{'+(j+1)+'}')),complete,scope:complete?'完整多项式平移恒等式。':'仅保留总次数不超过指定阶数的 Taylor 项，不提供截断误差界。'};
}
function mvDirectional(p,task){
 const point=mvVector(task.point,p.n),direction=mvVector(task.direction,p.n),order=mvOrder(task.order);
 // Substitute x=point+t*direction with truncated one-variable convolution.
 let sum=Array.from({length:order+1},zero);
 for(const term of p.terms){
  let c=[term.coefficient];
  for(let j=0;j<p.n;j++){
   const e=term.powers[j],factor=Array.from({length:Math.min(e,order)+1},(_,k)=>mul(rat(mvBinomial(e,k)),mul(mvPow(point[j],e-k),mvPow(direction[j],k))));
   const next=Array.from({length:Math.min(order,c.length+factor.length-2)+1},zero);
   for(let k=0;k<c.length;k++)for(let l=0;l<factor.length&&k+l<next.length;l++)next[k+l]=add(next[k+l],mul(c[k],factor[l]));
   c=next;
  }
  c.forEach((v,k)=>{sum[k]=add(sum[k],v)});
 }
 const derivative=mul(sum[order],rat(mvFactorial(order)));
 return {kind:'exact-directional-derivative',variables:p.variables,point:point.map(fmt),direction:direction.map(fmt),order,value:fmt(derivative),lineTaylorCoefficients:sum.map(fmt),scope:'沿给定向量 v 的参数直线 f(point+t*v) 在 t=0 处的指定阶导数；不自动单位化方向。'};
}
function mvExact(task){
 const fields=MULTIVARIATE_FIELDS[task.op];
 if(Object.keys(task).some(k=>k!=='op'&&!fields.includes(k))||fields.some(k=>!Object.hasOwn(task,k)))throw Error('多元运算参数无效。');
 if(task.op==='vector_field_calculus')return vectorField(task);
 const p=mvRead(task),{variables,n,terms}=p;
 if(task.op==='multivariate_partial')return mvPartial(p,task);
 if(task.op==='multivariate_taylor')return mvTaylor(p,task);
 if(task.op==='multivariate_directional')return mvDirectional(p,task);
 if(task.op==='quadratic_equality_constraints')return mvConstrained(p,task);
 if(task.op==='multivariate_quadratic')return mvQuadratic(p);
 if(task.op==='multivariate_box_integral'){
  const lower=mvVector(task.lower,n),upper=mvVector(task.upper,n);
  if(lower.some((v,i)=>v[0]*upper[i][1]>upper[i][0]*v[1]))throw Error('每维积分下限不得高于上限。');
  const value=terms.reduce((s,t)=>add(s,t.powers.reduce((v,k,i)=>mul(v,div(add(mvPow(upper[i],k+1),neg(mvPow(lower[i],k+1))),rat(BigInt(k+1)))),t.coefficient)),zero());
  return {kind:'exact-box-integral',variables,lower:lower.map(fmt),upper:upper.map(fmt),value:fmt(value),scope:'仅为轴对齐长方体上的精确多项式重积分。'};
 }
 const {gradient,hessian}=mvDerivatives(terms,n);
 if(task.op==='multivariate_evaluate'){
  const point=mvVector(task.point,n);
  return {kind:'exact-multivariate-evaluation',variables,point:point.map(fmt),value:fmt(mvEval(terms,point)),gradient:gradient.map(t=>fmt(mvEval(t,point))),hessian:hessian.map(r=>r.map(t=>fmt(mvEval(t,point))))};
 }
 return {kind:'exact-multivariate-derivatives',variables,terms:mvWire(terms),latex:mvLatex(terms,variables),gradient:gradient.map(mvWire),gradientLatex:gradient.map(t=>mvLatex(t,variables)),hessian:hessian.map(r=>r.map(mvWire)),hessianLatex:hessian.map(r=>r.map(t=>mvLatex(t,variables))),certificate:{mixedPartialsVerified:true}};
}


// Exact signal analysis. DFT uses Q[z]/Phi_N(z), z=exp(2*pi*i/N).
export const SIGNAL_FIELDS=Object.freeze({
 complex_rational:Object.freeze(['operator','a','b']),
 dft_exact:Object.freeze(['samples']),
 inverse_dft_exact:Object.freeze(['bins']),
 discrete_convolution:Object.freeze(['a','b','mode']),
 rational_frequency_response:Object.freeze(['numerator','denominator','omega'])
});
function complexRead(z){
 if(!Array.isArray(z)||z.length!==2)throw Error('复有理数须为实部、虚部两个有理数字符串。');
 return Array.from(z,read);
}
const cAdd=(a,b)=>[add(a[0],b[0]),add(a[1],b[1])];
const cNeg=a=>a.map(neg);
const cConj=a=>[a[0],neg(a[1])];
const cMul=(a,b)=>[add(mul(a[0],b[0]),neg(mul(a[1],b[1]))),add(mul(a[0],b[1]),mul(a[1],b[0]))];
const cNorm=a=>add(mul(a[0],a[0]),mul(a[1],a[1]));
function cDiv(a,b){const den=cNorm(b);return cMul(a,cConj(b)).map(v=>div(v,den))}
function cReport(z){return {real:fmt(z[0]),imaginary:fmt(z[1]),modulusSquared:fmt(cNorm(z)),conjugate:cConj(z).map(fmt)}}
function complexExact(task){
 const a=complexRead(task.a),b=complexRead(task.b),ops={add:cAdd,subtract:(a,b)=>cAdd(a,cNeg(b)),multiply:cMul,divide:cDiv};
 if(typeof task.operator!=='string'||!Object.hasOwn(ops,task.operator))throw Error('未知复数运算。');
 return {kind:'exact-complex-rational',...cReport(ops[task.operator](a,b))};
}
function signalVector(v){if(!Array.isArray(v)||v.length<1||v.length>16)throw Error('信号长度须为1至16。');return Array.from(v,read)}
function cyclotomic(n){
 const polys=new Map();
 for(let d=1;d<=n;d++)if(n%d===0){
  let p=Array.from({length:d+1},zero);p[0]=rat(-1n);p[d]=rat(1n);
  for(const [k,q] of polys)if(d%k===0)p=exactQuotient(p,q);
  polys.set(d,p);
 }
 return polys.get(n);
}
function cyclotomicContext(n){
 if(!Number.isSafeInteger(n)||n<1||n>16)throw Error('DFT 长度须为1至16。');
 const phi=cyclotomic(n),degree=phi.length-1;
 const powers=Array.from({length:n},(_,k)=>pDivmod([...Array.from({length:k},zero),rat(1n)],phi)[1]);
 const normalize=k=>(k%n+n)%n;
 const shift=(p,k)=>p.reduce((s,c,j)=>c[0]?pAdd(s,powers[normalize(j+k)].map(v=>mul(v,c))):s,[zero()]);
 const transform=(bins,sign)=>Array.from({length:n},(_,k)=>bins.reduce((s,p,j)=>pAdd(s,shift(p,sign*k*j)),[zero()]));
 const powerSquared=p=>{
  let r=[zero()];
  for(let i=0;i<p.length;i++)for(let j=0;j<p.length;j++)if(p[i][0]&&p[j][0]){
   const c=mul(p[i],p[j]);r=pAdd(r,powers[normalize(i-j)].map(v=>mul(c,v)));
  }
  return r;
 };
 return {phi,degree,transform,powerSquared,description:{length:n,root:'z = exp(2*pi*i/N)',minimalPolynomial:phi.map(fmt),coefficientOrder:'常数项到最高次；每个频点为 z 的多项式，不是实部/虚部数组',forwardConvention:'X[k] = sum x[j] z^(-jk)',inverseConvention:'x[j] = sum X[k] z^(jk) / N'}};
}
function exactDft(task,inverse=false){
 const data=inverse?task.bins:task.samples;
 if(!Array.isArray(data)||data.length<1||data.length>16)throw Error('DFT 长度须为1至16。');
 const n=data.length,ctx=cyclotomicContext(n),factor=rat(1n,BigInt(n));
 const input=inverse?Array.from(data,row=>{
  if(!Array.isArray(row)||row.length<1||row.length>ctx.degree)throw Error('逆 DFT 频点须为分圆基底中的有理系数数组。');
  return readPoly(row);
 }):signalVector(data).map(v=>[v]);
 const output=ctx.transform(input,inverse?1:-1).map(p=>inverse?p.map(v=>mul(v,factor)):p);
 const back=ctx.transform(output,inverse?-1:1).map(p=>inverse?p:p.map(v=>mul(v,factor)));
 if(back.some((p,i)=>!polyEqual(p,input[i])))throw Error('DFT 正逆恒等式复核失败。');
 const common={...ctx.description,certificate:{roundTripVerified:true}};
 if(inverse){
  const rational=output.every(p=>p.length===1);
  return {kind:'exact-inverse-dft',...common,values:output.map(p=>p.map(fmt)),rationalSamples:rational?output.map(p=>fmt(p[0])):null,scope:'逆变换在精确分圆数域中执行；非有理样本仍用 z 的多项式表示。'};
 }
 const powers=output.map(ctx.powerSquared),energy=input.reduce((s,p)=>add(s,mul(p[0],p[0])),zero()),total=powers.reduce(pAdd,[zero()]);
 if(!polyEqual(total,[mul(energy,rat(BigInt(n)))]))throw Error('DFT Parseval 能量恒等式复核失败。');
 return {kind:'exact-dft',...common,bins:output.map(p=>p.map(fmt)),powerSpectrum:powers.map(p=>p.map(fmt)),timeEnergy:fmt(energy),frequencyEnergy:fmt(total[0]),certificate:{roundTripVerified:true,parsevalVerified:true},scope:'仅有理实值时域样本，频点和模平方均用精确分圆基底表示，不输出未经验证的浮点值。'};
}
function discreteConvolution(task){
 const a=signalVector(task.a),b=signalVector(task.b),cyclic=task.mode==='cyclic';
 if(!cyclic&&task.mode!=='linear')throw Error('卷积模式须为 linear 或 cyclic。');
 if(cyclic&&a.length!==b.length)throw Error('循环卷积要求两个序列等长。');
 const n=cyclic?a.length:a.length+b.length-1,out=Array.from({length:n},zero);
 for(let i=0;i<a.length;i++)for(let j=0;j<b.length;j++)out[(i+j)%n]=add(out[(i+j)%n],mul(a[i],b[j]));
 return {kind:'exact-discrete-convolution',mode:task.mode,samples:out.map(fmt)};
}
function frequencyResponse(task){
 const [num,den]=laplaceNormalize(laplaceReadPoly(task.numerator),laplaceReadPoly(task.denominator)),omega=read(task.omega),s=[zero(),omega];
 const evaluate=p=>p.reduceRight((v,c)=>cAdd(cMul(v,s),[c,zero()]),[zero(),zero()]);
 const a=evaluate(num),b=evaluate(den),base={omega:fmt(omega),numerator:num.map(fmt),denominator:den.map(fmt),scope:'精确计算约分后的 H(i*omega)，omega 为弧度频率；不据此宣称系统稳定。'};
 if(!cNorm(b)[0])return {kind:'pole',...base};
 return {kind:'exact-frequency-response',...base,...cReport(cDiv(a,b))};
}
function signalExact(task){
 const fields=SIGNAL_FIELDS[task.op];
 if(Object.keys(task).some(k=>k!=='op'&&!fields.includes(k))||fields.some(k=>!Object.hasOwn(task,k)))throw Error('信号运算参数无效。');
 switch(task.op){
  case 'complex_rational':return complexExact(task);
  case 'dft_exact':return exactDft(task);
  case 'inverse_dft_exact':return exactDft(task,true);
  case 'discrete_convolution':return discreteConvolution(task);
  case 'rational_frequency_response':return frequencyResponse(task);
 }
}


// Bounded finite probability spaces over Q. No silently normalized weights.
export const PROBABILITY_FIELDS=Object.freeze({
 discrete_distribution:Object.freeze(['values','probabilities']),
 binomial_distribution:Object.freeze(['n','p']),
 hypergeometric_distribution:Object.freeze(['population','successes','draws']),
 independent_sum_distribution:Object.freeze(['left','right']),
 joint_distribution:Object.freeze(['x','y','probabilities']),
 markov_transition:Object.freeze(['matrix','initial','steps']),
 markov_stationary:Object.freeze(['matrix']),
 markov_absorption:Object.freeze(['matrix']),
 markov_hitting:Object.freeze(['matrix','targets']),
 ctmc_stationary:Object.freeze(['matrix']),
 ctmc_hitting:Object.freeze(['matrix','targets']),
 ctmc_transition:Object.freeze(['matrix','initial','time','order']),
 piecewise_density:Object.freeze(['pieces','lower','upper','quantile','steps']),
 beta_integer_distribution:Object.freeze(['alpha','beta','lower','upper','quantile','steps']),
 exact_binomial_test:Object.freeze(['n','successes','p','alternative','alpha']),
 fisher_exact_test:Object.freeze(['table','alternative','alpha']),
 binomial_confidence_interval:Object.freeze(['n','successes','alpha','steps'])
});
const probOne=()=>rat(1n);
const probSum=values=>values.reduce(add,zero());
const probCompare=(a,b)=>{const d=a[0]*b[1]-b[0]*a[1];return d<0n?-1:d>0n?1:0};
const probEqual=(a,b)=>probCompare(a,b)===0;
function probRead(v){const p=read(v);if(p[0]<0n||p[0]>p[1])throw Error('概率须在0与1之间。');return p}
function probInt(v,min,max){if(!Number.isSafeInteger(v)||v<min||v>max)throw Error('整数参数超出概率模型范围。');return v}
function probReadValues(v,max){if(!Array.isArray(v)||!v.length||v.length>max)throw Error('离散支持集长度超限。');return Array.from(v,read)}
function probReadMass(v,n){if(!Array.isArray(v)||v.length!==n)throw Error('概率数量须与支持集一致。');return Array.from(v,probRead)}
function probUnit(ps){if(!probEqual(probSum(ps),probOne()))throw Error('概率总和必须精确等于1，不自动归一化。')}
function probAggregate(rows,max=256){
 const map=new Map();
 for(const [x,p] of rows){
  if(!p[0])continue;
  const key=fmt(x);map.set(key,[x,add(map.get(key)?.[1]??zero(),p)]);
  if(map.size>max)throw Error('合并后的支持集超过资源上限。');
 }
 return [...map.values()].sort((a,b)=>probCompare(a[0],b[0]));
}
function probReadDistribution(obj,max=64){
 if(!obj||typeof obj!=='object'||Array.isArray(obj)||Object.keys(obj).length!==2||!Object.hasOwn(obj,'values')||!Object.hasOwn(obj,'probabilities'))throw Error('分布须提供 values、probabilities。');
 const x=probReadValues(obj.values,max),p=probReadMass(obj.probabilities,x.length);
 probUnit(p);return probAggregate(x.map((v,i)=>[v,p[i]]));
}
function probReport(rows){
 probUnit(rows.map(r=>r[1]));
 const mean=probSum(rows.map(([x,p])=>mul(x,p))),secondMoment=probSum(rows.map(([x,p])=>mul(mul(x,x),p)));
 const variance=probSum(rows.map(([x,p])=>{const d=add(x,neg(mean));return mul(mul(d,d),p)}));
 if(!probEqual(variance,add(secondMoment,neg(mul(mean,mean))))||variance[0]<0n)throw Error('方差恒等式复核失败。');
 let cdf=zero();
 const support=rows.map(([x,p])=>{cdf=add(cdf,p);return {value:fmt(x),probability:fmt(p),cdf:fmt(cdf)}});
 return {kind:'exact-finite-distribution',support,mean:fmt(mean),variance:fmt(variance),secondMoment:fmt(secondMoment),certificate:{unitMassVerified:true,varianceIdentityVerified:true},scope:'有限离散概率分布；CDF 为 P(X<=x)，相同取值合并，零质量项省略。'};
}
function probChoose(n,k){
 if(k<0||k>n)return 0n;
 k=Math.min(k,n-k);let r=1n;
 for(let j=1;j<=k;j++)r=r*BigInt(n-j+1)/BigInt(j);
 return r;
}
function probPow(p,k){return rat(p[0]**BigInt(k),p[1]**BigInt(k))}
function binomialExact(task){
 const n=probInt(task.n,0,64),p=probRead(task.p),q=add(probOne(),neg(p)),rows=[];
 for(let k=0;k<=n;k++)rows.push([rat(BigInt(k)),mul(rat(probChoose(n,k)),mul(probPow(p,k),probPow(q,n-k)))]);
 const result=probReport(probAggregate(rows));
 if(result.mean!==fmt(mul(rat(BigInt(n)),p))||result.variance!==fmt(mul(rat(BigInt(n)),mul(p,q))))throw Error('二项分布矩公式复核失败。');
 return {...result,model:{type:'binomial',n,p:fmt(p)},certificate:{...result.certificate,modelMomentsVerified:true}};
}
function hypergeometricExact(task){
 const N=probInt(task.population,1,256),K=probInt(task.successes,0,N),n=probInt(task.draws,0,Math.min(N,64)),den=probChoose(N,n),rows=[];
 for(let k=Math.max(0,n-(N-K));k<=Math.min(n,K);k++)rows.push([rat(BigInt(k)),rat(probChoose(K,k)*probChoose(N-K,n-k),den)]);
 const result=probReport(rows),p=rat(BigInt(K),BigInt(N)),mean=mul(rat(BigInt(n)),p),variance=N===1?zero():mul(mul(mean,add(probOne(),neg(p))),rat(BigInt(N-n),BigInt(N-1)));
 if(result.mean!==fmt(mean)||result.variance!==fmt(variance))throw Error('超几何分布矩公式复核失败。');
 return {...result,model:{type:'hypergeometric',population:N,successes:K,draws:n},certificate:{...result.certificate,modelMomentsVerified:true}};
}
function independentSum(task){
 const a=probReadDistribution(task.left),b=probReadDistribution(task.right),rows=[];
 for(const [x,p] of a)for(const [y,q] of b)rows.push([add(x,y),mul(p,q)]);
 const result=probReport(probAggregate(rows)),m1=probReport(a),m2=probReport(b);
 // Reuse internal rationals rather than applying input digit limits to derived values.
 const internal=s=>{const [n,d='1']=s.split('/');return rat(BigInt(n),BigInt(d))};
 for(const k of ['mean','variance'])if(result[k]!==fmt(add(internal(m1[k]),internal(m2[k]))))throw Error('独立和的矩公式复核失败。');
 return {...result,model:{type:'independent-sum'},certificate:{...result.certificate,independentMomentsVerified:true},scope:'假设两个输入随机变量独立；未从样本推断独立性。'};
}
function jointExact(task){
 const x=probReadValues(task.x,16),y=probReadValues(task.y,16);
 if(new Set(x.map(fmt)).size!==x.length||new Set(y.map(fmt)).size!==y.length)throw Error('联合分布的行列取值不得重复。');
 if(!Array.isArray(task.probabilities)||task.probabilities.length!==x.length)throw Error('联合概率矩阵行数错误。');
 const p=Array.from(task.probabilities,r=>probReadMass(r,y.length));probUnit(p.flat());
 const px=p.map(probSum),py=y.map((_,j)=>probSum(p.map(r=>r[j])));
 const X=probReport(probAggregate(x.map((v,i)=>[v,px[i]]))),Y=probReport(probAggregate(y.map((v,i)=>[v,py[i]])));
 const mx=probSum(x.map((v,i)=>mul(v,px[i]))),my=probSum(y.map((v,i)=>mul(v,py[i])));
 let exy=zero(),cov=zero(),independent=true;
 for(let i=0;i<x.length;i++)for(let j=0;j<y.length;j++){
  exy=add(exy,mul(mul(x[i],y[j]),p[i][j]));
  cov=add(cov,mul(mul(add(x[i],neg(mx)),add(y[j],neg(my))),p[i][j]));
  independent&&=probEqual(p[i][j],mul(px[i],py[j]));
 }
 if(!probEqual(cov,add(exy,neg(mul(mx,my))))||independent&&cov[0])throw Error('协方差恒等式复核失败。');
 const yGivenX=p.map((r,i)=>px[i][0]?r.map(v=>div(v,px[i])):null);
 const xGivenY=y.map((_,j)=>py[j][0]?p.map(r=>div(r[j],py[j])):null);
 for(const row of [...yGivenX,...xGivenY])if(row)probUnit(row);
 const wire=rows=>rows.map(r=>r?r.map(fmt):null);
 return {kind:'exact-joint-distribution',x:x.map(fmt),y:y.map(fmt),probabilities:wire(p),xMarginal:X,yMarginal:Y,expectedProduct:fmt(exy),covariance:fmt(cov),independent,yGivenX:wire(yGivenX),xGivenY:wire(xGivenY),certificate:{unitMassVerified:true,covarianceIdentityVerified:true,conditionalMassVerified:true},scope:'联合概率行对应 x、列对应 y；条件概率数组顺序同输入轴，零概率条件事件返回 null，不定义条件分布。'};
}

// Finite homogeneous Markov chains with exact row-stochastic rational matrices.
function markovRead(matrix){
 if(!Array.isArray(matrix)||matrix.length<1||matrix.length>8)throw Error('Markov 链须有1至8个状态。');
 const p=Array.from(matrix,r=>probReadMass(r,matrix.length));
 p.forEach(probUnit);return p;
}
const markovIds=n=>Array.from({length:n},(_,i)=>i);
const markovWire=m=>m.map(r=>r.map(fmt));
const markovRow=(v,p)=>matrixVector(transpose(p),v);
function markovTransition(p,task){
 const n=p.length,k=probInt(task.steps,0,32),initial=probReadMass(task.initial,n);probUnit(initial);
 let power=matrixIdentity(n),base=p;
 for(let i=k;i;i=Math.floor(i/2)){
  if(i%2)power=matrixMultiply(power,base);
  if(i>1)base=matrixMultiply(base,base);
 }
 const distribution=markovRow(initial,power);
 power.forEach(probUnit);probUnit(distribution);
 if(power.flat().some(v=>v[0]<0n)||distribution.some(v=>v[0]<0n))throw Error('转移概率非负性复核失败。');
 return {kind:'exact-markov-transition',steps:k,transitionPower:markovWire(power),distribution:distribution.map(fmt),certificate:{unitMassVerified:true},scope:'行随机矩阵；初始分布为行向量，返回有限步精确结果，不代表极限分布。'};
}
function markovStructure(p){
 const n=p.length,ids=markovIds(n),edges=p.map(r=>ids.filter(j=>r[j][0]>0n));
 const reach=ids.map(i=>{const seen=new Set([i]),queue=[i];for(let k=0;k<queue.length;k++)for(const j of edges[queue[k]])if(!seen.has(j)){seen.add(j);queue.push(j)}return seen});
 const classes=[],assigned=new Set();
 for(const i of ids)if(!assigned.has(i)){
  const members=ids.filter(j=>reach[i].has(j)&&reach[j].has(i));
  members.forEach(j=>assigned.add(j));
  const set=new Set(members),closed=members.every(j=>edges[j].every(k=>set.has(k)));
  // On a strongly connected class, gcd of distance[u]+1-distance[v]
  // over its internal directed edges is its cycle-length gcd.
  const dist=new Map([[i,0]]),queue=[i];
  for(let k=0;k<queue.length;k++)for(const j of edges[queue[k]])if(set.has(j)&&!dist.has(j)){dist.set(j,dist.get(queue[k])+1);queue.push(j)}
  let period=0;for(const u of members)for(const v of edges[u])if(set.has(v)){
   let a=period,b=Math.abs(dist.get(u)+1-dist.get(v));while(b)[a,b]=[b,a%b];period=a;
  }
  if(closed&&!period)throw Error('闭类周期复核失败。');
  classes.push({members,closed,period:period||null});
 }
 return {classes,closed:classes.filter(c=>c.closed),transient:classes.filter(c=>!c.closed).flatMap(c=>c.members).sort((a,b)=>a-b)};
}
const markovClassWire=c=>({states:c.members.map(i=>i+1),closed:c.closed,period:c.period});
function markovStationary(p){
 const n=p.length,s=markovStructure(p);
 const distributions=s.closed.map(c=>{
  const ids=c.members,m=ids.length,A=ids.map((i,k)=>ids.map((j,l)=>add(p[j][i],rat(k===l?-1n:0n))));
  A.push(Array.from({length:m},probOne));
  const sol=mvAffine(A,[...Array.from({length:m},zero),probOne()],m);
  if(!sol||sol.rank!==m||sol.particular.some(v=>v[0]<=0n))throw Error('闭类平稳分布复核失败。');
  const v=Array.from({length:n},zero);ids.forEach((j,k)=>{v[j]=sol.particular[k]});
  probUnit(v);if(!vectorEqual(markovRow(v,p),v))throw Error('平稳方程复核失败。');
  return {states:ids.map(i=>i+1),distribution:v.map(fmt)};
 });
 return {kind:'exact-markov-stationary',classes:s.classes.map(markovClassWire),transientStates:s.transient.map(i=>i+1),stationaryExtremes:distributions,unique:distributions.length===1,irreducible:s.classes.length===1,convergesForEveryInitial:s.closed.every(c=>c.period===1),certificate:{stationaryEquationsVerified:true},scope:'所有平稳分布为给出的闭类平稳分布的凸组合；每个初值均收敛不等于所有初值收敛到同一分布。状态从1编号。'};
}
function markovAbsorption(p){
 const n=p.length,s=markovStructure(p),t=s.transient,m=t.length,c=s.closed.length;
 // Entry into ANY closed communicating class, not necessarily a singleton.
 const h=Array.from({length:n},()=>Array.from({length:c},zero)),time=Array.from({length:n},zero);
 s.closed.forEach((cl,k)=>cl.members.forEach(i=>{h[i][k]=probOne()}));
 if(m){
  const A=t.map((i,k)=>t.map((j,l)=>add(rat(k===l?1n:0n),neg(p[i][j]))));
  const rows=A.map((r,k)=>[...r,...s.closed.map(cl=>probSum(cl.members.map(j=>p[t[k]][j]))),probOne()]);
  if(reduceRows(rows,m).length!==m)throw Error('暂态基本方程不可逆。');
  t.forEach((i,k)=>{h[i]=rows[k].slice(m,m+c);time[i]=rows[k][m+c]});
 }
 for(let i=0;i<n;i++){
  probUnit(h[i]);if(h[i].some(v=>v[0]<0n)||time[i][0]<0n)throw Error('吸收概率或期望时间非负性复核失败。');
  if(!vectorEqual(h[i],Array.from({length:c},(_,k)=>probSum(p[i].map((v,j)=>mul(v,h[j][k]))))))throw Error('闭类到达概率方程复核失败。');
  if(t.includes(i)&&!probEqual(time[i],add(probOne(),probSum(p[i].map((v,j)=>mul(v,time[j]))))))throw Error('首次到达时间方程复核失败。');
 }
 return {kind:'exact-markov-closed-class-entry',closedClasses:s.closed.map(markovClassWire),transientStates:t.map(i=>i+1),entryProbabilities:markovWire(h),expectedEntrySteps:time.map(fmt),certificate:{entryEquationsVerified:true,meanEntryTimeVerified:true},scope:'首次进入任意闭沟通类的概率及期望步数；已在闭类时为0步。多状态闭类不等于单个吸收状态。状态从1编号。'};
}


// First hitting of arbitrary targets, including events of probability below one.
// g_i = E_i[T * 1_{T<infinity}] with the integrand zero on failure.
function markovTargets(targets,n){
 if(!Array.isArray(targets)||!targets.length||targets.length>n)throw Error('目标集合须包含1至n个不同状态。');
 const ids=Array.from(targets,v=>probInt(v,1,n)-1);
 if(new Set(ids).size!==ids.length)throw Error('目标状态不得重复。');
 return new Set(ids.sort((a,b)=>a-b));
}
function markovHit(p,targets,rate=null){
 const n=p.length,ids=markovIds(n),target=markovTargets(targets,n),reachable=new Set(target),queue=[...target];
 for(let k=0;k<queue.length;k++)for(const i of ids)if(!reachable.has(i)&&p[i][queue[k]][0]>0n){reachable.add(i);queue.push(i)}
 const unknown=ids.filter(i=>reachable.has(i)&&!target.has(i)),m=unknown.length;
 const h=ids.map(i=>target.has(i)?probOne():zero()),g=ids.map(zero);
 const A=unknown.map((i,k)=>unknown.map((j,l)=>add(rat(k===l?1n:0n),neg(p[i][j]))));
 const solve=b=>{
  const rows=A.map((r,i)=>[...r,b[i]]);
  if(reduceRows(rows,m).length!==m)throw Error('命中方程不可逆。');
  return rows.map(r=>r[m]);
 };
 if(m){
  const values=solve(unknown.map(i=>probSum([...target].map(j=>p[i][j]))));
  unknown.forEach((i,k)=>{h[i]=values[k]});
  const weighted=solve(unknown.map(i=>h[i]));
  unknown.forEach((i,k)=>{g[i]=weighted[k]});
 }
 for(const i of ids){
  if(h[i][0]<0n||h[i][0]>h[i][1]||g[i][0]<0n||(!h[i][0]&&g[i][0]))throw Error('命中概率与时间范围复核失败。');
  if(target.has(i)){if(!probEqual(h[i],probOne())||g[i][0])throw Error('目标边界复核失败。');continue}
  if(!probEqual(h[i],probSum(p[i].map((v,j)=>mul(v,h[j]))))||!probEqual(g[i],add(h[i],probSum(p[i].map((v,j)=>mul(v,g[j]))))))throw Error('命中概率与加权时间方程复核失败。');
 }
 const scale=rate&&rate[0]?div(probOne(),rate):probOne(),times=g.map(v=>mul(v,scale));
 return {kind:rate?'exact-ctmc-hitting':'exact-markov-hitting',targets:[...target].map(i=>i+1),hittingProbabilities:h.map(fmt),expectedTime:ids.map(i=>probEqual(h[i],probOne())?fmt(times[i]):'infinity'),conditionalExpectedTime:ids.map(i=>h[i][0]?fmt(div(times[i],h[i])):null),weightedFiniteTime:times.map(fmt),timeUnit:rate?'continuous-time':'steps',certificate:{hittingEquationsVerified:true,weightedTimeEquationsVerified:true},scope:'首次命中含时刻0；未必命中时无条件期望为无穷，条件期望只在命中概率非零时定义。状态从1编号。'};
}
function ctmcRead(matrix){
 if(!Array.isArray(matrix)||matrix.length<1||matrix.length>8)throw Error('连续时间链须有1至8个状态。');
 const n=matrix.length,Q=Array.from(matrix,r=>mvVector(r,n));
 let rate=zero();
 Q.forEach((r,i)=>{
  if(r.some((v,j)=>j===i?v[0]>0n:v[0]<0n)||probSum(r)[0])throw Error('生成矩阵要求非对角元非负、对角元非正且行和为0。');
  if(probCompare(neg(r[i]),rate)>0)rate=neg(r[i]);
 });
 const P=rate[0]?matrixAdd(matrixIdentity(n),matrixScale(Q,div(probOne(),rate))):matrixIdentity(n);
 P.forEach(r=>{probUnit(r);if(r.some(v=>v[0]<0n))throw Error('均匀化概率复核失败。')});
 return {Q,P,rate};
}
function ctmcStationary({Q,P,rate}){
 const r=markovStationary(P),internal=s=>{const [n,d='1']=s.split('/');return rat(BigInt(n),BigInt(d))};
 if(r.stationaryExtremes.some(v=>!vectorZero(markovRow(v.distribution.map(internal),Q))))throw Error('连续时间平稳方程复核失败。');
 return {...r,kind:'exact-ctmc-stationary',classes:r.classes.map(({period,...c})=>c),uniformizationRate:fmt(rate),convergesForEveryInitial:true,scope:'有限状态齐次连续时间链；所有平稳分布为闭类平稳分布的凸组合。各初值分布均有极限，但不同初值的极限可能不同。均匀化离散周期不作为连续时间周期。'};
}
function ctmcTransition({P,rate},task){
 const n=P.length,t=read(task.time),order=probInt(task.order,0,32),initial=probReadMass(task.initial,n);
 probUnit(initial);if(t[0]<0n)throw Error('连续时间转移时刻必须非负。');
 const r=mul(rate,t);
 let power=matrixIdentity(n),sum=power,term=probOne(),mass=term;
 for(let k=1;k<=order;k++){
  power=matrixMultiply(power,P);term=div(mul(term,r),rat(BigInt(k)));
  sum=matrixAdd(sum,matrixScale(power,term));mass=add(mass,term);
 }
 const distribution=markovRow(initial,sum);
 if(sum.some(row=>row.some(v=>v[0]<0n)||!probEqual(probSum(row),mass))||!probEqual(probSum(distribution),mass))throw Error('均匀化截断质量复核失败。');
 // Actual omitted mass = exp(-r) sum_{k>m} r^k/k!.
 // Dropping exp(-r)<=1 yields a conservative rational geometric-tail bound.
 const ratio=div(r,rat(BigInt(order+2))),first=div(mul(term,r),rat(BigInt(order+1)));
 let bound=probOne(),method='trivial-unit-mass';
 if(!r[0]){bound=zero();method='exact-zero-time-or-rate'}
 else if(probCompare(ratio,probOne())<0){
  const candidate=div(first,add(probOne(),neg(ratio)));
  if(probCompare(candidate,bound)<0){bound=candidate;method='geometric-poisson-tail'}
 }
 return {kind:'ctmc-uniformization-truncation',time:fmt(t),order,uniformizationRate:fmt(rate),exponentialFactorExponent:fmt(neg(r)),scaledTransitionMatrix:markovWire(sum),scaledDistribution:distribution.map(fmt),scaledMass:fmt(mass),errorBound:fmt(bound),boundMethod:method,certificate:{scaledMassVerified:true,tailBoundCertified:true},scope:'实际近似值为 exp(exponentialFactorExponent) 乘 scaled 矩阵或向量；误差界适用于每行及分布的 L1 绝对误差，不把未乘指数因子的系数当作概率。'};
}


// Compactly supported continuous densities in the nonnegative Bernstein basis.
// f(x)=sum b_j B_{j,d}(u), u=(x-lower)/(upper-lower).
function densityPiece(lo,hi,b){
 if(probCompare(lo,hi)>=0)throw Error('密度区间长度必须严格为正。');
 if(b.some(v=>v[0]<0n))throw Error('Bernstein 系数必须非负，以保证全区间密度非负。');
 const d=b.length-1,width=add(hi,neg(lo)),p=Array.from({length:d+1},zero);
 for(let j=0;j<=d;j++)for(let k=j;k<=d;k++){
  const factor=probChoose(d,j)*probChoose(d-j,k-j)*((k-j)%2?-1n:1n);
  p[k]=add(p[k],mul(b[j],rat(factor)));
 }
 const integral=(q,u)=>mul(width,evaluatePoly([zero(),...q.map((v,k)=>div(v,rat(BigInt(k+1))))],u));
 const mass=mul(width,div(probSum(b),rat(BigInt(d+1))));
 if(!probEqual(mass,integral(p,probOne())))throw Error('Bernstein 积分恒等式复核失败。');
 return {lo,hi,b,p,width,mass,integral};
}
function densityRead(pieces){
 if(!Array.isArray(pieces)||pieces.length<1||pieces.length>8)throw Error('密度须有1至8个区间。');
 const result=Array.from(pieces,p=>{
  if(!p||typeof p!=='object'||Array.isArray(p)||Object.keys(p).length!==3||!['lower','upper','bernstein'].every(k=>Object.hasOwn(p,k)))throw Error('密度区间参数无效。');
  if(!Array.isArray(p.bernstein)||p.bernstein.length<1||p.bernstein.length>13)throw Error('Bernstein 密度最高12次。');
  return densityPiece(read(p.lower),read(p.upper),Array.from(p.bernstein,read));
 }).sort((a,b)=>probCompare(a.lo,b.lo));
 for(let i=1;i<result.length;i++)if(probCompare(result[i-1].hi,result[i].lo)>0)throw Error('密度区间内部不能重叠。');
 probUnit(result.map(p=>p.mass));
 return result.filter(p=>p.mass[0]);
}
function densityReport(pieces,task){
 const lo=pieces[0].lo,hi=pieces.at(-1).hi;
 const cdf=x=>probSum(pieces.map(p=>probCompare(x,p.lo)<=0?zero():probCompare(x,p.hi)>=0?p.mass:p.integral(p.p,div(add(x,neg(p.lo)),p.width))));
 const lower=read(task.lower),upper=read(task.upper);
 if(probCompare(lower,upper)>0)throw Error('查询下限不得高于上限。');
 const probability=add(cdf(upper),neg(cdf(lower))),target=probRead(task.quantile),steps=probInt(task.steps,1,32);
 const moment=k=>probSum(pieces.map(p=>p.integral(pMul(p.p,pPower([p.lo,p.width],k)),probOne())));
 const mean=moment(1),second=moment(2),variance=add(second,neg(mul(mean,mean)));
 const centered=probSum(pieces.map(p=>p.integral(pMul(p.p,pPower([add(p.lo,neg(mean)),p.width],2)),probOne())));
 if(!probEqual(variance,centered)||variance[0]<0n||probability[0]<0n||probability[0]>probability[1])throw Error('密度概率与方差复核失败。');
 // Generalized inverse inf{x in support hull:F(x)>=p}; p=0 is the support lower endpoint.
 // For p=1 and gaps, bisection still finds the leftmost point attaining 1.
 let left=lo,right=hi;
 if(!target[0])right=lo;
 else if(probEqual(target,probOne()))left=hi;
 else for(let k=0;k<steps;k++){
  const mid=div(add(left,right),rat(2n));
  if(probCompare(cdf(mid),target)>=0)right=mid;else left=mid;
 }
 const fl=cdf(left),fr=cdf(right);
 if(probCompare(fl,target)>0||probCompare(fr,target)<0)throw Error('分位数包围证书复核失败。');
 return {kind:'exact-piecewise-density',pieces:pieces.map(p=>({lower:fmt(p.lo),upper:fmt(p.hi),bernstein:p.b.map(fmt),localPowerCoefficients:p.p.map(fmt),mass:fmt(p.mass)})),mean:fmt(mean),variance:fmt(variance),secondMoment:fmt(second),interval:{lower:fmt(lower),upper:fmt(upper),cdfLower:fmt(cdf(lower)),cdfUpper:fmt(cdf(upper)),probability:fmt(probability)},quantile:{probability:fmt(target),lower:fmt(left),upper:fmt(right),cdfLower:fmt(fl),cdfUpper:fmt(fr),width:fmt(add(right,neg(left))),exact:probEqual(left,right)},certificate:{nonnegativeBernsteinVerified:true,unitMassVerified:true,varianceIdentityVerified:true,quantileBracketVerified:true},scope:'有界连续分布，区间外密度为0；局部坐标 u=(x-lower)/(upper-lower)。非负 Bernstein 系数是充分条件，不是一般多项式非负性的必要条件。分位数为严格有理包围，0和1采用支持集端点。'};
}
function betaInteger(task){
 const alpha=probInt(task.alpha,1,13),beta=probInt(task.beta,1,13),d=alpha+beta-2;
 if(d>12)throw Error('整数 Beta 参数之和最多14。');
 const b=Array.from({length:d+1},zero);b[alpha-1]=rat(BigInt(d+1));
 const result=densityReport([densityPiece(zero(),probOne(),b)],task),s=BigInt(alpha+beta),a=BigInt(alpha),v=BigInt(beta);
 if(result.mean!==fmt(rat(a,s))||result.variance!==fmt(rat(a*v,s*s*(s+1n))))throw Error('Beta 矩公式复核失败。');
 return {...result,model:{type:'beta-integer',alpha,beta},certificate:{...result.certificate,modelMomentsVerified:true}};
}
function binomialTestExact(task){
 const n=probInt(task.n,1,64),k=probInt(task.successes,0,n),p=probRead(task.p),q=add(probOne(),neg(p));
 if(!['less','greater','two-sided'].includes(task.alternative))throw Error('备择假设须为 less、greater 或 two-sided。');
 const alpha=probRead(task.alpha);
 if(!alpha[0]||probEqual(alpha,probOne()))throw Error('显著性水平须严格介于0和1。');
 const masses=Array.from({length:n+1},(_,j)=>mul(rat(probChoose(n,j)),mul(probPow(p,j),probPow(q,n-j))));
 probUnit(masses);
 const observed=masses[k],selected=masses.map((v,j)=>({v,j})).filter(({v,j})=>task.alternative==='less'?j<=k:task.alternative==='greater'?j>=k:probCompare(v,observed)<=0);
 const pValue=probSum(selected.map(t=>t.v));
 return {kind:'exact-binomial-test',n,successes:k,nullProbability:fmt(p),alternative:task.alternative,alpha:fmt(alpha),observedMass:fmt(observed),pValue:fmt(pValue),includedOutcomes:selected.map(t=>t.j),rejectNull:probCompare(pValue,alpha)<=0,certificate:{unitMassVerified:true},scope:'独立同分布 Bernoulli 试验的精确二项检验；双侧按零假设下概率质量不大于观测质量的全部结果求和（含相等项），不是简单两倍单尾。拒绝阈值 p<=alpha。'};
}

function probabilityExact(task){
 const fields=PROBABILITY_FIELDS[task.op];
 if(Object.keys(task).some(k=>k!=='op'&&!fields.includes(k))||fields.some(k=>!Object.hasOwn(task,k)))throw Error('概率运算参数无效。');
 switch(task.op){
  case 'discrete_distribution':return probReport(probReadDistribution({values:task.values,probabilities:task.probabilities}));
  case 'binomial_distribution':return binomialExact(task);
  case 'hypergeometric_distribution':return hypergeometricExact(task);
  case 'independent_sum_distribution':return independentSum(task);
  case 'joint_distribution':return jointExact(task);
  case 'markov_transition':return markovTransition(markovRead(task.matrix),task);
  case 'markov_stationary':return markovStationary(markovRead(task.matrix));
  case 'markov_absorption':return markovAbsorption(markovRead(task.matrix));
  case 'markov_hitting':return markovHit(markovRead(task.matrix),task.targets);
  case 'ctmc_stationary':return ctmcStationary(ctmcRead(task.matrix));
  case 'ctmc_hitting':{const {P,rate}=ctmcRead(task.matrix);return markovHit(P,task.targets,rate)}
  case 'ctmc_transition':return ctmcTransition(ctmcRead(task.matrix),task);
  case 'piecewise_density':return densityReport(densityRead(task.pieces),task);
  case 'beta_integer_distribution':return betaInteger(task);
  case 'exact_binomial_test':return binomialTestExact(task);
  case 'fisher_exact_test':case 'binomial_confidence_interval':return exactInference(task);
 }
}

export function calculateExact(task){return calculateExactInternal(task,false)}
function calculateExactInternal(task,normalized){
 const readCoefficients=values=>{if(!normalized)return readPoly(values);return trimPoly(values.map(v=>{const [n,d='1']=v.split('/');return rat(BigInt(n),BigInt(d))}))};
 if(!task||typeof task!=='object'||Array.isArray(task))throw Error('计算任务须为JSON对象。');const {op}=task;let result;
 if(Object.hasOwn(NUMBER_THEORY_FIELDS,op))return {engine:'RHMath 本机精确数论 v1',input:task,result:calculateNumberTheory(task),scope:'在声明的整数、模数及试除上限内执行精确计算；不证明原题的建模条件或一般性定理。'};
 if(Object.hasOwn(task,'expression')){
  if(!['expand','differentiate','integrate','evaluate','definite_integral','sample'].includes(op))throw Error('该运算不支持表达式输入。');
  if(Object.hasOwn(task,'coefficients'))throw Error('表达式与系数只能提供一种。');
  const coefficients=parsePolynomial(task.expression);
  if(op==='expand')return {engine:'RHMath 本机多项式符号计算 v3',input:task,result:{coefficients,latex:formatPolyRat(coefficients.map(v=>{const [n,d='1']=v.split('/');return rat(BigInt(n),BigInt(d))}))},scope:'仅核验受支持的有理系数多项式表达式。'};
  const {expression,...rest}=task;const calculated=calculateExactInternal({...rest,coefficients},true);return {...calculated,input:task,normalizedCoefficients:coefficients};
 }
 if(op==='rational'){const a=read(task.a),b=read(task.b);if(!['add','subtract','multiply','divide'].includes(task.operator))throw Error('未知有理数运算。');result=fmt(({add,subtract:(a,b)=>add(a,neg(b)),multiply:mul,divide:div})[task.operator](a,b))}
 else if(Object.hasOwn(PROBABILITY_FIELDS,op))result=probabilityExact(task);
 else if(Object.hasOwn(SIGNAL_FIELDS,op))result=signalExact(task);
 else if(Object.hasOwn({"special_gamma":["x"],"special_beta":["a","b"],"certified_zeta":["s","digits"],"finite_field_gcd":["prime","left","right"],"finite_field_inverse":["prime","polynomial","modulus"],"finite_field_power":["prime","polynomial","modulus","exponent"],"finite_field_irreducible":["prime","modulus"],"certified_monotone_root":["function","target","lower","upper","digits"],"polynomial_ode_taylor":["variables","components","initial","initialTime","order"]},op)){
  const fields=({"special_gamma":["x"],"special_beta":["a","b"],"certified_zeta":["s","digits"],"finite_field_gcd":["prime","left","right"],"finite_field_inverse":["prime","polynomial","modulus"],"finite_field_power":["prime","polynomial","modulus","exponent"],"finite_field_irreducible":["prime","modulus"],"certified_monotone_root":["function","target","lower","upper","digits"],"polynomial_ode_taylor":["variables","components","initial","initialTime","order"]})[op];
  if(Object.keys(task).some(k=>k!=='op'&&!fields.includes(k))||fields.some(k=>!Object.hasOwn(task,k)))throw Error('高级数学参数无效。');
  if(['special_gamma','special_beta','certified_zeta'].includes(op))result=specialFunctions(task,{rat,add,neg,mul,div,fmt,read});
  else if(op.startsWith('finite_field_'))result=finiteField(task);
  else if(op==='certified_monotone_root')result=certifiedRoot(task,{rat,add,neg,mul,div,fmt,read,certifiedNumerics});
  else result=polynomialODE(task,{rat,add,neg,mul,div,fmt,zero,read,mvRead});
 }
 else if(Object.hasOwn({"polynomial_heat_equation":["initial","diffusivity"],"polynomial_wave_equation":["initial","velocity","speed"],"poisson_1d_fem":["forcing","diffusion","nodes","leftValue","rightValue"]},op)){
  const fields=({"polynomial_heat_equation":["initial","diffusivity"],"polynomial_wave_equation":["initial","velocity","speed"],"poisson_1d_fem":["forcing","diffusion","nodes","leftValue","rightValue"]})[op];
  if(Object.keys(task).some(k=>k!=='op'&&!fields.includes(k))||fields.some(k=>!Object.hasOwn(task,k)))throw Error('偏微分方程参数无效。');
  result=polynomialPDE(task,{rat,add,neg,mul,div,fmt,zero,read,readPolynomialOperand,trimPoly,pAdd,pMul,polyEqual,evaluatePoly});
 }
 else if(Object.hasOwn({"complex_linear_system":["matrix","rhs"],"polynomial_interval_newton":["polynomial","lower","upper","bits"],"adaptive_polynomial_ode":["variables","components","initial","start","end","tolerance","maxSteps"],"surface_samples":["variables","terms","lower","upper","samples"],"vector_field_samples":["variables","components","lower","upper","samples"],"polynomial_identity":["variables","left","right"]},op)){
  const fields=({"complex_linear_system":["matrix","rhs"],"polynomial_interval_newton":["polynomial","lower","upper","bits"],"adaptive_polynomial_ode":["variables","components","initial","start","end","tolerance","maxSteps"],"surface_samples":["variables","terms","lower","upper","samples"],"vector_field_samples":["variables","components","lower","upper","samples"],"polynomial_identity":["variables","left","right"]})[op];
  if(Object.keys(task).some(k=>k!=='op'&&!fields.includes(k))||fields.some(k=>!Object.hasOwn(task,k)))throw Error('数值几何参数无效。');
  const h={rat,add,neg,mul,div,fmt,zero,read,readPolynomialOperand,evaluatePoly,mvRead,mvWire,mvLatex,mvEval,complexRead,cAdd,cNeg,cMul,cDiv,cNorm};
  if(op==='complex_linear_system')result=complexLinear(task,h);
  else if(op==='polynomial_interval_newton')result=intervalNewton(task,h);
  else if(op==='adaptive_polynomial_ode')result=adaptiveODE(task,h);
  else if(op==='polynomial_identity')result=exactIdentity(task,h);
  else result=visualSamples(task,h);
 }
 else if(Object.hasOwn({"polynomial_krawczyk":["variables","generators","lower","upper"],"poisson_2d_grid":["variables","terms","lower","upper","nx","ny","diffusion","boundaryValue"]},op)){
  const fields=({"polynomial_krawczyk":["variables","generators","lower","upper"],"poisson_2d_grid":["variables","terms","lower","upper","nx","ny","diffusion","boundaryValue"]})[op];
  if(Object.keys(task).some(k=>k!=='op'&&!fields.includes(k))||fields.some(k=>!Object.hasOwn(task,k)))throw Error('多元方程组参数无效。');
  result=advancedSystems(task,{rat,add,neg,mul,div,fmt,zero,read,mvRead,mvDiff,mvEval,reduceRows});
 }
 else if(Object.hasOwn({"polynomial_interpolation":["points"],"polynomial_least_squares":["points","degree"],"pade_approximant":["series","m","n"],"orthogonal_polynomial":["family","degree"],"complex_root_disk":["coefficients","center","radius","count"],"rational_simpson":["numerator","denominator","lower","upper","bits","maxPanels"]},op)){
  const fields=({"polynomial_interpolation":["points"],"polynomial_least_squares":["points","degree"],"pade_approximant":["series","m","n"],"orthogonal_polynomial":["family","degree"],"complex_root_disk":["coefficients","center","radius","count"],"rational_simpson":["numerator","denominator","lower","upper","bits","maxPanels"]})[op];
  if(Object.keys(task).some(k=>k!=='op'&&!fields.includes(k))||fields.some(k=>!Object.hasOwn(task,k)))throw Error('逼近与严格积分参数无效。');
  const h={rat,zero,read,fmt,add,neg,mul,div,trimPoly,pAdd,pMul,polyEqual,evaluatePoly,reduceRows,formatPolyRat,readPolynomialOperand,complexRead,cAdd,cMul,cNorm,pGcd,exactQuotient,realRoots};
  if(op==='complex_root_disk')result=complexRootDisk(task,h);
  else if(op==='rational_simpson')result=rationalSimpson(task,h);
  else result=approximation(task,h);
 }
 else if(['certified_constant','certified_elementary','certified_interval_arithmetic'].includes(op)){
  const fields=op==='certified_constant'?['name','digits']:op==='certified_elementary'?['function','x','digits']:['operator','left','right','digits'];
  if(Object.keys(task).some(k=>k!=='op'&&!fields.includes(k))||fields.some(k=>!Object.hasOwn(task,k)))throw Error('严格数值运算参数无效。');
  result=certifiedNumerics(task);
 }
 else if(['polynomial_resultant','polynomial_discriminant'].includes(op)){
  const fields=op==='polynomial_resultant'?['left','right']:['polynomial'];
  if(Object.keys(task).some(k=>k!=='op'&&!fields.includes(k))||fields.some(k=>!Object.hasOwn(task,k)))throw Error('结式参数无效。');
  const f=readPolynomialOperand(op==='polynomial_resultant'?task.left:task.polynomial);
  if(op==='polynomial_discriminant'&&f.length<2)throw Error('判别式要求非恒定多项式。');
  const g=op==='polynomial_resultant'?readPolynomialOperand(task.right):f.slice(1).map((v,i)=>mul(v,rat(BigInt(i+1))));
  result=algebraicResultant(task,f,g,{rat,add,neg,mul,div,fmt,zero,pDivmod,isZeroPoly,pGcd});
 }
 else if(op==='zero_dimensional_system'){
  const fields=['variables','generators','bits'];
  if(Object.keys(task).some(k=>k!=='op'&&!fields.includes(k))||fields.some(k=>!Object.hasOwn(task,k)))throw Error('零维方程组参数无效。');
  result=zeroDimensional(task,{rat,add,neg,mul,div,fmt,zero,mvRead,mvWire,mvLatex,groebner,pAdd,pMul,pDivmod,polyEqual,realRoots,trimPoly});
 }
 else if(['groebner_basis','ideal_membership','polynomial_elimination'].includes(op)){
  const fields=['variables','generators','order',...(op==='ideal_membership'?['target']:op==='polynomial_elimination'?['eliminate']:[])];
  if(Object.keys(task).some(k=>k!=='op'&&!fields.includes(k))||fields.some(k=>!Object.hasOwn(task,k)))throw Error('计算代数参数无效。');
  result=groebner(task,{rat,add,neg,mul,div,fmt,zero,mvRead,mvWire,mvLatex});
 }
 else if(Object.hasOwn(MULTIVARIATE_FIELDS,op))result=mvExact(task);
 else if(Object.hasOwn(LAPLACE_FIELDS,op))result=laplaceExact(task);
 else if(['rational_function_analysis','rational_function_definite_integral'].includes(op)){
  const fields=['numerator','denominator','bits',...(op==='rational_function_definite_integral'?['lower','upper','maxPanels']:[])];
  if(Object.keys(task).some(k=>k!=='op'&&!fields.includes(k))||fields.some(k=>!Object.hasOwn(task,k)))throw Error('函数分析与定积分参数无效。');
  result=rationalAnalysis(task,readPolynomialOperand(task.numerator),readPolynomialOperand(task.denominator),{rat,add,neg,mul,div,fmt,zero,trimPoly,pAdd,pMul,pGcd,exactQuotient,polyEqual,isZeroPoly,evaluatePoly,read,realRoots});
 }
 else if(['rational_function_partial_fractions','rational_function_integral'].includes(op)){
  if(Object.keys(task).some(k=>!['op','numerator','denominator','factors'].includes(k))||!Object.hasOwn(task,'numerator')||!Object.hasOwn(task,'denominator'))throw Error('有理函数积分参数无效。');
  result=rationalIntegral(task,readPolynomialOperand(task.numerator),readPolynomialOperand(task.denominator),{rat,add,neg,mul,div,fmt,zero,trimPoly,pAdd,pMul,pPower,pDivmod,pGcd,exactQuotient,polyEqual,isZeroPoly,reduceRows,rationalRoots,formatPolyRat,readPolynomialOperand});
 }
 else if(['rational_function_simplify','rational_function_derivative','rational_function_limit','rational_function_asymptotes'].includes(op)){
  const fields=['numerator','denominator',...(op==='rational_function_derivative'?['order']:op==='rational_function_limit'?['point']:op==='rational_function_asymptotes'?['bits']:[])];
  if(Object.keys(task).some(k=>k!=='op'&&!fields.includes(k))||fields.some(k=>!Object.hasOwn(task,k)))throw Error('有理函数微积分参数无效。');
  result=rationalCalculus(task,readPolynomialOperand(task.numerator).map(fmt),readPolynomialOperand(task.denominator).map(fmt),realRoots);
 }
 else if(['polynomial_sign_chart','polynomial_inequality','rational_inequality'].includes(op)){
  const fields=op==='polynomial_sign_chart'?['polynomial','bits']:op==='polynomial_inequality'?['polynomial','relation','bits']:['numerator','denominator','relation','bits'];
  if(Object.keys(task).some(k=>k!=='op'&&!fields.includes(k))||fields.some(k=>!Object.hasOwn(task,k)))throw Error('符号分析参数无效。');
  const n=readPolynomialOperand(op==='rational_inequality'?task.numerator:task.polynomial),d=op==='rational_inequality'?readPolynomialOperand(task.denominator):[rat(1n)];
  if(isZeroPoly(d))throw Error('分母不能为零多项式。');
  if(n.length+d.length-2>16)throw Error('分子分母总次数最多16。');
  const p=isZeroPoly(n)?d:pMul(n,d);
  result=signAnalysis(task,n.map(fmt),d.map(fmt),p.map(fmt),realRoots);
 }
 else if(['polynomial_real_root_count','polynomial_real_root_isolation'].includes(op)){
  const fields=op==='polynomial_real_root_count'?['polynomial','lower','upper']:['polynomial','bits'];
  if(Object.keys(task).some(k=>k!=='op'&&!fields.includes(k))||fields.some(k=>!Object.hasOwn(task,k)))throw Error('实根参数无效。');
  result=realRoots(task,readPolynomialOperand(task.polynomial).map(fmt));
 }
 else if(op==='polynomial_rational_roots'){
  if(Object.keys(task).some(k=>!['op','polynomial'].includes(k))||!Object.hasOwn(task,'polynomial'))throw Error('有理根运算参数无效。');
  result=rationalRootReport(readPolynomialOperand(task.polynomial));
 }
 else if(['polynomial_divmod','polynomial_gcd'].includes(op))result=polynomialEuclid(task);
 else if(Object.hasOwn(MATRIX_EXACT_FIELDS,op))result=matrixExact(task);
 else if(op==='determinant')result=fmt(determinant(task.matrix));
 else if(['solve','inverse','rref','rank'].includes(op))result=linearAlgebra(task);
 else if(['definite_integral','sample'].includes(op)){
  const p=readCoefficients(task.coefficients);
  if(op==='sample')result=samplePoly(task,p);
  else{const q=[zero(),...p.map((v,i)=>div(v,rat(BigInt(i+1))))];result=fmt(add(evaluatePoly(q,read(task.upper)),neg(evaluatePoly(q,read(task.lower)))))}
 }
 else if(op==='expand'){const coefficients=readPoly(task.coefficients).map(fmt);result={coefficients,latex:polynomialLatex(coefficients)}}
 else if(['differentiate','integrate','evaluate'].includes(op)){
  if(!Array.isArray(task.coefficients)||!task.coefficients.length||task.coefficients.length>33)throw Error('多项式须提供1–33个系数，常数项在前。');
  const p=readCoefficients(task.coefficients);
  if(op==='evaluate'){const x=read(task.x);let v=zero();for(let i=p.length-1;i>=0;i--)v=add(mul(v,x),p[i]);result=fmt(v)}
  else{const q=op==='differentiate'?(p.length===1?[zero()]:p.slice(1).map((a,i)=>mul(a,rat(BigInt(i+1))))):[zero(),...p.map((a,i)=>div(a,rat(BigInt(i+1))))];result={coefficients:q.map(fmt),latex:formatPolyRat(q)+(op==='integrate'?'+C':''),variable:'x',order:'常数项到最高次',...(op==='integrate'?{constant:'另加任意积分常数 C'}:{})}}
 }else throw Error('不支持该计算操作。');
 return {engine:op==='adaptive_polynomial_ode'?'RHMath 本机浮点自适应 RK4（近似）':'RHMath 本机精确有理数运算 v2',input:task,result,...(result?.kind==='unresolved'||result?.rationalSearchComplete===false?{status:'unresolved'}:{}),scope:'仅核验给定表达式，不验证建模、定义域或完整证明。'};
}
export function runExactPlan(raw){if(typeof raw!=='string'||raw.length>12000)throw Error('计算计划过长。');const data=JSON.parse(raw);if(!data||!Array.isArray(data.tasks)||data.tasks.length>8)throw Error('计算计划最多8项。');return data.tasks.map(task=>{try{return calculateExact(task)}catch(e){return {input:task,error:e.message}}})}
export const EXACT_PLAN_PROMPT='仅返回 JSON {"tasks":[]}，不要围栏。针对任务确有必要时提出最多8项可核验计算，不支持则空数组。op=rational, operator=add/subtract/multiply/divide, a,b 为整数或分数字符串；op=expand/differentiate/integrate/evaluate, coefficients 为常数项到最高次的有理数字符串数组，evaluate 另需 x；op=determinant/inverse, matrix 为最多8阶有理数字符串方阵；op=rank/rref/solve, matrix 为最多8×8矩阵，solve 另需 rhs 向量；op=definite_integral/sample, coefficients 同前，lower/upper 为有理数字符串，sample 可选 samples（2–65）用于绘图。上述多项式操作也可用 expression 代替 coefficients，支持 x、整数/小数、括号、四则运算、非负整数幂；仅允许常数分母，不支持三角、指数、对数等一般函数。op=polynomial_divmod/polynomial_gcd，dividend、divisor 分别为有理系数数组或上述多项式表达式；带余除法返回商与余式，最大公因式返回首一 gcd 及 Bézout 系数。op=characteristic_polynomial/minimal_polynomial/matrix_power/matrix_polynomial，matrix 为1–8阶有理数方阵；matrix_power 另需整数 exponent（-32至32，负幂要求可逆）；matrix_polynomial 另需 coefficients（常数项在前，最高32次），特征多项式定义 det(xI-A)，最小多项式首一。op=eigenspace（matrix、eigenvalue 有理数字符串，返回指定特征值的普通及广义特征空间基底、重数和 Jordan 块大小）；op=jordan_rational（matrix、eigenvalues 为不同有理特征值字符串数组，必须覆盖全部特征值，返回 P、J 并核验 AP=PJ；不自动求无理或复特征值）。op=polynomial_rational_roots（polynomial 为有理系数数组或表达式，返回根及重数和剩余因子）；op=rational_eigenvalues/jordan_auto（仅需 matrix，自动提取有理特征值；仅在完全分裂时返回 Jordan 分解）。有理根搜索有资源上限，未分解部分不宣称不可约或不存在其他根。op=linear_ode_exact（matrix 为常系数有理方阵、initial 为初值向量有理数字符串、initialTime 为初始时刻有理数字符串；求齐次系统 x′=Ax 的完整有理谱指数多项式解，未完全分裂则返回未解决）；op=linear_ode_taylor（同参数，另需整数 order=0–32，精确 Taylor 系数，非终止时不代表完整解）；op=linear_system_stability（matrix，连续时间齐次系统零解稳定性，仅完全有理谱）。op=forced_ode_exact/forced_ode_taylor（matrix、initial、initialTime 同齐次系统，forcing 为1–9个有理系数向量，按 tau=t-t0 的常数项到最高次排列，求 x′=Ax+f(tau)；exact 要求完全有理谱，taylor 另需 order=0–32）。op=matrix_exponential_quadratic（matrix，最小多项式不超过二次时返回实数时间三角/双曲/多项式矩阵指数，可乘初值求齐次解）；op=matrix_exponential_taylor（matrix、time 有理数字符串、order 整数0–32，返回精确截断矩阵和可用的严格无穷范数误差界；errorBound=null 表示未建立误差界）。op=laplace_exponential_polynomial（terms 最多8组 {lambda,coefficients}，lambda 为有理字符串，coefficients 为按 t 升幂的有理数组；总极点重数至16；单边变换）；op=inverse_laplace_rational（numerator、denominator 按 s 升幂的有理字符串数组，最高16次；约分后真分式且极点完全有理时返回精确指数多项式和收敛域，其他返回未解决）。op=multivariate_derivatives/multivariate_evaluate/multivariate_box_integral/multivariate_quadratic；variables 为2–4个不同的单个英文字母，terms 最多64个 {coefficient,powers}，coefficient 为有理数字符串，powers 为与变量对应的非负整数指数数组，总次数至12。derivatives 返回符号梯度和 Hessian；evaluate 另需 point 有理坐标数组；box_integral 另需 lower、upper 有理坐标数组，逐维下限不大于上限；quadratic 限总次数至2，分析整个实数空间上的驻点、Hessian 定性及全局极值。op=vector_field_calculus（variables 同多元多项式，components 为1–4组 terms，返回 Jacobian；同维返回散度，二维/三维返回旋度）；op=quadratic_equality_constraints（variables、terms 同二次函数，constraints 为1–4条有理系数行向量 C，rhs 为对应有理向量 b；仅线性等式 Cx=b，返回可行空间、约束 Hessian、驻点、乘数及极值类型）。op=multivariate_partial（variables、terms 同多元多项式，orders 为各变量非负整数偏导阶数，总阶数至12）；op=multivariate_taylor（另需 center 有理坐标数组、order 整数0–12，返回中心坐标 h_j 下的精确系数，总次数截断，不保证误差界）；op=multivariate_directional（另需 point、direction 有理坐标数组、order 整数0–12，返回沿给定向量的参数直线高阶导数，不自动单位化）。op=complex_rational（operator=add/subtract/multiply/divide，a、b 为实部虚部有理字符串数组）；op=dft_exact（samples 为1–16个有理实值字符串，返回以 z=exp(2*pi*i/N) 为基底的精确频点系数及模平方）；op=inverse_dft_exact（bins 为1–16个频点的分圆基底有理系数数组，非有理输出仍为基底表示）；op=discrete_convolution（a、b 为1–16个有理样本数组，mode=linear/cyclic，循环卷积须等长）；op=rational_frequency_response（numerator、denominator 为最高16次有理系数数组，常数项在前，omega 有理字符串，计算 H(i*omega)）。op=discrete_distribution（values、probabilities 等长有理字符串数组，1–64项，概率和必须为1，返回 PMF、CDF、均值方差）；op=binomial_distribution（n 整数0–64、p 有理概率）；op=hypergeometric_distribution（population 整数1–256、successes 整数0–population、draws 整数0–min(population,64)）；op=independent_sum_distribution（left、right 各为 {values,probabilities}，假设独立，合并后至256项）；op=joint_distribution（x、y 各1–16个不同的有理取值，probabilities 为对应联合概率矩阵，返回边缘、条件概率、协方差和独立性；零概率条件返回 null）。op=markov_transition（matrix 为1–8阶有理行随机矩阵，initial 为有理初始分布，steps 整数0–32）；op=markov_stationary（matrix，闭沟通类、周期、全部平稳分布的凸组合基底和逐初值收敛性）；op=markov_absorption（matrix，首次进入各闭沟通类的概率和期望步数，多状态闭类不等于单个吸收状态）。op=markov_hitting（matrix 行随机矩阵，targets 为1起始编号的非空不同目标状态整数数组，返回命中概率、含失败无穷的无条件期望、成功条件期望）；op=ctmc_stationary/ctmc_hitting/ctmc_transition（matrix 为1–8阶有理生成矩阵，行和0、非对角非负、对角非正；hitting 另需 targets；transition 另需 initial 概率向量、非负有理 time、整数 order 0–32；均匀化截断必须将 scaled 系数乘 exp(exponentialFactorExponent)，返回严格 L1 尾项界，不将截断称为精确概率）。op=piecewise_density（pieces 为1–8个 {lower,upper,bernstein}，有理端点、非负有理 Bernstein 系数数组1–13项，局部 u=(x-lower)/(upper-lower)，区间不重叠、总积分严格为1；另需查询 lower、upper、有理 quantile 概率、整数 steps 1–32，返回区间概率、矩及分位数包围）；op=beta_integer_distribution（alpha、beta 为正整数、和至14；同查询参数）；op=exact_binomial_test（n 整数1–64、successes 整数0–n、p 零假设有理概率、alternative=less/greater/two-sided、alpha 显著性水平有理字符串，双侧按概率质量排序）。op=fisher_exact_test（table 为2×2非负整数计数，合计1–256；alternative=less/greater/two-sided，alpha 为正有理数字符串且小于1；固定边际，双侧按质量排序）；op=binomial_confidence_interval（n 整数1–64、successes 整数0–n、alpha 为0与1之间有理数字符串、steps 整数1–32；Clopper–Pearson 双侧等尾区间，返回严格端点包围和外扩区间）。op=polynomial_real_root_count（polynomial 为最高16次有理系数数组或支持的多项式表达式；lower、upper 有理字符串，闭区间不同实根数及含重数总数）；op=polynomial_real_root_isolation（同 polynomial，bits 整数1–32；全实轴严格 Sturm 隔离，宽度至2^(-bits)，资源不足时明确未解决）。op=polynomial_sign_chart（polynomial 为有理系数数组或多项式表达式，bits 整数1–32，返回全实轴精确符号表）；op=polynomial_inequality（同参数并提供 relation=lt/le/eq/ne/ge/gt，分别表示与0比较的六种关系）；op=rational_inequality（numerator、denominator 为有理系数数组或支持的表达式，二者总次数至16，relation、bits 同上，解集引用真实根编号，不将近似端点当作根，原始分母零点始终排除）。op=rational_function_simplify/rational_function_derivative/rational_function_limit/rational_function_asymptotes（numerator、denominator 为有理系数数组或支持的多项式表达式，总次数至16，原始分母零点始终排除；derivative 另需 order 整数1–3；limit 另需 point 有理数字符串或 positive-infinity/negative-infinity，返回左右极限及双侧状态；asymptotes 另需 bits 整数1–32，返回多项式渐近线、极点、可去间断点及严格隔离）。op=rational_function_partial_fractions/rational_function_integral（numerator、denominator 为有理系数数组或多项式表达式，总次数至16；可选 factors 数组，每项 {polynomial,power}，须为约分后分母的两两互素一次/非退化二次因子，乘积严格验证；无 factors 则尝试有理根与平方自由分解；无法完全分解时返回未解决。积分返回多项式、有理项、对数、反正切或二次对数比及导数重构证书；保留原始定义域，各连通区间积分常数可不同）。op=rational_function_analysis（numerator、denominator 为多项式表达式或有理系数数组，总次数至16；bits 整数1–24；联合隔离导数临界点与原始定义域，返回单调性、凹凸性、严格局部极值和拐点；联合平方自由次数超限返回未解决）；op=rational_function_definite_integral（同 numerator、denominator、bits，另需 lower、upper 有理数字符串，maxPanels 为1–256的2的幂；严格识别普通反常积分发散，不计算柯西主值；多项式返回精确值，其他返回严格有理包围，达不到目标宽度2^(-bits)明确未解决）。op=groebner_basis/ideal_membership/polynomial_elimination（variables 为2–4个不同单字母变量，generators 为1–6组多元 terms 数组，单项式 {coefficient,powers} 同前；order=lex/grlex/grevlex；ideal_membership 另需 target 多元 terms；polynomial_elimination 要求 lex 序且 eliminate 为首部消除变量数1至变量数减1；返回严格约化首一基、原生成元表示及 S 多项式验证，资源不足明确未解决；消元不是完整实数解集）。op=polynomial_resultant（left、right 为非零有理多项式数组或表达式，总次数至32，Sylvester 行列式与欧几里得递推交叉核验）；op=polynomial_discriminant（polynomial 非恒定，Sylvester 阶数至32，返回判别式及重根判据）；op=zero_dimensional_system（variables、generators 同 Gröbner 基，bits 整数1–32，字典序基、纯幂零维判据、标准单项式数；仅形状位置且消元次数至16时返回全部实解的代数根与坐标多项式，其他明确未解决或正维）。op=certified_constant（name=pi/e/ln2，digits 整数1–100）；op=certified_elementary（function=sqrt/exp/ln/sin/cos/atan，x 有理数字符串，digits 整数1–100；exp 输入绝对值至16，sin/cos 弧度绝对值至32，实 sqrt 非负，ln 正值；返回严格十进制上下界，目标绝对宽度10^(-digits)，不是正确舍入值）；op=certified_interval_arithmetic（operator=add/subtract/multiply/divide，left、right 各两个有理字符串端点，digits 同前；精确有理端点运算后向外舍入；拒绝含零除数区间）。op=special_gamma（x 整数或半整数有理字符串，-64至128，非正整数返回极点）；op=special_beta（a、b 正整数或半整数有理字符串，和至128）；op=certified_zeta（s 整数2–32，digits 1–100，严格上下界）；op=finite_field_gcd（prime 素数整数字符串2至1000000，left/right 为升幂整数字符串数组）；op=finite_field_inverse/finite_field_power（prime、polynomial、modulus，power 另需非负整数字符串 exponent）；op=finite_field_irreducible（prime、modulus，模多项式最高16次）；op=certified_monotone_root（function=exp/ln/atan/sqrt，target/lower/upper 有理字符串，digits 1–30，严格单调求根，无法分离明确未解决）；op=polynomial_ode_taylor（variables 为2–4个不同单字母变量，首变量时间，components 为各方程右侧多元 terms 数组，initial 为有理初值字符串数组，initialTime 有理字符串，order 1–24，精确局部 Taylor 系数及形式残差，不声称全局误差）。op=polynomial_heat_equation（initial 为最高16次有理多项式，diffusivity 正有理字符串；全实轴热方程精确多项式解）；op=polynomial_wave_equation（initial、velocity 同前，speed 正有理字符串；全实轴波方程精确多项式解）；op=poisson_1d_fem（forcing 同前，diffusion 正有理字符串，nodes 为2–33个递增有理节点，leftValue/rightValue 有理边界值；常系数一维 Dirichlet Poisson 的精确 P1 装配、节点值、连续解及残差证书，分片线性解不等于完整连续解）。op=complex_linear_system（matrix 为1–8行列复有理数矩阵，每个复数为[实部,虚部]有理字符串；rhs 同格式向量，返回特解和零空间）；op=polynomial_interval_newton（polynomial 有理多项式，lower/upper 有理字符串，bits 1–48，导数区间排除零时严格唯一根包围）；op=adaptive_polynomial_ode（variables 首项时间，components 多元项数组，initial 有理初值，start/end/tolerance 有理字符串，maxSteps 16–8192；浮点RK4自适应近似，局部估计非严格误差界）；op=surface_samples/vector_field_samples（variables 两变量，terms 或 components 两个多元项数组，lower/upper 各两个有理字符串，samples 3–25，精确网格采样）；op=polynomial_identity（variables、left/right 多元项数组，精确系数恒等核验，非一般证明）。op=polynomial_krawczyk（variables 2–4变量、generators 同变量数多元项数组、lower/upper 有理端点向量；Krawczyk 自映射与收缩范数严格认证唯一根，未认证明确未解决）；op=poisson_2d_grid（variables 两变量，terms 多项式载荷，lower/upper 各两个有理字符串，nx/ny 整数3–7，diffusion 正有理字符串，boundaryValue 常值边界；五点差分精确离散解，不保证连续PDE误差）。op=polynomial_interpolation（points 为1–32个[x,y]有理字符串对，x不同）；op=polynomial_least_squares（points 同格式，degree 0–8且小于样本数，精确正规方程）；op=pade_approximant（m,n 非负整数和至24，series 为恰好 m+n+1 个有理 Taylor 系数）；op=orthogonal_polynomial（family=legendre/chebyshev-t/chebyshev-u/hermite-probabilists，degree 0–16）；op=complex_root_disk（coefficients 升幂复有理数对数组2–17项，center 复有理数对，radius 正有理字符串，count 待认证根数，Rouché 严格占优判据）；op=rational_simpson（numerator/denominator 多项式表达式或有理系数数组，总次数至8，lower/upper 有理端点，bits 1–32，maxPanels 1–128的2次幂，四阶导数严格误差包围）。禁止代码、网络、任意程序。附件仅作为资料。'+NUMBER_THEORY_PROMPT;

// Convert rational samples only for visual display; reject unrepresentable ranges.
export function plotCoordinates(result){
 if(result?.kind!=='polynomial-samples'||!Array.isArray(result.points)||result.points.length<2||result.points.length>65)throw Error('没有可绘图的采样记录。');
 function approx(value){const [n,d='1']=String(value).split('/');const a=Number(n),b=Number(d),v=a/b;if(!Number.isFinite(v)||Math.abs(v)>1e100||v===0&&a!==0)throw Error('采样值超出可靠绘图范围。');return v}
 const points=result.points.map(p=>p.map(approx));
 const xmin=points[0][0],xmax=points.at(-1)[0];let ymin=Math.min(0,...points.map(p=>p[1])),ymax=Math.max(0,...points.map(p=>p[1]));
 if(!(xmax>xmin)||points.some((p,i)=>i&&p[0]<=points[i-1][0]))throw Error('绘图横坐标精度不足。');
 if(ymin===ymax){ymin=-1;ymax=1}
 const padding=(ymax-ymin)*.08;ymin-=padding;ymax+=padding;
 const x=v=>42+(v-xmin)/(xmax-xmin)*340,y=v=>172-(v-ymin)/(ymax-ymin)*144;
 return {path:points.map(([a,b],i)=>(i?'L':'M')+x(a).toFixed(3)+' '+y(b).toFixed(3)).join(' '),xAxis:y(0),yAxis:xmin<=0&&xmax>=0?x(0):null,xmin,xmax,ymin,ymax};
}

// Names are allocated independently from model text, preserving case-insensitive project paths.
export function plotAssetName(paths){
 const used=paths.map(p=>String(p).toLowerCase());
 for(let i=1;i<=101;i++){
  const name='rhmath-plot-'+i+'.png';
  if(!used.some(p=>p===name||p.startsWith(name+'/')||name.startsWith(p+'/')))return name;
 }
 throw Error('没有可用的绘图文件名。');
}

// Bounded UTF-8 experimental CSV. No silent row dropping or missing-value imputation.
export function parseExperimentCsv(raw){
 if(typeof raw!=='string'||raw.length>65536)throw Error('CSV 超过64 KiB字符上限。');
 const text=raw.replace(/^\uFEFF/,''),rows=[];let row=[],field='',state=0;
 const push=()=>{if(field.length>256||row.length>=12)throw Error('单元格或列数超限。');row.push(field);field='';state=0};
 const end=()=>{push();if(rows.length>=501)throw Error('最多500数据行。');rows.push(row);row=[]};
 for(let i=0;i<text.length;i++){
  const c=text[i];if(state===1){if(c==='"'){if(text[i+1]==='"'){field+='"';i++}else state=2}else field+=c;continue}
  if(c===','){push();continue}if(c==='\r'||c==='\n'){if(c==='\r'&&text[i+1]==='\n')i++;end();continue}
  if(state===2)throw Error('CSV 引号后存在多余字符。');
  if(c==='"'){if(field)throw Error('CSV 引号位置无效。');state=1}else field+=c;
 }
 if(state===1)throw Error('CSV 引号未闭合。');if(row.length||field||state===2)end();
 if(rows.length<3||rows.some(r=>r.length!==rows[0].length))throw Error('须有表头及至少两行等宽数据。');
 const headers=rows.shift().map(v=>v.trim());if(headers.some(v=>!v||v.length>80)||new Set(headers).size!==headers.length)throw Error('表头为空、重复或过长。');
 return {headers,rows};
}
function decimalRat(value){
 const m=/^([+-]?)(\d{1,24})(?:\.(\d{1,24}))?(?:[eE]([+-]?\d{1,2}))?$/.exec(value.trim());if(!m)throw Error('非有限十进制数据。');
 const d=m[3]||'',shift=Number(m[4]||0)-d.length,n=BigInt((m[1]==='-'?'-':'')+m[2]+d);
 return shift>=0?rat(n*10n**BigInt(shift)):rat(n,10n**BigInt(-shift));
}
const cmpRat=(a,b)=>{const d=a[0]*b[1]-b[0]*a[1];return d<0n?-1:d>0n?1:0};
const sumRat=values=>values.reduce(add,zero());
function summarizeMeasurements(values){
 const n=rat(BigInt(values.length)),mean=div(sumRat(values),n),ordered=values.slice().sort(cmpRat),mid=Math.floor(values.length/2);
 const median=values.length%2?ordered[mid]:div(add(ordered[mid-1],ordered[mid]),rat(2n));
 const ss=sumRat(values.map(v=>{const d=add(v,neg(mean));return mul(d,d)}));
 return {count:values.length,min:fmt(ordered[0]),max:fmt(ordered.at(-1)),mean:fmt(mean),median:fmt(median),sampleVariance:fmt(div(ss,rat(BigInt(values.length-1)))),populationVariance:fmt(div(ss,n))};
}
export function analyzeExperimentCsv(raw,{xColumn=null,yColumn=null}={}){
 const {headers,rows}=parseExperimentCsv(raw),columns=[],nonNumeric=[];
 for(let j=0;j<headers.length;j++){const values=[];let failure=null;for(let i=0;i<rows.length;i++){try{values.push(decimalRat(rows[i][j]))}catch{failure=i+2;break}}
 if(failure!==null)nonNumeric.push({column:headers[j],firstNonNumericRecord:failure});else columns.push({name:headers[j],values,stats:summarizeMeasurements(values)})}
 if(!columns.length)throw Error('未发现完整数值列。');let regression=null;
 if(xColumn!==null||yColumn!==null){
  const xc=columns.find(c=>c.name===xColumn),yc=columns.find(c=>c.name===yColumn);
  if(!xc||!yc||xc===yc)throw Error('须指定两个不同的完整数值列。');
  const x=xc.values,y=yc.values,n=rat(BigInt(rows.length)),mx=div(sumRat(x),n),my=div(sumRat(y),n);
  const dx=x.map(v=>add(v,neg(mx))),dy=y.map(v=>add(v,neg(my))),xx=sumRat(dx.map(v=>mul(v,v))),yy=sumRat(dy.map(v=>mul(v,v))),xy=sumRat(dx.map((v,i)=>mul(v,dy[i])));
  if(!xx[0])throw Error('自变量没有变化。');
  const slope=div(xy,xx),intercept=add(my,neg(mul(slope,mx))),predicted=x.map(v=>add(intercept,mul(slope,v)));
  const sse=sumRat(y.map((v,i)=>{const d=add(v,neg(predicted[i]));return mul(d,d)})),sorted=x.slice().sort(cmpRat);
  regression={kind:'experiment-scatter',xColumn,yColumn,slope:fmt(slope),intercept:fmt(intercept),rSquared:yy[0]?fmt(add(rat(1n),neg(div(sse,yy)))):null,residualSumSquares:fmt(sse),points:x.map((v,i)=>[fmt(v),fmt(y[i])]),fitEndpoints:[sorted[0],sorted.at(-1)].map(v=>[fmt(v),fmt(add(intercept,mul(slope,v)))])};
 }
 return {engine:'RHMath exact experimental statistics v1',input:{rows:rows.length,headers,xColumn,yColumn},result:{columns:columns.map(c=>({name:c.name,...c.stats})),nonNumeric,regression},scope:'所有纳入列均使用完整数据行；非数值列明确排除，不补值。最小二乘描述样本，不证明因果或模型假设。'};
}
export function experimentPlotCoordinates(result){
 if(result?.kind!=='experiment-scatter'||!Array.isArray(result.points)||result.points.length<2||result.points.length>500||!Array.isArray(result.fitEndpoints)||result.fitEndpoints.length!==2)throw Error('实验图数据无效。');
 const convert=v=>{const [a,b='1']=String(v).split('/'),n=Number(a),d=Number(b),r=n/d;if(!Number.isFinite(r)||Math.abs(r)>1e100||(r===0&&n!==0))throw Error('超出可绘图范围。');return r};
 const point=p=>{if(!Array.isArray(p)||p.length!==2)throw Error('数据点无效。');return p.map(convert)};
 const points=result.points.map(point),fit=result.fitEndpoints.map(point),all=[...points,...fit];
 const bounds=values=>{let lo=Math.min(...values),hi=Math.max(...values);const d=lo===hi?Math.max(Math.abs(lo)*.1,1):(hi-lo)*.08;lo-=d;hi+=d;if(!(hi>lo))throw Error('绘图坐标无法分辨。');return [lo,hi]};
 const [xmin,xmax]=bounds(all.map(p=>p[0])),[ymin,ymax]=bounds(all.map(p=>p[1])),map=([x,y])=>[42+(x-xmin)/(xmax-xmin)*340,172-(y-ymin)/(ymax-ymin)*144],f=fit.map(map);
 return {points:points.map(map),path:'M'+f[0].join(' ')+' L'+f[1].join(' '),xmin,xmax,ymin,ymax,xAxis:null,yAxis:null};
}

// Automatically summarize the uploaded CSV without inventing a regression pairing.
export function autoAnalyzeExperimentCsv(raw,prompt=''){
 const record=analyzeExperimentCsv(raw);
 const cols=record.result.columns.map(c=>c.name);
 const wantsFit=/(?:回归|拟合|最小二乘|regression|least.squares|linear.fit)/i.test(prompt)&&!/(?:不要|无需|不必|不需要|不用|禁止)\s*(?:进行|做|计算)?\s*(?:线性)?(?:回归|拟合|最小二乘)/.test(prompt);
 if(!wantsFit)return {...record,automaticFit:'not requested'};
 if(cols.length===2){
  return {...analyzeExperimentCsv(raw,{xColumn:cols[0],yColumn:cols[1]}),automaticFit:'first complete numeric column is x; second is y; verify against user intent'};
 }
 return {...record,automaticFit:'not run: requires explicit selection of two numeric columns'};
}
