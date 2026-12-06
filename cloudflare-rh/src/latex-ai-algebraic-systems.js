// Exact resultants, discriminants and bounded shape-position algebraic systems.
export function algebraicResultant(task,f,g,h){
 const {rat,add,neg,mul,div,fmt,zero,pDivmod,isZeroPoly,pGcd}=h;
 if(isZeroPoly(f)||isZeroPoly(g))throw Error('零多项式不适用于此结式约定。');
 const m=f.length-1,n=g.length-1;
 if(m+n>32)throw Error('Sylvester 矩阵阶数最多32。');
 const pow=(a,k)=>rat(a[0]**BigInt(k),a[1]**BigInt(k));
 const euclid=(a,b)=>{
  const m=a.length-1,n=b.length-1;
  if(n===0)return pow(b[0],m);
  if(m===0)return pow(a[0],n);
  const r=pDivmod(a,b)[1];if(isZeroPoly(r))return zero();
  const v=mul(pow(b.at(-1),m-r.length+1),euclid(b,r));
  return m*n%2?neg(v):v;
 };
 const size=m+n,A=Array.from({length:size},()=>Array.from({length:size},zero));
 for(let i=0;i<n;i++)for(let j=0;j<=m;j++)A[i][i+j]=f[m-j];
 for(let i=0;i<m;i++)for(let j=0;j<=n;j++)A[n+i][i+j]=g[n-j];
 let det=rat(1n);
 for(let i=0;i<size;i++){
  const j=A.findIndex((r,k)=>k>=i&&r[i][0]!==0n);
  if(j<0){det=zero();break}
  if(j!==i){[A[i],A[j]]=[A[j],A[i]];det=neg(det)}
  const pivot=A[i][i];det=mul(det,pivot);
  for(let k=i+1;k<size;k++){if(!A[k][i][0])continue;const t=div(A[k][i],pivot);for(let l=i+1;l<size;l++)A[k][l]=add(A[k][l],neg(mul(t,A[i][l])));A[k][i]=zero()}
 }
 const res=euclid(f,g);if(fmt(res)!==fmt(det))throw Error('结式两种算法结果不一致。');
 const gcd=pGcd(f,g)[0];if((gcd.length>1)!==(!res[0]))throw Error('结式与最大公因式判据不一致。');
 const base={resultant:fmt(res),degrees:[m,n],commonFactor:gcd.map(fmt),commonRootOverAlgebraicClosure:gcd.length>1,certificate:{sylvesterDeterminantVerified:true,euclideanRecurrenceVerified:true,gcdCriterionVerified:true}};
 if(task.op==='polynomial_discriminant'){const d=div(m*(m-1)/2%2?neg(res):res,f.at(-1));return {kind:'exact-polynomial-discriminant',...base,discriminant:fmt(d),multipleRoot:!d[0]}}
 return {kind:'exact-polynomial-resultant',...base};
}
export function zeroDimensional(task,h){
 const {rat,add,neg,mul,div,fmt,zero,mvRead,groebner,pAdd,pMul,pDivmod,polyEqual,realRoots,trimPoly}=h;
 const variables=task.variables,n=mvRead({variables,terms:[]}).n;
 if(!Number.isSafeInteger(task.bits)||task.bits<1||task.bits>32)throw Error('根隔离精度须为1–32位。');
 const G=groebner({op:'groebner_basis',variables,generators:task.generators,order:'lex'},h);
 if(G.kind==='unresolved')return G;
 const base={variables:[...variables],groebnerBasis:G.basis,certificate:{groebnerVerified:true},scope:'零维指复代数闭包上的有限代数簇；仅形状位置的字典序基返回完整实解，以代数根和坐标多项式表示，不用近似值替代精确解。'};
 if(G.unitIdeal)return {kind:'exact-polynomial-system',...base,dimension:null,unitIdeal:true,quotientDimension:0,solutions:[],certificate:{...base.certificate,complete:true}};
 const leading=G.basis.map(g=>g.terms[0].powers);
 const bounds=variables.map((_,i)=>Math.min(Infinity,...leading.filter(p=>p[i]>0&&p.every((v,j)=>j===i||v===0)).map(p=>p[i])));
 if(bounds.some(v=>!Number.isFinite(v)))return {kind:'exact-ideal-dimension-classification',...base,zeroDimensional:false,reason:'首项理想缺少某变量的纯幂，理想为正维；不枚举有限解。'};
 let count=0,visited=0;const countStandard=(i,p)=>{if(++visited>100000)throw Error('标准单项式枚举超过预算。');if(i===n){if(!leading.some(q=>q.every((v,j)=>v<=p[j])))count++;return}for(let j=0;j<bounds[i];j++)countStandard(i+1,[...p,j])};
 if(bounds.reduce((s,v)=>s*v,1)>65536)return {kind:'unresolved',...base,zeroDimensional:true,reason:'标准单项式枚举超过预算。'};
 countStandard(0,[]);
 const shape=G.basis.find(g=>g.terms.every(t=>t.powers.slice(0,-1).every(v=>v===0)));
 if(!shape)return {kind:'unresolved',...base,zeroDimensional:true,quotientDimension:count,reason:'缺少末变量消元多项式。'};
 const readInternal=s=>{const [a,b='1']=s.split('/');return rat(BigInt(a),BigInt(b))};
 const poly=terms=>{const p=Array.from({length:1+Math.max(0,...terms.map(t=>t.powers[n-1]))},zero);for(const t of terms)p[t.powers[n-1]]=add(p[t.powers[n-1]],readInternal(t.coefficient));return trimPoly(p)};
 const eliminant=poly(shape.terms),coordinates=[];
 if(eliminant.length-1!==count||eliminant.length>17)return {kind:'unresolved',...base,zeroDimensional:true,quotientDimension:count,eliminant:eliminant.map(fmt),reason:'非形状位置或消元次数超过16，不能将末变量根直接视为全部解。'};
 for(let i=0;i<n-1;i++){
  const row=G.basis.find(g=>g.terms[0].coefficient==='1'&&g.terms[0].powers.every((p,j)=>p===(i===j?1:0))&&g.terms.slice(1).every(t=>t.powers.slice(0,-1).every(p=>p===0)));
  if(!row)return {kind:'unresolved',...base,zeroDimensional:true,quotientDimension:count,reason:'字典序基不满足形状位置。'};
  coordinates.push(poly(row.terms.slice(1)).map(neg));
 }
 coordinates.push([zero(),rat(1n)]);
 const mod=p=>pDivmod(p,eliminant)[1];
 const power=(p,k)=>{let r=[rat(1n)];while(k){if(k%2)r=mod(pMul(r,p));k=Math.floor(k/2);if(k)p=mod(pMul(p,p))}return r};
 const substitute=terms=>{let sum=[zero()];for(const t of terms){let p=[t.coefficient];for(let j=0;j<n;j++)p=mod(pMul(p,power(coordinates[j],t.powers[j])));sum=mod(pAdd(sum,p))}return sum};
 for(const terms of task.generators)if(!polyEqual(substitute(mvRead({variables,terms}).terms),[zero()]))throw Error('形状位置回代模消元多项式复核失败。');
 const isolation=realRoots({op:'polynomial_real_root_isolation',bits:task.bits},eliminant.map(fmt),true);
 const common={...base,zeroDimensional:true,dimension:0,quotientDimension:count,eliminant:eliminant.map(fmt),parameter: variables[n-1],coordinatePolynomials:coordinates.map(p=>p.map(fmt)),certificate:{...base.certificate,standardMonomialsCountVerified:true,substitutionModuloEliminantVerified:true,complete:isolation.certificate.complete},rootIsolation:isolation};
 if(!isolation.certificate.complete)return {kind:'unresolved',...common,reason:'实根尚未全部隔离。'};
 return {kind:'exact-polynomial-system',...common,solutions:isolation.roots.map((r,i)=>({id:i+1,parameterRoot:r,coordinatePolynomials:coordinates.map(p=>p.map(fmt))})),realSolutionCount:isolation.distinctRoots,complexSolutionsWithMultiplicity:count};
}
