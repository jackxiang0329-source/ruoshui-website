export function advancedSystems(task,h){
 const {rat,add,neg,mul,div,fmt,zero,read,mvRead,mvDiff,mvEval,reduceRows}=h;
 const one=()=>rat(1n),sub=(a,b)=>add(a,neg(b)),cmp=(a,b)=>a[0]*b[1]-b[0]*a[1],abs=a=>a[0]<0n?neg(a):a,max=(a,b)=>cmp(a,b)>=0n?a:b,wire=v=>v.map(fmt);
 const solve=(A,b)=>{const n=A.length,R=A.map((r,i)=>[...r,b[i]]),p=reduceRows(R,n);if(p.length!==n)return null;const x=R.map(r=>r[n]);if(A.some((r,i)=>cmp(r.reduce((s,v,j)=>add(s,mul(v,x[j])),zero()),b[i])!==0n))throw Error('线性系统残差复核失败。');return x};
 if(task.op==='poisson_2d_grid'){
  const vars=task.variables;if(!Array.isArray(vars)||vars.length!==2)throw Error('二维网格须两个变量。');
  const nx=task.nx,ny=task.ny;if(!Number.isSafeInteger(nx)||!Number.isSafeInteger(ny)||nx<3||ny<3||nx>7||ny>7)throw Error('二维节点数每维3–7。');
  if(!Array.isArray(task.lower)||!Array.isArray(task.upper)||task.lower.length!==2||task.upper.length!==2)throw Error('矩形范围参数无效。');
  const L=task.lower.map(read),U=task.upper.map(read),a=read(task.diffusion),boundary=read(task.boundaryValue);
  if(a[0]<=0n||L.some((v,i)=>cmp(v,U[i])>=0n))throw Error('扩散系数须正、区间递增。');
  const F=mvRead({variables:vars,terms:task.terms}).terms;
  const dx=div(sub(U[0],L[0]),rat(BigInt(nx-1))),dy=div(sub(U[1],L[1]),rat(BigInt(ny-1)));
  const x=Array.from({length:nx},(_,i)=>add(L[0],mul(dx,rat(BigInt(i))))),y=Array.from({length:ny},(_,i)=>add(L[1],mul(dy,rat(BigInt(i)))));
  const cx=div(a,mul(dx,dx)),cy=div(a,mul(dy,dy)),diag=mul(rat(2n),add(cx,cy)),N=(nx-2)*(ny-2),idx=(i,j)=>(j-1)*(nx-2)+i-1;
  const A=Array.from({length:N},()=>Array.from({length:N},zero)),b=Array.from({length:N},zero);
  for(let j=1;j<ny-1;j++)for(let i=1;i<nx-1;i++){
   const k=idx(i,j);A[k][k]=diag;b[k]=mvEval(F,[x[i],y[j]]);
   for(const [u,v,c] of [[i-1,j,cx],[i+1,j,cx],[i,j-1,cy],[i,j+1,cy]]){if(u===0||v===0||u===nx-1||v===ny-1)b[k]=add(b[k],mul(c,boundary));else A[k][idx(u,v)]=neg(c)}
  }
  const sol=solve(A,b);if(!sol)throw Error('正扩散 Dirichlet 离散矩阵不可逆，内部复核失败。');
  const values=y.map((_,j)=>x.map((_,i)=>i===0||j===0||i===nx-1||j===ny-1?boundary:sol[idx(i,j)]));
  for(let j=1;j<ny-1;j++)for(let i=1;i<nx-1;i++){
   const v=values[j][i],r=add(mul(cx,sub(mul(rat(2n),v),add(values[j][i-1],values[j][i+1]))),mul(cy,sub(mul(rat(2n),v),add(values[j-1][i],values[j+1][i]))));
   if(cmp(r,mvEval(F,[x[i],y[j]]))!==0n)throw Error('五点差分残差复核失败。');
  }
  return {kind:'exact-poisson-2d-grid',variables:vars,x:wire(x),y:wire(y),values:values.map(wire),interiorUnknowns:N,certificate:{discreteResidualZero:true,dirichletBoundaryVerified:true,positiveDiffusion:true},scope:'矩形域常系数 Poisson 方程五点有限差分的精确离散解，非有限元或连续 PDE 精确解；未估计网格截断误差。'};
 }
 if(task.op!=='polynomial_krawczyk')throw Error('未知多元系统操作。');
 const vars=task.variables,n=mvRead({variables:vars,terms:[]}).n;
 if(!Array.isArray(task.generators)||task.generators.length!==n||!Array.isArray(task.lower)||!Array.isArray(task.upper)||task.lower.length!==n||task.upper.length!==n)throw Error('方程数及区间维数必须与变量数一致。');
 const F=task.generators.map(terms=>mvRead({variables:vars,terms}).terms),L=task.lower.map(read),U=task.upper.map(read);
 if(L.some((x,i)=>cmp(x,U[i])>=0n))throw Error('各坐标区间须严格递增。');
 const M=L.map((x,i)=>div(add(x,U[i]),rat(2n))),J=F.map(f=>vars.map((_,j)=>mvDiff(f,j))),A=J.map(r=>r.map(t=>mvEval(t,M))),base={variables:vars,box:L.map((x,i)=>[fmt(x),fmt(U[i])]),scope:'有理系数多项式方程组；采用固定点 Krawczyk 包围和无穷范数收缩判据。失败只表示未能认证，不表示无根。'};
 const columns=vars.map((_,j)=>solve(A,vars.map((_,i)=>i===j?one():zero())));
 if(columns.some(x=>!x))return {kind:'unresolved',...base,reason:'中心 Jacobian 不可逆。'};
 const C=vars.map((_,i)=>columns.map(c=>c[i]));
 const ia=(a,b)=>[add(a[0],b[0]),add(a[1],b[1])],in0=()=>[zero(),zero()],iscale=(a,c)=>c[0]>=0n?[mul(a[0],c),mul(a[1],c)]:[mul(a[1],c),mul(a[0],c)],im=(a,b)=>{const v=[mul(a[0],b[0]),mul(a[0],b[1]),mul(a[1],b[0]),mul(a[1],b[1])].sort((x,y)=>cmp(x,y)<0n?-1:cmp(x,y)>0n?1:0);return [v[0],v[3]]};
 const pow=(a,k)=>{let v=[one(),one()];for(let i=0;i<k;i++)v=im(v,a);return v};
 const box=L.map((x,i)=>[x,U[i]]),iv=t=>t.reduce((s,q)=>ia(s,q.powers.reduce((v,k,i)=>im(v,pow(box[i],k)),[q.coefficient,q.coefficient])),in0());
 const IJ=J.map(r=>r.map(iv)),B=vars.map((_,i)=>vars.map((_,j)=>{let v=[i===j?one():zero(),i===j?one():zero()];for(let k=0;k<n;k++)v=ia(v,iscale(IJ[k][j],neg(C[i][k])));return v}));
 const norm=B.reduce((s,r)=>max(s,r.reduce((v,a)=>add(v,max(abs(a[0]),abs(a[1]))),zero())),zero()),f0=F.map(f=>mvEval(f,M)),center=M.map((x,i)=>sub(x,C[i].reduce((s,c,j)=>add(s,mul(c,f0[j])),zero()))),delta=box.map((b,i)=>[sub(b[0],M[i]),sub(b[1],M[i])]);
 const K=center.map((x,i)=>B[i].reduce((s,b,j)=>ia(s,im(b,delta[j])),[x,x]));
 const inside=K.every((b,i)=>cmp(b[0],L[i])>=0n&&cmp(b[1],U[i])<=0n),contraction=cmp(norm,one())<0n;
 const certificate={inverseJacobianVerified:true,imageInsideBox:inside,contractionNorm:fmt(norm),contractionVerified:contraction,existence:inside&&contraction,uniqueness:inside&&contraction};
 return {kind:inside&&contraction?'certified-polynomial-system-box':'unresolved',...base,center:wire(M),preconditioner:C.map(wire),image:K.map(wire),enclosure:inside&&contraction?K.map(wire):null,certificate};
}
