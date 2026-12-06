// Exact critical-point analysis and certified bounded integration.
export function rationalAnalysis(task,N,D,h){
 const {rat,add,neg,mul,div,fmt,zero,trimPoly,pAdd,pMul,pGcd,exactQuotient,polyEqual,isZeroPoly,evaluatePoly,read,realRoots}=h;
 if(isZeroPoly(D))throw Error('原分母不能为零。');
 if(N.length+D.length-2>16)throw Error('分子分母总次数最多16。');
 const bits=task.bits;if(!Number.isSafeInteger(bits)||bits<1||bits>24)throw Error('精度位数须为1–24。');
 const one=[rat(1n)],wire=p=>p.map(fmt),scale=(p,c)=>trimPoly(p.map(x=>mul(x,c))),der=p=>p.length===1?[zero()]:p.slice(1).map((x,i)=>mul(x,rat(BigInt(i+1))));
 const cmp=(a,b)=>{const x=a[0]*b[1]-b[0]*a[1];return x<0n?-1:x>0n?1:0},sgn=a=>cmp(a,zero()),abs=a=>sgn(a)<0?neg(a):a;
 const internal=s=>{const [a,b='1']=s.split('/');return rat(BigInt(a),BigInt(b))};
 const g=pGcd(N,D)[0],u=exactQuotient(N,g),v=exactQuotient(D,g),lead=v.at(-1),n=scale(u,div(rat(1n),lead)),d=scale(v,div(rat(1n),lead));
 if(!polyEqual(pMul(n,D),pMul(N,d)))throw Error('约分复核失败。');
 const base={original:{numerator:wire(N),denominator:wire(D)},reduced:{numerator:wire(n),denominator:wire(d)},domain:{excludedZerosOf:wire(D)}};
 const count=(p,a,b)=>{
  if(p.length===1)return 0;
  if(p.length<=17)return realRoots({op:'polynomial_real_root_count',lower:a,upper:b},wire(p),true).rootsWithMultiplicity;
  // Count multiplicity via square-free layers, not the potentially higher-degree derivative numerator.
  let total=0,q=p;
  while(q.length>1){
   const g=pGcd(q,der(q))[0],sf=exactQuotient(q,g);
   if(sf.length>17)throw Error('平方自由根计数次数超限。');
   total+=realRoots({op:'polynomial_real_root_count',lower:a,upper:b},wire(sf),true).rootsWithMultiplicity;
   q=g;
  }
  return total;
 };
 if(task.op==='rational_function_analysis'){
  // f'=A/d²; f''=B/d³. The original denominator still controls the domain.
  const A=pAdd(pMul(der(n),d),scale(pMul(n,der(d)),rat(-1n)));
  const B=pAdd(pMul(der(A),d),scale(pMul(A,der(d)),rat(-2n)));
  const squareFree=p=>p.length===1?one:exactQuotient(p,pGcd(p,der(p))[0]);
  let joint=one;
  for(const p of [D,A,B])if(!isZeroPoly(p)&&p.length>1){
   const s=squareFree(p),extra=exactQuotient(s,pGcd(joint,s)[0]);
   if(joint.length+extra.length-2>16)return {kind:'unresolved',...base,reason:'导数与定义域的联合平方自由多项式超过16次。'};
   joint=pMul(joint,extra);
  }
  const iso=realRoots({op:'polynomial_real_root_isolation',bits},wire(joint),true);
  if(!iso.certificate.complete)return {kind:'unresolved',...base,rootIsolation:iso,reason:'临界点尚未完全隔离。'};
  const mult=(p,r)=>isZeroPoly(p)?null:r.exact?count(p,r.lower,r.upper):count(p,r.lower,r.upper)-count(p,r.lower,r.lower);
  const roots=iso.roots.map((r,i)=>{
   const domainOrder=mult(D,r),aOrder=mult(A,r),bOrder=mult(B,r),dOrder=mult(d,r);
   if(!(domainOrder||aOrder||bOrder))throw Error('联合临界根复核失败。');
   return {id:i+1,isolation:r,domainOrder,firstNumeratorOrder:aOrder,secondNumeratorOrder:bOrder,reducedDenominatorOrder:dOrder,defined:domainOrder===0};
  });
  const right=p=>isZeroPoly(p)?0:sgn(p.at(-1));
  let a=right(A),b=right(B),c=right(d),intervals=Array(roots.length+1);
  for(let i=roots.length;i>=0;i--){
   intervals[i]={leftRoot:i||null,rightRoot:i<roots.length?i+1:null,firstDerivativeSign:a,secondDerivativeSign:b*c,monotonicity:a>0?'increasing':a<0?'decreasing':'constant',concavity:b*c>0?'convex':b*c<0?'concave':'zero-second-derivative'};
   if(i){const r=roots[i-1];if(r.firstNumeratorOrder%2)a=-a;if(r.secondNumeratorOrder%2)b=-b;if(r.reducedDenominatorOrder%2)c=-c;}
  }
  const left=p=>right(p)*((p.length-1)%2?-1:1);
  if(a!==left(A)||b!==left(B)||c!==left(d))throw Error('导数无穷远符号复核失败。');
  const points=roots.map((r,i)=>{
   const l=intervals[i],u=intervals[i+1],classification=[];
   if(!r.defined)classification.push(r.reducedDenominatorOrder?'pole':'removable-hole');
   else {
    if(r.firstNumeratorOrder){classification.push('stationary');if(l.firstDerivativeSign>0&&u.firstDerivativeSign<0)classification.push('strict-local-maximum');else if(l.firstDerivativeSign<0&&u.firstDerivativeSign>0)classification.push('strict-local-minimum');}
    if(l.secondDerivativeSign*u.secondDerivativeSign<0)classification.push('inflection');
   }
   const value=r.defined?(r.isolation.exact?{kind:'rational',value:fmt(div(evaluatePoly(n,internal(r.isolation.lower)),evaluatePoly(d,internal(r.isolation.lower))))}:{kind:'algebraic-evaluation',rootId:r.id,numerator:wire(n),denominator:wire(d)}):null;
   return {...r,classification,value};
  });
  return {kind:'exact-rational-function-analysis',...base,firstDerivative:{numerator:wire(A),denominatorPower:2,denominatorBase:wire(d)},secondDerivative:{numerator:wire(B),denominatorPower:3,denominatorBase:wire(d)},points,intervals,certificate:{jointIsolationComplete:true,infinityParityVerified:true,domainPreserved:true},scope:'开区间以真实代数根编号为端点；空左/右端为负/正无穷；只判定严格局部极值和凹凸变化，常值函数不列出无穷多个驻点。'};
 }
 if(task.op!=='rational_function_definite_integral')throw Error('未知有理函数分析操作。');
 const maxPanels=task.maxPanels;if(!Number.isSafeInteger(maxPanels)||maxPanels<1||maxPanels>256||(maxPanels&(maxPanels-1)))throw Error('maxPanels 须为1–256的2的幂。');
 let lo=read(task.lower),hi=read(task.upper),orientation=1;if(cmp(lo,hi)>0){[lo,hi]=[hi,lo];orientation=-1}
 const loS=fmt(lo),hiS=fmt(hi),poles=count(d,loS,hiS),excluded=count(D,loS,hiS);
 const meta={...base,lower:task.lower,upper:task.upper,orientation,excludedPointMultiplicity:excluded,nonremovablePoleMultiplicity:poles};
 if(cmp(lo,hi)===0){if(excluded)throw Error('退化积分区间的端点不在定义域。');return {kind:'exact-rational-definite-integral',...meta,value:'0',certificate:{degenerateInterval:true}}}
 if(poles)return {kind:'divergent-improper-integral',...meta,scope:'约分后分母在闭区间内存在真实极点；普通反常积分不收敛，不将柯西主值当作积分值。',certificate:{nonremovablePoleVerified:true}};
 const extendScope=excluded?'原始可去间断点采用连续延拓，积分为相应收敛反常积分。':'原函数在闭区间连续。';
 if(d.length===1){
  const p=[zero(),...n.map((c,i)=>div(c,rat(BigInt(i+1))))],value=mul(add(evaluatePoly(p,hi),neg(evaluatePoly(p,lo))),rat(BigInt(orientation)));
  return {kind:'exact-rational-definite-integral',...meta,value:fmt(value),scope:extendScope,certificate:{polynomialAntiderivative:true,noPoleVerified:true}};
 }
 // Interval Horner and interval midpoint rule. For panel length w,
 // |I-w f(mid)| <= w³ sup|f''|/24.
 const ia=(a,b)=>[add(a[0],b[0]),add(a[1],b[1])],ineg=a=>[neg(a[1]),neg(a[0])];
 const im=(a,b)=>{const x=[mul(a[0],b[0]),mul(a[0],b[1]),mul(a[1],b[0]),mul(a[1],b[1])].sort(cmp);return [x[0],x[3]]};
 const id=(a,b)=>{if(sgn(b[0])<=0&&sgn(b[1])>=0)return null;return im(a,[div(rat(1n),b[1]),div(rat(1n),b[0])])};
 const ih=(p,x)=>p.reduceRight((a,c)=>ia(im(a,x),[c,c]),[zero(),zero()]);
 const A=pAdd(pMul(der(n),d),scale(pMul(n,der(d)),rat(-1n))),B=pAdd(pMul(der(A),d),scale(pMul(A,der(d)),rat(-2n)));
 const scaleBits=bits+16,S=2n**BigInt(scaleBits),target=rat(1n,2n**BigInt(bits));
 const floor=x=>{const a=x[0]*S,b=x[1],q=a/b;return a<0n&&a%b?q-1n:q},ceil=x=>-floor(neg(x));
 const width=add(hi,neg(lo));let best=null;
 for(let panels=1;panels<=maxPanels;panels*=2){
  const w=div(width,rat(BigInt(panels)));let lower=0n,upper=0n,ok=true;
  for(let i=0;i<panels;i++){
   const a=add(lo,mul(w,rat(BigInt(i)))),b=add(a,w),x=[a,b],di=ih(d,x);
   if(sgn(di[0])<=0&&sgn(di[1])>=0){ok=false;break}
   const cube=im(im(di,di),di),f2=id(ih(B,x),cube);if(!f2){ok=false;break}
   const m=div(add(a,b),rat(2n)),center=mul(w,div(evaluatePoly(n,m),evaluatePoly(d,m))),bound=cmp(abs(f2[0]),abs(f2[1]))>0?abs(f2[0]):abs(f2[1]);
   const error=div(mul(mul(mul(w,w),w),bound),rat(24n));
   lower+=floor(add(center,neg(error)));upper+=ceil(add(center,error));
  }
  if(!ok)continue;
  if(orientation<0)[lower,upper]=[-upper,-lower];
  // Intersect successive certified enclosures rather than discarding a tighter bound.
  if(best){if(lower<best.lower)lower=best.lower;if(upper>best.upper)upper=best.upper}
  if(lower>upper)throw Error('积分包围交集为空，复核失败。');
  best={lower,upper,panels};
  if(cmp(rat(upper-lower,S),target)<=0)break;
 }
 if(!best)return {kind:'unresolved',...meta,scope:extendScope,reason:'区间算术未能排除子区间分母含零，未产生严格包围。'};
 const enclosure={lower:fmt(rat(best.lower,S)),upper:fmt(rat(best.upper,S)),width:fmt(rat(best.upper-best.lower,S))},met=cmp(rat(best.upper-best.lower,S),target)<=0;
 return {kind:met?'certified-rational-definite-integral':'unresolved',...meta,enclosure,panels:best.panels,targetWidth:fmt(target),certificate:{noPoleVerified:true,intervalMidpointErrorVerified:true,outwardRounding:true,targetReached:met},scope:extendScope+' 返回严格有理包围而非精确超越数；精度不足仍保留有效包围。'};
}
