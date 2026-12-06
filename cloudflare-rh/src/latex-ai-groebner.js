// Bounded exact Buchberger algorithm with ideal-membership certificates.
export function groebner(task,h){
 const {rat,add,neg,mul,div,fmt,zero,mvRead,mvWire,mvLatex}=h;
 const variables=task.variables;
 const sample=mvRead({variables,terms:[]}),n=sample.n;
 if(!['lex','grlex','grevlex'].includes(task.order))throw Error('单项式序须为 lex/grlex/grevlex。');
 if(!Array.isArray(task.generators)||task.generators.length<1||task.generators.length>6)throw Error('生成元须有1至6项。');
 const generators=Array.from(task.generators,terms=>mvRead({variables,terms}).terms);
 const query=task.op==='ideal_membership'?mvRead({variables,terms:task.target}).terms:null;
 const elimination=task.op==='polynomial_elimination';
 if(elimination&&(task.order!=='lex'||!Number.isSafeInteger(task.eliminate)||task.eliminate<1||task.eliminate>=n))throw Error('消元要求 lex 序及1至变量数减1个首部变量。');
 const degree=p=>p.reduce((s,x)=>s+x,0),z=Array(n).fill(0),one=rat(1n);
 const cmp=(a,b)=>{
  if(task.order!=='lex'){const d=degree(b)-degree(a);if(d)return d}
  if(task.order==='grevlex'){for(let i=n-1;i>=0;i--)if(a[i]!==b[i])return a[i]-b[i]}
  else for(let i=0;i<n;i++)if(a[i]!==b[i])return b[i]-a[i];
  return 0;
 };
 let work=0,pairs=0;
 const budget=()=>{const e=Error('Gröbner 计算资源上限。');e.code='GB_BUDGET';throw e};
 const tick=(k=1)=>{work+=k;if(work>100000)budget()};
 const collect=terms=>{
  const m=new Map();
  for(const t of terms){tick();if(degree(t.powers)>24)budget();const k=t.powers.join(','),c=add(m.get(k)?.coefficient??zero(),t.coefficient);if(c[0])m.set(k,{coefficient:c,powers:t.powers});else m.delete(k);if(m.size>256)budget()}
  return [...m.values()].sort((a,b)=>cmp(a.powers,b.powers));
 };
 const plus=(a,b)=>collect([...a,...b]),shift=(a,p,c)=>collect(a.map(t=>({powers:t.powers.map((x,i)=>x+p[i]),coefficient:mul(t.coefficient,c)})));
 const minus=(a,b)=>plus(a,shift(b,z,rat(-1n))),mult=(a,b)=>{let r=[];for(const t of b)r=plus(r,shift(a,t.powers,t.coefficient));return r};
 const mono=(powers,coefficient=one)=>[{powers,coefficient}];
 const divides=(a,b)=>a.every((x,i)=>x<=b[i]),sub=(a,b)=>a.map((x,i)=>x-b[i]),lcm=(a,b)=>a.map((x,i)=>Math.max(x,b[i]));
 const eq=(a,b)=>a.length===b.length&&a.every((t,i)=>t.powers.join(',')===b[i].powers.join(',')&&fmt(t.coefficient)===fmt(b[i].coefficient));
 const k=generators.length,emptyRep=()=>Array.from({length:k},()=>[]);
 const repShift=(rep,p,c)=>rep.map(v=>shift(v,p,c)),repMinus=(a,b)=>a.map((v,i)=>minus(v,b[i]));
 const reconstruct=rep=>rep.reduce((s,p,i)=>plus(s,mult(p,original[i])),[]);
 let original=[],G=[];
 const normalize=(p,rep)=>{const c=div(one,p[0].coefficient);return {p:shift(p,z,c),rep:repShift(rep,z,c)}};
 const reduce=(p,basis,rep=null)=>{
  let f=p,r=[],quotients=Array.from({length:basis.length},()=>[]);
  while(f.length){
   tick();const t=f[0],i=basis.findIndex(g=>divides(g.p[0].powers,t.powers));
   if(i<0){r.push(t);f=f.slice(1);continue}
   const g=basis[i],power=sub(t.powers,g.p[0].powers),c=div(t.coefficient,g.p[0].coefficient);
   f=minus(f,shift(g.p,power,c));quotients[i]=plus(quotients[i],mono(power,c));
   if(rep)rep=repMinus(rep,repShift(g.rep,power,c));
  }
  return {p:r,rep,quotients};
 };
 const sp=(a,b,withRep)=>{
  const l=lcm(a.p[0].powers,b.p[0].powers),u=sub(l,a.p[0].powers),v=sub(l,b.p[0].powers),c=div(one,a.p[0].coefficient),d=div(one,b.p[0].coefficient);
  return {p:minus(shift(a.p,u,c),shift(b.p,v,d)),rep:withRep?repMinus(repShift(a.rep,u,c),repShift(b.rep,v,d)):null};
 };
 const report=p=>({terms:mvWire(p),latex:mvLatex(p,variables)});
 const base={variables:[...variables],order:task.order,scope:'在 Q[variables] 中精确计算；消元理想描述代数闭包投影的闭包，不等同于实数解集或每个投影点均可提升。'};
 try{
  original=generators.map(collect);
  const queue=[];
  const append=g=>{if(G.length>=32)budget();for(let j=0;j<G.length;j++)queue.push([j,G.length]);G.push(g)};
  for(let i=0;i<k;i++){if(!original[i].length)continue;const rep=emptyRep();rep[i]=mono(z);const r=reduce(original[i],G,rep);if(r.p.length)append(normalize(r.p,r.rep))}
  for(let i=0;i<queue.length;i++){
   if(++pairs>512)budget();
   const [a,b]=queue[i],s=sp(G[a],G[b],true),r=reduce(s.p,G,s.rep);
   if(r.p.length)append(normalize(r.p,r.rep));
  }
  // Keep a minimal set of leading monomials, then reduce every tail.
  G=G.filter((a,i)=>!G.some((b,j)=>i!==j&&divides(b.p[0].powers,a.p[0].powers)&&(!divides(a.p[0].powers,b.p[0].powers)||j<i)));
  G=G.map((a,i)=>{const r=reduce(a.p,G.filter((_,j)=>i!==j),a.rep);if(!r.p.length)throw Error('最小首项复核失败。');return normalize(r.p,r.rep)}).sort((a,b)=>cmp(a.p[0].powers,b.p[0].powers));
  for(let i=0;i<G.length;i++){
   const g=G[i];if(!eq(g.p,reconstruct(g.rep)))throw Error('理想生成元表示复核失败。');
   if(fmt(g.p[0].coefficient)!=='1'||g.p.some((t,j)=>G.some((v,l)=>(i!==l||j>0)&&divides(v.p[0].powers,t.powers))))throw Error('约化基复核失败。');
  }
  for(const p of original)if(reduce(p,G).p.length)throw Error('原生成元约化复核失败。');
  let checkedPairs=0;for(let i=0;i<G.length;i++)for(let j=i+1;j<G.length;j++){checkedPairs++;if(reduce(sp(G[i],G[j],false).p,G).p.length)throw Error('Buchberger 判据复核失败。')}
  const result={...base,basis:G.map(g=>({...report(g.p),generatorMultipliers:g.rep.map(mvWire)})),unitIdeal:G.some(g=>degree(g.p[0].powers)===0),certificate:{generatorRepresentationsVerified:true,originalGeneratorsReduceToZero:true,sPolynomialsReduceToZero:true,reducedMonicVerified:true,checkedPairs},statistics:{processedPairs:pairs,work}};
  if(task.op==='ideal_membership'){
   const target=collect(query),r=reduce(target,G),rep=emptyRep();
   for(let i=0;i<G.length;i++)for(let j=0;j<k;j++)rep[j]=plus(rep[j],mult(r.quotients[i],G[i].rep[j]));
   if(!eq(plus(reconstruct(rep),r.p),target))throw Error('理想成员分解恒等式复核失败。');
   return {kind:'exact-ideal-membership',...result,member:!r.p.length,remainder:report(r.p),generatorMultipliers:rep.map(mvWire)};
  }
  if(elimination)return {kind:'exact-polynomial-elimination',...result,eliminatedVariables:variables.slice(0,task.eliminate),remainingVariables:variables.slice(task.eliminate),eliminationBasis:G.filter(g=>g.p.every(t=>t.powers.slice(0,task.eliminate).every(v=>v===0))).map(g=>report(g.p))};
  return {kind:'exact-groebner-basis',...result};
 }catch(e){if(e.code!=='GB_BUDGET')throw e;return {kind:'unresolved',...base,reason:'计算超出单项式、次数、基大小或操作预算；不输出未经完整验证的基或成员结论。',statistics:{processedPairs:pairs,work}}}
}
