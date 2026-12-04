export function polynomialPDE(task,h){
 const {rat,add,neg,mul,div,fmt,zero,read,readPolynomialOperand,trimPoly,pAdd,pMul,polyEqual,evaluatePoly}=h;
 const op=task.op,wire=p=>p.map(fmt),scale=(p,a)=>trimPoly(p.map(x=>mul(x,a))),diff=p=>p.length===1?[zero()]:p.slice(1).map((v,i)=>mul(v,rat(BigInt(i+1)))),d2=p=>diff(diff(p)),isZero=p=>p.length===1&&!p[0][0];
 const eq=(a,b)=>fmt(a)===fmt(b),positive=s=>{const x=read(s);if(x[0]<=0n)throw Error('物理系数须为正。');return x},degree=p=>{if(p.length>17)throw Error('初值或载荷最高16次。');return p};
 if(op==='polynomial_heat_equation'||op==='polynomial_wave_equation'){
  const heat=op==='polynomial_heat_equation',a=positive(heat?task.diffusivity:task.speed),coefficient=heat?a:mul(a,a),initial=degree(readPolynomialOperand(task.initial)),velocity=heat?null:degree(readPolynomialOperand(task.velocity)),rows=[initial];
  if(!heat)rows.push(velocity);
  const bound=heat?Math.floor((initial.length-1)/2):Math.max(initial.length-1,velocity.length);
  for(let k=heat?0:1;k<bound;k++){
   const prev=rows[heat?k:k-1],factor=div(coefficient,rat(BigInt(heat?k+1:(k+1)*k)));
   rows.push(scale(d2(prev),factor));
  }
  while(rows.length>1&&isZero(rows.at(-1)))rows.pop();
  for(let j=0;j<rows.length;j++){
   const left=scale(rows[j+(heat?1:2)]??[zero()],rat(BigInt(heat?j+1:(j+1)*(j+2)))),right=scale(d2(rows[j]),coefficient);
   if(!polyEqual(left,right))throw Error('PDE 系数恒等式复核失败。');
  }
  if(!polyEqual(rows[0],initial)||!heat&&!polyEqual(rows[1]??[zero()],velocity))throw Error('初值条件复核失败。');
  return {kind:heat?'exact-polynomial-heat-solution':'exact-polynomial-wave-solution',coefficientsByTimePower:rows.map(wire),spaceVariable:'x',timeVariable:'t',certificate:{pdeIdentityVerified:true,initialConditionsVerified:true,finitePolynomial:true},scope:'全实轴上的多项式初值；返回满足 PDE 和初值的精确多项式解，不声称一般函数空间中的唯一性或有界区间边界条件。'};
 }
 if(op!=='poisson_1d_fem')throw Error('未知 PDE 操作。');
 const f=degree(readPolynomialOperand(task.forcing)),a=positive(task.diffusion),left=read(task.leftValue),right=read(task.rightValue);
 if(!Array.isArray(task.nodes)||task.nodes.length<2||task.nodes.length>33)throw Error('网格须2–33个有理节点。');
 const x=task.nodes.map(read),sub=(a,b)=>add(a,neg(b)),cmp=(a,b)=>a[0]*b[1]-b[0]*a[1];
 if(x.some((v,i)=>i>0&&cmp(v,x[i-1])<=0n))throw Error('节点须严格递增。');
 const n=x.length,primitive=p=>[zero(),...p.map((c,i)=>div(c,rat(BigInt(i+1))))],int=(p,l,r)=>{const F=primitive(p);return sub(evaluatePoly(F,r),evaluatePoly(F,l))};
 const A=Array.from({length:n},()=>Array.from({length:n},zero)),b=Array.from({length:n},zero),elements=[];
 for(let i=0;i<n-1;i++){
  const l=x[i],r=x[i+1],w=sub(r,l),k=div(a,w),phi0=[div(r,w),neg(div(rat(1n),w))],phi1=[neg(div(l,w)),div(rat(1n),w)];
  const load=[int(pMul(f,phi0),l,r),int(pMul(f,phi1),l,r)];
  A[i][i]=add(A[i][i],k);A[i][i+1]=sub(A[i][i+1],k);A[i+1][i]=sub(A[i+1][i],k);A[i+1][i+1]=add(A[i+1][i+1],k);
  b[i]=add(b[i],load[0]);b[i+1]=add(b[i+1],load[1]);elements.push({nodes:[i,i+1],stiffness:[[fmt(k),fmt(neg(k))],[fmt(neg(k)),fmt(k)]],load:wire(load)});
 }
 const U=Array(n);U[0]=left;U[n-1]=right;
 if(n>2){
  const m=n-2,d=Array.from({length:m},(_,i)=>A[i+1][i+1]),r=b.slice(1,-1),upper=Array.from({length:m-1},(_,i)=>A[i+1][i+2]),lower=Array.from({length:m-1},(_,i)=>A[i+2][i+1]);
  r[0]=sub(r[0],mul(A[1][0],left));r[m-1]=sub(r[m-1],mul(A[n-2][n-1],right));
  for(let i=1;i<m;i++){if(d[i-1][0]<=0n)throw Error('刚度消元主元非正。');const c=div(lower[i-1],d[i-1]);d[i]=sub(d[i],mul(c,upper[i-1]));r[i]=sub(r[i],mul(c,r[i-1]))}
  if(d[m-1][0]<=0n)throw Error('刚度消元主元非正。');
  U[m]=div(r[m-1],d[m-1]);for(let i=m-2;i>=0;i--)U[i+1]=div(sub(r[i],mul(upper[i],U[i+2])),d[i]);
 }
 const residual=A.map((row,i)=>sub(row.reduce((s,v,j)=>add(s,mul(v,U[j])),zero()),b[i]));
 if(residual.slice(1,-1).some(v=>v[0]))throw Error('有限元内部残差复核失败。');
 // Constant-coefficient 1D Poisson: exact continuum polynomial and exact nodal equivalence of P1 Galerkin.
 let particular=scale(primitive(primitive(f)),neg(div(rat(1n),a))),m=div(sub(sub(right,left),sub(evaluatePoly(particular,x.at(-1)),evaluatePoly(particular,x[0]))),sub(x.at(-1),x[0]));
 const c=sub(sub(left,evaluatePoly(particular,x[0])),mul(m,x[0])),exact=pAdd(particular,[c,m]);
 if(!polyEqual(scale(d2(exact),neg(a)),f)||!eq(evaluatePoly(exact,x[0]),left)||!eq(evaluatePoly(exact,x.at(-1)),right))throw Error('连续解复核失败。');
 if(x.some((v,i)=>!eq(evaluatePoly(exact,v),U[i])))throw Error('有限元节点与连续解节点不一致。');
 const segments=x.slice(0,-1).map((v,i)=>{const slope=div(sub(U[i+1],U[i]),sub(x[i+1],v));return {interval:[fmt(v),fmt(x[i+1])],coefficients:[fmt(sub(U[i],mul(slope,v))),fmt(slope)]}});
 return {kind:'exact-poisson-1d-fem',nodes:wire(x),nodalValues:wire(U),elements,stiffness:A.map(wire),load:wire(b),boundaryReactions:[fmt(residual[0]),fmt(residual.at(-1))],segments,continuumPolynomial:wire(exact),certificate:{assemblyVerified:true,interiorResidualZero:true,continuumIdentityVerified:true,nodalEquivalenceVerified:true},scope:'常扩散系数的一维 Dirichlet Poisson 方程；P1 有限元为分片线性解，节点值与连续解精确相同，但节点间不等同于连续解。'};
}
