import {calculateExact,EXACT_PLAN_PROMPT} from '../cloudflare-rh/src/latex-ai-exact.js';
import {parseUnifiedPlan,needsMathTools,runUnifiedMath} from '../cloudflare-rh/src/latex-ai-tools.js';
const check=(v,m)=>{if(!v)throw Error(m)};
const eq=(a,b,m)=>check(JSON.stringify(a)===JSON.stringify(b),m+': '+JSON.stringify(a)+' != '+JSON.stringify(b));
const rejects=(fn,m)=>{let failed=false;try{fn()}catch{failed=true}check(failed,m)};
let fixed=0;
const test=(m,fn)=>{fn();fixed++;console.log('PASS '+m)};
const roots=polynomial=>calculateExact({op:'polynomial_rational_roots',polynomial});
const matrix=(op,A)=>calculateExact({op,matrix:A});
const values=r=>r.result.roots;
test('重复有理根与零根',()=>{const r=roots('3x^2(x-2)^3(2x+1)');eq(values(r),[{value:'-1/2',multiplicity:1},{value:'0',multiplicity:2},{value:'2',multiplicity:3}],'roots');eq(r.result.remainingCoefficients,['6'],'leading');check(r.result.fullySplit,'split')});
test('非首一分数系数与二次精确根',()=>{const r=roots('x^2/6+x/36-1/36');eq(values(r),[{value:'-1/2',multiplicity:1},{value:'1/3',multiplicity:1}],'quadratic roots')});
test('无理与复根保持剩余因子',()=>{for(const s of ['x^2-2','x^2+1']){const r=roots(s);eq(values(r),[],'roots');check(r.result.rationalSearchComplete&&!r.result.fullySplit&&r.result.remainingDegree===2,'partial')}}); 
test('剩余因子不宣称不可约',()=>{const r=roots('(x^2+1)(x^2+2)(x-3)');eq(values(r),[{value:'3',multiplicity:1}],'root');eq(r.result.remainingCoefficients,['2','0','3','0','1'],'remainder');check(r.result.rationalSearchComplete&&!r.result.fullySplit,'search complete')});
test('零多项式拒绝，非零常数无根',()=>{rejects(()=>roots('x-x'),'zero');const r=roots('7/3');eq(values(r),[],'constant roots');eq(r.result.remainingCoefficients,['7/3'],'constant');check(r.result.fullySplit,'degree zero')});
test('超过枚举预算仍保留已提取根',()=>{const r=roots('(x-1)(x^3+1000000000001)');eq(values(r),[{value:'1',multiplicity:1}],'unit root');check(r.status==='unresolved'&&r.result.reason==='coefficient-budget'&&!r.result.rationalSearchComplete,'budget')});
test('大整数二次根无需试除枚举',()=>{const r=roots('(x-100000000000000000000)^2');eq(values(r),[{value:'100000000000000000000',multiplicity:2}],'large quadratic');check(r.result.fullySplit,'split')});
test('输入边界和非法参数',()=>{for(const p of [[],Array(3),['1/0'],'x^33','sin(x)'])rejects(()=>roots(p),'invalid');rejects(()=>calculateExact({op:'polynomial_rational_roots',polynomial:'x',extra:1}),'extra')});
const A=[['2','1','0'],['0','2','0'],['0','0','-1/2']];
test('自动有理谱与 Jordan 分解',()=>{const r=matrix('rational_eigenvalues',A);eq(values(r),[{value:'-1/2',multiplicity:1},{value:'2',multiplicity:2}],'spectrum');const j=matrix('jordan_auto',A).result;check(j.rankP===3&&!j.diagonalizable,'Jordan');eq(j.blocks.map(b=>b.size),[1,2],'blocks')});
test('混合有理和复数谱不返回伪造 Jordan',()=>{const r=matrix('jordan_auto',[['2','0','0'],['0','0','-1'],['0','1','0']]);check(r.status==='unresolved'&&r.result.kind==='unresolved'&&!Object.hasOwn(r.result,'P')&&!Object.hasOwn(r.result,'J'),'partial');eq(values(r),[{value:'2',multiplicity:1}],'known root')});
test('预算不足的自动谱返回未解决状态',()=>{const r=matrix('jordan_auto',[['0','1','0'],['0','0','1'],['-1000000000001','0','0']]);check(r.status==='unresolved'&&!r.result.rationalSearchComplete&&!Object.hasOwn(r.result,'P'),'budget')});
test('统一规划白名单与用户意图',()=>{const tasks=[{op:'polynomial_rational_roots',polynomial:'x^2-1'},{op:'rational_eigenvalues',matrix:A},{op:'jordan_auto',matrix:A}];for(const task of tasks){const raw=JSON.stringify({tasks:[{tool:'exact',task}]});eq(parseUnifiedPlan(raw,{exact:true}),[{tool:'exact',task}],'plan');rejects(()=>parseUnifiedPlan(raw,{}),'disabled');check(EXACT_PLAN_PROMPT.includes(task.op),'prompt')}check(needsMathTools('求有理根')&&needsMathTools('rational eigenvalues'),'intent')});
// Independent integer coefficient construction and exact rational cross-products.
const multiply=(a,b)=>{const r=Array(a.length+b.length-1).fill(0n);for(let i=0;i<a.length;i++)for(let j=0;j<b.length;j++)r[i+j]+=a[i]*b[j];return r};
const fraction=s=>{const [a,b='1']=s.split('/');return [BigInt(a),BigInt(b)]};
const plus=([a,b],[c,d])=>[a*d+b*c,b*d],times=([a,b],[c,d])=>[a*c,b*d],same=([a,b],[c,d])=>a*d===b*c;
const evalF=(p,x)=>p.reduceRight((v,c)=>plus(times(v,x),c),[0n,1n]);
let seed=1204;const next=()=>seed=(Math.imul(seed,1664525)+1013904223)>>>0;
const candidates=[['-3/2',-3n,2n],['-2/3',-2n,3n],['0',0n,1n],['1/2',1n,2n],['2',2n,1n],['3/5',3n,5n]];
let polynomials=0,identityChecks=0,matrices=0;
for(let i=0;i<96;i++){
 let p=[BigInt(1+i%5)],expected=[];
 for(const [value,n,d] of candidates){const k=next()%3;if(k)expected.push({value,multiplicity:k});for(let j=0;j<k;j++)p=multiply(p,[-n,d])}
 const quadratic=i%3!==0;if(quadratic)p=multiply(p,[2n,0n,1n]);
 const r=roots(p.map(String)).result;
 expected.sort((a,b)=>{const [x,y]=fraction(a.value),[u,v]=fraction(b.value),z=x*v-u*y;return z<0n?-1:z>0n?1:0});
 eq(r.roots,expected,'known roots '+i);check(r.rationalSearchComplete&&r.fullySplit===!quadratic,'coverage');
 for(let j=0;j<=p.length;j++){const x=[BigInt(j)-4n,3n];let actual=evalF(r.remainingCoefficients.map(fraction),x);for(const z of r.roots)for(let k=0;k<z.multiplicity;k++){const [a,b]=fraction(z.value);actual=times(actual,plus(x,[-a,b]))}check(same(actual,evalF(p.map(v=>[v,1n]),x)),'factor identity '+i);identityChecks++}
 polynomials++;
}
for(let i=0;i<48;i++){
 const n=1+i%8,diag=Array.from({length:n},()=>candidates[next()%candidates.length][0]),A=Array.from({length:n},(_,r)=>Array.from({length:n},(_,c)=>r===c?diag[r]:r<c?String(next()%5-2):'0'));
 const r=matrix('jordan_auto',A).result;
 check(r.kind==='rational-jordan'&&r.rankP===n,'automatic Jordan '+i);
 const expected=[...new Set(diag)].map(value=>({value,multiplicity:diag.filter(v=>v===value).length})).sort((a,b)=>{const [x,y]=fraction(a.value),[u,v]=fraction(b.value),z=x*v-u*y;return z<0n?-1:z>0n?1:0});
 eq(r.spectrum.roots,expected,'diagonal spectrum');
 const P=r.P.map(row=>row.map(fraction)),J=r.J.map(row=>row.map(fraction)),M=A.map(row=>row.map(fraction));
 const mm=(a,b)=>a.map(row=>b[0].map((_,j)=>row.reduce((s,c,k)=>plus(s,times(c,b[k][j])),[0n,1n])));
 const left=mm(M,P),right=mm(P,J);check(left.every((row,j)=>row.every((v,k)=>same(v,right[j][k]))),'independent AP=PJ');matrices++;
}
const tasks=[{tool:'exact',task:{op:'jordan_auto',matrix:A}},{tool:'exact',task:{op:'polynomial_rational_roots',polynomial:'x^2-1'}}];
const report=await runUnifiedMath({config:{},prompt:'自动有理谱与 Jordan 分解',exact:true,request:async()=>JSON.stringify({tasks})});
check(report.planning==='completed'&&report.records.length===2&&report.records[0].result.rankP===3,'dispatch');
const partial=await runUnifiedMath({config:{},prompt:'Jordan 分解',exact:true,request:async()=>JSON.stringify({tasks:[{tool:'exact',task:{op:'jordan_auto',matrix:[['0','-1'],['1','0']]}},tasks[1]]})});
check(partial.records[0].status==='unresolved'&&partial.records[1].result.fullySplit,'failure isolation');
console.log(JSON.stringify({fixed,polynomials,identityChecks,matrices,dispatch:'passed'}));

// Exercise the real candidate ceiling, not merely oversized coefficients.
test('候选组合预算耗尽保持未解决状态',()=>{
 const r=roots(['73513440','1','0','73513440']);
 check(r.status==='unresolved'&&r.result.reason==='candidate-budget'&&r.result.candidatePairs===50000,'candidate ceiling');
 check(!r.result.rationalSearchComplete&&!r.result.fullySplit,'no false completeness');
 eq(r.result.remainingCoefficients,['73513440','1','0','73513440'],'unchanged residual');
});
test('高于输入位数的内部生成特征值可直接分解',()=>{
 const a='9'.repeat(60),A=[[a,a],[a,a]],r=matrix('jordan_auto',A).result;
 eq(r.spectrum.roots,[{value:'0',multiplicity:1},{value:String(2n*BigInt(a)),multiplicity:1}],'internally generated 61-digit root');
 check(r.rankP===2&&r.diagonalizable,'complete Jordan');
});
test('32次多项式的重复根与剩余因子',()=>{
 const r=roots('(x-2)^30(x^2+1)').result;
 eq(r.roots,[{value:'2',multiplicity:30}],'degree 32 root');
 eq(r.remainingCoefficients,['1','0','1'],'degree 32 residual');
 check(r.rationalSearchComplete&&!r.fullySplit,'rational-only coverage');
});
// Brute force all small integer cubic coefficients; numerator and denominator
// both bounded by the original endpoint magnitudes, independently of divisors.
let exhaustive=0,rootChecks=0;
const gcdRef=(a,b)=>{a=Math.abs(a);b=Math.abs(b);while(b)[a,b]=[b,a%b];return a};
for(let a=-3;a<=3;a++)for(let b=-3;b<=3;b++)for(let c=-3;c<=3;c++)for(let d=1;d<=3;d++){
 const p=[a,b,c,d],expected=[];
 // For a zero constant, use the first nonzero coefficient of p/x^k.
 const first=p.findIndex(v=>v!==0),constant=Math.abs(p[first]);
 if(first)expected.push({value:'0',multiplicity:first});
 for(let q=1;q<=d;q++)for(let n=-constant;n<=constant;n++){
  if(!n||gcdRef(n,q)!==1)continue;
  const x=[BigInt(n),BigInt(q)];
  let coeff=p.map(v=>[BigInt(v),1n]),multiplicity=0;
  while(coeff.length>1&&evalF(coeff,x)[0]===0n){
   multiplicity++;
   coeff=coeff.slice(1).map(([u,v],i)=>times([u,v],[BigInt(i+1),1n]));
  }
  if(multiplicity)expected.push({value:q===1?String(n):n+'/'+q,multiplicity});
 }
 expected.sort((a,b)=>{const [x,y]=fraction(a.value),[u,v]=fraction(b.value),z=x*v-u*y;return z<0n?-1:z>0n?1:0});
 const r=roots(p.map(String)).result;
 eq(r.roots,expected,'exhaustive cubic roots '+p.join(','));
 check(r.rationalSearchComplete,'small cubic completeness');
 check(r.remainingDegree===3-expected.reduce((s,v)=>s+v.multiplicity,0),'degree accounting');
 exhaustive++;rootChecks+=expected.length;
}
console.log(JSON.stringify({totalFixed:fixed,exhaustiveCubics:exhaustive,rootMultiplicityChecks:rootChecks}));
