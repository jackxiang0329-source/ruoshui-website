// Certified decimal interval arithmetic and bounded elementary functions.
export function certifiedNumerics(task){
 const digits=task.digits;if(!Number.isSafeInteger(digits)||digits<1||digits>100)throw Error('十进制精度须为1–100位。');
 const S=10n**BigInt(digits+24),O=[S,S],Z=[0n,0n],maxSteps=digits*3+100;
 const abs=x=>x<0n?-x:x;
 const floor=(a,b)=>{if(b<=0n)throw Error('定点除数须为正。');const q=a/b;return a<0n&&a%b?q-1n:q};
 const ceil=(a,b)=>-floor(-a,b);
 const read=s=>{if(typeof s!=='string'||!/^[+-]?\d{1,60}(?:\/[+-]?\d{1,60})?$/.test(s.trim()))throw Error('输入须为整数或有理数字符串，每部分最多60位。');let [a,b='1']=s.trim().split('/').map(BigInt);b=BigInt(b);if(!b)throw Error('分母为零。');return b<0n?[-a,-b]:[a,b]};
 const from=([a,b])=>[floor(a*S,b),ceil(a*S,b)];
 const exact=k=>[k*S,k*S],plus=(a,b)=>[a[0]+b[0],a[1]+b[1]],neg=a=>[-a[1],-a[0]],minus=(a,b)=>plus(a,neg(b));
 const times=(a,b)=>{const v=[a[0]*b[0],a[0]*b[1],a[1]*b[0],a[1]*b[1]].sort((x,y)=>x<y?-1:x>y?1:0);return [floor(v[0],S),ceil(v[3],S)]};
 const scale=(a,k)=>k>=0n?[a[0]*k,a[1]*k]:[a[1]*k,a[0]*k];
 const over=(a,k)=>[floor(a[0],k),ceil(a[1],k)];
 const reciprocal=a=>{if(a[0]<=0n&&a[1]>=0n)throw Error('除数区间包含零或当前精度无法分离。');return a[1]<0n?neg(reciprocal(neg(a))):[floor(S*S,a[1]),ceil(S*S,a[0])]};
 const mag=a=>abs(a[0])>abs(a[1])?abs(a[0]):abs(a[1]);
 const expand=(a,e)=>[a[0]-e,a[1]+e];
 const sqrtInt=n=>{if(n<2n)return n;let x=1n<<BigInt(Math.ceil(n.toString(2).length/2));for(;;){const y=(x+n/x)/2n;if(y>=x)return x;x=y}};
 const sqrt=([a,b])=>{if(a<0n)throw Error('实数平方根要求非负输入。');const q=sqrtInt(a*S*S/b);if(q*q*b>a*S*S||(q+1n)*(q+1n)*b<=a*S*S)throw Error('平方根整数包围复核失败。');return [q,q*q*b===a*S*S?q:q+1n]};
 const atanSmall=t=>{
  if(mag(t)*2n>S)throw Error('反正切级数参数超界。');
  const t2=times(t,t);let p=t,sum=Z;
  for(let k=0;k<maxSteps;k++){const term=over(p,BigInt(2*k+1));sum=plus(sum,k%2?neg(term):term);p=times(p,t2);const tail=mag(over(p,BigInt(2*k+3)));if(tail<=8n)return expand(sum,tail)}
  throw Error('反正切级数未达到内部精度。');
 };
 const pi=()=>minus(scale(atanSmall(from([1n,5n])),16n),scale(atanSmall(from([1n,239n])),4n));
 const atan=([a,b])=>{
  if(a<0n)return neg(atan([-a,b]));
  if(a>b)return minus(over(pi(),2n),atan([b,a]));
  if(2n*a<=b)return atanSmall(from([a,b]));
  return plus(over(pi(),4n),atanSmall(from([a-b,a+b])));
 };
 const exp=([a,b])=>{
  if(abs(a)>16n*b)throw Error('指数输入绝对值最多16。');
  if(a<0n)return reciprocal(exp([-a,b]));
  const t=from([a,32n*b]);let term=O,sum=O;
  for(let k=1;k<=maxSteps;k++){term=over(times(term,t),BigInt(k));sum=plus(sum,term);const next=over(times(term,t),BigInt(k+1));if(mag(next)<=8n){let r=[sum[0],sum[1]+2n*mag(next)];for(let j=0;j<5;j++)r=times(r,r);return r}}
  throw Error('指数级数未达到内部精度。');
 };
 const atanhLog=([a,b])=>{
  // 0 <= t <= 1/3 (allow outward quantization at 1/3).
  if(a<0n||3n*a>b)throw Error('对数级数参数超界。');
  const t=from([a,b]),t2=times(t,t);let p=t,sum=Z;
  for(let k=0;k<maxSteps;k++){sum=plus(sum,over(p,BigInt(2*k+1)));p=times(p,t2);const next=over(p,BigInt(2*k+3));if(mag(next)<=8n)return scale([sum[0],sum[1]+2n*mag(next)],2n)}
  throw Error('对数级数未达到内部精度。');
 };
 const log=([a,b])=>{
  if(a<=0n)throw Error('实数自然对数要求正输入。');
  let k=0n;while(a<b){a*=2n;k--}while(a>=2n*b){b*=2n;k++}
  return plus(atanhLog([a-b,a+b]),scale(atanhLog([1n,3n]),k));
 };
 const trig=([a,b])=>{
  if(abs(a)>32n*b)throw Error('三角函数弧度绝对值最多32。');
  const t=from([a,64n*b]),t2=times(t,t);
  const series=odd=>{let p=odd?t:O,sum=p;for(let k=1;k<=maxSteps;k++){const d=BigInt((2*k+(odd?0:-1))*(2*k+(odd?1:0)));p=neg(over(times(p,t2),d));sum=plus(sum,p);const next=over(times(p,t2),BigInt((2*k+(odd?2:1))*(2*k+(odd?3:2))));if(mag(next)<=8n)return expand(sum,mag(next))}throw Error('三角级数未达到内部精度。')};
  let s=series(true),c=series(false);
  const clamp=a=>[a[0]<-S?-S:a[0],a[1]>S?S:a[1]];
  for(let i=0;i<6;i++){const next=clamp(scale(times(s,c),2n));c=clamp(minus(times(c,c),times(s,s)));s=next}
  return {sin:s,cos:c};
 };
 let out,method;
 if(task.op==='certified_constant'){
  if(task.name==='pi'){out=pi();method='Machin identity + alternating arctangent series'}
  else if(task.name==='e'){out=exp([1n,1n]);method='exponential Taylor + repeated squaring'}
  else if(task.name==='ln2'){out=log([2n,1n]);method='atanh logarithm series'}
  else throw Error('常数须为 pi/e/ln2。');
 }else if(task.op==='certified_elementary'){
  const x=read(task.x);
  switch(task.function){
   case 'sqrt':out=sqrt(x);method='integer square-root inequalities';break;
   case 'exp':out=exp(x);method='exponential Taylor + repeated squaring';break;
   case 'ln':out=log(x);method='binary range reduction + atanh series';break;
   case 'sin':case 'cos':out=trig(x)[task.function];method='alternating Taylor + double-angle identities';break;
   case 'atan':out=atan(x);method='arctangent range reduction + alternating series';break;
   default:throw Error('未知初等函数。');
  }
 }else if(task.op==='certified_interval_arithmetic'){
  // Keep rational endpoints exact until final outward rounding. In particular,
  // quantization must never turn a nonzero rational divisor into an interval containing zero.
  const compare=([a,b],[c,d])=>a*d<c*b?-1:a*d>c*b?1:0;
  const interval=v=>{if(!Array.isArray(v)||v.length!==2)throw Error('区间须为两个有理端点。');const a=read(v[0]),b=read(v[1]);if(compare(a,b)>0)throw Error('区间端点顺序错误。');return [a,b]};
  const a=interval(task.left),b=interval(task.right);
  if(task.operator==='divide'&&b[0][0]<=0n&&b[1][0]>=0n)throw Error('除数区间包含零。');
  const apply=([x,y],[u,v])=>{
   switch(task.operator){
    case 'add':return [x*v+u*y,y*v];
    case 'subtract':return [x*v-u*y,y*v];
    case 'multiply':return [x*u,y*v];
    case 'divide':return u<0n?[-x*v,-y*u]:[x*v,y*u];
    default:throw Error('未知区间运算。');
   }
  };
  const corners=a.flatMap(x=>b.map(y=>apply(x,y))).sort(compare);
  out=[from(corners[0])[0],from(corners[3])[1]];
  method='exact rational endpoints + outward-rounded interval arithmetic';
 }else throw Error('未知严格数值运算。');
 if(out[0]>out[1])throw Error('区间端点复核失败。');
 // Round outward to digits+2 decimal places; do not claim all digits are correctly rounded.
 const places=digits+2,T=10n**BigInt(places),unit=S/T,l=floor(out[0],unit),u=ceil(out[1],unit);
 const decimal=k=>{const s=abs(k).toString().padStart(places+1,'0');return (k<0n?'-':'')+s.slice(0,-places)+'.'+s.slice(-places)};
 const targetMet=u-l<=100n,range=task.op==='certified_interval_arithmetic';
 return {kind:range?'certified-interval':targetMet?'certified-numeric-enclosure':'unresolved',method,digits,enclosure:{lower:decimal(l),upper:decimal(u),width:decimal(u-l)},certificate:{outwardRounding:true,methodErrorBoundApplied:!range,targetWidthReached:range?null:targetMet},scope:range?'输出包含两个输入区间独立取值的运算结果；区间宽度不等于计算误差。':'严格包围而非准确舍入的十进制值；目标绝对宽度为10^(-digits)，不承诺相对精度。'};
}
