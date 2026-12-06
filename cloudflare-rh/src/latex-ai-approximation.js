export function approximation(task,h){
 const {rat,zero,read,fmt,add,neg,mul,div,trimPoly,pAdd,pMul,polyEqual,evaluatePoly,reduceRows,formatPolyRat,readPolynomialOperand}=h;
 const one=()=>rat(1n),sub=(a,b)=>add(a,neg(b)),wire=p=>p.map(fmt),scale=(p,c)=>trimPoly(p.map(x=>mul(x,c))),equal=(a,b)=>fmt(a)===fmt(b),isZero=p=>p.length===1&&!p[0][0];
 const polynomial=p=>({coefficients:wire(p),latex:formatPolyRat(p)});
 const solve=(A,b)=>{const n=A[0].length,R=A.map((r,i)=>[...r,b[i]]),p=reduceRows(R,n);
  if(R.some(r=>r.slice(0,n).every(v=>!v[0])&&r[n][0]))return {kind:'inconsistent'};
  if(p.length!==n)return {kind:'nonunique'};
  const x=Array.from({length:n},zero);p.forEach((j,i)=>x[j]=R[i][n]);
  if(A.some((r,i)=>!equal(r.reduce((s,v,j)=>add(s,mul(v,x[j])),zero()),b[i])))throw Error('线性系统残差复核失败。');
  return {kind:'unique',x};
 };
 const power=(x,n)=>rat(x[0]**BigInt(n),x[1]**BigInt(n));
 const op=task.op;
 if(op==='polynomial_interpolation'||op==='polynomial_least_squares'){
  if(!Array.isArray(task.points)||task.points.length<1||task.points.length>32)throw Error('数据点数须1–32。');
  const xy=task.points.map(p=>{if(!Array.isArray(p)||p.length!==2)throw Error('每个数据点须两个有理字符串。');return p.map(read)});
  const n=xy.length;
  if(op==='polynomial_interpolation'){
   if(new Set(xy.map(p=>fmt(p[0]))).size!==n)throw Error('插值节点不得重复。');
   const d=xy.map(p=>p[1]),newton=[d[0]];for(let k=1;k<n;k++){for(let j=n-1;j>=k;j--)d[j]=div(sub(d[j],d[j-1]),sub(xy[j][0],xy[j-k][0]));newton.push(d[k])}
   let p=[zero()],basis=[one()];for(let i=0;i<n;i++){p=pAdd(p,scale(basis,newton[i]));if(i+1<n)basis=pMul(basis,[neg(xy[i][0]),one()])}
   if(xy.some(([x,y])=>!equal(evaluatePoly(p,x),y)))throw Error('插值节点复核失败。');
   return {kind:'exact-polynomial-interpolation',...polynomial(p),nodes:xy.map(v=>v.map(fmt)),newtonCoefficients:wire(newton),certificate:{allNodesVerified:true,distinctNodes:true},scope:'唯一次数不超过节点数减一的插值多项式；不保证节点之间的逼近误差。'};
  }
  const d=task.degree;if(!Number.isSafeInteger(d)||d<0||d>8||d>=n)throw Error('拟合次数0–8且须小于样本数。');
  const A=Array.from({length:d+1},(_,i)=>Array.from({length:d+1},(_,j)=>xy.reduce((s,[x])=>add(s,power(x,i+j)),zero()))),b=Array.from({length:d+1},(_,i)=>xy.reduce((s,[x,y])=>add(s,mul(y,power(x,i))),zero()));
  const sol=solve(A,b);if(sol.kind!=='unique')return {kind:'unresolved',reason:'设计矩阵列不满秩，最小二乘系数不唯一。'};
  const p=trimPoly(sol.x),residuals=xy.map(([x,y])=>sub(y,evaluatePoly(p,x))),sse=residuals.reduce((s,v)=>add(s,mul(v,v)),zero());
  for(let i=0;i<=d;i++)if(residuals.reduce((s,r,j)=>add(s,mul(r,power(xy[j][0],i))),zero())[0])throw Error('正规方程正交性复核失败。');
  return {kind:'exact-polynomial-least-squares',...polynomial(p),degree:d,points:xy.map(v=>v.map(fmt)),residuals:wire(residuals),residualSumSquares:fmt(sse),certificate:{normalEquationsVerified:true,uniqueMinimizer:true},scope:'有理数据的无权最小二乘全局唯一最小值；不验证统计模型、置信区间或外推质量。'};
 }
 if(op==='pade_approximant'){
  const m=task.m,n=task.n;if(!Number.isSafeInteger(m)||!Number.isSafeInteger(n)||m<0||n<0||m+n>24)throw Error('Padé 阶数非负且总和至24。');
  if(!Array.isArray(task.series)||task.series.length!==m+n+1)throw Error('须提供恰好 m+n+1 项 Taylor 系数。');
  const c=task.series.map(read),at=i=>c[i]??zero();
  let q=[one()];if(n){const A=Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>at(m+i-j))),b=Array.from({length:n},(_,i)=>neg(at(m+i+1))),r=solve(A,b);if(r.kind!=='unique')return {kind:'unresolved',reason:r.kind==='inconsistent'?'归一化 Q(0)=1 的 Padé 方程无解。':'归一化 Padé 系数不唯一；未选任意解。'};q.push(...r.x)}
  const product=Array.from({length:m+n+1},(_,i)=>q.reduce((s,v,j)=>add(s,mul(v,at(i-j))),zero())),p=trimPoly(product.slice(0,m+1));
  for(let i=0;i<=m+n;i++)if(!equal(product[i]??zero(),p[i]??zero()))throw Error('Padé 级数匹配复核失败。');
  return {kind:'exact-pade-approximant',numerator:polynomial(p),denominator:polynomial(trimPoly(q)),m,n,certificate:{normalizedDenominator:true,seriesMatchedThroughDegree:m+n},scope:'原点形式级数匹配；未证明解析延拓、收敛半径或区间误差。'};
 }
 if(op==='orthogonal_polynomial'){
  const n=task.degree;if(!Number.isSafeInteger(n)||n<0||n>16||!['legendre','chebyshev-t','chebyshev-u','hermite-probabilists'].includes(task.family))throw Error('正交多项式次数0–16，族参数无效。');
  const family=task.family,rows=[[one()]];if(n)rows.push([zero(),rat(family==='chebyshev-u'?2n:1n)]);
  const xmul=p=>[zero(),...p];
  for(let k=1;k<n;k++){let a,b;if(family==='legendre'){a=rat(BigInt(2*k+1),BigInt(k+1));b=rat(-BigInt(k),BigInt(k+1))}else if(family==='hermite-probabilists'){a=one();b=rat(-BigInt(k))}else{a=rat(2n);b=rat(-1n)}rows.push(pAdd(scale(xmul(rows[k]),a),scale(rows[k-1],b)))}
  const p=rows[n],der=p=>p.length===1?[zero()]:p.slice(1).map((v,i)=>mul(v,rat(BigInt(i+1))),),d=der(p),dd=der(d);
  const ode=family==='hermite-probabilists'?pAdd(pAdd(dd,scale(xmul(d),rat(-1n))),scale(p,rat(BigInt(n)))):pAdd(pAdd(pMul([one(),zero(),rat(-1n)],dd),scale(xmul(d),rat(family==='legendre'?-2n:family==='chebyshev-t'?-1n:-3n))),scale(p,rat(BigInt(n*(n+(family==='legendre'?1:family==='chebyshev-t'?0:2))))));
  if(!isZero(ode)||p.length!==n+1)throw Error('正交多项式微分恒等式复核失败。');
  if(family!=='hermite-probabilists'&&!equal(evaluatePoly(p,one()),rat(BigInt(family==='chebyshev-u'?n+1:1))))throw Error('归一化复核失败。');
  return {kind:'exact-orthogonal-polynomial',family,degree:n,...polynomial(p),sequence:rows.map(wire),certificate:{differentialIdentityVerified:true,degreeVerified:true},scope:'标准 Legendre、Chebyshev T/U 或概率型 Hermite 归一化；不使用浮点递推。'};
 }
 throw Error('未知逼近操作。');
}
export function complexRootDisk(task,h){
 const {rat,add,neg,mul,div,fmt,zero,read,complexRead,cAdd,cMul,cNorm}=h;
 if(!Array.isArray(task.coefficients)||task.coefficients.length<2||task.coefficients.length>17)throw Error('复多项式系数2–17项。');
 const p=task.coefficients.map(complexRead),center=complexRead(task.center),r=read(task.radius);
 const z=()=>[zero(),zero()],one=[rat(1n),zero()],abs=x=>x[0]<0n?neg(x):x,cmp=(a,b)=>a[0]*b[1]-b[0]*a[1],max=(a,b)=>cmp(a,b)>=0n?a:b;
 if(r[0]<=0n||!cNorm(p.at(-1))[0])throw Error('半径须正且最高次系数非零。');
 // Horner shift: f(c+w), exactly in Q(i).
 let a=[p.at(-1)];for(let k=p.length-2;k>=0;k--){const b=Array.from({length:a.length+1},z);a.forEach((v,j)=>{b[j]=cAdd(b[j],cMul(v,center));b[j+1]=cAdd(b[j+1],v)});b[0]=cAdd(b[0],p[k]);a=b}
 const k=task.count;if(!Number.isSafeInteger(k)||k<0||k>=a.length)throw Error('待认证根数须0至多项式次数。');
 let pow=rat(1n),lower=zero(),upper=zero();
 for(let j=0;j<a.length;j++){if(j===k)lower=mul(max(abs(a[j][0]),abs(a[j][1])),pow);else upper=add(upper,mul(add(abs(a[j][0]),abs(a[j][1])),pow));pow=mul(pow,r)}
 // max(|Re|,|Im|) <= complex modulus <= |Re|+|Im|.
 const pass=cmp(lower,upper)>0n;
 return {kind:pass?'certified-complex-root-disk':'unresolved',center:center.map(fmt),radius:fmt(r),shiftedCoefficients:a.map(v=>v.map(fmt)),dominantPower:k,dominantLowerBound:fmt(lower),remainderUpperBound:fmt(upper),rootCountWithMultiplicity:pass?k:null,certificate:{roucheStrictDominance:pass,boundaryRootFree:pass},scope:'Rouché 定理：圆周上的单项式严格占优才认证开圆盘内重数计根；未认证不表示无根，亦不列举每个复根。'};
}
export function rationalSimpson(task,h){
 const {rat,add,neg,mul,div,fmt,zero,read,readPolynomialOperand,pAdd,pMul,pGcd,exactQuotient,polyEqual,evaluatePoly,trimPoly,realRoots}=h;
 const n0=readPolynomialOperand(task.numerator),d0=readPolynomialOperand(task.denominator),isZero=p=>p.length===1&&!p[0][0];
 if(isZero(d0)||n0.length+d0.length-2>8)throw Error('分母非零且总次数至8。');
 const digits=task.bits,maxPanels=task.maxPanels;if(!Number.isSafeInteger(digits)||digits<1||digits>32||!Number.isSafeInteger(maxPanels)||maxPanels<1||maxPanels>128||(maxPanels&(maxPanels-1)))throw Error('精度1–32位，面板数1–128的2次幂。');
 const g=pGcd(n0,d0)[0],n=exactQuotient(n0,g),d=exactQuotient(d0,g);if(!polyEqual(pMul(n,d0),pMul(n0,d)))throw Error('约分复核失败。');
 const sub=(a,b)=>add(a,neg(b)),cmp=(a,b)=>a[0]*b[1]-b[0]*a[1],abs=x=>x[0]<0n?neg(x):x;
 let l=read(task.lower),u=read(task.upper),sign=1n;if(cmp(l,u)>0n){[l,u]=[u,l];sign=-1n}
 const count=p=>p.length===1?0:realRoots({op:'polynomial_real_root_count',lower:fmt(l),upper:fmt(u)},p.map(fmt),true).rootsWithMultiplicity;
 const excluded=count(d0),poles=count(d),base={originalDenominator:d0.map(fmt),excludedPointMultiplicity:excluded,nonremovablePoleMultiplicity:poles,scope:'有理函数复合 Simpson；连续延拓可去间断点，极点普通反常积分发散；严格区间四阶导数误差界，非柯西主值。'};
 if(cmp(l,u)===0n){if(excluded)throw Error('退化区间端点不在定义域。');return {kind:'exact-rational-definite-integral',...base,value:'0'}}
 if(poles)return {kind:'divergent-improper-integral',...base,certificate:{nonremovablePoleVerified:true}};
 const derivative=p=>p.length===1?[zero()]:p.slice(1).map((v,i)=>mul(v,rat(BigInt(i+1)))),scale=(p,c)=>trimPoly(p.map(v=>mul(v,c)));
 if(d.length===1){const p=[zero(),...n.map((v,i)=>div(v,mul(d[0],rat(BigInt(i+1)))))];return {kind:'exact-rational-definite-integral',...base,value:fmt(mul(rat(sign),sub(evaluatePoly(p,u),evaluatePoly(p,l)))),certificate:{polynomialAntiderivative:true}}}
 let a=n;for(let k=1;k<=4;k++)a=pAdd(pMul(derivative(a),d),scale(pMul(a,derivative(d)),rat(-BigInt(k))));
 const ia=(x,y)=>[add(x[0],y[0]),add(x[1],y[1])],im=(x,y)=>{const v=[mul(x[0],y[0]),mul(x[0],y[1]),mul(x[1],y[0]),mul(x[1],y[1])].sort((a,b)=>cmp(a,b)<0n?-1:cmp(a,b)>0n?1:0);return [v[0],v[3]]},ih=(p,x)=>p.reduceRight((s,c)=>ia(im(s,x),[c,c]),[zero(),zero()]);
 const ipow=(x,k)=>{let p=[rat(1n),rat(1n)];while(k--)p=im(p,x);return p},val=x=>div(evaluatePoly(n,x),evaluatePoly(d,x));
 const S=2n**BigInt(digits+20),floor=x=>{let q=x[0]*S/x[1];if(x[0]<0n&&x[0]*S%x[1])q--;return q},ceil=x=>-floor(neg(x)),eps=rat(1n,2n**BigInt(digits)),span=sub(u,l);let best=null;
 for(let panels=1;panels<=maxPanels;panels*=2){
  const w=div(span,rat(BigInt(panels))),w5=rat(w[0]**5n,w[1]**5n);let lo=0n,hi=0n,ok=true;
  for(let j=0;j<panels;j++){const x=add(l,mul(w,rat(BigInt(j)))),y=add(x,w),mid=div(add(x,y),rat(2n)),di=ih(d,[x,y]);if(di[0][0]<=0n&&di[1][0]>=0n){ok=false;break}
   const denom=ipow(di,5),range=ih(a,[x,y]),inv=[div(rat(1n),denom[1]),div(rat(1n),denom[0])],f4=im(range,inv),bound=cmp(abs(f4[0]),abs(f4[1]))>0n?abs(f4[0]):abs(f4[1]);
   const center=div(mul(w,add(add(val(x),mul(rat(4n),val(mid))),val(y))),rat(6n)),err=div(mul(w5,bound),rat(2880n));
   lo+=floor(sub(center,err));hi+=ceil(add(center,err));
  }
  if(!ok)continue;if(sign<0n)[lo,hi]=[-hi,-lo];if(best){lo=lo>best.lo?lo:best.lo;hi=hi<best.hi?hi:best.hi}if(lo>hi)throw Error('Simpson 包围交集为空。');best={lo,hi,panels};if(cmp(rat(hi-lo,S),eps)<=0n)break;
 }
 if(!best)return {kind:'unresolved',...base,reason:'区间分母无法分离零。'};
 const width=rat(best.hi-best.lo,S),met=cmp(width,eps)<=0n;
 return {kind:met?'certified-rational-simpson':'unresolved',...base,enclosure:{lower:fmt(rat(best.lo,S)),upper:fmt(rat(best.hi,S)),width:fmt(width)},panels:best.panels,certificate:{fourthDerivativeBoundApplied:true,outwardRounding:true,noPoleVerified:true,targetReached:met}};
}
