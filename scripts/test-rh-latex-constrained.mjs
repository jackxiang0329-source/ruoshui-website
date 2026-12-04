import {calculateExact as calc} from '../cloudflare-rh/src/latex-ai-exact.js';
const check=(v,m)=>{if(!v)throw Error(m)};
const eq=(a,b,m)=>check(JSON.stringify(a)===JSON.stringify(b),m+': '+JSON.stringify(a)+' != '+JSON.stringify(b));
const rejects=(fn,m)=>{let fail=false;try{fn()}catch{fail=true}check(fail,m)};
let fixed=0;const test=(m,fn)=>{fn();fixed++;console.log('PASS '+m)};
const term=(coefficient,powers)=>({coefficient,powers});
const variables=['x','y'],square=[term('1',[2,0]),term('1',[0,2])];
const field=(components,vars=variables)=>calc({op:'vector_field_calculus',variables:vars,components}).result;
const optimize=(terms,constraints,rhs,vars=variables)=>calc({op:'quadratic_equality_constraints',variables:vars,terms,constraints,rhs}).result;
test('二维旋转场 Jacobian 散度与旋度',()=>{const r=field([[term('-1',[0,1])],[term('1',[1,0])]]);eq(r.jacobianLatex,[['0','-1'],['1','0']],'J');eq(r.divergenceLatex,'0','div');eq(r.curlLatex,['2'],'curl')});
test('三维旋度方向与混合项',()=>{const r=field([[term('1',[0,1,1])],[],[]],['x','y','z']);eq(r.curlLatex,['0','y','-z'],'curl');eq(r.divergenceLatex,'0','div')});
test('非方形 Jacobian 与四维散度',()=>{const r=field([[term('1',[1,1])]]);eq(r.jacobianLatex,[['y','x']],'J');check(!Object.hasOwn(r,'divergence')&&!Object.hasOwn(r,'curl'),'rectangular');const q=field(Array.from({length:4},(_,i)=>[term('1',Array.from({length:4},(_,j)=>i===j?1:0))]),['x','y','z','t']);eq(q.divergenceLatex,'4','div');check(!Object.hasOwn(q,'curl'),'4D curl')});
test('等式约束唯一极小及 KKT',()=>{const r=optimize(square,[['1','1']],['1']);eq(r.stationary.particular,['1/2','1/2'],'point');eq(r.stationary.value,'1/2','value');eq(r.multipliers.particular,['-1'],'lambda');eq(r.classification,'global-minimum','class');eq(r.reducedHessian,[['4']],'reduced Hessian')});
test('负定约束极大与冗余约束',()=>{const r=optimize(square.map(t=>({...t,coefficient:'-1'})),[['1','1'],['2','2']],['1','2']);eq(r.stationary.value,'-1/2','max');eq(r.classification,'global-maximum','class');eq(r.multipliers.nullspaceBasis.length,1,'nonunique multiplier')});
test('矛盾约束与单点可行集',()=>{eq(optimize(square,[['1','1'],['2','2']],['1','3']).classification,'infeasible','infeasible');const r=optimize(square,[['1','0'],['0','1']],['2','3']);eq(r.classification,'singleton','singleton');eq(r.stationary.value,'13','value')});
test('限制到切空间后由不定变正定',()=>{const r=optimize([term('1',[2,0]),term('-1',[0,2])],[['0','1']],['0']);eq(r.classification,'global-minimum','restricted min');eq(r.stationary.particular,['0','0'],'point')});
test('约束上常数、无驻点和鞍点',()=>{eq(optimize([term('1',[2,0])],[['1','0']],['2']).classification,'constant-on-feasible-set','constant');eq(optimize([term('1',[0,1])],[['1','0']],['0']).classification,'no-stationary-point','linear');const r=optimize([term('1',[2,0,0]),term('-1',[0,2,0])],[['0','0','1']],['0'],['x','y','z']);eq(r.classification,'saddle','saddle')});
test('非孤立最小值空间',()=>{const r=optimize([term('1',[2,0,0])],[['0','0','1']],['3'],['x','y','z']);eq(r.stationary.particular,['0','0','3'],'point');eq(r.stationary.nullspaceBasis,[['0','1','0']],'basis');eq(r.classification,'global-minimum','min')});
test('非法参数与资源边界',()=>{for(const c of [[],Array(1),[['1']],Array(5).fill(['1','1']),[['1','1/0']]])rejects(()=>optimize(square,c,['1']),'constraint');rejects(()=>optimize([term('1',[3,0])],[['1','0']],['0']),'degree');rejects(()=>optimize(square,[['1','0']],[]),'rhs');rejects(()=>field(Array(1)),'sparse');rejects(()=>field([]),'empty');rejects(()=>calc({op:'vector_field_calculus',variables,components:[[]],extra:1}),'extra')});
// Independent rational KKT and restriction checks, using known optimum a
// and f(x)=sum d_j(x_j-a_j)^2 + lambda*(C x-b).
function norm(a,b){if(b<0n){a=-a;b=-b}let x=a<0n?-a:a,y=b;while(y){const t=x%y;x=y;y=t}return [a/x,b/x]}
const frac=s=>{const [a,b='1']=s.split('/');return norm(BigInt(a),BigInt(b))};
const add=([a,b],[c,d])=>norm(a*d+b*c,b*d),mul=([a,b],[c,d])=>norm(a*c,b*d),neg=([a,b])=>[-a,b],same=([a,b],[c,d])=>a*d===b*c;
const dot=(a,b)=>a.reduce((s,v,i)=>add(s,mul(v,b[i])),[0n,1n]);
let cases=0,kktChecks=0,directionChecks=0;
for(let i=0;i<96;i++){
 const n=2+i%3,vars=['x','y','z','t'].slice(0,n),a=vars.map((_,j)=>BigInt((i+j*3)%7-3)),w=vars.map((_,j)=>BigInt(1+j)*(i%2?-1n:1n)),C=[vars.map((_,j)=>BigInt(j+1)),vars.map((_,j)=>BigInt(2*(j+1)))],rhs=C.map(r=>r.reduce((s,v,j)=>s+v*a[j],0n)),l=BigInt(i%9-4),terms=[];
 for(let j=0;j<n;j++){
  const unit=vars.map((_,k)=>j===k?1:0);
  terms.push(term(String(w[j]),unit.map(v=>2*v)),term(String(-2n*w[j]*a[j]+l*C[0][j]),unit),term(String(w[j]*a[j]*a[j]),vars.map(()=>0)));
 }
 terms.push(term(String(-l*rhs[0]),vars.map(()=>0)));
 const r=optimize(terms,C.map(row=>row.map(String)),rhs.map(String),vars);
 eq(r.stationary.particular,a.map(String),'constructed optimum');eq(r.stationary.value,'0','objective');eq(r.classification,i%2?'global-maximum':'global-minimum','class');eq(r.stationary.nullspaceBasis,[],'unique');
 const x=r.stationary.particular.map(frac),lambda=r.multipliers.particular.map(frac);
 for(let j=0;j<C.length;j++){check(same(dot(C[j].map(v=>[v,1n]),x),[rhs[j],1n]),'feasibility');kktChecks++}
 for(let j=0;j<n;j++){const g=add(mul([2n*w[j],1n],add(x[j],[-a[j],1n])),[l*C[0][j],1n]);check(add(g,dot(C.map(row=>[row[j],1n]),lambda))[0]===0n,'independent KKT');kktChecks++}
 for(const z of r.feasible.nullspaceBasis){for(const row of C)check(dot(row.map(v=>[v,1n]),z.map(frac))[0]===0n,'tangent');directionChecks++}
 cases++;
}
console.log(JSON.stringify({fixed,cases,kktChecks,directionChecks}));
