export function specialFunctions(task,h){
 const {rat,add,neg,mul,div,fmt,read}=h;
 const half=s=>{const a=read(s);if(2n*a[0]%a[1])throw Error('仅支持整数与半整数。');const k=2n*a[0]/a[1];if(k< -128n||k>256n)throw Error('参数范围 -64 至128。');return Number(k)};
 const gamma=k=>{if(k<=0&&k%2===0)return null;let c=rat(1n),piHalfPower=k%2===0?0:1,base=piHalfPower?1:2;for(let i=base;i<k;i+=2)c=mul(c,rat(BigInt(i),2n));for(let i=base-2;i>=k;i-=2)c=div(c,rat(BigInt(i),2n));return {c,piHalfPower}};
 const wire=v=>({coefficient:fmt(v.c),piHalfPower:v.piHalfPower,latex:fmt(v.c)+(v.piHalfPower===1?'\\sqrt{\\pi}':v.piHalfPower===2?'\\pi':'')});
 if(task.op==='special_gamma'){const k=half(task.x),r=gamma(k);return r?{kind:'exact-gamma',...wire(r),certificate:{recurrenceVerified:true},scope:'整数及半整数上的精确 Gamma 表达式。'}:{kind:'gamma-pole',point:task.x,scope:'Gamma 在非正整数处为极点，不返回有限数值。'}}
 if(task.op==='special_beta'){
  const a=half(task.a),b=half(task.b);if(a<=0||b<=0||a+b>256)throw Error('Beta 仅支持正整数与半整数，参数和最多128。');const u=gamma(a),v=gamma(b),w=gamma(a+b);
  return {kind:'exact-beta',...wire({c:div(mul(u.c,v.c),w.c),piHalfPower:u.piHalfPower+v.piHalfPower-w.piHalfPower}),certificate:{gammaIdentityApplied:true}};
 }
 if(task.op!=='certified_zeta')throw Error('未知特殊函数。');
 const s=task.s,digits=task.digits;if(!Number.isSafeInteger(s)||s<2||s>32||!Number.isSafeInteger(digits)||digits<1||digits>100)throw Error('Zeta 支持整数2–32及1–100位精度。');
 const S=10n**BigInt(digits+20),N=4*(digits+8),ceil=(a,b)=>a/b+(a%b?1n:0n);
 let lo=[],hi=[];for(let i=1;i<=N;i++){const d=BigInt(i)**BigInt(s);lo.push(S/d);hi.push(ceil(S,d))}
 let l=0n,u=0n,w=2n;
 // Euler transform of eta: each forward alternating difference lies in [0,1]
 // by the integral representation of k^(-s); tail <= 2^(-N).
 for(let k=0;k<N;k++){
  l+=lo[0]/w;u+=ceil(hi[0],w);
  const a=[],b=[];for(let j=0;j<lo.length-1;j++){const x=lo[j]-hi[j+1],y=hi[j]-lo[j+1];a.push(x<0n?0n:x);b.push(y>S?S:y);if(a.at(-1)>b.at(-1))throw Error('Eta 差分区间不一致。')}
  lo=a;hi=b;w*=2n;
 }
 u+=ceil(S,w/2n);
 const q=2n**BigInt(s-1);l=l*q/(q-1n);u=ceil(u*q,q-1n);
 const places=digits+2,T=10n**BigInt(places),unit=S/T; l/=unit;u=ceil(u,unit);
 const decimal=k=>{const v=k.toString().padStart(places+1,'0');return v.slice(0,-places)+'.'+v.slice(-places)};
 const met=u-l<=100n;
 return {kind:met?'certified-zeta':'unresolved',s,digits,enclosure:{lower:decimal(l),upper:decimal(u),width:decimal(u-l)},terms:N,certificate:{eulerTransformTailBound:true,nonnegativeDifferences:true,outwardRounding:true,targetWidthReached:met},scope:'整数 s>1；Euler 变换的 Eta 级数严格尾界，不适用于临界带或复参数。'};
}
export function finiteField(task){
 const read=s=>{if(typeof s!=='string'||!/^[-+]?\d{1,60}$/.test(s))throw Error('有限域系数须为整数字符串。');return BigInt(s)};
 const p=read(task.prime);if(p<2n||p>1000000n)throw Error('素数须在2至1000000之间。');for(let d=2n;d*d<=p;d++)if(p%d===0n)throw Error('模数必须为素数。');
 const mod=x=>((x%p)+p)%p,pow=(a,k)=>{let r=1n;while(k){if(k%2n)r=mod(r*a);a=mod(a*a);k/=2n}return r},inv=a=>{if(!a)throw Error('零不可逆。');return pow(a,p-2n)};
 const trim=a=>{while(a.length>1&&!a.at(-1))a.pop();return a},z=a=>a.length===1&&!a[0],eq=(a,b)=>a.length===b.length&&a.every((x,i)=>x===b[i]),wire=a=>a.map(String);
 const parse=a=>{if(!Array.isArray(a)||!a.length||a.length>33)throw Error('多项式系数1–33项。');return trim(Array.from(a,x=>mod(read(x))))};
 const add=(a,b)=>trim(Array.from({length:Math.max(a.length,b.length)},(_,i)=>mod((a[i]??0n)+(b[i]??0n)))),scale=(a,c)=>trim(a.map(x=>mod(x*c))),neg=a=>scale(a,-1n);
 const mul=(a,b)=>{if(a.length+b.length>130)throw Error('派生多项式次数超限。');let r=Array(a.length+b.length-1).fill(0n);for(let i=0;i<a.length;i++)for(let j=0;j<b.length;j++)r[i+j]=mod(r[i+j]+a[i]*b[j]);return trim(r)};
 const dm=(a,b)=>{if(z(b))throw Error('零多项式除式。');let r=a.slice(),q=Array(Math.max(1,a.length-b.length+1)).fill(0n),lc=inv(b.at(-1));while(!z(r)&&r.length>=b.length){const k=r.length-b.length,c=mod(r.at(-1)*lc);q[k]=c;for(let j=0;j<b.length;j++)r[k+j]=mod(r[k+j]-c*b[j]);trim(r)}return [trim(q),r]};
 const eg=(a,b)=>{let u=[1n],v=[0n],s=[0n],t=[1n];while(!z(b)){let [q,r]=dm(a,b);[a,b]=[b,r];[u,s]=[s,add(u,neg(mul(q,s)))];[v,t]=[t,add(v,neg(mul(q,t)))]}if(z(a))throw Error('两个零多项式无首一 gcd。');const c=inv(a.at(-1));return [scale(a,c),scale(u,c),scale(v,c)]};
 const base={prime:String(p),scope:'素域 F_p 上的精确多项式运算；不是整数多项式因式分解。'};
 if(task.op==='finite_field_gcd'){
  const a=parse(task.left),b=parse(task.right),[g,u,v]=eg(a,b);if(!eq(add(mul(u,a),mul(v,b)),g)||!z(dm(a,g)[1])||!z(dm(b,g)[1]))throw Error('Bézout 复核失败。');
  return {kind:'exact-finite-field-gcd',...base,gcd:wire(g),bezout:{left:wire(u),right:wire(v)},certificate:{bezoutVerified:true,divisibilityVerified:true}};
 }
 const f=parse(task.modulus);if(f.length<2)throw Error('模多项式须非恒定。');
 const reduce=a=>dm(a,f)[1],power=(a,k)=>{a=reduce(a);let r=[1n];while(k){if(k%2n)r=reduce(mul(r,a));k/=2n;if(k)a=reduce(mul(a,a))}return r};
 if(task.op==='finite_field_inverse'){
  const a=parse(task.polynomial),[g,u]=eg(a,f);if(g.length!==1)return {kind:'noninvertible',...base,gcd:wire(g)};
  const v=reduce(u);if(!eq(reduce(mul(a,v)),[1n]))throw Error('逆元复核失败。');return {kind:'exact-finite-field-inverse',...base,inverse:wire(v),certificate:{productModuloVerified:true}};
 }
 if(task.op==='finite_field_power'){const a=parse(task.polynomial),k=read(task.exponent);if(k<0n)throw Error('指数须非负。');return {kind:'exact-finite-field-power',...base,value:wire(power(a,k)),certificate:{binaryModularExponentiation:true}}}
 if(task.op!=='finite_field_irreducible')throw Error('未知有限域操作。');
 const n=f.length-1;if(n>16)throw Error('不可约判定最高16次。');const x=reduce([0n,1n]);let y=x,checks=[],irreducible=true;
 // Rabin: gcd(x^(p^i)-x,f)=1 for each prime divisor index n/q, plus x^(p^n)=x mod f.
 const indices=[];for(let q=2;q<=n;q++){if(n%q)continue;let prime=true;for(let j=2;j*j<=q;j++)if(q%j===0)prime=false;if(prime)indices.push(n/q)}
 for(let i=1;i<=n;i++){y=power(y,p);if(indices.includes(i)){const [g]=eg(add(y,neg(x)),f);checks.push({index:i,gcd:wire(g)});if(g.length!==1)irreducible=false}}
 const frobeniusIdentity=eq(y,x);irreducible=irreducible&&frobeniusIdentity;
 return {kind:'exact-finite-field-irreducibility',...base,irreducible,degree:n,certificate:{rabinCriterion:true,checks,frobeniusIdentity}};
}
export function certifiedRoot(task,h){
 const {rat,add,neg,mul,div,fmt,read,certifiedNumerics}=h;
 const digits=task.digits;if(!Number.isSafeInteger(digits)||digits<1||digits>30)throw Error('求根目标精度1–30位。');
 const fn=task.function;if(!['exp','ln','atan','sqrt'].includes(fn))throw Error('仅支持严格单调初等函数。');
 let lo=read(task.lower),hi=read(task.upper),y=read(task.target);const cmp=(a,b)=>a[0]*b[1]-b[0]*a[1],width=()=>add(hi,neg(lo)),eps=rat(1n,10n**BigInt(digits));
 if(cmp(lo,hi)>=0n)throw Error('上下限必须严格递增。');
 if(fn==='ln'&&lo[0]<=0n||fn==='sqrt'&&lo[0]<0n)throw Error('区间超出定义域。');
 const decimal=s=>{const [a,b='']=s.replace('-','').split('.');return rat(BigInt(a+b)*(s.startsWith('-')?-1n:1n),10n**BigInt(b.length))};
 const sign=x=>{
  if(fn==='sqrt'){if(y[0]<0n)return 1;const c=cmp(x,mul(y,y));return c<0n?-1:c>0n?1:0}
  if(fn==='exp'&&x[0]===0n||fn==='ln'&&x[0]===x[1]||fn==='atan'&&x[0]===0n){const c=cmp(rat(fn==='exp'?1n:0n),y);return c<0n?-1:c>0n?1:0}
  if(x[0].toString().replace('-','').length>60||x[1].toString().length>60)return null;
  const r=certifiedNumerics({op:'certified_elementary',function:fn,x:fmt(x),digits:Math.min(100,digits+35)}),a=decimal(r.enclosure.lower),b=decimal(r.enclosure.upper);
  if(cmp(a,y)>0n)return 1;if(cmp(b,y)<0n)return -1;if(cmp(a,y)===0n&&cmp(b,y)===0n)return 0;return null;
 };
 const l=sign(lo),u=sign(hi),base={function:fn,target:fmt(y),digits,scope:'严格单调性保证至多一个实根；仅在端点符号已核验时保证存在。'};
 if(l===null||u===null)return {kind:'unresolved',...base,reason:'端点符号无法严格分离。'};
 if(l===0||u===0){const x=l===0?lo:hi;return {kind:'certified-monotone-root',...base,enclosure:{lower:fmt(x),upper:fmt(x),width:'0'},certificate:{existence:true,uniqueness:true,targetReached:true}}}
 if(l>0||u<0)return {kind:'no-root-in-interval',...base,certificate:{monotonicity:true,endpointSignsVerified:true}};
 let steps=0;
 for(;steps<256&&cmp(width(),eps)>0n;steps++){const m=div(add(lo,hi),rat(2n)),s=sign(m);if(s===null)break;if(!s){lo=hi=m;break}if(s<0)lo=m;else hi=m}
 const met=cmp(width(),eps)<=0n;return {kind:met?'certified-monotone-root':'unresolved',...base,enclosure:{lower:fmt(lo),upper:fmt(hi),width:fmt(width())},steps,certificate:{existence:true,uniqueness:true,targetReached:met,endpointSignsVerified:true}};
}
export function polynomialODE(task,h){
 const {rat,add,neg,mul,div,fmt,zero,read,mvRead}=h;
 const variables=task.variables,n=mvRead({variables,terms:[]}).n-1; // first variable is time
 if(n<1||n>3||!Array.isArray(task.components)||task.components.length!==n||!Array.isArray(task.initial)||task.initial.length!==n)throw Error('支持1–3维系统，首变量为时间。');
 const order=task.order;if(!Number.isSafeInteger(order)||order<1||order>24)throw Error('Taylor 阶数1–24。');
 const f=task.components.map(terms=>mvRead({variables,terms}).terms),t0=read(task.initialTime),init=task.initial.map(read),C=init.map(x=>[x]);
 const one=rat(1n);let work=0;
 const seriesMul=(a,b,k)=>{const r=Array.from({length:k+1},zero);for(let i=0;i<a.length&&i<=k;i++)for(let j=0;j<b.length&&i+j<=k;j++){if(++work>1000000)throw Error('ODE 级数运算预算超限。');r[i+j]=add(r[i+j],mul(a[i],b[j]))}return r};
 const power=(a,m,k)=>{let r=[one];while(m){if(m%2)r=seriesMul(r,a,k);m=Math.floor(m/2);if(m)a=seriesMul(a,a,k)}return r};
 const rhs=(terms,k)=>{let r=Array.from({length:k+1},zero);for(const term of terms){let p=[term.coefficient];for(let j=0;j<variables.length;j++)if(term.powers[j])p=seriesMul(p,power(j===0?[t0,one]:C[j-1],term.powers[j],k),k);for(let i=0;i<p.length;i++)r[i]=add(r[i],p[i])}return r};
 for(let k=0;k<order;k++){const row=f.map(terms=>div(rhs(terms,k)[k],rat(BigInt(k+1))));row.forEach((x,i)=>C[i].push(x))}
 for(let i=0;i<n;i++){const r=rhs(f[i],order-1);for(let k=0;k<order;k++)if(fmt(r[k])!==fmt(mul(C[i][k+1],rat(BigInt(k+1)))))throw Error('ODE 形式残差复核失败。')}
 return {kind:'exact-polynomial-ode-taylor',variables:variables.slice(1),initialTime:fmt(t0),order,coefficients:C.map(p=>p.map(fmt)),certificate:{initialConditionVerified:true,residualThroughOrder:order-1},scope:'局部形式 Taylor 系数为精确值；未证明收敛半径或有限时间截断误差，不是全局数值解。'};
}
