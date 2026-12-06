// Exact rational function calculus with original-domain preservation.
export function rationalCalculus(task,numerator,denominator,roots){
 const abs=n=>n<0n?-n:n;
 const gcd=(a,b)=>{a=abs(a);b=abs(b);while(b)[a,b]=[b,a%b];return a};
 const rat=(a,b=1n)=>{if(!b)throw Error('分母不能为零。');if(b<0n){a=-a;b=-b}const g=gcd(a,b);a/=g;b/=g;if(abs(a).toString().length>4096||b.toString().length>4096)throw Error('有理计算资源超限。');return [a,b]};
 const read=(s,internal=false)=>{if(typeof s!=='string'||!(internal?/^[+-]?\d{1,4096}(?:\/[+-]?\d{1,4096})?$/:/^[+-]?\d{1,60}(?:\/[+-]?\d{1,60})?$/).test(s))throw Error('须输入有理数字符串。');const [a,b='1']=s.split('/');return rat(BigInt(a),BigInt(b))};
 const fmt=([a,b])=>b===1n?String(a):a+'/'+b;
 const zero=()=>rat(0n),one=()=>rat(1n),add=(a,b)=>rat(a[0]*b[1]+b[0]*a[1],a[1]*b[1]),neg=a=>[-a[0],a[1]],mul=(a,b)=>rat(a[0]*b[0],a[1]*b[1]),div=(a,b)=>rat(a[0]*b[1],a[1]*b[0]);
 const trim=p=>{while(p.length>1&&!p.at(-1)[0])p.pop();return p};
 const isZero=p=>p.length===1&&!p[0][0];
 const same=(a,b)=>a.length===b.length&&a.every((x,i)=>fmt(x)===fmt(b[i]));
 const pa=(a,b)=>trim(Array.from({length:Math.max(a.length,b.length)},(_,i)=>add(a[i]??zero(),b[i]??zero())));
 const pm=(a,b)=>{if(isZero(a)||isZero(b))return [zero()];if(a.length+b.length-2>64)throw Error('派生多项式次数超限。');const r=Array.from({length:a.length+b.length-1},zero);for(let i=0;i<a.length;i++)for(let j=0;j<b.length;j++)r[i+j]=add(r[i+j],mul(a[i],b[j]));return trim(r)};
 const pd=p=>p.length===1?[zero()]:p.slice(1).map((a,i)=>mul(a,rat(BigInt(i+1))));
 const ev=(p,x)=>p.reduceRight((s,c)=>add(mul(s,x),c),zero());
 const dm=(a,b)=>{if(isZero(b))throw Error('零多项式除式。');let r=a.slice(),q=Array.from({length:Math.max(1,a.length-b.length+1)},zero);while(!isZero(r)&&r.length>=b.length){const k=r.length-b.length,c=div(r.at(-1),b.at(-1));q[k]=c;for(let j=0;j<b.length;j++)r[k+j]=add(r[k+j],neg(mul(c,b[j])));trim(r)}return [trim(q),r]};
 const monic=p=>p.map(x=>div(x,p.at(-1)));
 const pg=(a,b)=>{while(!isZero(b))[a,b]=[b,dm(a,b)[1]];return monic(a)};
 const normalize=(a,b)=>{const g=pg(a,b),[u,r]=dm(a,g),[v,s]=dm(b,g);if(!isZero(r)||!isZero(s)||!same(pm(u,g),a)||!same(pm(v,g),b))throw Error('约分恒等式复核失败。');const k=v.at(-1),n=u.map(x=>div(x,k)),d=v.map(x=>div(x,k));if(!same(pm(n,b),pm(a,d)))throw Error('有理函数交叉乘积复核失败。');return {n,d,g}};
 const N=trim(Array.from(numerator,x=>read(x,true))),D=trim(Array.from(denominator,x=>read(x,true)));
 if(isZero(D))throw Error('原始分母不能为零多项式。');
 if(N.length+D.length-2>16)throw Error('原始分子分母总次数最多16。');
 const f=normalize(N,D),wire=p=>p.map(fmt),pair=(n,d)=>({numerator:wire(n),denominator:wire(d)});
 const scope='原始定义域为原分母非零的实数；约分及求导不恢复被排除点。仅处理有理系数一元有理函数。';
 const base={original:pair(N,D),reduced:pair(f.n,f.d),cancelledFactor:wire(f.g),domain:{excludedZerosOf:wire(D)},scope};
 const certificate={reductionIdentityVerified:true};
 if(task.op==='rational_function_simplify')return {kind:'exact-rational-function',...base,certificate};
 if(task.op==='rational_function_derivative'){
  const order=task.order;if(!Number.isSafeInteger(order)||order<1||order>3)throw Error('导数阶数须为1至3。');
  let n=f.n,d=f.d;const stages=[];
  for(let i=1;i<=order;i++){const u=pa(pm(pd(n),d),pm(n,pd(d)).map(neg)),v=pm(d,d),z=normalize(u,v);n=z.n;d=z.d;stages.push({order:i,...pair(n,d)});}
  return {kind:'exact-rational-derivative',...base,order,derivative:pair(n,d),stages,certificate:{...certificate,quotientRuleIdentitiesVerified:true}};
 }
 const sign=x=>x[0]<0n?-1:x[0]>0n?1:0;
 const finite=x=>({kind:'finite',value:fmt(x)}),infinite=s=>({kind:s<0?'negative-infinity':'positive-infinity'}),equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const local=(p,x)=>{let k=0;while(!isZero(p)&&!ev(p,x)[0]){p=pd(p);k++}return {order:isZero(p)?null:k,coefficient:ev(p,x)}};
 const atFinite=x=>{
  const a=local(f.n,x),b=local(f.d,x);
  let left,right;
  if(a.order===null||a.order>b.order)left=right=finite(zero());
  else if(a.order===b.order)left=right=finite(div(a.coefficient,b.coefficient));
  else {const s=sign(a.coefficient)*sign(b.coefficient),k=b.order-a.order;right=infinite(s);left=infinite(k%2?-s:s)}
  const defined=!!ev(D,x)[0];
  return {left,right,twoSided:equal(left,right)?left:{kind:'does-not-exist'},defined,valueAtPoint:defined?fmt(div(ev(N,x),ev(D,x))):null};
 };
 const atInfinity=direction=>{if(isZero(f.n))return finite(zero());const k=f.n.length-f.d.length,c=div(f.n.at(-1),f.d.at(-1));return k<0?finite(zero()):k===0?finite(c):infinite(sign(c)*(direction<0&&k%2?-1:1))};
 if(task.op==='rational_function_limit'){
  if(task.point==='positive-infinity'||task.point==='negative-infinity')return {kind:'exact-rational-limit',...base,point:task.point,limit:atInfinity(task.point==='positive-infinity'?1:-1),certificate};
  const x=read(task.point);return {kind:'exact-rational-limit',...base,point:fmt(x),...atFinite(x),certificate:{...certificate,localVanishingOrdersVerified:true}};
 }
 if(task.op!=='rational_function_asymptotes')throw Error('未知有理函数操作。');
 const bits=task.bits;if(!Number.isSafeInteger(bits)||bits<1||bits>32)throw Error('隔离精度须为1至32位。');
 const [q,rem]=dm(f.n,f.d);if(!same(pa(pm(q,f.d),rem),f.n))throw Error('渐近多项式恒等式复核失败。');
 const isolation=roots({op:'polynomial_real_root_isolation',bits},wire(D),true);
 const asymptote={kind:q.length===1?'horizontal':q.length===2?'oblique':'polynomial',coefficients:wire(q),identity:isZero(rem)};
 const common={...base,atNegativeInfinity:atInfinity(-1),atPositiveInfinity:atInfinity(1),asymptote,certificate:{...certificate,divisionIdentityVerified:true,denominatorIsolationComplete:isolation.certificate.complete}};
 if(!isolation.certificate.complete)return {kind:'unresolved',...common,rootIsolation:isolation};
 const count=(p,r)=>{if(p.length===1)return 0;const c=(lower,upper)=>roots({op:'polynomial_real_root_count',lower,upper},wire(p),true).rootsWithMultiplicity;return r.exact?c(r.lower,r.upper):c(r.lower,r.upper)-c(r.lower,r.lower)};
 const points=isolation.roots.map((r,i)=>{
  const poleOrder=count(f.d,r),cancelledOrder=count(f.g,r);
  if(poleOrder+cancelledOrder!==r.rootsWithMultiplicity)throw Error('间断点重数复核失败。');
  return {id:i+1,isolation:r,classification:poleOrder?'pole':'removable-hole',poleOrder,cancelledOrder,...(r.exact?{localLimit:atFinite(read(r.lower,true))}:poleOrder?{}:{extensionValue:{kind:'algebraic-evaluation',...pair(f.n,f.d),rootId:i+1}})};
 });
 return {kind:'exact-rational-asymptotes',...common,discontinuities:points,verticalAsymptoteRootIds:points.filter(p=>p.poleOrder).map(p=>p.id)};
}
