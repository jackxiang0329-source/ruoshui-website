// Exact sign partition and inequality solution over the original real domain.
export function signAnalysis(task,numerator,denominator,product,computeRoots){
 const nZero=numerator.length===1&&numerator[0]==='0',dZero=denominator.length===1&&denominator[0]==='0';
 if(dZero)throw Error('分母为零多项式，定义域为空。');
 const bits=task.bits;if(!Number.isSafeInteger(bits)||bits<1||bits>32)throw Error('隔离精度须为1至32位。');
 const chart=task.op==='polynomial_sign_chart';
 if(!chart&&!['lt','le','eq','ne','ge','gt'].includes(task.relation))throw Error('关系须为 lt/le/eq/ne/ge/gt。');
 const scope='在原始表达式的实数定义域上严格判定；根端点由编号引用，不使用近似区间端点替代真实代数根。分母零点始终排除，即使可约分。';
 const isolation=computeRoots({op:'polynomial_real_root_isolation',bits},product,true);
 if(!isolation.certificate.complete)return {kind:'unresolved',rootIsolation:isolation,scope,reason:'根簇尚未完全隔离，不能输出完整符号表或解集。'};
 const leadingSign=p=>p.at(-1).startsWith('-')?-1:1;
 const multiplicity=(p,r)=>{
  if(p.length===1)return 0;
  const count=(lower,upper)=>computeRoots({op:'polynomial_real_root_count',lower,upper},p,true).rootsWithMultiplicity;
  return r.exact?count(r.lower,r.upper):count(r.lower,r.upper)-count(r.lower,r.lower);
 };
 const roots=isolation.roots.map((r,i)=>{
  const numeratorMultiplicity=nZero?null:multiplicity(numerator,r),denominatorMultiplicity=multiplicity(denominator,r);
  if((numeratorMultiplicity??0)+denominatorMultiplicity!==r.rootsWithMultiplicity)throw Error('分子分母根重数与联合隔离不一致。');
  return {id:i+1,isolation:r,numeratorMultiplicity,denominatorMultiplicity,defined:denominatorMultiplicity===0,sign:denominatorMultiplicity?null:0,classification:denominatorMultiplicity?(nZero||numeratorMultiplicity>=denominatorMultiplicity?'removable-hole':'pole'):'zero'};
 });
 let s=nZero?0:leadingSign(numerator)*leadingSign(denominator);
 const intervals=Array(roots.length+1);
 for(let i=roots.length;i>=0;i--){
  intervals[i]={leftRoot:i?i:null,rightRoot:i<roots.length?i+1:null,sign:s,leftClosed:false,rightClosed:false};
  if(i&&((roots[i-1].numeratorMultiplicity??0)+roots[i-1].denominatorMultiplicity)%2)s=-s;
 }
 const expected=nZero?0:leadingSign(numerator)*leadingSign(denominator)*((numerator.length+denominator.length-2)%2?-1:1);
 if(s!==expected)throw Error('无穷远处符号奇偶性复核失败。');
 const accept=s=>s!==null&&({lt:s<0,le:s<=0,eq:s===0,ne:s!==0,ge:s>=0,gt:s>0})[task.relation];
 // Atomic open intervals and singletons form a disjoint exact partition. Merge only across included roots.
 let solution=null;
 if(!chart){
  solution=[];let active=null;
  const push=()=>{if(active){solution.push(active);active=null}};
  for(let i=0;i<intervals.length;i++){
   const cell=intervals[i];
   if(accept(cell.sign)){if(active){active.rightRoot=cell.rightRoot;active.rightClosed=false}else active={leftRoot:cell.leftRoot,rightRoot:cell.rightRoot,leftClosed:false,rightClosed:false}}else push();
   if(i<roots.length){
    if(accept(roots[i].sign)){if(active){active.rightRoot=i+1;active.rightClosed=true}else active={leftRoot:i+1,rightRoot:i+1,leftClosed:true,rightClosed:true}}
    else push();
   }
  }
  push();
 }
 return {kind:chart?'exact-polynomial-sign-chart':'exact-rational-inequality',relation:chart?null:task.relation,numeratorIdenticallyZero:nZero,roots,intervals,solution,domain:{excludedRootIds:roots.filter(r=>!r.defined).map(r=>r.id)},certificate:{rootIsolationComplete:true,multiplicitiesVerified:true,infinityParityVerified:true},scope:'null 左端为负无穷、null 右端为正无穷。'+scope};
}
