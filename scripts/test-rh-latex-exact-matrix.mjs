import {calculateExact,EXACT_PLAN_PROMPT} from '../cloudflare-rh/src/latex-ai-exact.js';
import {parseUnifiedPlan,needsMathTools,runUnifiedMath} from '../cloudflare-rh/src/latex-ai-tools.js';
let fixed=0;
const check=(v,label)=>{if(!v)throw Error(label)};
const equal=(a,b,label)=>check(JSON.stringify(a)===JSON.stringify(b),label+': '+JSON.stringify(a)+' != '+JSON.stringify(b));
const throws=(fn,label)=>{let rejected=false;try{fn()}catch{rejected=true}check(rejected,label)};
const test=(label,fn)=>{fn();fixed++;console.log('PASS '+label)};
const run=(op,matrix,extra={})=>calculateExact({op,matrix,...extra}).result;
const chr=m=>run('characteristic_polynomial',m),min=m=>run('minimal_polynomial',m),power=(m,exponent)=>run('matrix_power',m,{exponent}).matrix,poly=(m,coefficients)=>run('matrix_polynomial',m,{coefficients});
const J=[['2','1'],['0','2']],I=[['1','0'],['0','1']],Z=[['0','0'],['0','0']],D=[['2','0'],['0','2']];
test('二阶 Jordan 块特征多项式与最小多项式',()=>{equal(chr(J).coefficients,['4','-4','1'],'characteristic');equal(min(J).coefficients,['4','-4','1'],'minimal');check(poly(J,['4','-4','1']).isZero,'Cayley Hamilton')});
test('重根标量矩阵的最小多项式次数下降',()=>{equal(chr(D).coefficients,['4','-4','1'],'characteristic');equal(min(D).coefficients,['-2','1'],'minimal')});
test('零矩阵最小多项式与零次幂',()=>{equal(min(Z).coefficients,['0','1'],'minimal');equal(power(Z,0),I,'zero power')});
test('有理数与负特征值',()=>{const A=[['1/2','0'],['0','-2/3']];equal(chr(A).coefficients,['-1/3','1/6','1'],'rational characteristic');equal(min(A).coefficients,['-1/3','1/6','1'],'rational minimal')});
test('复特征值不需要浮点根近似',()=>{const A=[['0','-1'],['1','0']];equal(chr(A).coefficients,['1','0','1'],'rotation');equal(min(A).coefficients,['1','0','1'],'rotation minimal')});
test('矩阵正负整数幂',()=>{equal(power(J,3),[['8','12'],['0','8']],'positive');equal(power(J,-2),[['1/4','-1/4'],['0','1/4']],'negative');equal(power(J,0),I,'zero');equal(power([['2']],32),[['4294967296']],'max exponent')});
test('奇异矩阵拒绝负幂',()=>throws(()=>power(Z,-1),'singular'));
test('矩阵多项式常数项对应单位矩阵',()=>{equal(poly(J,['3']).matrix,[['3','0'],['0','3']],'constant');equal(poly(J,['1','2']).matrix,[['5','2'],['0','5']],'affine')});
test('八阶幂零矩阵完整最小多项式',()=>{const A=Array.from({length:8},(_,i)=>Array.from({length:8},(_,j)=>j===i+1?'1':'0'));equal(min(A).coefficients,[...Array(8).fill('0'),'1'],'nilpotent');equal(chr(A).coefficients,min(A).coefficients,'char nilpotent');check(poly(A,min(A).coefficients).isZero,'annihilator');check(!poly(A,[...Array(7).fill('0'),'1']).isZero,'no smaller annihilator')});
test('单阶矩阵与资源边界',()=>{equal(chr([['-3/7']]).coefficients,['3/7','1'],'one');equal(min([['-3/7']]).coefficients,['3/7','1'],'one min');for(const m of [[],[['1','2']],[['1'],['2']],Array.from({length:9},()=>Array(9).fill('0')),[['1/0']]])throws(()=>chr(m),'matrix bounds');for(const e of [-33,33,1.5,'2',NaN])throws(()=>power(J,e),'exponent bounds');throws(()=>poly(J,Array(34).fill('1')),'degree bounds');throws(()=>calculateExact({op:'minimal_polynomial',matrix:J,code:'bad'}),'extra fields')});
test('统一调度白名单及数学意图',()=>{for(const op of ['characteristic_polynomial','minimal_polynomial','matrix_power','matrix_polynomial']){const task={op,matrix:J,...(op==='matrix_power'?{exponent:2}:op==='matrix_polynomial'?{coefficients:['1']}: {})};const raw=JSON.stringify({tasks:[{tool:'exact',task}]});equal(parseUnifiedPlan(raw,{exact:true}),[{tool:'exact',task}],'plan');throws(()=>parseUnifiedPlan(raw,{}),'disabled');throws(()=>parseUnifiedPlan(JSON.stringify({tasks:[{tool:'exact',task:{...task,extra:1}}]}),{exact:true}),'extra');check(EXACT_PLAN_PROMPT.includes(op),'prompt')}for(const s of ['求最小多项式','matrix power','Cayley-Hamilton'])check(needsMathTools(s),'intent');check(!needsMathTools('不要计算，仅排版特征多项式'),'opt out')});
// Independent integer matrices: determinant by fraction-free Bareiss, lower-power rank
// by integer row combinations, polynomial evaluation by sequential multiplication.
const identity=n=>Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>i===j?1n:0n));
const mm=(a,b)=>a.map(r=>b[0].map((_,j)=>r.reduce((s,v,k)=>s+v*b[k][j],0n)));
function det(a){a=a.map(r=>r.slice());let sign=1n,prev=1n;for(let k=0;k<a.length-1;k++){const i=a.findIndex((r,i)=>i>=k&&r[k]!==0n);if(i<0)return 0n;if(i!==k){[a[k],a[i]]=[a[i],a[k]];sign=-sign}const pivot=a[k][k];for(let i=k+1;i<a.length;i++)for(let j=k+1;j<a.length;j++){const v=a[i][j]*pivot-a[i][k]*a[k][j];check(v%prev===0n,'Bareiss division');a[i][j]=v/prev}for(let i=k+1;i<a.length;i++)a[i][k]=0n;prev=pivot}return sign*a.at(-1).at(-1)}
function rank(a){a=a.map(r=>r.slice());let row=0;for(let j=0;j<a[0].length&&row<a.length;j++){const i=a.findIndex((r,k)=>k>=row&&r[j]!==0n);if(i<0)continue;[a[i],a[row]]=[a[row],a[i]];for(let k=row+1;k<a.length;k++)if(a[k][j]!==0n){const t=a[k][j],p=a[row][j];a[k]=a[k].map((v,l)=>p*v-t*a[row][l])}row++}return row}
const intCoeffs=p=>p.coefficients.map(v=>BigInt(v));
const scalarEval=(p,x)=>p.reduceRight((r,c)=>r*x+c,0n);
function polynomialEval(p,powers){const n=powers[0].length;return Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>p.reduce((s,c,k)=>s+c*powers[k][i][j],0n)))}
let seed=20261204;
const next=()=>seed=(Math.imul(seed,1664525)+1013904223)>>>0;
let matrices=0,detChecks=0,rankChecks=0,identityChecks=0,powerChecks=0;
for(let k=0;k<96;k++){
 const n=1+k%8,A=Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>BigInt(k%4===0?(i===j?2:0):k%4===1&&i>j?0:next()%9-4)));
 const a=A.map(r=>r.map(String)),c=intCoeffs(chr(a)),m=intCoeffs(min(a)),d=m.length-1;
 check(c.length===n+1&&c.at(-1)===1n&&d>=1&&d<=n&&m.at(-1)===1n,'monic degrees');
 for(let t=0;t<=n;t++){const x=BigInt(t)-3n;const B=A.map((r,i)=>r.map((v,j)=>(i===j?x:0n)-v));check(scalarEval(c,x)===det(B),'independent determinant '+k);detChecks++}
 const powers=[identity(n)];for(let j=1;j<=Math.max(n,5);j++)powers.push(mm(powers.at(-1),A));
 for(const p of [c,m]){check(polynomialEval(p,powers).every(r=>r.every(v=>v===0n)),'matrix identity '+k);identityChecks++}
 const flattened=powers.slice(0,d).map(v=>v.flat());check(rank(flattened)===d,'minimal degree '+k);rankChecks++;
 const e=k%6;equal(power(a,e),powers[e].map(r=>r.map(String)),'sequential power '+k);powerChecks++;
 // A/s scaling yields independently known rational polynomial coefficients.
 const scaled=A.map(r=>r.map(v=>String(v)+'/3'));
 for(const [op,p] of [['characteristic_polynomial',c],['minimal_polynomial',m]]){
  const q=run(op,scaled).coefficients;check(q.length===p.length,'scaled degree');
  q.forEach((v,j)=>{const [num,den='1']=v.split('/');check(BigInt(num)*3n**BigInt(p.length-1-j)===p[j]*BigInt(den),'scaled rational coefficient')});
 }
 matrices++;
}
console.log(JSON.stringify({fixed,matrices,rationalMatrices:matrices,detChecks,rankChecks,identityChecks,powerChecks}));
const tasks=[{tool:'exact',task:{op:'characteristic_polynomial',matrix:J}},{tool:'exact',task:{op:'minimal_polynomial',matrix:D}},{tool:'exact',task:{op:'matrix_power',matrix:J,exponent:-2}},{tool:'exact',task:{op:'matrix_polynomial',matrix:J,coefficients:['4','-4','1']}}];
let calls=0;const report=await runUnifiedMath({config:{},prompt:'求矩阵特征多项式及最小多项式',exact:true,request:async({messages})=>{calls++;check(messages[0].content.includes('minimal_polynomial'),'planning prompt');return JSON.stringify({tasks})}});
check(calls===1&&report.planning==='completed'&&report.records.length===4,'dispatch');equal(report.records[0].result.coefficients,['4','-4','1'],'dispatch characteristic');equal(report.records[1].result.coefficients,['-2','1'],'dispatch minimal');equal(report.records[2].result.matrix,[['1/4','-1/4'],['0','1/4']],'dispatch power');check(report.records[3].result.isZero,'dispatch polynomial');
const failed=await runUnifiedMath({config:{},prompt:'求矩阵负幂',exact:true,request:async()=>JSON.stringify({tasks:[{tool:'exact',task:{op:'matrix_power',matrix:Z,exponent:-1}},tasks[0]]})});
check(failed.records[0].status==='failed'&&!Object.hasOwn(failed.records[0],'result')&&failed.records[1].result.degree===2,'failure isolation');
console.log('Exact matrix routing: 4 operations and failure isolation passed.');
