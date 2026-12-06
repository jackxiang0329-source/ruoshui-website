// Exact bounded partial fractions and rational antiderivatives.
export function rationalIntegral(task,N,D,h){
 const {rat,add,neg,mul,div,fmt,zero,trimPoly,pAdd,pMul,pPower,pDivmod,pGcd,exactQuotient,polyEqual,isZeroPoly,reduceRows,rationalRoots,formatPolyRat,readPolynomialOperand}=h;
 if(isZeroPoly(D))throw Error('分母不能为零多项式。');
 if(N.length+D.length-2>16)throw Error('分子分母总次数最多16。');
 const one=[rat(1n)],wire=p=>p.map(fmt),scale=(p,c)=>trimPoly(p.map(v=>mul(v,c))),der=p=>p.length===1?[zero()]:p.slice(1).map((v,i)=>mul(v,rat(BigInt(i+1))));
 const [g]=pGcd(N,D),rawN=exactQuotient(N,g),rawD=exactQuotient(D,g),n=scale(rawN,div(rat(1n),rawD.at(-1))),d=scale(rawD,div(rat(1n),rawD.at(-1)));
 if(!polyEqual(pMul(n,D),pMul(N,d)))throw Error('约分交叉乘积复核失败。');
 const [q,r]=pDivmod(n,d);
 const base={original:{numerator:wire(N),denominator:wire(D)},reduced:{numerator:wire(n),denominator:wire(d)},domain:{excludedZerosOf:wire(D)},polynomialPart:wire(q),scope:'保留原始定义域；不定积分在定义域各连通区间上分别成立，积分常数可不同。仅支持有理系数一次及非退化二次因子。'};
 const factors=[];
 const normalize=p=>scale(p,div(rat(1n),p.at(-1)));
 const delta=p=>add(p[0],neg(div(mul(p[1],p[1]),rat(4n))));
 const validFactor=p=>p.length===2||p.length===3&&delta(p)[0]!==0n;
 const unresolved=(res,reason)=>({kind:'unresolved',...base,remainingCoefficients:wire(res),knownFactors:factors.map(f=>({polynomial:wire(f.p),power:f.power})),reason});
 if(Object.hasOwn(task,'factors')){
  if(!Array.isArray(task.factors)||task.factors.length>16)throw Error('因子清单最多16项。');
  for(const f of task.factors){
   if(!f||typeof f!=='object'||Array.isArray(f)||Object.keys(f).length!==2||!Object.hasOwn(f,'polynomial')||!Number.isSafeInteger(f.power)||f.power<1||f.power>16)throw Error('因子参数无效。');
   const p=readPolynomialOperand(f.polynomial);
   if(isZeroPoly(p)||!validFactor(normalize(p)))throw Error('因子须为一次或非退化二次多项式。');
   factors.push({p:normalize(p),power:f.power});
  }
 }else if(d.length>1){
  const spectrum=rationalRoots(d);
  for(const f of spectrum.roots)factors.push({p:[neg(f.value),rat(1n)],power:f.multiplicity});
  // Yun square-free decomposition of the residual: quadratic blocks of different
  // multiplicities are handled automatically; larger blocks require supplied factors.
  let v=normalize(spectrum.residual);
  if(v.length>1){
   let c=pGcd(v,der(v))[0],w=exactQuotient(v,c),power=1;
   while(w.length>1){
    const y=pGcd(w,c)[0],z=exactQuotient(w,y);
    if(z.length>1){if(!validFactor(z))return unresolved(spectrum.residual,'剩余平方自由因子次数超过2；请提供经过乘积核验的一次/二次因子清单。');factors.push({p:normalize(z),power})}
    w=y;c=exactQuotient(c,y);power++;
    if(power>17)throw Error('平方自由分解次数超限。');
   }
   if(c.length>1)throw Error('平方自由分解不完整。');
  }
 }
 let factorProduct=one;
 for(let i=0;i<factors.length;i++){
  const f=factors[i];
  if(factors.slice(0,i).some(v=>pGcd(v.p,f.p)[0].length!==1))throw Error('因子必须两两互素。');
  if(factorProduct.length-1+(f.p.length-1)*f.power>d.length-1)throw Error('因子总次数超出约分后的分母。');
  factorProduct=pMul(factorProduct,pPower(f.p,f.power));
 }
 if(!polyEqual(factorProduct,d))throw Error('因子乘积不等于约分后的首一分母。');
 const columns=[],locations=[],degree=d.length-1;
 for(let i=0;i<factors.length;i++){
  const {p,power}=factors[i];let v=d;
  for(let j=1;j<=power;j++){
   v=exactQuotient(v,p);
   for(let k=0;k<p.length-1;k++){columns.push([...Array.from({length:k},zero),...v]);locations.push({i,j,k})}
  }
 }
 if(columns.length!==degree)throw Error('部分分式基底维数错误。');
 const system=Array.from({length:degree},(_,i)=>[...columns.map(c=>c[i]??zero()),r[i]??zero()]);
 if(reduceRows(system,degree).length!==degree)throw Error('部分分式基底不独立。');
 let reconstructed=[zero()];const fractions=factors.map(({p,power})=>({p,power,nums:Array.from({length:power},()=>Array.from({length:p.length-1},zero))}));
 for(let k=0;k<columns.length;k++){
  const c=system[k][degree],{i,j,k:l}=locations[k];fractions[i].nums[j-1][l]=c;reconstructed=pAdd(reconstructed,scale(columns[k],c));
 }
 if(!polyEqual(reconstructed,r)||!polyEqual(pAdd(pMul(q,d),reconstructed),n))throw Error('部分分式重构失败。');
 const decomposition=fractions.map(({p,power,nums})=>({factor:wire(p),power,numerators:nums.map(v=>wire(trimPoly(v.slice())))}));
 const result={...base,decomposition,certificate:{reductionVerified:true,factorizationVerified:true,partialFractionReconstructionVerified:true}};
 if(task.op==='rational_function_partial_fractions')return {kind:'exact-partial-fractions',...result};
 if(task.op!=='rational_function_integral')throw Error('未知有理函数积分操作。');
 const terms=[],poly=[zero(),...q.map((v,i)=>div(v,rat(BigInt(i+1))))];let derivative=pMul(der(poly),d);
 const addDerivative=(u,v)=>{derivative=pAdd(derivative,pMul(u,exactQuotient(d,v)))};
 const texRat=c=>c[1]===1n?String(c[0]):'\\frac{'+c[0]+'}{'+c[1]+'}';
 const factorTex=p=>'\\left('+formatPolyRat(p)+'\\right)';
 const rationalTerm=(u,p,j)=>{
  if(isZeroPoly(u))return;
  terms.push({kind:'rational',numerator:wire(u),factor:wire(p),power:j,latex:'\\frac{'+formatPolyRat(u)+'}{'+factorTex(p)+'^{'+j+'}}'});
  const v=pPower(p,j+1),num=pAdd(pMul(der(u),p),scale(pMul(u,der(p)),rat(-BigInt(j))));addDerivative(num,v);
 };
 const logTerm=(c,p)=>{
  if(!c[0])return;
  terms.push({kind:'log-absolute',coefficient:fmt(c),factor:wire(p),latex:texRat(c)+'\\ln\\left|'+formatPolyRat(p)+'\\right|'});
  addDerivative(scale(der(p),c),p);
 };
 const quadBase=(c,p)=>{
  if(!c[0])return;
  const e=delta(p),t=formatPolyRat([div(p[1],rat(2n)),rat(1n)]),positive=e[0]>0n,s='\\sqrt{'+texRat(positive?e:neg(e))+'}';
  const latex=positive?'\\frac{'+texRat(c)+'}{'+s+'}\\arctan\\left(\\frac{'+t+'}{'+s+'}\\right)':'\\frac{'+texRat(c)+'}{2'+s+'}\\ln\\left|\\frac{'+t+'-'+s+'}{'+t+'+'+s+'}\\right|';
  terms.push({kind:positive?'quadratic-arctangent':'quadratic-log-ratio',coefficient:fmt(c),factor:wire(p),delta:fmt(e),latex});
  addDerivative([c],p);
 };
 for(const {p,nums} of fractions)for(let j=1;j<=nums.length;j++){
  const u=nums[j-1];
  if(p.length===2){
   const c=u[0];if(j===1)logTerm(c,p);else rationalTerm([div(c,rat(-BigInt(j-1)))],p,j-1);continue;
  }
  const a=div(u[1],rat(2n)),b=add(u[0],neg(mul(a,p[1])));
  if(j===1)logTerm(a,p);else rationalTerm([div(a,rat(-BigInt(j-1)))],p,j-1);
  let c=b;
  for(let k=j;k>=2&&c[0];k--){
   const denom=mul(rat(2n*BigInt(k-1)),delta(p));
   rationalTerm(scale([div(p[1],rat(2n)),rat(1n)],div(c,denom)),p,k-1);
   c=mul(c,div(rat(BigInt(2*k-3)),denom));
  }
  quadBase(c,p);
 }
 if(!polyEqual(derivative,n))throw Error('原函数导数反向重构失败。');
 const latex=[...(isZeroPoly(poly)?[]:[formatPolyRat(poly)]),...terms.map(t=>t.latex)].join('+').replaceAll('+-','-')||'0';
 return {kind:'exact-rational-antiderivative',...result,antiderivative:{polynomial:wire(poly),terms,latex:latex+'+C'},certificate:{...result.certificate,derivativeReconstructionVerified:true}};
}
